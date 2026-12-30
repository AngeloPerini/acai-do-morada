-- Açaí do Morada: catálogo público em uma única leitura.
--
-- Uma chamada só garante que preços, tamanhos e receitas sejam do mesmo instante.
-- SECURITY INVOKER: valem o GRANT e o RLS de quem chama. Os filtros de visibilidade
-- estão repetidos para que um administrador logado receba o mesmo que o visitante.
create function public.get_store_catalog()
returns json
language sql
stable
security invoker
set search_path = ''
as $$
  with visible_categories as (
    select id, slug, name, sort_order, created_at from public.categories where is_active
  ),
  visible_addons as (
    select a.*, c.slug as category_slug
    from public.addons a
    left join visible_categories c on c.id = a.category_id
    where a.is_active and (a.category_id is null or c.id is not null)
  ),
  visible_products as (
    select p.*, c.slug as category_slug
    from public.products p
    left join visible_categories c on c.id = p.category_id
    where p.is_active and (p.category_id is null or c.id is not null)
  )
  select json_build_object(
    'store', (
      select json_build_object('whatsapp', whatsapp, 'address', address, 'instagram', instagram,
        'opening_hours', opening_hours, 'delivery_estimate', delivery_estimate)
      from public.store_settings where id = 1
    ),
    'categories', coalesce((
      select json_agg(json_build_object('slug', slug, 'name', name) order by sort_order, created_at, slug)
      from visible_categories
    ), '[]'::json),
    'sizes', coalesce((
      select json_agg(json_build_object('slug', slug, 'name', name, 'description', description,
        'price', price, 'included_addons', included_addons, 'acai_grams', acai_grams)
        order by sort_order, created_at, slug)
      from public.sizes where is_active
    ), '[]'::json),
    'addons', coalesce((
      select json_agg(json_build_object('slug', slug, 'name', name, 'price', price,
        'portion_label', portion_label, 'can_be_included', can_be_included,
        'image_path', image_path, 'image_alt', image_alt, 'category', category_slug)
        order by sort_order, created_at, slug)
      from visible_addons
    ), '[]'::json),
    'products', coalesce((
      select json_agg(json_build_object('slug', p.slug, 'name', p.name, 'description', p.description,
        'badge', p.badge, 'image_path', p.image_path, 'image_alt', p.image_alt, 'category', p.category_slug,
        -- addon nulo = ingrediente oculto: a loja mostra o copo como indisponível.
        'recipe', coalesce((
          select json_agg(json_build_object('addon', a.slug, 'quantity', r.quantity) order by a.sort_order, a.slug)
          from public.product_addons r
          left join visible_addons a on a.id = r.addon_id
          where r.product_id = p.id
        ), '[]'::json))
        order by p.sort_order, p.created_at, p.slug)
      from visible_products p
    ), '[]'::json)
  );
$$;

revoke all on function public.get_store_catalog() from public, anon, authenticated, service_role;
grant execute on function public.get_store_catalog() to anon, authenticated;
