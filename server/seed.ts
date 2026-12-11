import { createAuth, ensureAdministrator } from './auth.ts';
import { openDatabase } from './database.ts';
import { seedEvents } from './demo.ts';

const auth = createAuth(process.env.JWT_SECRET || '');
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name = 'Saikumar' } = process.env;
if (Boolean(email) !== Boolean(password)) throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD to create an administrator.');
const db = await openDatabase();
try {
  if (email && password) {
    const created = await ensureAdministrator(db, auth, { name, email, password });
    console.log(created ? 'Administrator created.' : 'Administrator already exists.');
  }
  if (!process.argv.includes('--admin-only')) {
    await seedEvents(db);
    console.log('Sample events are available.');
  }
} finally {
  await db.close();
}
