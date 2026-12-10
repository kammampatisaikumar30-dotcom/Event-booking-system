export const schema = `
  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('member', 'admin'))
  );

  CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    category TEXT NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
    seats INTEGER NOT NULL CHECK (seats >= 0),
    deleted_at TIMESTAMPTZ
  );

  CREATE INDEX IF NOT EXISTS events_upcoming ON events (starts_at) WHERE deleted_at IS NULL;

  CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    event_id UUID NOT NULL REFERENCES events(id),
    tickets INTEGER NOT NULL CHECK (tickets > 0),
    total_cents BIGINT NOT NULL CHECK (total_cents >= 0),
    booked_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled'))
  );

  CREATE INDEX IF NOT EXISTS bookings_history ON bookings (user_id, booked_at DESC);
`;
