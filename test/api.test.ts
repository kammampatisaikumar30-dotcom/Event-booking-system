import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';
import { createAuth } from '../server/auth.ts';
import type { Database } from '../server/types.ts';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface ApiBody {
  id: string;
  name: string;
  code: string;
  status: string;
  token: string;
  error: string;
  role: string;
  email: string;
  seats: number;
  tickets: number;
  totalCents: number;
  bookedAt: string;
  user?: ApiBody;
  event?: ApiBody;
  deleted?: boolean;
  length: number;
  map: (callback: (item: ApiBody, index: number) => unknown) => unknown[];
  find: (callback: (item: ApiBody, index: number) => boolean) => ApiBody | undefined;
  every: (callback: (item: ApiBody, index: number) => boolean) => boolean;
}

let database: Database | undefined;
let server: Server | undefined;
let origin = '';
let member = '';
let other = '';
let admin = '';
const secret = 'test-secret-used-only-by-the-suite-1234567890';
const tomorrow = new Date(Date.now() + 86400000).toISOString();

interface RequestOptions {
  method?: string;
  token?: string;
  body?: unknown;
}

async function request(path: string, { method = 'GET', token, body }: RequestOptions = {}): Promise<{ status: number; body: ApiBody }> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const response = await fetch(origin + '/api' + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(payload !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: payload,
  });
  return { status: response.status, body: await response.json() as ApiBody };
}

async function register(email: string) {
  return request('/auth/register', {
    method: 'POST', body: { name: 'Test Member', email, password: 'some test password', role: 'admin' },
  });
}

function draft(code: string, changes: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    code, name: 'Moonlight Jazz', venue: 'Blue Room', category: 'Concert',
    startsAt: tomorrow, priceCents: 1999, seats: 3, ...changes,
  };
}

function editDraft(code: string, changes: Record<string, unknown> = {}): Record<string, unknown> {
  const { seats, ...body } = draft(code, changes);
  return body;
}

function add(event: Record<string, unknown>, token = admin) {
  return request('/events', { method: 'POST', token, body: event });
}

function book(id: string, tickets: unknown, token = member) {
  return request('/events/' + id + '/book', { method: 'POST', token, body: { tickets } });
}

function cancel(id: string, token = member) {
  return request('/bookings/' + id + '/cancel', { method: 'POST', token });
}

async function seats(id: string): Promise<number> {
  if (!database) throw new Error('Test database is not initialized.');
  const { rows } = await database.query<{ seats: number }>('SELECT seats FROM events WHERE id = $1', [id]);
  return rows[0].seats;
}

before(async () => {
  database = await openDatabase({ localPath: 'memory://' });
  if (!database) throw new Error('Test database is not initialized.');
  const auth = createAuth(secret);
  const account = await auth.createUser(database, {
    name: 'Admin', email: 'admin@example.test', password: 'an admin password',
  }, 'admin');
  admin = auth.issue(account);
  server = createApp(database, auth).listen(0, '127.0.0.1');
  if (!server) throw new Error('Test server is not initialized.');
  const testServer = server;
  await new Promise(resolve => testServer.once('listening', resolve));
  const address = testServer.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  origin = 'http://127.0.0.1:' + address.port;
  member = (await register('member@example.test')).body.token;
  other = (await register('other@example.test')).body.token;
});

after(async () => {
  if (server) {
    const testServer = server;
    await new Promise(resolve => testServer.close(resolve));
  }
  await database?.close();
});

test('registration always grants member access, rejects duplicate email, and supports login', async () => {
  const result = await register('NEW@example.test');
  assert.equal(result.status, 201);
  assert.ok(result.body.user);
  assert.equal(result.body.user.role, 'member');
  assert.equal(result.body.user.email, 'new@example.test');
  assert.equal((await register('new@example.test')).status, 409);
  const path = '/auth/login';
  let login = await request(path, {
    method: 'POST', body: { email: 'NEW@example.test', password: 'some test password' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.body.token);
  login = await request(path, {
    method: 'POST', body: { email: 'new@example.test', password: 'incorrect' },
  });
  assert.equal(login.status, 401);
});

test('PUT rejects seats and leaves availability unchanged', async () => {
  const event = (await add(draft('SEAT-CORRUPTION', { seats: 3 }))).body;
  const booking = await book(event.id, 2);
  assert.equal(booking.status, 201);
  assert.equal(await seats(event.id), 1);

  const rejected = await request('/events/' + event.id, {
    method: 'PUT', token: admin, body: { name: 'Changed name', seats: 3 },
  });
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.error, /add-seats/i);
  assert.equal(await seats(event.id), 1);
  if (!database) throw new Error('Test database is not initialized.');
  const { rows: [unchanged] } = await database.query<{ name: string; seats: number }>(
    'SELECT name, seats FROM events WHERE id = $1', [event.id],
  );
  assert.equal(unchanged.name, 'Moonlight Jazz');
  assert.equal(unchanged.seats, 1);

  assert.equal((await cancel(booking.body.id)).status, 200);
  assert.equal(await seats(event.id), 3);
});

test('events, searches and bookings require authentication; event writes are admin-only', async () => {
  for (const path of ['/events', '/events/search', '/bookings/me']) {
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, { token: 'invalid' })).status, 401);
  }
  assert.equal((await add(draft('FORBIDDEN'), member)).status, 403);
  for (const [method, path] of [['PUT', '/events/1'], ['DELETE', '/events/1'], ['POST', '/events/1/add-seats']]) {
    assert.equal((await request(path, { method, token: member })).status, 403);
  }
});

test('admins create, update, increase availability and remove events; codes are unique', async () => {
  const alpha = await add(draft('ALPHA'));
  const beta = await add(draft('BETA'));
  assert.equal(alpha.status, 201);
  assert.equal(beta.status, 201);
  const path = '/events/' + beta.body.id;
  assert.equal((await add(draft('alpha'))).status, 409);
  assert.equal((await request(path, { method: 'PUT', token: admin, body: editDraft('ALPHA') })).status, 409);
  const change = await request(path, { method: 'PUT', token: admin, body: editDraft('BETA', { name: 'Updated' }) });
  assert.equal(change.body.name, 'Updated');
  assert.equal((await request(path + '/add-seats', { method: 'POST', token: admin, body: { seats: 50 } })).body.seats, 53);
  assert.equal((await request(path + '/add-seats', { method: 'POST', token: admin, body: { seats: 0 } })).status, 400);
  assert.equal((await request(path, { method: 'DELETE', token: admin })).status, 200);
  assert.equal((await book(beta.body.id, 1)).status, 404);
  assert.equal((await add(draft('BETA'))).status, 409);
});

test('admins cannot create events with invalid fields', async () => {
  const invalidEvents = [
    { name: '' },
    { startsAt: 'not-a-date' },
    { priceCents: -1 },
    { priceCents: 1.5 },
    { seats: -1 },
    { seats: 1.5 },
  ];
  for (const [index, changes] of invalidEvents.entries()) {
    assert.equal((await add(draft('INVALID-' + index, changes))).status, 400);
  }
});

test('admins can search and filter managed events including past events', async () => {
  const past = await add(draft('ADMIN-PAST', {
    name: 'Archive Concert', venue: 'Old Hall', startsAt: '2000-01-15T12:00:00Z',
  }));
  await add(draft('ADMIN-FUTURE', { name: 'Archive Concert', venue: 'New Hall' }));
  await add(draft('ADMIN-OTHER', { name: 'Different Event', venue: 'Old Hall' }));

  const query = new URLSearchParams({
    name: 'archive', venue: 'old', category: 'concert',
    from: '1999-01-01', to: '2001-01-01', minPrice: '19.99', maxPrice: '19.99',
  });
  const result = await request('/events/manage?' + query, { token: admin });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.map(event => event.code), ['ADMIN-PAST']);
  assert.ok(past.body.id);
  assert.equal((await request('/events/manage?name=archive', { token: member })).status, 403);
});

test('search combines case-insensitive name, venue and category with inclusive date and price bounds', async () => {
  await add(draft('SEARCH-THIS', { name: 'Rare Quartet' }));
  await add(draft('SEARCH-OTHER', { name: 'Rare Quartet', venue: 'Red Room' }));
  const past = await add(draft('PAST-LIST', { startsAt: '2000-01-01T12:00:00.000Z' }));
  const params = new URLSearchParams({
    name: 'rare', venue: 'blue', category: 'concert', from: tomorrow, to: tomorrow,
    minPrice: '19.99', maxPrice: '19.99',
  });
  const found = await request('/events/search?' + params, { token: member });
  assert.equal(found.status, 200);
  assert.deepEqual(found.body.map(event => event.code), ['SEARCH-THIS']);
  const upcoming = await request('/events', { token: member });
  assert.ok(upcoming.body.every(event => event.id !== past.body.id));
  assert.equal((await request('/events/search?minPrice=20&maxPrice=10', { token: member })).status, 400);
  assert.equal((await request('/events/search?from=invalid', { token: member })).status, 400);
});

test('invalid or past bookings preserve availability', async () => {
  const event = (await add(draft('INVALID'))).body;
  for (const count of [0, -1, 1.5, '1', 4, null]) {
    assert.equal((await book(event.id, count)).status, count === 4 ? 409 : 400);
    assert.equal(await seats(event.id), 3);
  }
  const past = (await add(draft('PAST', { startsAt: '2000-01-01T12:00:00.000Z' }))).body;
  assert.equal((await book(past.id, 1)).status, 409);
  assert.equal(await seats(past.id), 3);
});

test('concurrent bookings cannot oversell and the stored total survives a price change', async () => {
  const event = (await add(draft('CONCURRENT'))).body;
  const attempts = await Promise.all([book(event.id, 2), book(event.id, 2, other)]);
  assert.deepEqual(attempts.map(item => item.status).sort(), [201, 409]);
  assert.equal(await seats(event.id), 1);
  const winningAttempt = attempts.find(item => item.status === 201);
  assert.ok(winningAttempt);
  const booking = winningAttempt.body;
  assert.equal(booking.totalCents, 3998);
  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.event?.id, event.id);
  assert.ok(Number.isFinite(Date.parse(booking.bookedAt)));
  await request('/events/' + event.id, { method: 'PUT', token: admin, body: { priceCents: 3000 } });
  const winner = attempts[0].status === 201 ? member : other;
  const mine = await request('/bookings/me', { token: winner });
  assert.equal(mine.body.find(item => item.id === booking.id)?.totalCents, 3998);
});

test('only the owner can cancel and concurrent cancellations restore tickets once', async () => {
  const event = (await add(draft('CANCEL'))).body;
  const booking = (await book(event.id, 2)).body;
  assert.equal((await cancel(booking.id, other)).status, 404);
  assert.equal(await seats(event.id), 1);
  const cancellations = await Promise.all([cancel(booking.id), cancel(booking.id)]);
  assert.deepEqual(cancellations.map(item => item.status).sort(), [200, 409]);
  assert.equal(await seats(event.id), 3);
  const mine = await request('/bookings/me', { token: member });
  assert.equal(mine.body.find(item => item.id === booking.id)?.status, 'cancelled');
  const theirs = await request('/bookings/me', { token: other });
  assert.ok(theirs.body.every(item => item.id !== booking.id));
});

test('booking history survives event removal and cancellation closes when the event starts', async () => {
  const event = (await add(draft('HISTORY'))).body;
  const booking = (await book(event.id, 1)).body;
  const path = '/events/' + event.id;
  await request(path, { method: 'DELETE', token: admin });
  assert.equal((await book(event.id, 1)).status, 404);
  let mine = await request('/bookings/me', { token: member });
  assert.equal(mine.body.find(item => item.id === booking.id)?.event?.deleted, true);
  assert.equal((await cancel(booking.id)).status, 200);
  const started = (await add(draft('STARTED'))).body;
  const late = (await book(started.id, 1)).body;
  await request('/events/' + started.id, {
    method: 'PUT', token: admin, body: { startsAt: '2000-01-01T00:00:00.000Z' },
  });
  assert.equal((await cancel(late.id)).status, 409);
  assert.equal(await seats(started.id), 2);
});
