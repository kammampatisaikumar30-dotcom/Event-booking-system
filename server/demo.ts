import { createEvent } from './events.ts';
import { HttpError } from './validation.ts';
import type { Database } from './types.ts';

const examples = [
  ['NIGHTSHIFT', 'Night Shift Live', 'The Foundry, Bengaluru', 'Concert', 320000, 84],
  ['DESIGN-FORUM', 'Design Forward', 'Bangalore International Centre', 'Conference', 185000, 42],
  ['COURTSIDE', 'Courtside Open', 'Kanteerava Indoor Stadium', 'Sports', 95000, 120],
  ['AFTER-HOURS', 'Stage After Dark', 'Ranga Shankara, Bengaluru', 'Theatre', 125000, 26],
  ['AFTERGLOW', 'Afterglow Sessions', 'The Humming Tree, Bengaluru', 'Concert', 260000, 76],
  ['MAKERS', 'The Makers Assembly', 'Bangalore Creative Circus', 'Conference', 145000, 60],
];

export async function seedEvents(db: Database): Promise<void> {
  const start = new Date();
  start.setUTCHours(13, 30, 0, 0);
  for (const [index, [code, name, venue, category, priceCents, seats]] of examples.entries()) {
    const startsAt = new Date(start.getTime() + (index + 1) * 7 * 86400000).toISOString();
    try {
      await createEvent(db, { code, name, venue, category, startsAt, priceCents, seats });
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 409) throw error;
    }
  }
}
