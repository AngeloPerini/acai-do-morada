import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';

const root = resolve(process.cwd(), 'dist', 'site');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const prefix = (process.env.BASE_PATH || '').replace(/\/$/, '');

const server = createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('URL inválida'); return; }
  if (prefix && !pathname.startsWith(`${prefix}/`)) { response.writeHead(404).end('Não encontrado'); return; }
  const relative = (prefix ? pathname.slice(prefix.length) : pathname).replace(/^\/+/, '');
  let file = resolve(root, relative || 'index.html');
  if (!file.startsWith(`${root}\\`) && !file.startsWith(`${root}/`) && file !== root) { response.writeHead(403).end('Acesso negado'); return; }
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!pathname.endsWith('/')) { response.writeHead(301, { Location: `${pathname}/` }).end(); return; }
    file = resolve(file, 'index.html');
  }
  if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end('Não encontrado'); return; }
  response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(response);
});
server.listen(port, host, () => console.log(`Açaí do Morada: http://${host}:${port}${prefix}/`));
