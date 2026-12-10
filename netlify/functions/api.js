import serverless from 'serverless-http';
import { getConnectionString } from '@netlify/database';
import { createApp } from '../../server/app.js';
import { createAuth } from '../../server/auth.js';
import { openDatabase } from '../../server/database.js';
import { seedEvents } from '../../server/demo.js';

let appHandler;

async function initialize() {
  const auth = createAuth(process.env.JWT_SECRET);
  const managed = !process.env.DATABASE_URL;
  const db = await openDatabase({
    url: process.env.DATABASE_URL || getConnectionString(), migrate: !managed,
  });
  try {
    if (process.env.SEED_DEMO_EVENTS === 'true') await seedEvents(db);
    return serverless(createApp(db, auth), {
      request(request, event) {
        const ip = event.headers?.['x-nf-client-connection-ip'];
        if (!ip) return;
        Object.defineProperty(request.socket, 'remoteAddress', { value: ip });
      },
    });
  } catch (error) {
    await db.close();
    throw error;
  }
}

export async function handler(event, context) {
  try {
    appHandler ??= initialize().catch(error => {
      appHandler = undefined;
      throw error;
    });
    const app = await appHandler;
    const path = event.path || '';
    const prefix = '/.netlify/functions/api';
    return await app(path.startsWith(prefix) ? { ...event, path: '/api' + path.slice(prefix.length) } : event, context);
  } catch (error) {
    console.error('Booking API initialization failed:', error.message);
    return {
      statusCode: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ error: 'The booking service is temporarily unavailable.' }),
    };
  }
}
