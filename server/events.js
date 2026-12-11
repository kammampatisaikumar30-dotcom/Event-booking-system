import { randomUUID } from 'node:crypto';
import { dateTime, HttpError, integer, object, string } from './validation.js';

export const limit = 1000000;

const fields = {
  code: ['code', value => string(value, 'Event code', 40).toUpperCase()],
  name: ['name', value => string(value, 'Event name', 140)],
  venue: ['venue', value => string(value, 'Venue', 140)],
  category: ['category', value => string(value, 'Category', 60)],
  startsAt: ['starts_at', value => dateTime(value, 'Start time')],
  priceCents: ['price_cents', value => integer(value, 'Price in cents', 0, 100000000)],
  seats: ['seats', value => integer(value, 'Available seats', 0, limit)],
};

export function eventView(event) {
  const { id, code, name, venue, category, starts_at, price_cents, seats, deleted_at } = event;
  return { id, code, name, venue, category, startsAt: starts_at, priceCents: price_cents, seats, deleted: Boolean(deleted_at) };
}

function eventFields(input, partial) {
  const values = object(input);
  const selected = Object.entries(fields).filter(([key]) => !partial || Object.hasOwn(values, key));
  if (!selected.length) throw new HttpError(400, 'Supply at least one event detail.');
  return selected.map(([key, [column, validate]]) => [column, validate(values[key])]);
}

function translateWriteError(error) {
  if (error.code === '23505') throw new HttpError(409, 'That event code is already in use.');
  throw error;
}

export async function createEvent(db, input) {
  const entries = eventFields(input, false);
  try {
    const { rows: [event] } = await db.query(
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

export async function updateEvent(db, id, input) {
  if (Object.prototype.hasOwnProperty.call(object(input), 'seats')) {
    throw new HttpError(400, 'The seats field cannot be changed with PUT. Use add-seats to change available seats.');
  }
  const entries = eventFields(input, true);
  const assignments = entries.map(([column], index) => column + ' = $' + (index + 2));
  try {
    const { rows: [event] } = await db.query(
      'UPDATE events SET ' + assignments.join(', ') + ' WHERE id = $1 AND deleted_at IS NULL RETURNING *',
      [id, ...entries.map(([, value]) => value)],
    );
    if (!event) throw new HttpError(404, 'Event not found.');
    return eventView(event);
  } catch (error) {
    translateWriteError(error);
  }
}

export async function removeEvent(db, id) {
  const { rows: [event] } = await db.query(
    'UPDATE events SET deleted_at = clock_timestamp() WHERE id = $1 AND deleted_at IS NULL RETURNING id', [id],
  );
  if (!event) throw new HttpError(404, 'Event not found.');
  return { id: event.id };
}

export async function addSeats(db, id, input) {
  const count = integer(object(input).seats, 'Seats', 1, limit);
  return db.transaction(async tx => {
    const event = await lockEvent(tx, id);
    if (event.seats + count > limit) throw new HttpError(409, 'Available seats cannot exceed ' + limit + '.');
    const { rows: [updated] } = await tx.query('UPDATE events SET seats = seats + $2 WHERE id = $1 RETURNING *', [id, count]);
    return eventView(updated);
  });
}

export async function lockEvent(tx, id, includeRemoved = false) {
  const { rows: [event] } = await tx.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [id]);
  if (!event || (event.deleted_at && !includeRemoved)) throw new HttpError(404, 'Event not found.');
  return event;
}

function price(value, label) {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) {
    throw new HttpError(400, label + ' must be a nonnegative amount with up to two decimal places.');
  }
  return integer(Math.round(Number(value) * 100), label + ' in cents', 0, 100000000);
}

function dateBound(value, label, end = false) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    value += end ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  }
  return dateTime(value, label);
}

export async function listEvents(db, filters = {}) {
  const constraints = ['deleted_at IS NULL', 'starts_at > clock_timestamp()'];
  const params = [];
  function add(value, clause) {
    params.push(value);
    constraints.push(clause('$' + params.length));
  }
  for (const field of ['name', 'venue', 'category']) {
    if (filters[field] === undefined) continue;
    const term = string(filters[field], field, 140);
    add(term, marker => 'strpos(lower(' + field + '), lower(' + marker + ')) > 0');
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

  const result = await db.query('SELECT * FROM events WHERE ' + constraints.join(' AND ') + ' ORDER BY starts_at, code', params);
  return result.rows.map(eventView);
}

export async function manageEvents(db) {
  const result = await db.query('SELECT * FROM events WHERE deleted_at IS NULL ORDER BY starts_at, code');
  return result.rows.map(eventView);
}