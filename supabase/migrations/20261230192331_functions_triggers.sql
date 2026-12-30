-- Açaí do Morada: funções de acesso, procedimentos de cadastro e triggers.
--
-- As funções consultam a tabela admin_users, não o token. Por isso, desativar
-- alguém corta o acesso ao banco na hora, mesmo com a sessão ainda aberta.

create function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
      and status = 'ACTIVE'
  );
$$;

create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
      and role = 'OWNER'
      and status = 'ACTIVE'
  );
$$;

-- updated_at automático e created_at imutável.
create function private.set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

create function private.prevent_slug_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.slug is distinct from old.slug then
    raise exception 'O identificador (slug) não pode ser alterado depois de criado.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Regras que valem para qualquer origem, inclusive Edge Functions e SQL Editor:
--   * o e-mail é copiado de auth.users a cada gravação;
--   * ninguém altera a própria função ou o próprio status (com a chave secreta não há
--     auth.uid(), então a Edge Function precisa comparar o autor com o alvo);
--   * havendo OWNER, sempre resta pelo menos um ativo.
create function private.guard_admin_users()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_email text;
begin
  -- Serializa as mudanças: duas transações simultâneas não removem os dois últimos OWNERs.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('acai-do-morada:admin_users'));

  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'A conta vinculada ao administrador não pode ser trocada.'
        using errcode = '42501';
    end if;
    if old.user_id = auth.uid()
       and (new.role is distinct from old.role or new.status is distinct from old.status) then
      raise exception 'Não é permitido alterar a própria função ou o próprio status.'
        using errcode = '42501';
    end if;
  elsif tg_op = 'DELETE' and old.user_id = auth.uid() then
    raise exception 'Não é permitido remover o próprio acesso.'
      using errcode = '42501';
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.role = 'OWNER' and old.status = 'ACTIVE' then
    if (tg_op = 'DELETE' or new.role <> 'OWNER' or new.status <> 'ACTIVE')
       and not exists (
         select 1
         from public.admin_users
         where role = 'OWNER'
           and status = 'ACTIVE'
           and user_id <> old.user_id
       ) then
      raise exception 'O último OWNER ativo não pode ser removido, rebaixado ou desativado.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  select email into account_email from auth.users where id = new.user_id;
  if account_email is null then
    raise exception 'A conta não existe no Supabase Auth ou não tem e-mail.'
      using errcode = '23503';
  end if;
  new.email := pg_catalog.lower(account_email);
  return new;
end;
$$;

-- O ADMIN só altera os campos operacionais. É uma lista de permitidos: qualquer
-- coluna nova nasce restrita ao OWNER.
create function private.guard_store_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  operational constant text[] := array['opening_hours', 'delivery_estimate', 'created_at', 'updated_at'];
begin
  -- Condições aninhadas: service_role não tem permissão para chamar private.is_owner().
  if current_user in ('anon', 'authenticated') then
    if (pg_catalog.to_jsonb(new) - operational) is distinct from (pg_catalog.to_jsonb(old) - operational)
       and not private.is_owner() then
      raise exception 'Somente o OWNER pode alterar nome, logo, WhatsApp, endereço e Instagram.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Procedimentos manuais, só para o SQL Editor. Ver docs/supabase.md.
create function private.register_admin(p_email text, p_full_name text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  account_id uuid;
begin
  select id into account_id
  from auth.users
  where pg_catalog.lower(email) = pg_catalog.lower(pg_catalog.btrim(p_email));

  if account_id is null then
    raise exception 'Conta não encontrada. Crie o usuário em Authentication > Users antes.';
  end if;
  if exists (select 1 from public.admin_users where user_id = account_id) then
    raise exception 'Esta conta já está cadastrada como administrador.';
  end if;

  insert into public.admin_users (user_id, full_name, email, role, status, accepted_at)
  values (account_id, p_full_name, p_email, 'ADMIN', 'ACTIVE', now());
end;
$$;

-- Define o primeiro OWNER. Falha se já existir algum, ativo ou não.
create function private.bootstrap_owner(p_email text, p_full_name text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  account_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('acai-do-morada:admin_users'));

  if exists (select 1 from public.admin_users where role = 'OWNER') then
    raise exception 'Já existe um OWNER. Novas promoções são feitas por ele, no painel.';
  end if;

  select id into account_id
  from auth.users
  where pg_catalog.lower(email) = pg_catalog.lower(pg_catalog.btrim(p_email));

  if account_id is null then
    raise exception 'Conta não encontrada. Crie o usuário em Authentication > Users antes.';
  end if;

  insert into public.admin_users (user_id, full_name, email, role, status, accepted_at)
  values (account_id, p_full_name, p_email, 'OWNER', 'ACTIVE', now())
  on conflict (user_id) do update
    set full_name = excluded.full_name,
        role = 'OWNER',
        status = 'ACTIVE',
        accepted_at = coalesce(public.admin_users.accepted_at, excluded.accepted_at);
end;
$$;

-- Chamada pelo painel depois que a pessoa convidada define a própria senha.
create function public.accept_admin_invite()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.admin_users
  set accepted_at = now()
  where user_id = (select auth.uid())
    and status = 'ACTIVE'
    and accepted_at is null;
$$;

create trigger categories_set_timestamps before update on public.categories
  for each row execute function private.set_timestamps();
create trigger sizes_set_timestamps before update on public.sizes
  for each row execute function private.set_timestamps();
create trigger products_set_timestamps before update on public.products
  for each row execute function private.set_timestamps();
create trigger addons_set_timestamps before update on public.addons
  for each row execute function private.set_timestamps();
create trigger admin_users_set_timestamps before update on public.admin_users
  for each row execute function private.set_timestamps();
create trigger store_settings_set_timestamps before update on public.store_settings
  for each row execute function private.set_timestamps();

create trigger categories_prevent_slug_change before update on public.categories
  for each row execute function private.prevent_slug_change();
create trigger sizes_prevent_slug_change before update on public.sizes
  for each row execute function private.prevent_slug_change();
create trigger products_prevent_slug_change before update on public.products
  for each row execute function private.prevent_slug_change();
create trigger addons_prevent_slug_change before update on public.addons
  for each row execute function private.prevent_slug_change();

create trigger admin_users_guard before insert or update or delete on public.admin_users
  for each row execute function private.guard_admin_users();
create trigger store_settings_guard before update on public.store_settings
  for each row execute function private.guard_store_settings();

-- Por padrão o PostgreSQL deixa qualquer papel executar funções novas.
revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.accept_admin_invite() from public, anon, authenticated, service_role;

-- As políticas RLS rodam com o papel de quem consulta e precisam destas duas.
grant usage on schema private to authenticated;
grant execute on function private.is_active_admin() to authenticated;
grant execute on function private.is_owner() to authenticated;
grant execute on function public.accept_admin_invite() to authenticated;
