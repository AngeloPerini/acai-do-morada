// Acesso ao Supabase. Quem autoriza cada operação é o banco (RLS); esconder um botão
// na tela não é proteção.
import { createClient } from '@supabase/supabase-js';
import { reorder, slugify } from './rules.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isConfigured = Boolean(url && key);

// github.io é compartilhado com os outros sites da conta: a sessão fica em
// sessionStorage, vale só para esta aba e termina quando ela é fechada.
export const supabase = isConfigured ? createClient(url, key, {
  auth: { storage: window.sessionStorage, storageKey: 'acai-do-morada:admin', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;

const friendly = message => Object.assign(new Error(message), { friendly: true });
function check({ data, error }) {
  if (error) throw error;
  return data;
}

export async function currentAdmin(userId) {
  const rows = check(await supabase.from('admin_users').select('*').eq('user_id', userId));
  return rows[0]?.status === 'ACTIVE' ? rows[0] : null;
}

export async function loadCatalog(isOwner) {
  const table = name => supabase.from(name).select('*').order('sort_order').order('created_at');
  const [products, sizes, addons, categories, recipes, store, admins] = (await Promise.all([
    table('products'), table('sizes'), table('addons'), table('categories'),
    supabase.from('product_addons').select('*'), supabase.from('store_settings').select('*'),
    isOwner ? supabase.from('admin_users').select('*').order('created_at') : { data: [] }
  ])).map(check);
  return { products, sizes, addons, categories, recipes, store: store[0] ?? null, admins };
}

// updated_at evita que um administrador sobrescreva em silêncio a mudança do outro.
export async function updateRow(table, row, values, idColumn = 'id') {
  const rows = check(await supabase.from(table).update(values).eq(idColumn, row[idColumn]).eq('updated_at', row.updated_at).select());
  if (!rows.length) throw friendly('Este item foi alterado por outra pessoa. Os dados foram atualizados; confira e tente de novo.');
  return rows[0];
}

export async function createRow(table, values, siblings) {
  const taken = siblings.map(item => item.slug);
  const sort_order = Math.max(0, ...siblings.map(item => item.sort_order)) + 10;
  const slug = slugify(table === 'sizes' ? values.volume_ml : values.name, taken);
  return check(await supabase.from(table).insert({ ...values, slug, sort_order }).select())[0];
}

export async function deleteRow(table, row) {
  const rows = check(await supabase.from(table).delete().eq('id', row.id).select());
  if (!rows.length) throw friendly('Este item já não existe ou sua conta não pode excluí-lo.');
  if (row.image_path) await removeImage(row.image_path);
}

export async function saveRecipe(productId, addonIds, previous) {
  const added = addonIds.filter(id => !previous.includes(id));
  const removed = previous.filter(id => !addonIds.includes(id));
  if (added.length) check(await supabase.from('product_addons').upsert(added.map(addon_id => ({ product_id: productId, addon_id })), { onConflict: 'product_id,addon_id', ignoreDuplicates: true }));
  if (removed.length) check(await supabase.from('product_addons').delete().eq('product_id', productId).in('addon_id', removed));
}

export async function moveRow(table, list, id, delta) {
  for (const { item, sort_order } of reorder(list, id, delta)) await updateRow(table, item, { sort_order });
}

// Reduz a foto no navegador. Redesenhar também descarta metadados, como a localização.
async function prepareImage(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { throw friendly('Este arquivo não é uma imagem que o navegador consiga abrir. Use JPG, PNG ou WebP.'); }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = type => new Promise(resolve => { canvas.toBlob(resolve, type, .85); });
  let blob = await encode('image/webp');
  if (blob?.type !== 'image/webp') blob = await encode('image/jpeg'); // o Safari não gera WebP
  if (!blob || blob.size > 2097152) throw friendly('A imagem ficou grande demais. Use outra foto.');
  return blob;
}

export async function uploadImage(folder, file) {
  const blob = await prepareImage(file);
  const path = `${folder}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  check(await supabase.storage.from('catalog').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }));
  return path;
}

// Falhar aqui só deixa um arquivo sem uso; o cadastro já está certo.
export async function removeImage(path) {
  const { error } = await supabase.storage.from('catalog').remove([path]);
  if (error) console.warn('A imagem antiga não foi removida.', error.message);
}

export const imageUrl = path => supabase.storage.from('catalog').getPublicUrl(path).data.publicUrl;
