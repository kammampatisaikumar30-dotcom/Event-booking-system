import pg from 'pg';
import { databaseSchema } from './schema.ts';
import type { Database } from './types.ts';

interface DatabaseOptions {
  url?: string;
  migrate?: boolean;
  localPath?: string;
}

export async function openDatabase({
  url = process.env.DATABASE_URL,
  migrate = true,
  localPath = process.env.LOCAL_DATABASE_PATH || '.data/postgres',
}: DatabaseOptions = {}): Promise<Database> {
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 7000 });
    pool.on('error', error => console.error('Idle PostgreSQL connection failed:', error.message));
    async function transaction<T>(work: (tx: Database) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let rollbackError: Error | undefined;
      const tx: Database = {
        query: async <Row extends object>(text: string, values?: readonly unknown[]) => {
          const result = await client.query(text, values ? [...values] : undefined);
          return { rows: result.rows as Row[] };
        },
        transaction: async <Nested>(nested: (nestedTx: Database) => Promise<Nested>) => nested(tx),
        close: async () => undefined,
      };
      try {
        await client.query('BEGIN');
        const result = await work(tx);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (failure) {
          rollbackError = failure instanceof Error ? failure : new Error(String(failure));
        }
        throw error;
      } finally {
        client.release(rollbackError);
      }
    }
    try {
      if (migrate) await transaction(async (client: Database) => {
        await client.query('SELECT pg_advisory_xact_lock(8626145)');
        await client.query(await databaseSchema());
      });
    } catch (error) {
      await pool.end();
      throw error;
    }
    const database: Database = {
      query: async <Row extends object>(text: string, values?: readonly unknown[]) => {
        const result = await pool.query(text, values ? [...values] : undefined);
        return { rows: result.rows as Row[] };
      },
      transaction,
      close: () => pool.end(),
    };
    return database;
  }

  if (process.env.NETLIFY === 'true') throw new Error('Set a PostgreSQL DATABASE_URL for the Netlify function.');
  const { mkdir } = await import('node:fs/promises');
  if (localPath !== 'memory://') await mkdir(localPath, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const local = new PGlite(localPath);
  try {
    await local.exec(await databaseSchema());
  } catch (error) {
    await local.close();
    throw error;
  }
  const database: Database = {
    query: async <Row extends object>(text: string, values?: readonly unknown[]) => {
      const result = await local.query(text, values ? [...values] : undefined);
      return { rows: result.rows as Row[] };
    },
    transaction: async <T>(work: (tx: Database) => Promise<T>) => {
      let result: T | undefined;
      await local.transaction(async tx => {
        const txDatabase: Database = {
          query: async <Row extends object>(text: string, values?: readonly unknown[]) => {
            const queryResult = await tx.query(text, values ? [...values] : undefined);
            return { rows: queryResult.rows as Row[] };
          },
          transaction: async <Nested>(nested: (nestedTx: Database) => Promise<Nested>) => nested(txDatabase),
          close: async () => undefined,
        };
        result = await work(txDatabase);
      });
      return result as T;
    },
    close: () => local.close(),
  };
  return database;
}
