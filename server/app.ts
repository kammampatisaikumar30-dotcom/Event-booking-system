import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { adminOnly } from './auth.ts';
import { addSeats, createEvent, listEvents, manageEvents, removeEvent, updateEvent } from './events.ts';
import { book, cancel, myBookings } from './bookings.ts';
import { HttpError, resourceId } from './validation.ts';
import type { NextFunction, Request, Response } from 'express';
import type { Database } from './types.ts';
import type { EventFilters } from './events.ts';

export function createApp(
  db: Database,
  auth: ReturnType<typeof import('./auth.ts').createAuth>,
  { trustProxy = false }: { trustProxy?: boolean } = {},
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(express.json({ limit: '12kb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  const authLimits = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: 'Too many authentication attempts. Try again later.' }),
  });

  app.get('/api/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  app.post('/api/auth/register', authLimits, async (req, res) => {
    const user = await auth.createUser(db, req.body);
    res.status(201).json({ user, token: auth.issue(user) });
  });
  app.post('/api/auth/login', authLimits, async (req, res) => {
    const user = await auth.login(db, req.body);
    res.json({ user, token: auth.issue(user) });
  });

  app.use(['/api/events', '/api/bookings'], auth.authenticate);
  app.get('/api/events', async (_req, res) => res.json(await listEvents(db)));
  app.get('/api/events/manage', adminOnly, async (req, res) =>
    res.json(await manageEvents(db, req.query as unknown as EventFilters)));
  app.get('/api/events/search', async (req, res) => res.json(await listEvents(db, req.query as unknown as EventFilters)));
  app.post('/api/events', adminOnly, async (req, res) => res.status(201).json(await createEvent(db, req.body)));
  app.put('/api/events/:id', adminOnly, async (req, res) => res.json(await updateEvent(db, resourceId(req.params.id), req.body)));
  app.delete('/api/events/:id', adminOnly, async (req, res) => res.json(await removeEvent(db, resourceId(req.params.id))));
  app.post('/api/events/:id/add-seats', adminOnly, async (req, res) => res.json(await addSeats(db, resourceId(req.params.id), req.body)));
  app.post('/api/events/:id/book', async (req, res) => res.status(201).json(await book(db, resourceId(req.params.id), req.user.id, req.body)));
  app.get('/api/bookings/me', async (req, res) => res.json(await myBookings(db, req.user.id)));
  app.post('/api/bookings/:id/cancel', async (req, res) => res.json(await cancel(db, resourceId(req.params.id), req.user.id)));
  app.use((_req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'The request contains invalid JSON.' });
    }
    if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'The request body is too large.' });
    }
    console.error('Booking API request failed: ' + (error instanceof Error ? error.message : String(error)));
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}
