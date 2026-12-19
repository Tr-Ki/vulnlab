import crypto from 'node:crypto';
import 'dotenv/config';
import { createApp } from './app.js';
import { createDatabase, seedDatabase } from './db/database.js';

async function main() {
  const mode = process.env.APP_MODE === 'baseline' ? 'baseline' : 'hardened';
  const port = Number(process.env.PORT || (mode === 'baseline' ? 3001 : 3000));
  const host = process.env.HOST || '127.0.0.1';
  const jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

  const db = await createDatabase();
  seedDatabase(db);

  const app = createApp({ db, mode, jwtSecret });

  app.listen(port, host, () => {
    console.log(`VulnLab running in ${mode.toUpperCase()} mode at http://${host}:${port}`);
    if (mode === 'baseline') {
      console.log('NOTICE: baseline mode is intentionally weak — run strictly on localhost for educational testing.');
    }
  });
}

main().catch((err) => {
  console.error('Failed to start VulnLab server:', err);
  process.exit(1);
});
