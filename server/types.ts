export interface RequestUser {
  id: string;
  role: 'member' | 'admin';
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'member' | 'admin';
}

export interface UserRecord extends PublicUser {
  password_hash: string;
}

export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: string;
  price_cents: number;
  seats: number;
  deleted_at: string | null;
}

export interface BookingRecord {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  total_cents: number | string;
  booked_at: string;
  status: 'confirmed' | 'cancelled';
  code?: string;
  name?: string;
  venue?: string;
  category?: string;
  starts_at?: string;
  price_cents?: number;
  seats?: number;
  deleted_at?: string | null;
}

export interface Database {
  query<Row extends object>(text: string, values?: readonly unknown[]): Promise<{ rows: Row[] }>;
  transaction<T>(work: (tx: Database) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

declare global {
  namespace Express {
    interface Request {
      user: RequestUser;
    }
  }
}
