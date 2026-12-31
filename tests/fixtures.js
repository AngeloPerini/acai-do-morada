import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { createProject, createSupabaseServer } from '../scripts/local-supabase.mjs';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const listen = server => new Promise(done => { server.listen(0, '127.0.0.1', () => done(server.address().port)); });

// Cada teste tem seu próprio banco, criado com as migrations do projeto, e sua cópia do
// site com o endereço desse banco no lugar do endereço usado no build.
export const test = base.extend({
  backend: [async ({}, use) => {
    const { server, projects, outbox, network } = createSupabaseServer();
    const project = await createProject();
    projects.set('teste', project);
    const admin = await project.addUser('um', 'ADMIN');
    const api = await listen(server);
    const site = createServer((request, response) => {
      const path = new URL(request.url, 'http://localhost').pathname.slice(1).replace(/(^|\/)$/, '$1index.html');
      let body;
      try { body = readFileSync(resolve('dist/site', path)); } catch { response.writeHead(404).end(); return; }
      if (/\.(html|js)$/.test(path)) body = body.toString().replaceAll('127.0.0.1:54399', `127.0.0.1:${api}`);
      response.writeHead(200, { 'Content-Type': types[extname(path)] }).end(body);
    });
    const url = `http://127.0.0.1:${await listen(site)}`;
    const query = async (sql, values) => (await project.db.query(sql, values)).rows;
    await use({ project, admin, outbox, query, url, api, network });
    for (const item of [server, site]) { item.closeAllConnections(); item.close(); }
    await project.close();
  }, { auto: true }],
  baseURL: async ({ backend }, use) => { await use(backend.url); },
  page: async ({ page }, use) => {
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    page.on('console', message => { if (/Content.Security|Refused/i.test(message.text())) problems.push(message.text()); });
    await use(page);
    expect(problems).toEqual([]);
  }
});

export async function login(page, account, path = '') {
  await page.goto(`/admin/${path}`);
  await page.getByLabel('E-mail').fill(account.email);
  await page.getByLabel('Senha', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#view h1')).toBeVisible();
}
export const item = (page, slug) => page.locator(`[data-item="${slug}"]`);

export { expect };
