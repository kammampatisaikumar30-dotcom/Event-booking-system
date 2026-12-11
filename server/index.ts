import { createApp } from './app.ts';
import { createAuth } from './auth.ts';
import { openDatabase } from './database.ts';

const auth = createAuth(process.env.JWT_SECRET || '');
const database = await openDatabase();
const port = Number(process.env.PORT || 3001);
const server = createApp(database, auth).listen(port, '127.0.0.1', () => {
  console.log('Booking API listening at http://127.0.0.1:' + port);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => database.close().catch(console.error)));
}
