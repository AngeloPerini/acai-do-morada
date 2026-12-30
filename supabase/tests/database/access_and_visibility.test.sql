-- Testes pgTAP de permissões e visibilidade.
-- Rode só em banco local ou no projeto de TESTES. Tudo é desfeito no ROLLBACK final.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- Contas e itens temporários ------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'Admin.A@example.com'),
  ('00000000-0000-4000-8000-000000000002', 'admin-b@example.com'),
  ('00000000-0000-4000-8000-000000000003', 'sem-funcao@example.com'),
  ('00000000-0000-4000-8000-000000000004', 'inativo@example.com');

select private.register_admin('admin.a@example.com', 'Teste A');
select private.register_admin('admin-b@example.com', 'Teste B');
select private.register_admin('inativo@example.com', 'Teste Inativo');
update admin_users set status = 'INACTIVE' where user_id = '00000000-0000-4000-8000-000000000004';

insert into categories (id, slug, name) values
  ('00000000-0000-4000-8000-0000000000c1', 'teste-categoria', 'Teste');
insert into sizes (slug, name, volume_ml, price, included_addons, is_active) values
  ('teste-p', 'P', 100, 1, 1, true), ('teste-g', 'G', 200, 2, 2, true);
insert into addons (id, slug, name, is_active, category_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'teste-adicional', 'Teste', true, null),
  ('00000000-0000-4000-8000-0000000000a2', 'teste-adicional-cat', 'Teste', true, '00000000-0000-4000-8000-0000000000c1');
insert into products (id, slug, name, is_active, category_id) values
  ('00000000-0000-4000-8000-0000000000b1', 'teste-produto', 'Teste', true, null),
  ('00000000-0000-4000-8000-0000000000b2', 'teste-produto-cat', 'Teste', true, '00000000-0000-4000-8000-0000000000c1');
insert into product_addons (product_id, addon_id) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1');

create function pg_temp.login(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.login(text) to public;

-- Catálogo público -----------------------------------------------------------------
create function pg_temp.slugs(p_kind text) returns text[] language sql as $$
  select coalesce(array_agg(item->>'slug'), '{}') from json_array_elements(public.get_store_catalog()->p_kind) item;
$$;
grant execute on function pg_temp.slugs(text) to public;
select is((select prosecdef from pg_proc where oid = 'public.get_store_catalog()'::regprocedure), false, 'catálogo respeita o RLS de quem chama');
savepoint catalogo;
update sizes set is_active = false where slug = 'teste-g';
update addons set is_active = false where slug = 'teste-adicional';
update categories set is_active = false where slug = 'teste-categoria';
set local role anon;
select ok('teste-p' = any(pg_temp.slugs('sizes')) and not 'teste-g' = any(pg_temp.slugs('sizes')), 'catálogo não traz tamanho oculto');
select ok(not 'teste-adicional' = any(pg_temp.slugs('addons')) and not 'teste-adicional-cat' = any(pg_temp.slugs('addons')), 'catálogo não traz adicional oculto, nem pela categoria');
select ok('teste-produto' = any(pg_temp.slugs('products')) and not 'teste-produto-cat' = any(pg_temp.slugs('products')), 'catálogo não traz produto de categoria oculta');
select is((select item->'recipe'->0->>'addon' from json_array_elements(get_store_catalog()->'products') item where item->>'slug' = 'teste-produto'), null, 'ingrediente oculto chega sem identificação');
select ok(get_store_catalog()::text !~ 'example.com|admin|accepted_at', 'catálogo não traz dados de administradores');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select ok(not 'teste-g' = any(pg_temp.slugs('sizes')) and not 'teste-adicional' = any(pg_temp.slugs('addons')), 'ADMIN recebe na loja o mesmo que o visitante');
reset role;
select set_config('request.jwt.claims', '', true);
rollback to savepoint catalogo;

-- Estrutura -----------------------------------------------------------------------
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'todas as tabelas públicas têm RLS');
select is((select email from admin_users where user_id = '00000000-0000-4000-8000-000000000001'),
  'admin.a@example.com', 'e-mail vem de auth.users, em minúsculas');
select is((select role from admin_users where user_id = '00000000-0000-4000-8000-000000000001'), 'ADMIN', 'cadastro inicial cria ADMIN');
select throws_ok($$ select private.register_admin('ninguem@example.com', 'X') $$, 'P0001', null, 'conta inexistente é recusada');
select throws_ok($$ insert into sizes (slug, name, volume_ml, is_active) values ('teste-x', 'X', 1, true) $$, '23514', null, 'tamanho ativo exige preço e inclusos');
select throws_ok($$ update sizes set slug = 'outro' where slug = 'teste-p' $$, '23514', null, 'slug é imutável');
select throws_ok($$ insert into addons (slug, name, price) values ('teste-neg', 'X', -1) $$, '23514', null, 'preço negativo é recusado');
select throws_ok($$ update store_settings set instagram = 'javascript:alert(1)' $$, '23514', null, 'Instagram não aceita URL');
select throws_ok($$ insert into addons (slug, name, price) values ('teste-nan', 'X', 'NaN') $$, '23514', null, 'preço de adicional NaN é recusado');
select throws_ok($$ update sizes set price = 'NaN' where slug = 'teste-p' $$, '23514', null, 'preço de tamanho NaN é recusado');
select throws_ok($$ insert into store_settings (id, name) values (2, 'X') $$, '23514', null, 'configuração tem linha única');
-- O código deste erro muda entre versões do PostgreSQL (23503 ou 23001).
select throws_ok($$ delete from categories where slug = 'teste-categoria' $$, null, null, 'categoria em uso não é excluída');
select throws_ok($$ delete from addons where slug = 'teste-adicional' $$, null, null, 'adicional em receita não é excluído');

-- Visitante -----------------------------------------------------------------------
set local role anon;
select is((select count(*)::int from sizes where slug like 'teste-%'), 2, 'visitante lê tamanhos ativos');
select is((select count(*)::int from products where slug like 'teste-%'), 2, 'visitante lê produtos ativos');
select is((select count(*)::int from store_settings), 1, 'visitante lê dados da loja');
select throws_ok('select * from admin_users', '42501', null, 'visitante não lê administradores');
select throws_ok($$ insert into categories (slug, name) values ('x', 'x') $$, '42501', null, 'visitante não insere');
select throws_ok('update sizes set price = 0', '42501', null, 'visitante não altera preço');
select throws_ok('delete from products', '42501', null, 'visitante não exclui');
select throws_ok('select private.is_owner()', '42501', null, 'visitante não chama funções internas');
select throws_ok('select accept_admin_invite()', '42501', null, 'visitante não aceita convite');
reset role;

-- Conta logada sem função e ADMIN desativado ----------------------------------------
update sizes set is_active = false where slug = 'teste-g';
select pg_temp.login('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select is((select count(*)::int from sizes where slug like 'teste-%'), 1, 'conta sem função não vê item oculto');
select is((select count(*)::int from admin_users), 0, 'conta sem função não vê administradores');
select throws_ok($$ insert into categories (slug, name) values ('x', 'x') $$, '42501', null, 'conta sem função não insere');
update sizes set price = 99 where slug = 'teste-p';
select throws_ok($$ insert into admin_users (user_id, full_name, email) values ('00000000-0000-4000-8000-000000000003', 'X', 'x') $$, '42501', null, 'conta sem função não se cadastra');
select throws_ok($$ select private.bootstrap_owner('sem-funcao@example.com', 'X') $$, '42501', null, 'API não define OWNER');
select throws_ok($$ select private.register_admin('sem-funcao@example.com', 'X') $$, '42501', null, 'API não cadastra ADMIN');
reset role;
select is((select price from sizes where slug = 'teste-p'), 1.00, 'conta sem função não altera preço');

select pg_temp.login('00000000-0000-4000-8000-000000000004');
set local role authenticated;
select is((select count(*)::int from sizes where slug like 'teste-%'), 1, 'ADMIN desativado não vê item oculto');
select is((select status from admin_users), 'INACTIVE', 'ADMIN desativado vê só o próprio status');
select throws_ok($$ insert into categories (slug, name) values ('x', 'x') $$, '42501', null, 'ADMIN desativado não insere');
update store_settings set opening_hours = 'invadido';
reset role;
select isnt((select opening_hours from store_settings), 'invadido', 'ADMIN desativado não altera a loja');

-- ADMIN: catálogo e visibilidade ------------------------------------------------------
select pg_temp.login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from sizes where slug like 'teste-%'), 2, 'ADMIN vê itens ocultos');
select lives_ok($$ insert into categories (slug, name) values ('teste-nova', 'Nova') $$, 'ADMIN cria');
select lives_ok($$ update sizes set price = 5 where slug = 'teste-p' $$, 'ADMIN altera preço');
select lives_ok($$ update addons set is_active = false where slug = 'teste-adicional' $$, 'ADMIN oculta adicional');
select lives_ok($$ update categories set is_active = false where slug = 'teste-categoria' $$, 'ADMIN oculta categoria');
reset role;

set local role anon;
select is((select array_agg(slug order by slug) from sizes where slug like 'teste-%'), array['teste-p'], 'tamanho oculto some e o outro permanece');
select is((select count(*)::int from addons where slug like 'teste-%'), 0, 'adicional oculto ou de categoria oculta some');
select is((select array_agg(slug) from products where slug like 'teste-%'), array['teste-produto'], 'produto de categoria oculta some');
select is((select count(*)::int from product_addons where addon_id = '00000000-0000-4000-8000-0000000000a1'), 1, 'receita sinaliza ingrediente oculto só em produto visível');
reset role;
select is((select count(*)::int from sizes where slug like 'teste-%'), 2, 'ocultar preserva o registro');

select pg_temp.login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select lives_ok($$ update sizes set is_active = true where slug = 'teste-g' $$, 'ADMIN reativa tamanho');
select lives_ok($$ update categories set is_active = true where slug = 'teste-categoria' $$, 'ADMIN reativa categoria');
select lives_ok($$ update products set is_active = false where slug = 'teste-produto' $$, 'ADMIN oculta produto');
reset role;
set local role anon;
select is((select count(*)::int from sizes where slug like 'teste-%'), 2, 'tamanho reativado volta à loja');
select is((select array_agg(slug) from products where slug like 'teste-%'), array['teste-produto-cat'], 'categoria reativada volta; produto oculto some');
select is((select array_agg(slug) from addons where slug like 'teste-%'), array['teste-adicional-cat'], 'reativar categoria não reativa item oculto individualmente');
reset role;

-- ADMIN: limites ----------------------------------------------------------------------
select pg_temp.login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from admin_users), 1, 'ADMIN vê só o próprio cadastro');
update admin_users set role = 'OWNER';
select is((select role from admin_users), 'ADMIN', 'ADMIN não se promove');
select throws_ok($$ update admin_users set accepted_at = null $$, '42501', null, 'colunas internas não são editáveis');
select throws_ok('delete from admin_users', '42501', null, 'ADMIN não exclui administradores');
select throws_ok($$ insert into admin_users (user_id, full_name, email) values ('00000000-0000-4000-8000-000000000003', 'X', 'x') $$, '42501', null, 'ADMIN não cadastra administradores');
select lives_ok($$ update store_settings set opening_hours = 'teste', delivery_estimate = 'teste' $$, 'ADMIN altera horário e prazo');
select throws_ok($$ update store_settings set whatsapp = '5511999999999' $$, '42501', null, 'ADMIN não altera WhatsApp');
select throws_ok($$ update store_settings set name = 'X' $$, '42501', null, 'ADMIN não altera nome');
select throws_ok($$ update store_settings set address = 'X' $$, '42501', null, 'ADMIN não altera endereço');
select throws_ok($$ update store_settings set instagram = 'x' $$, '42501', null, 'ADMIN não altera Instagram');
select throws_ok($$ update store_settings set logo_path = 'logo/00000000-0000-4000-8000-000000000001.png' $$, '42501', null, 'ADMIN não altera logo');
select throws_ok('delete from store_settings', '42501', null, 'ADMIN não exclui a configuração');

-- Storage
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('catalog', 'products/00000000-0000-4000-8000-000000000001.webp') $$, 'ADMIN envia imagem do catálogo');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('catalog', 'products/00000000-0000-4000-8000-000000000001.svg') $$, '42501', null, 'SVG é recusado');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('branding', 'logo/00000000-0000-4000-8000-000000000001.png') $$, '42501', null, 'ADMIN não envia logo');
reset role;
set local role anon;
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('catalog', 'products/00000000-0000-4000-8000-000000000002.webp') $$, '42501', null, 'visitante não envia imagem');
reset role;

-- OWNER -------------------------------------------------------------------------------
select is((select count(*)::int from admin_users where role = 'OWNER'), 0, 'nenhum OWNER existe até ser definido');
select set_config('request.jwt.claims', '', true);
select lives_ok($$ select private.bootstrap_owner('admin.a@example.com', 'Teste A') $$, 'primeiro OWNER é definido pelo SQL Editor');
select throws_ok($$ select private.bootstrap_owner('admin-b@example.com', 'Teste B') $$, 'P0001', null, 'segundo OWNER por esse comando é recusado');
select throws_ok($$ delete from auth.users where id = '00000000-0000-4000-8000-000000000001' $$, '42501', null, 'excluir a conta do último OWNER é recusado');
select throws_ok($$ update admin_users set status = 'INACTIVE' where role = 'OWNER' $$, '42501', null, 'último OWNER não é desativado');

select pg_temp.login('00000000-0000-4000-8000-000000000001');
set local role authenticated;
select is((select count(*)::int from admin_users where email like '%@example.com'), 3, 'OWNER vê os administradores');
select lives_ok($$ update store_settings set whatsapp = '5511999999999' $$, 'OWNER altera WhatsApp');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('branding', 'logo/00000000-0000-4000-8000-000000000001.png') $$, 'OWNER envia logo');
select throws_ok($$ update admin_users set role = 'ADMIN' where user_id = '00000000-0000-4000-8000-000000000001' $$, '42501', null, 'OWNER não altera a própria função');
select lives_ok($$ update admin_users set role = 'OWNER' where user_id = '00000000-0000-4000-8000-000000000002' $$, 'OWNER promove outro');
select lives_ok($$ update admin_users set role = 'ADMIN' where user_id = '00000000-0000-4000-8000-000000000002' $$, 'OWNER rebaixa outro');
select lives_ok($$ update admin_users set status = 'INACTIVE' where user_id = '00000000-0000-4000-8000-000000000002' $$, 'OWNER desativa ADMIN');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000002');
set local role authenticated;
select throws_ok($$ insert into categories (slug, name) values ('x', 'x') $$, '42501', null, 'acesso cai na hora, com a sessão ainda aberta');
reset role;
select set_config('request.jwt.claims', '', true);
select lives_ok($$ delete from auth.users where id = '00000000-0000-4000-8000-000000000002' $$, 'excluir a conta remove o acesso');
select is((select count(*)::int from admin_users where user_id = '00000000-0000-4000-8000-000000000002'), 0, 'cadastro removido junto com a conta');

-- Edge Functions (chave secreta) e convite
set local role service_role;
select lives_ok($$ update store_settings set opening_hours = 'x', name = 'X' $$, 'service_role atualiza a loja');
select lives_ok($$ insert into admin_users (user_id, full_name, email) values ('00000000-0000-4000-8000-000000000003', 'Convidado', 'x') $$, 'service_role cadastra convidado');
select throws_ok($$ select private.bootstrap_owner('sem-funcao@example.com', 'X') $$, '42501', null, 'service_role não define OWNER');
reset role;
select pg_temp.login('00000000-0000-4000-8000-000000000003');
set local role authenticated;
select lives_ok('select accept_admin_invite()', 'convidado aceita o convite');
select isnt((select accepted_at from admin_users), null, 'aceite fica registrado');
reset role;

select * from finish();
rollback;
