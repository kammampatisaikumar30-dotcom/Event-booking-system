import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const localPath = '.data/e2e-' + randomBytes(8).toString('hex');
const common = { JWT_SECRET: randomBytes(32).toString('hex'), DATABASE_URL: '', LOCAL_DATABASE_PATH: localPath };
export default defineConfig({
  testDir: './test-ui',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4179',
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chromium',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 1050 },
  },
  webServer: [
    {
      command: 'node test-ui/start-api.js',
      url: 'http://127.0.0.1:4191/api/health',
      env: { ...common, PORT: '4191' },
      timeout: 30000,
    },
    {
      command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4179 --strictPort --bypass-lock',
      url: 'http://127.0.0.1:4179',
      env: { PORT: '4191' },
    },
  ],
});
