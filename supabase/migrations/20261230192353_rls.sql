-- Açaí do Morada: permissões (GRANT) e políticas de linha (RLS).
--
-- São duas camadas: o GRANT diz quais operações o papel pode tentar; a política
-- diz em quais linhas. anon = visitante; authenticated = qualquer conta logada,
-- que só ganha acesso de administrador se estiver ativa em admin_users.

alter table public.categories enable row level security;
alter table public.sizes enable row level security;
alter table public.products enable row level security;
alter table public.addons enable row level security;
alter table public.product_addons enable row level security;
alter table public.admin_users enable row level security;
alter table public.store_settings enable row level security;

-- Parte do zero, sem depender dos padrões do projeto Supabase.
revoke all on
  public.categories, public.sizes, public.products, public.addons,
  public.product_addons, public.admin_users, public.store_settings
from public, anon, authenticated, service_role;

grant select on
  public.categories, public.sizes, public.products, public.addons,
  public.product_addons, public.store_settings
to anon, authenticated;

grant insert, update, delete on
  public.categories, public.sizes, public.products, public.addons, public.product_addons
to authenticated;

grant update on public.store_settings to authenticated;

-- Inclusão e exclusão de administradores ficam fora da API pública.
grant select on public.admin_users to authenticated;
grant update (full_name, role, status) on public.admin_users to authenticated;

-- Usado só por Edge Functions, com a chave secreta.
grant select, insert, update, delete on
  public.categories, public.sizes, public.products, public.addons,
  public.product_addons, public.admin_users, public.store_settings
to service_role;

-- Leitura pública: só o que está ativo.
create policy "Público lê categorias ativas" on public.categories
  for select to anon, authenticated
  using (is_active);

create policy "Público lê tamanhos ativos" on public.sizes
  for select to anon, authenticated
  using (is_active);

create policy "Público lê produtos ativos" on public.products
  for select to anon, authenticated
  using (
    is_active
    and (
      category_id is null
      or exists (select 1 from public.categories c where c.id = category_id and c.is_active)
    )
  );

create policy "Público lê adicionais ativos" on public.addons
  for select to anon, authenticated
  using (
    is_active
    and (
      category_id is null
      or exists (select 1 from public.categories c where c.id = category_id and c.is_active)
    )
  );

-- A subconsulta também passa pelo RLS de products. A receita mantém a linha de um
-- adicional oculto (só o id) para a loja saber que o copo está indisponível.
create policy "Público lê receitas de produtos visíveis" on public.product_addons
  for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));

create policy "Público lê dados da loja" on public.store_settings
  for select to anon, authenticated
  using (true);

-- Administradores ativos (ADMIN e OWNER) gerenciam o catálogo, inclusive itens ocultos.
create policy "Admin gerencia categorias" on public.categories
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "Admin gerencia tamanhos" on public.sizes
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "Admin gerencia produtos" on public.products
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "Admin gerencia adicionais" on public.addons
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "Admin gerencia receitas" on public.product_addons
  for all to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

-- Os campos exclusivos do OWNER são protegidos pelo trigger store_settings_guard.
create policy "Admin atualiza dados da loja" on public.store_settings
  for update to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "Conta lê o próprio cadastro e OWNER lê todos" on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));

create policy "OWNER atualiza administradores" on public.admin_users
  for update to authenticated
  using ((select private.is_owner()))
  with check ((select private.is_owner()));
