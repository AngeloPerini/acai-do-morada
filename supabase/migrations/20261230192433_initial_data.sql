-- Açaí do Morada: carga inicial.
--
-- Só contém o que já está em data.js e os preços oficiais confirmados.
-- O que falta confirmar fica NULL ou oculto e é preenchido depois pelo painel.
-- Lista de pendências: docs/supabase.md.

insert into public.store_settings (id, name, whatsapp, address)
values (1, 'Açaí do Morada', '5579998523375', 'Rua B, 1523');

-- 700 ml: sem preço nem inclusos confirmados, por isso oculto.
-- acai_grams repete o que o site já mostra. Aguarda confirmação; editável no painel.
insert into public.sizes (slug, name, description, volume_ml, acai_grams, price, included_addons, is_active, sort_order)
values
  ('300', '300 ml', 'Dose ideal', 300, 300, 20.00, 3, true, 10),
  ('500', '500 ml', 'Mais pedido', 500, 500, 30.00, 4, true, 20),
  ('700', '700 ml', 'Tamanho família', 700, 700, null, null, false, 30);

insert into public.products (slug, name, description, image_alt, badge, is_active, sort_order)
values
  ('tradicional', 'Açaí Tradicional', 'Copo transparente com açaí puro e cremoso, batido na hora com textura realista e sabor intenso.', 'Copo transparente com Açaí Tradicional puro e cremoso', null, true, 10),
  ('banana-morango', 'Açaí com Banana e Morango', 'Açaí cremoso combinado com rodelas de banana doce e morangos frescos fatiados na hora.', 'Copo de açaí acompanhado de banana em rodelas e morangos frescos', null, true, 20),
  ('especial', 'Açaí Especial', 'Camadas generosas de açaí com leite em pó, leite condensado, morango e banana fresca.', 'Copos do Açaí do Morada com morango, banana, leite em pó e granola', 'Mais pedido', true, 30),
  ('crocante', 'Açaí Crocante', 'Açaí cremoso finalizado com Chocobol crocante, M&M''s coloridos e leite condensado.', 'Copo do Açaí do Morada com Chocobol, M&M''s, leite em pó e granola', null, true, 40);

-- Acompanhamentos vendidos hoje. R$ 2,50 por porção além das inclusas, editável no painel.
insert into public.addons (slug, name, image_alt, price, is_active, sort_order)
values
  ('banana', 'Banana em rodelas', 'Banana em rodelas em recipiente individual', 2.50, true, 10),
  ('morango', 'Morangos frescos', 'Morangos frescos em recipiente individual', 2.50, true, 20),
  ('chocobol', 'Chocobol', 'Chocobol em recipiente individual', 2.50, true, 30),
  ('mm', 'M&M''s', 'M&M''s em recipiente individual', 2.50, true, 40),
  ('leite-po', 'Leite em pó', 'Leite em pó em recipiente individual', 2.50, true, 50),
  ('leite-condensado', 'Leite condensado', 'Leite condensado em recipiente individual', 2.50, true, 60),
  ('granola', 'Granola', 'Granola crocante em recipiente individual', 2.50, true, 70),
  ('pacoca', 'Paçoca', 'Paçoca em recipiente individual', 2.50, true, 80),
  ('confetes', 'Confetes de chocolate', 'Confetes de chocolate em recipiente individual', 2.50, true, 90),
  ('calda', 'Calda de chocolate', 'Calda de chocolate em recipiente individual', 2.50, true, 100),
  ('avela', 'Creme de avelã', 'Creme de avelã em recipiente individual', 2.50, true, 110);

-- Complementos sempre cobrados à parte. Ocultos até a confirmação dos preços.
insert into public.addons (slug, name, can_be_included, is_active, sort_order)
values
  ('avela-extra', 'Creme de avelã extra', false, false, 210),
  ('leite-po-extra', 'Leite em pó extra', false, false, 220),
  ('morango-extra', 'Morango fresco extra', false, false, 230),
  ('kit', 'Kit colher + guardanapo', false, false, 240);

insert into public.product_addons (product_id, addon_id)
select p.id, a.id
from (values
  ('banana-morango', 'banana'),
  ('banana-morango', 'morango'),
  ('especial', 'leite-po'),
  ('especial', 'leite-condensado'),
  ('especial', 'morango'),
  ('especial', 'banana'),
  ('crocante', 'chocobol'),
  ('crocante', 'mm'),
  ('crocante', 'leite-condensado')
) as recipe (product_slug, addon_slug)
join public.products p on p.slug = recipe.product_slug
join public.addons a on a.slug = recipe.addon_slug;
