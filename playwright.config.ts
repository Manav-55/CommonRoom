import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './e2e', use: { baseURL: process.env.BASE_URL || 'http://localhost:3000', browserName: 'chromium', channel: 'chromium', headless: true, viewport: { width: 1440, height: 1000 } }, timeout: 90000 });
