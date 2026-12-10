import { isIP } from 'node:net';
import serverless from 'serverless-http';
import { withLambda } from '@netlify/aws-lambda-compat';
import { getConnectionString } from '@netlify/database';
import { createApp } from '../../server/app.js';
import { createAuth, ensureAdministrator } from '../../server/auth.js';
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
    const { BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password } = process.env;
    if (Boolean(email) !== Boolean(password)) {
      throw new Error('Set both administrator bootstrap variables together.');
    }
    if (email && password) {
      await ensureAdministrator(db, auth, { name: 'Saikumar', email, password });
    }
    if (process.env.SEED_DEMO_EVENTS === 'true') await seedEvents(db);
    return serverless(createApp(db, auth));
  } catch (error) {
    await db.close();
    throw error;
  }
}

export default function handler(request, context) {
  return withLambda(async (event, lambdaContext) => {
    try {
      appHandler ??= initialize().catch(error => {
        appHandler = undefined;
        throw error;
      });
      const app = await appHandler;
      // Express should use the client address supplied by Netlify, independent of proxy headers.
      event.requestContext = { identity: { sourceIp: isIP(context.ip || '') ? context.ip : '127.0.0.1' } };
      delete event.headers['x-forwarded-for'];
      delete event.multiValueHeaders['x-forwarded-for'];
      const prefix = '/.netlify/functions/api';
      if (event.path.startsWith(prefix)) event.path = '/api' + event.path.slice(prefix.length);
      return await app(event, lambdaContext);
    } catch (error) {
      console.error('Booking API initialization failed: ' + error.message);
      return {
        statusCode: 503,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        body: JSON.stringify({ error: 'The booking service is temporarily unavailable.' }),
      };
    }
  })(request, context);
}
