import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { emailAddress, HttpError, object, string } from './validation.ts';
import type { Database, PublicUser, RequestUser, UserRecord } from './types.ts';
import type { NextFunction, Request, Response } from 'express';

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const session = { issuer: 'event-booking-system', audience: 'event-booking-web' };
const dummySalt = Buffer.alloc(16).toString('hex');
const dummyKey = Buffer.alloc(64).toString('hex');

function password(value: unknown, minimum: number): string {
  if (typeof value !== 'string' || value.length < minimum || value.length > 128) {
    throw new HttpError(400, 'Password must contain ' + minimum + ' to 128 characters.');
  }
  return value;
}

function publicUser({ id, name, email, role }: UserRecord): PublicUser {
  return { id, name, email, role };
}

export function createAuth(secret: string) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.');
  }

  function issue(user: PublicUser): string {
    return jwt.sign({ role: user.role }, secret, {
      ...session, subject: user.id, algorithm: 'HS256', expiresIn: '8h',
    });
  }

  async function createUser(db: Database, input: unknown, role: 'member' | 'admin' = 'member'): Promise<PublicUser> {
    const values = object(input);
    const name = string(values.name, 'Name', 100);
    const email = emailAddress(values.email);
    const salt = randomBytes(16).toString('hex');
    const key = await derive(password(values.password, 8), salt, 64);
    try {
      const { rows } = await db.query<UserRecord>(
        'INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [randomUUID(), name, email, salt + ':' + key.toString('hex'), role],
      );
      return publicUser(rows[0]);
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        throw new HttpError(409, 'That email address is already registered.');
      }
      throw error;
    }
  }

  async function login(db: Database, input: unknown): Promise<PublicUser> {
    const values = object(input);
    const email = emailAddress(values.email);
    const supplied = password(values.password, 1);
    const { rows: [account] } = await db.query<UserRecord>('SELECT * FROM users WHERE email = $1', [email]);
    // Use the same password derivation for unknown emails so response timing does not reveal whether an account exists.
    const [salt, stored] = (account?.password_hash || dummySalt + ':' + dummyKey).split(':');
    const key = await derive(supplied, salt, 64);
    if (!timingSafeEqual(key, Buffer.from(stored, 'hex')) || !account) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    return publicUser(account);
  }

  function authenticate(req: Request, _res: Response, next: NextFunction): void {
    const match = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '');
    if (!match) return next(new HttpError(401, 'Sign in to continue.'));
    try {
      const verified = jwt.verify(match[1], secret, { ...session, algorithms: ['HS256'] });
      if (typeof verified === 'string' || !verified.sub || (verified.role !== 'member' && verified.role !== 'admin')) {
        return next(new HttpError(401, 'Your session is invalid or expired. Sign in again.'));
      }
      req.user = { id: verified.sub, role: verified.role };
    } catch {
      return next(new HttpError(401, 'Your session is invalid or expired. Sign in again.'));
    }
    next();
  }

  return { issue, createUser, login, authenticate };
}

export function adminOnly(req: Request, _res: Response, next: NextFunction): void {
  next(req.user.role === 'admin' ? undefined : new HttpError(403, 'Administrator access is required.'));
}

export async function ensureAdministrator(
  db: Database,
  auth: ReturnType<typeof createAuth>,
  identity: { name: string; email: string; password: string },
): Promise<boolean> {
  try {
    await auth.createUser(db, identity, 'admin');
    return true;
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 409) throw error;
    const account = await auth.login(db, identity);
    if (account.role !== 'admin') {
      throw new Error('The configured email belongs to a member. Choose a different administrator email.');
    }
    return false;
  }
}
