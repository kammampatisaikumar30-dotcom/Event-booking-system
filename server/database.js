import pg from 'pg';
import { databaseSchema } from './schema.js';

export async function openDatabase({
  url = process.env.DATABASE_URL,
  migrate = true,
  localPath = process.env.LOCAL_DATABASE_PATH || '.data/postgres',
} = {}) {
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 7000 });
    pool.on('error', error => console.error('Idle PostgreSQL connection failed:', error.message));
    async function transaction(work) {
      const client = await pool.connect();
      let rollbackError;
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (failure) {
          rollbackError = failure;
        }
        throw error;
      } finally {
        client.release(rollbackError);
      }
    }
    try {
      if (migrate) await transaction(async client => {
        await client.query('SELECT pg_advisory_xact_lock(8626145)');
        await client.query(await databaseSchema());
      });
    } catch (error) {
      await pool.end();
      throw error;
    }
    return { query: pool.query.bind(pool), transaction, close: () => pool.end() };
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
  return local;
}
