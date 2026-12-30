// Banco local que os testes da loja consultam (playwright.config.js). Só leitura.
import { createProject, createSupabaseServer } from '../scripts/local-supabase.mjs';

const { server, projects } = createSupabaseServer();
projects.set('loja', await createProject());
server.listen(54399, '127.0.0.1');
