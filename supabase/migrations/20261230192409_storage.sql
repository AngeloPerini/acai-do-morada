-- Açaí do Morada: buckets de imagens e políticas de envio.
--
-- Buckets públicos servem os arquivos pela URL sem política de leitura. O SELECT
-- abaixo é necessário apenas para listar e excluir pelo painel. Não há política de
-- UPDATE: cada imagem nova recebe um nome único em vez de sobrescrever a anterior.
-- SVG fica de fora porque pode conter scripts.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('catalog', 'catalog', true, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
  ('branding', 'branding', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Admin lista imagens do catálogo" on storage.objects
  for select to authenticated
  using (bucket_id = 'catalog' and (select private.is_active_admin()));

create policy "Admin envia imagens do catálogo" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'catalog'
    and name ~ '^(products|addons)/[0-9a-f-]{36}\.(webp|jpg|png)$'
    and (select private.is_active_admin())
  );

create policy "Admin exclui imagens do catálogo" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalog' and (select private.is_active_admin()));

create policy "OWNER lista imagens da marca" on storage.objects
  for select to authenticated
  using (bucket_id = 'branding' and (select private.is_owner()));

create policy "OWNER envia imagens da marca" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'branding'
    and name ~ '^logo/[0-9a-f-]{36}\.(webp|jpg|png)$'
    and (select private.is_owner())
  );

create policy "OWNER exclui imagens da marca" on storage.objects
  for delete to authenticated
  using (bucket_id = 'branding' and (select private.is_owner()));
