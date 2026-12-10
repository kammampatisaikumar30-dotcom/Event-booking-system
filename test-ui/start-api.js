import { createAuth } from '../server/auth.js';
import { openDatabase } from '../server/database.js';
import { seedEvents } from '../server/demo.js';

const db = await openDatabase();
try {
  await seedEvents(db);
  await createAuth(process.env.JWT_SECRET).createUser(db, {
    name: 'Saikumar', email: 'admin@example.test', password: 'local admin fixture only',
  }, 'admin');
} finally {
  await db.close();
}
await import('../server/index.js');
