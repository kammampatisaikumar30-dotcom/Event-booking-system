import { randomUUID } from 'node:crypto';
import { eventView, limit, lockEvent } from './events.ts';
import { HttpError, integer, object } from './validation.ts';
import type { BookingRecord, Database, EventRecord } from './types.ts';

export interface BookingView {
  id: string;
  userId: string;
  event: import('./events.ts').EventView;
  tickets: number;
  totalCents: number;
  bookedAt: string;
  status: 'confirmed' | 'cancelled';
}

function bookingView(booking: BookingRecord, event: EventRecord): BookingView {
  return {
    id: booking.id, userId: booking.user_id, event: eventView(event),
    tickets: booking.tickets, totalCents: Number(booking.total_cents),
    bookedAt: booking.booked_at, status: booking.status,
  };
}

async function ensureBeforeStart(tx: Database, event: EventRecord, message: string): Promise<void> {
  const { rows: [clock] } = await tx.query<{ now: string }>('SELECT clock_timestamp() AS now');
  if (new Date(event.starts_at) <= new Date(clock.now)) throw new HttpError(409, message);
}

export async function book(db: Database, eventId: string, userId: string, input: unknown): Promise<BookingView> {
  const tickets = integer(object(input).tickets, 'Tickets', 1, limit);
  // A row lock makes availability and the booking commit an all-or-nothing decision under concurrent requests.
  return db.transaction(async tx => {
    const event = await lockEvent(tx, eventId);
    await ensureBeforeStart(tx, event, 'This event has already started.');
    if (tickets > event.seats) throw new HttpError(409, 'Only ' + event.seats + ' seats are available.');
    const { rows: [updated] } = await tx.query<EventRecord>('UPDATE events SET seats = seats - $2 WHERE id = $1 RETURNING *', [eventId, tickets]);
    const { rows: [booking] } = await tx.query<BookingRecord>(
      'INSERT INTO bookings (id, user_id, event_id, tickets, total_cents) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      // Preserve the price at purchase because later event edits must not change booking totals.
      [randomUUID(), userId, eventId, tickets, event.price_cents * tickets],
    );
    return bookingView(booking, updated);
  });
}

export async function myBookings(db: Database, userId: string): Promise<BookingView[]> {
  const { rows } = await db.query<BookingRecord>(
    'SELECT b.*, e.code, e.name, e.venue, e.category, e.starts_at, e.price_cents, e.seats, e.deleted_at ' +
      'FROM bookings b JOIN events e ON e.id = b.event_id WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id',
    [userId],
  );
  return rows.map(booking => bookingView(booking, {
    id: booking.event_id,
    code: booking.code || '',
    name: booking.name || '',
    venue: booking.venue || '',
    category: booking.category || '',
    starts_at: booking.starts_at || '',
    price_cents: booking.price_cents || 0,
    seats: booking.seats || 0,
    deleted_at: booking.deleted_at || null,
  }));
}

export async function cancel(db: Database, bookingId: string, userId: string): Promise<BookingView> {
  return db.transaction(async tx => {
    // This lookup deliberately hides another member's booking as a 404 instead of revealing whether it exists.
    const { rows: [booking] } = await tx.query<BookingRecord>(
      'SELECT * FROM bookings WHERE id = $1 AND user_id = $2 FOR UPDATE', [bookingId, userId],
    );
    if (!booking) throw new HttpError(404, 'Booking not found.');
    if (booking.status === 'cancelled') throw new HttpError(409, 'This booking is already cancelled.');
    const event = await lockEvent(tx, booking.event_id, true);
    await ensureBeforeStart(tx, event, 'Bookings can only be cancelled before the event starts.');
    // Restore availability and mark the booking cancelled in the same transaction so neither operation can outlive the other.
    const { rows: [restored] } = await tx.query<EventRecord>('UPDATE events SET seats = seats + $2 WHERE id = $1 RETURNING *', [event.id, booking.tickets]);
    const { rows: [cancelled] } = await tx.query<BookingRecord>("UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING *", [bookingId]);
    return bookingView(cancelled, restored);
  });
}
