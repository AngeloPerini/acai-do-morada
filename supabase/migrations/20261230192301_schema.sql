-- Açaí do Morada: tabelas, chaves, restrições e índices.
--
-- Convenções:
--   * price NULL = "Consulte"; price 0 = grátis.
--   * is_active controla só a visibilidade na loja. Ocultar nunca apaga o registro.
--   * slug identifica o item no carrinho do navegador e não muda depois de criado.

-- Funções internas ficam aqui. Não adicione este schema aos "Exposed schemas" da API.
create schema if not exists private;
revoke all on schema private from public;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    constraint categories_name_length check (char_length(btrim(name)) between 1 and 80),
  description text
    constraint categories_description_length check (char_length(description) <= 500),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sizes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint sizes_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    constraint sizes_name_length check (char_length(btrim(name)) between 1 and 80),
  description text
    constraint sizes_description_length check (char_length(description) <= 500),
  volume_ml integer not null
    constraint sizes_volume_positive check (volume_ml > 0),
  acai_grams integer
    constraint sizes_grams_positive check (acai_grams > 0),
  price numeric(10, 2)
    constraint sizes_price_not_negative check (price >= 0 and price <> 'NaN'),
  included_addons smallint
    constraint sizes_included_not_negative check (included_addons >= 0),
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sizes_active_requires_price
    check (not is_active or (price is not null and included_addons is not null))
);

comment on column public.sizes.acai_grams is 'Porção de açaí do copo, em gramas. Não é estoque. NULL = não informado.';
comment on column public.sizes.included_addons is 'Quantas porções de acompanhamento já estão no preço do copo.';

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint products_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    constraint products_name_length check (char_length(btrim(name)) between 1 and 120),
  description text
    constraint products_description_length check (char_length(description) <= 500),
  image_path text
    constraint products_image_path_format
    check (image_path ~ '^products/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  image_alt text
    constraint products_image_alt_length check (char_length(image_alt) <= 200),
  badge text
    constraint products_badge_length check (char_length(badge) <= 40),
  category_id uuid references public.categories (id) on delete restrict,
  is_active boolean not null default false,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.products is 'Copos prontos (receitas). O preço vem do tamanho escolhido.';

create table public.addons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint addons_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    constraint addons_name_length check (char_length(btrim(name)) between 1 and 80),
  description text
    constraint addons_description_length check (char_length(description) <= 500),
  image_path text
    constraint addons_image_path_format
    check (image_path ~ '^addons/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  image_alt text
    constraint addons_image_alt_length check (char_length(image_alt) <= 200),
  price numeric(10, 2)
    constraint addons_price_not_negative check (price >= 0 and price <> 'NaN'),
  portion_label text
    constraint addons_portion_label_length check (char_length(portion_label) <= 80),
  can_be_included boolean not null default true,
  category_id uuid references public.categories (id) on delete restrict,
  is_active boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.addons.can_be_included is 'true = pode ocupar uma vaga inclusa do copo; false = sempre cobrado.';

create table public.product_addons (
  product_id uuid not null references public.products (id) on delete cascade,
  addon_id uuid not null references public.addons (id) on delete restrict,
  quantity smallint not null default 1
    constraint product_addons_quantity_range check (quantity between 1 and 20),
  primary key (product_id, addon_id)
);

comment on table public.product_addons is 'Receita de cada copo pronto.';

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null
    constraint admin_users_name_length check (char_length(btrim(full_name)) between 1 and 120),
  email text not null,
  role text not null default 'ADMIN'
    constraint admin_users_role_valid check (role in ('OWNER', 'ADMIN')),
  status text not null default 'ACTIVE'
    constraint admin_users_status_valid check (status in ('ACTIVE', 'INACTIVE')),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.admin_users.email is 'Cópia do e-mail de auth.users, atualizada só quando este cadastro é gravado. Para localizar alguém, use user_id.';
comment on column public.admin_users.accepted_at is 'NULL = convite ainda não aceito.';

create table public.store_settings (
  id smallint primary key default 1
    constraint store_settings_single_row check (id = 1),
  name text not null
    constraint store_settings_name_length check (char_length(btrim(name)) between 1 and 120),
  whatsapp text
    constraint store_settings_whatsapp_format check (whatsapp ~ '^55[0-9]{10,11}$'),
  address text
    constraint store_settings_address_length check (char_length(address) <= 200),
  instagram text
    constraint store_settings_instagram_format check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  logo_path text
    constraint store_settings_logo_path_format
    check (logo_path ~ '^logo/[0-9a-f-]{36}\.(webp|jpg|png)$'),
  opening_hours text
    constraint store_settings_opening_hours_length check (char_length(opening_hours) <= 200),
  delivery_estimate text
    constraint store_settings_delivery_estimate_length check (char_length(delivery_estimate) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.store_settings.whatsapp is 'Só dígitos, com 55 e DDD.';
comment on column public.store_settings.instagram is 'Só o nome do perfil, sem @ e sem URL.';

create index products_category_id_idx on public.products (category_id);
create index addons_category_id_idx on public.addons (category_id);
create index product_addons_addon_id_idx on public.product_addons (addon_id);
create unique index admin_users_email_key on public.admin_users (lower(email));
