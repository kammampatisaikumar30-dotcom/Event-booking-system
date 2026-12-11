import { isIP } from 'node:net';
import serverless from 'serverless-http';
import { withLambda } from '@netlify/aws-lambda-compat';
import { getConnectionString } from '@netlify/database';
import { createApp } from '../../server/app.ts';
import { createAuth, ensureAdministrator } from '../../server/auth.ts';
import { openDatabase } from '../../server/database.ts';
import { seedEvents } from '../../server/demo.ts';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/aws-lambda-compat';
import type { FunctionContext } from '@netlify/types';

let appHandler: ReturnType<typeof initialize> | undefined;

async function initialize() {
  const auth = createAuth(process.env.JWT_SECRET || '');
  const managed = !process.env.DATABASE_URL;
  const db = await openDatabase({
    url: process.env.DATABASE_URL || getConnectionString(), migrate: !managed,
  });
  try {
    const { BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password } = process.env;
    if (Boolean(email) !== Boolean(password)) {
      throw new Error('Set both administrator bootstrap variables together.');
    }
    if (email && password) {
      await ensureAdministrator(db, auth, { name: 'Saikumar', email, password });
    }
    if (process.env.SEED_DEMO_EVENTS === 'true') await seedEvents(db);
    return serverless(createApp(db, auth));
  } catch (error) {
    await db.close();
    throw error;
  }
}

export default function handler(request: Request, context: FunctionContext): Promise<Response> {
  return withLambda(async (event: HandlerEvent, lambdaContext: HandlerContext): Promise<HandlerResponse> => {
    try {
      appHandler ??= initialize().catch(error => {
        appHandler = undefined;
        throw error;
      });
      const app = await appHandler;
      // Express should use the client address supplied by Netlify, independent of proxy headers.
      (event as HandlerEvent & { requestContext: { identity: { sourceIp: string } } }).requestContext =
        { identity: { sourceIp: isIP(context.ip || '') ? context.ip : '127.0.0.1' } };
      delete event.headers['x-forwarded-for'];
      delete event.multiValueHeaders['x-forwarded-for'];
      const prefix = '/.netlify/functions/api';
      if (event.path.startsWith(prefix)) event.path = '/api' + event.path.slice(prefix.length);
      return await app(event, lambdaContext) as HandlerResponse;
    } catch (error) {
      console.error('Booking API initialization failed: ' + (error instanceof Error ? error.message : String(error)));
      return {
        statusCode: 503,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ error: 'The booking service is temporarily unavailable.' }),
      };
    }
  })(request, context);
}
