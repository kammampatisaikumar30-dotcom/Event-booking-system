import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createAuth } from '../server/auth.ts';
import { book, myBookings } from '../server/bookings.ts';
import { openDatabase } from '../server/database.ts';
import { createEvent } from '../server/events.ts';

test('a user, event and booking persist after the local database closes and reopens', async () => {
  const localPath = await mkdtemp(join(tmpdir(), 'afterhours-pg-'));
  let db;
  try {
    db = await openDatabase({ localPath, url: '' });
    const auth = createAuth('persistent-test-secret-only-1234567891234');
    const user = await auth.createUser(db, { name: 'Test', email: 'disk@example.test', password: 'persistence fixture' });
    const event = await createEvent(db, {
      code: 'ON-DISK', name: 'Persistence test', venue: 'Test venue', category: 'Concert',
      startsAt: '2090-02-24T12:30:00Z', priceCents: 850, seats: 5,
    });
    const booking = await book(db, event.id, user.id, { tickets: 2 });
    await db.close();
    db = null;
    db = await openDatabase({ localPath, url: '' });
    await auth.login(db, { email: user.email, password: 'persistence fixture' });
    const [saved] = await myBookings(db, user.id);
    assert.equal(saved.id, booking.id);
    assert.equal(saved.event.seats, 3);
    assert.equal(saved.totalCents, 1700);
  } finally {
    await db?.close();
    await rm(localPath, { force: true, recursive: true });
  }
});
