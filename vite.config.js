import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';

const root = resolve(process.cwd(), 'dist');
const output = resolve(root, 'site');
const rootFiles = ['favicon.ico', 'favicon.png', 'apple-touch-icon.png', 'manifest.webmanifest'];

// Gera sw.js com a lista de arquivos essenciais e uma versão que muda com o conteúdo.
function writeServiceWorker() {
  const list = (directory, filter) => readdirSync(resolve(output, directory)).filter(filter).map(file => `${directory}/${file}`);
  const precache = [
    'index.html', 'manifest.webmanifest', 'favicon.ico', 'images/logo-acai-do-morada-256.webp',
    // Só o que a página da loja carrega: os arquivos do painel não entram no cache.
    ...new Set(readFileSync(resolve(output, 'index.html'), 'utf8').match(/assets\/[\w.-]+\.(?:css|js)/g)),
    ...list('fonts', file => file.endsWith('.woff2')),
    ...list('icons', file => file.endsWith('.png'))
  ].sort();
  const template = readFileSync(resolve(process.cwd(), 'sw.js'), 'utf8');
  const hash = createHash('sha256').update(template);
  for (const file of precache) hash.update(file).update(readFileSync(resolve(output, file)));
  const version = hash.digest('hex').slice(0, 12);
  writeFileSync(resolve(output, 'sw.js'), template
    .replace('core:__VERSION__', `core:${version}`)
    .replace('= __PRECACHE__', () => `= ${JSON.stringify(precache)}`));
}

// O painel só fala com o próprio site e com o projeto Supabase configurado.
function adminPolicy(env) {
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
  let role = '';
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch { /* não é uma chave no formato JWT */ }
  if (key.startsWith('sb_secret_') || role === 'service_role') throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY contém uma chave secreta. Use a chave pública.');
  if (Boolean(env.VITE_SUPABASE_URL) !== Boolean(key)) throw new Error('Informe VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY juntas, ou nenhuma das duas.');
  const supabase = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : '';
  return `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; manifest-src 'self'; img-src 'self' data: ${supabase}; connect-src 'self' ${supabase}; base-uri 'none'; form-action 'none'`;
}

const env = loadEnv(process.env.NODE_ENV || 'production', process.cwd(), 'VITE_');
const policy = adminPolicy(env);

export default defineConfig({
  root,
  envDir: process.cwd(),
  base: process.env.VITE_BASE_PATH || './',
  publicDir: false,
  build: {
    outDir: output,
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { loja: resolve(root, 'index.html'), painel: resolve(root, 'admin/index.html') },
      output: {
        assetFileNames: asset => {
          const name = asset.names?.[0] || '';
          if (rootFiles.includes(name)) return '[name][extname]';
          if (name === 'painel.webmanifest') return 'admin/[name][extname]';
          if (/^icon-.*\.png$/.test(name)) return 'icons/[name][extname]';
          if (/\.(png|webp)$/.test(name)) return 'images/[name][extname]';
          if (name.endsWith('.woff2')) return 'fonts/[name][extname]';
          return 'assets/[name]-[hash][extname]';
        }
      }
    }
  },
  plugins: [{
    name: 'static-assets-and-service-worker',
    transformIndexHtml: (html, context) => (context.path.startsWith('/admin') ? { html, tags: [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }] } : env.VITE_SUPABASE_URL ? { html, tags: [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(env.VITE_SUPABASE_URL).origin, crossorigin: '' }, injectTo: 'head' }] } : html),
    closeBundle() {
      for (const directory of ['images', 'fonts', 'icons']) cpSync(resolve(root, directory), resolve(output, directory), { recursive: true });
      for (const file of [...rootFiles, '.nojekyll']) cpSync(resolve(root, file), resolve(output, file));
      writeServiceWorker();
    }
  }]
});
