// npm run panel:local — abre o painel no computador com um banco temporário.
import { spawnSync } from 'node:child_process';
import { createProject, createSupabaseServer } from './local-supabase.mjs';

const port = 54321;
const build = spawnSync('npm run build', { shell: true, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${port}`, VITE_SUPABASE_PUBLISHABLE_KEY: 'chave-publica-local' } });
if (build.status !== 0) process.exit(1);

const { server, projects } = createSupabaseServer();
const project = await createProject();
projects.set('local', project);
const accounts = [await project.addUser('um', 'ADMIN'), await project.addUser('dois', 'ADMIN')];
server.listen(port, '127.0.0.1');
await import('./server.mjs');
console.log('\nPainel: http://127.0.0.1:4173/admin/');
console.log('Contas temporárias, válidas só até fechar este terminal:');
for (const { email, password } of accounts) console.log(`  ${email}  senha: ${password}`);
console.log('\nOs dados somem ao encerrar (Ctrl+C). Rode "npm run build" depois para refazer o build normal.');
