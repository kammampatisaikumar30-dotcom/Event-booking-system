import { randomUUID } from 'node:crypto';
import { dateTime, HttpError, integer, object, string } from './validation.ts';
import type { Database, EventRecord } from './types.ts';

export const limit = 1000000;

const fields: Record<string, [string, (value: unknown) => unknown]> = {
  code: ['code', value => string(value, 'Event code', 40).toUpperCase()],
  name: ['name', value => string(value, 'Event name', 140)],
  venue: ['venue', value => string(value, 'Venue', 140)],
  category: ['category', value => string(value, 'Category', 60)],
  startsAt: ['starts_at', value => dateTime(value, 'Start time')],
  priceCents: ['price_cents', value => integer(value, 'Price in cents', 0, 100000000)],
  seats: ['seats', value => integer(value, 'Available seats', 0, limit)],
};

export interface EventView {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  priceCents: number;
  seats: number;
  deleted: boolean;
}

export function eventView(event: EventRecord): EventView {
  const { id, code, name, venue, category, starts_at, price_cents, seats, deleted_at } = event;
  return { id, code, name, venue, category, startsAt: starts_at, priceCents: price_cents, seats, deleted: Boolean(deleted_at) };
}

function eventFields(input: unknown, partial: boolean): Array<[string, unknown]> {
  const values = object(input);
  const selected = Object.entries(fields).filter(([key]) => !partial || Object.hasOwn(values, key));
  if (!selected.length) throw new HttpError(400, 'Supply at least one event detail.');
  return selected.map(([key, [column, validate]]) => [column, validate(values[key])]);
}

function translateWriteError(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    throw new HttpError(409, 'That event code is already in use.');
  }
  throw error;
}

export async function createEvent(db: Database, input: unknown): Promise<EventView> {
  const entries = eventFields(input, false);
  try {
    const { rows: [event] } = await db.query<EventRecord>(
      'INSERT INTO events (id, ' + entries.map(([column]) => column).join(', ') + ') VALUES (' +
        Array.from({ length: entries.length + 1 }, (_, index) => '$' + (index + 1)).join(', ') +
        ') RETURNING *',
      [randomUUID(), ...entries.map(([, value]) => value)],
    );
    return eventView(event);
  } catch (error) {
    translateWriteError(error);
  }
}

export async function updateEvent(db: Database, id: string, input: unknown): Promise<EventView> {
  if (Object.prototype.hasOwnProperty.call(object(input), 'seats')) {
    throw new HttpError(400, 'The seats field cannot be changed with PUT. Use add-seats to change available seats.');
  }
  const entries = eventFields(input, true);
  const assignments = entries.map(([column], index) => column + ' = $' + (index + 2));
  try {
    const { rows: [event] } = await db.query<EventRecord>(
      'UPDATE events SET ' + assignments.join(', ') + ' WHERE id = $1 AND deleted_at IS NULL RETURNING *',
      [id, ...entries.map(([, value]) => value)],
    );
    if (!event) throw new HttpError(404, 'Event not found.');
    return eventView(event);
  } catch (error) {
    translateWriteError(error);
  }
}

export async function removeEvent(db: Database, id: string): Promise<{ id: string }> {
  // Soft deletion keeps historical bookings resolvable while removing the event from future catalogue searches.
  const { rows: [event] } = await db.query<{ id: string }>(
    'UPDATE events SET deleted_at = clock_timestamp() WHERE id = $1 AND deleted_at IS NULL RETURNING id', [id],
  );
  if (!event) throw new HttpError(404, 'Event not found.');
  return { id: event.id };
}

export async function addSeats(db: Database, id: string, input: unknown): Promise<EventView> {
  const count = integer(object(input).seats, 'Seats', 1, limit);
  return db.transaction(async tx => {
    const event = await lockEvent(tx, id);
    if (event.seats + count > limit) throw new HttpError(409, 'Available seats cannot exceed ' + limit + '.');
    const { rows: [updated] } = await tx.query<EventRecord>('UPDATE events SET seats = seats + $2 WHERE id = $1 RETURNING *', [id, count]);
    return eventView(updated);
  });
}

export async function lockEvent(tx: Database, id: string, includeRemoved = false): Promise<EventRecord> {
  const { rows: [event] } = await tx.query<EventRecord>('SELECT * FROM events WHERE id = $1 FOR UPDATE', [id]);
  if (!event || (event.deleted_at && !includeRemoved)) throw new HttpError(404, 'Event not found.');
  return event;
}

function price(value: unknown, label: string): number {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) {
    throw new HttpError(400, label + ' must be a nonnegative amount with up to two decimal places.');
  }
  return integer(Math.round(Number(value) * 100), label + ' in cents', 0, 100000000);
}

function dateBound(value: unknown, label: string, end = false): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    value += end ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  }
  return dateTime(value, label);
}

export interface EventFilters {
  name?: unknown;
  venue?: unknown;
  category?: unknown;
  from?: unknown;
  to?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
}

async function queryEvents(db: Database, filters: EventFilters, upcomingOnly: boolean): Promise<EventView[]> {
  const constraints = ['deleted_at IS NULL'];
  if (upcomingOnly) constraints.push('starts_at > clock_timestamp()');
  const params: unknown[] = [];
  function add(value: unknown, clause: (marker: string) => string) {
    params.push(value);
    constraints.push(clause('$' + params.length));
  }
  for (const field of ['name', 'venue', 'category'] as const) {
    if (filters[field] === undefined) continue;
    const term = string(filters[field], field, 140);
    add(term, (marker: string) => 'strpos(lower(' + field + '), lower(' + marker + ')) > 0');
  }

  const from = filters.from === undefined ? null : dateBound(filters.from, 'Start date');
  const to = filters.to === undefined ? null : dateBound(filters.to, 'End date', true);
  const min = filters.minPrice === undefined ? null : price(filters.minPrice, 'Minimum price');
  const max = filters.maxPrice === undefined ? null : price(filters.maxPrice, 'Maximum price');
  if (from && to && from > to) throw new HttpError(400, 'The start date must be on or before the end date.');
  if (min !== null && max !== null && min > max) throw new HttpError(400, 'The minimum price must not exceed the maximum price.');

  if (from) add(from, marker => 'starts_at >= ' + marker);
  if (to) add(to, marker => 'starts_at <= ' + marker);
  if (min !== null) add(min, marker => 'price_cents >= ' + marker);
  if (max !== null) add(max, marker => 'price_cents <= ' + marker);

  const result = await db.query<EventRecord>('SELECT * FROM events WHERE ' + constraints.join(' AND ') + ' ORDER BY starts_at, code', params);
  return result.rows.map(eventView);
}

export async function listEvents(db: Database, filters: EventFilters = {}): Promise<EventView[]> {
  return queryEvents(db, filters, true);
}

export async function manageEvents(db: Database, filters: EventFilters = {}): Promise<EventView[]> {
  return queryEvents(db, filters, false);
}
