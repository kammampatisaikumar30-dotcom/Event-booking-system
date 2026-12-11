import { createAuth } from '../server/auth.ts';
import { openDatabase } from '../server/database.ts';
import { seedEvents } from '../server/demo.ts';

const db = await openDatabase();
try {
  await seedEvents(db);
  await createAuth(process.env.JWT_SECRET || '').createUser(db, {
    name: 'Saikumar', email: 'admin@example.test', password: 'local admin fixture only',
  }, 'admin');
} finally {
  await db.close();
}
await import('../server/index.ts');
