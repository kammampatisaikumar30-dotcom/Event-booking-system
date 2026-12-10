import { randomUUID } from 'node:crypto';
import { eventView, limit, lockEvent } from './events.js';
import { HttpError, integer, object } from './validation.js';

function bookingView(booking, event) {
  return {
    id: booking.id, userId: booking.user_id, event: eventView(event),
    tickets: booking.tickets, totalCents: Number(booking.total_cents),
    bookedAt: booking.booked_at, status: booking.status,
  };
}

async function ensureBeforeStart(tx, event, message) {
  const { rows: [clock] } = await tx.query('SELECT clock_timestamp() AS now');
  if (new Date(event.starts_at) <= new Date(clock.now)) throw new HttpError(409, message);
}

export async function book(db, eventId, userId, input) {
  const tickets = integer(object(input).tickets, 'Tickets', 1, limit);
  return db.transaction(async tx => {
    const event = await lockEvent(tx, eventId);
    await ensureBeforeStart(tx, event, 'This event has already started.');
    if (tickets > event.seats) throw new HttpError(409, 'Only ' + event.seats + ' seats are available.');
    const { rows: [updated] } = await tx.query('UPDATE events SET seats = seats - $2 WHERE id = $1 RETURNING *', [eventId, tickets]);
    const { rows: [booking] } = await tx.query(
      'INSERT INTO bookings (id, user_id, event_id, tickets, total_cents) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [randomUUID(), userId, eventId, tickets, event.price_cents * tickets],
    );
    return bookingView(booking, updated);
  });
}

export async function myBookings(db, userId) {
  const { rows } = await db.query(
    'SELECT b.*, e.code, e.name, e.venue, e.category, e.starts_at, e.price_cents, e.seats, e.deleted_at ' +
      'FROM bookings b JOIN events e ON e.id = b.event_id WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id',
    [userId],
  );
  return rows.map(booking => bookingView(booking, { ...booking, id: booking.event_id }));
}

export async function cancel(db, bookingId, userId) {
  return db.transaction(async tx => {
    const { rows: [booking] } = await tx.query(
      'SELECT * FROM bookings WHERE id = $1 AND user_id = $2 FOR UPDATE', [bookingId, userId],
    );
    if (!booking) throw new HttpError(404, 'Booking not found.');
    if (booking.status === 'cancelled') throw new HttpError(409, 'This booking is already cancelled.');
    const event = await lockEvent(tx, booking.event_id, true);
    await ensureBeforeStart(tx, event, 'Bookings can only be cancelled before the event starts.');
    const { rows: [restored] } = await tx.query('UPDATE events SET seats = seats + $2 WHERE id = $1 RETURNING *', [event.id, booking.tickets]);
    const { rows: [cancelled] } = await tx.query("UPDATE bookings SET status = 'cancelled' WHERE id = $1 RETURNING *", [bookingId]);
    return bookingView(cancelled, restored);
  });
}
