import { createAuth } from './auth.js';
import { openDatabase } from './database.js';
import { seedEvents } from './demo.js';

const auth = createAuth(process.env.JWT_SECRET);
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name = 'Saikumar' } = process.env;
if (Boolean(email) !== Boolean(password)) throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD to create an administrator.');
const db = await openDatabase();
try {
  if (email) {
    try {
      await auth.createUser(db, { name, email, password }, 'admin');
      console.log('Administrator created.');
    } catch (error) {
      if (error.status !== 409) throw error;
      const user = await auth.login(db, { email, password });
      if (user.role !== 'admin') throw new Error('The configured email belongs to a member. Choose a different administrator email.');
      console.log('Administrator already exists.');
    }
  }
  if (!process.argv.includes('--admin-only')) {
    await seedEvents(db);
    console.log('Sample events are available.');
  }
} finally {
  await db.close();
}
