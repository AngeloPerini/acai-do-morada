import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  timeout: 30000,
  fullyParallel: true,
  use: { baseURL: 'http://127.0.0.1:4173', headless: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }, { name: 'webkit', use: { browserName: 'webkit' } }],
  // Loja e painel são compilados apontando para um Supabase local, com as migrations reais.
  webServer: [
    { command: 'node tests/supabase-server.mjs', url: 'http://127.0.0.1:54399/rest/v1/rpc/get_store_catalog', reuseExistingServer: false, timeout: 60000 },
    { command: 'npm run dev', env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54399', VITE_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-local' }, url: 'http://127.0.0.1:4173', reuseExistingServer: false, timeout: 120000 }
  ]
});
