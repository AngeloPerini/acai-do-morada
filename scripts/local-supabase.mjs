// Imitação local do Supabase, só para desenvolvimento e testes. Aplica as migrations
// reais em um PostgreSQL na memória (PGlite), então permissões, RLS e regras são as
// mesmas do projeto. Nada é gravado em disco e nada vai para a internet.
//
// As senhas são sorteadas a cada execução; nenhuma fica no código.
import { PGlite } from '@electric-sql/pglite';
import { randomBytes, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

// O que o Supabase já traz pronto e as migrations esperam encontrar.
const platform = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key, email varchar(255));
create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub', '')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
create schema storage; grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text not null, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, unique (bucket_id, name));
alter table storage.objects enable row level security; grant all on storage.objects to anon, authenticated, service_role;`;

const migrations = resolve(import.meta.dirname, '../supabase/migrations');
const identifier = name => {
  if (!/^[a-z_]+$/.test(name)) throw Object.assign(new Error('Nome inválido'), { code: '42601' });
  return `"${name}"`;
};

export async function createProject(prefix = 'local') {
  const db = new PGlite();
  await db.exec(platform);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(resolve(migrations, file), 'utf8'));

  const users = new Map();
  async function addUser(name, access) {
    const user = { id: randomUUID(), email: `${name}.${prefix}@exemplo.test`, password: randomBytes(12).toString('base64url') };
    await db.query('insert into auth.users (id, email) values ($1, $2)', [user.id, user.email]);
    if (access === 'ADMIN') await db.query('select private.register_admin($1, $2)', [user.email, `Admin ${name}`]);
    if (access === 'OWNER') await db.query('select private.bootstrap_owner($1, $2)', [user.email, `Owner ${name}`]);
    users.set(user.email, user);
    return user;
  }

  // Executa como o papel do visitante ou da conta logada, igual à API do Supabase.
  const as = (user, sql, values = []) => db.transaction(async transaction => {
    await transaction.query("select set_config('request.jwt.claims', $1, true)", [user ? JSON.stringify({ sub: user.id }) : '']);
    await transaction.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await transaction.query(sql, values)).rows;
  });

  async function rest(user, method, table, query, body, headers) {
    const values = [];
    const bind = value => `$${values.push(value)}`;
    if (table === 'rpc/get_store_catalog') return (await as(user, 'select public.get_store_catalog() as result'))[0].result;
    const target = `public.${identifier(table)}`;
    const filters = [];
    let order = '';
    for (const [name, value] of query) {
      if (['select', 'columns', 'on_conflict'].includes(name)) continue;
      if (name === 'order') { order = ` order by ${value.split(',').map(part => identifier(part.split('.')[0])).join(', ')}`; continue; }
      const text = `to_jsonb(${identifier(name)}) #>> '{}'`;
      if (value.startsWith('eq.')) filters.push(`${text} = ${bind(value.slice(3))}::text`);
      else if (value.startsWith('in.(')) filters.push(`${text} = any(string_to_array(${bind(value.slice(4, -1))}::text, ','))`);
      else throw Object.assign(new Error(`Filtro não suportado: ${value}`), { code: 'PGRST100' });
    }
    const where = filters.length ? ` where ${filters.join(' and ')}` : '';
    const json = sql => as(user, `with result as (${sql}) select row_to_json(result) as row from result`, values).then(rows => rows.map(item => item.row));
    if (method === 'GET') return json(`select * from ${target}${where}${order}`);
    if (!where && method !== 'POST') throw Object.assign(new Error('Filtro obrigatório'), { code: '21000' });
    const returning = /return=representation/.test(headers.prefer ?? '');
    const write = sql => (returning ? json(`${sql} returning *`) : as(user, sql, values).then(() => null));
    if (method === 'DELETE') return write(`delete from ${target}${where}`);
    const rows = [body].flat();
    const columns = Object.keys(rows[0]).map(identifier).join(', ');
    const source = `select ${columns} from json_populate_recordset(null::${target}, ${bind(JSON.stringify(rows))}::json)`;
    if (method === 'POST') return write(`insert into ${target} (${columns}) ${source}${/ignore-duplicates/.test(headers.prefer ?? '') ? ' on conflict do nothing' : ''}`);
    return write(`update ${target} set (${columns}) = (${source})${where}`);
  }
  return { db, users, addUser, as, rest, close: () => db.close() };
}

export function createSupabaseServer() {
  const projects = new Map();
  const sessions = new Map();
  const files = new Map();
  const outbox = [];
  // Os testes trocam para 'down' (responde erro) ou 'hang' (não responde).
  const network = { mode: 'ok' };

  function session(project, user) {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const expires_at = Math.floor(Date.now() / 1000) + 3600;
    const access_token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: expires_at, role: 'authenticated', jti: randomUUID() })}.${randomBytes(32).toString('base64url')}`;
    const refresh_token = randomUUID();
    sessions.set(access_token, { project, user });
    sessions.set(refresh_token, { project, user });
    return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at, user: profile(user) };
  }
  const profile = user => ({ id: user.id, email: user.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  const findUser = email => [...projects.values()].map(project => ({ project, user: project.users.get(email) })).find(item => item.user);
  const fail = (status, code, message) => ({ status, body: { code, error_code: code, msg: message, message } });

  async function auth(method, path, query, body, current) {
    if (path === 'token') {
      const refreshing = query.get('grant_type') === 'refresh_token';
      const match = refreshing ? sessions.get(body.refresh_token) : findUser(body.email);
      if (!match || (!refreshing && match.user.password !== body.password)) return fail(400, 'invalid_credentials', 'Invalid login credentials');
      return { status: 200, body: session(match.project, match.user) };
    }
    if (path === 'recover') {
      const match = findUser(body.email);
      if (match) {
        const link = session(match.project, match.user);
        outbox.push({ email: body.email, link: `${query.get('redirect_to')}#access_token=${link.access_token}&refresh_token=${link.refresh_token}&expires_in=3600&expires_at=${link.expires_at}&token_type=bearer&type=recovery` });
      }
      return { status: 200, body: {} };
    }
    if (path === 'signup') return fail(422, 'signup_disabled', 'Signups not allowed for this instance');
    if (!current) return fail(401, 'no_authorization', 'This endpoint requires a valid Bearer token');
    if (path === 'user') {
      if (method === 'PUT') {
        if (body.password === current.user.password) return fail(422, 'same_password', 'New password should be different');
        current.user.password = body.password;
      }
      return { status: 200, body: profile(current.user) };
    }
    if (path === 'logout') return { status: 204 };
    return fail(404, 'not_found', 'Not found');
  }

  async function storage(request, path, raw, current) {
    if (request.method === 'GET') {
      const file = files.get(path.replace(/^public\//, ''));
      return file ? { status: 200, raw: file.bytes, type: file.type } : fail(404, 'not_found', 'Not found');
    }
    const [bucket, ...rest] = path.split('/');
    if (request.method === 'DELETE') {
      const { prefixes } = JSON.parse(raw);
      const removed = await current.project.as(current.user, 'delete from storage.objects where bucket_id = $1 and name = any(string_to_array($2::text, \',\')) returning name', [bucket, prefixes.join(',')]);
      for (const { name } of removed) files.delete(`${bucket}/${name}`);
      return { status: 200, body: removed };
    }
    const name = rest.join('/');
    const form = await new Response(raw, { headers: { 'content-type': request.headers['content-type'] } }).formData();
    const file = [...form.values()].find(value => typeof value !== 'string');
    const [limits] = (await current.project.db.query('select file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = $1', [bucket])).rows;
    if (!limits || file.size > limits.size || !limits.types.includes(file.type)) return fail(400, 'invalid_mime_type', 'File not allowed');
    await current.project.as(current.user, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]);
    files.set(`${bucket}/${name}`, { bytes: Buffer.from(await file.arrayBuffer()), type: file.type });
    return { status: 200, body: { Id: randomUUID(), Key: `${bucket}/${name}` } };
  }

  async function handle(request, raw) {
    const url = new URL(request.url, 'http://localhost');
    const [, area, , ...parts] = url.pathname.split('/');
    const path = decodeURIComponent(parts.join('/'));
    const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    const current = sessions.get(token);
    const json = () => (raw.length ? JSON.parse(raw) : {});
    if (area === 'auth') return auth(request.method, path, url.searchParams, json(), current);
    if (area === 'storage') return storage(request, path.replace(/^object\//, ''), raw, current);
    if (area === 'rest') {
      const project = current?.project ?? projects.values().next().value;
      const body = await project.rest(current?.user, request.method, path, url.searchParams, json(), request.headers);
      return { status: body ? 200 : 204, body };
    }
    return fail(404, 'not_found', 'Not found');
  }

  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    if (network.mode === 'hang') return;
    let result;
    try {
      if (network.mode === 'down') throw Object.assign(new Error('Serviço indisponível'), { status: 503 });
      result = request.method === 'OPTIONS' ? { status: 204 } : await handle(request, Buffer.concat(chunks)); }
    catch (error) { result = { status: error.status ?? (error.code === '42501' ? 403 : error.code?.startsWith('23') ? 409 : 400), body: { code: error.code ?? 'XX000', message: error.message } }; }
    response.writeHead(result.status, {
      'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': request.headers['access-control-request-headers'] ?? '*',
      'Content-Type': result.type ?? 'application/json', 'Cache-Control': 'no-store'
    });
    response.end(result.raw ?? (result.body === undefined || result.body === null ? undefined : JSON.stringify(result.body)));
  });
  return { server, projects, outbox, network };
}
