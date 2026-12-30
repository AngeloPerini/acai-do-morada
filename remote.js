// Leitura do catálogo no Supabase, só com a chave pública e sempre como visitante.
// Sem as variáveis VITE_SUPABASE_*, a loja continua usando data.js.
import * as localSource from './data.js';

const url = import.meta.env?.VITE_SUPABASE_URL;
const key = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY;
export const isRemote = Boolean(url && key);

export const savedKey = 'acai-do-morada:catalog:v1';
const savedLimit = 7 * 24 * 60 * 60 * 1000;

export async function fetchCatalog(timeout) {
  // Sem Authorization: um administrador logado no painel vê a loja igual ao cliente.
  const response = await fetch(`${url}/rest/v1/rpc/get_store_catalog`, { headers: { apikey: key }, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`Catálogo indisponível (${response.status})`);
  return response.json();
}

const formatPhone = digits => `(${digits.slice(2, 4)}) ${digits.slice(4, -4)}-${digits.slice(-4)}`;

// Converte a resposta do banco para o mesmo formato de data.js.
export function toSource(data, imageBase = `${url}/storage/v1/object/public/catalog/`) {
  if (!data || ['categories', 'sizes', 'addons', 'products'].some(name => !Array.isArray(data[name]))) throw new TypeError('Catálogo em formato inesperado');
  // Quem ainda não tem foto enviada pelo painel usa a que acompanha o site.
  const photo = (item, bundled) => {
    const local = bundled.find(entry => entry.id === item.slug);
    return { image: item.image_path ? imageBase + item.image_path : local?.image, alt: item.image_alt ?? local?.alt ?? item.name };
  };
  const addon = item => ({ id: item.slug, name: item.name, price: item.price, portion: item.portion_label, categoryId: item.category, ...photo(item, localSource.toppings) });
  const store = data.store ?? {};
  const whatsapp = /^55\d{10,11}$/.test(store.whatsapp ?? '') ? store.whatsapp : localSource.business.whatsapp;
  const complements = new Set(data.addons.filter(item => !item.can_be_included).map(item => item.slug));
  return {
    business: {
      ...localSource.business,
      whatsapp,
      whatsappDisplay: formatPhone(whatsapp),
      address: store.address || localSource.business.address,
      instagram: /^[A-Za-z0-9._]{1,30}$/.test(store.instagram ?? '') ? `https://www.instagram.com/${store.instagram}/` : '',
      hours: store.opening_hours ?? '',
      delivery: store.delivery_estimate ?? ''
    },
    categories: data.categories.map(item => ({ id: item.slug, name: item.name })),
    sizes: data.sizes.map(item => ({ id: item.slug, label: item.name, description: item.description, price: item.price, included: item.included_addons, grams: item.acai_grams })),
    toppings: data.addons.filter(item => item.can_be_included).map(addon),
    addons: data.addons.filter(item => !item.can_be_included).map(addon),
    products: data.products.map(item => {
      // Ingrediente oculto chega sem identificador e deixa o copo indisponível.
      const recipe = item.recipe.map((entry, index) => ({ id: entry.addon ?? `oculto-${index}`, quantity: entry.quantity }));
      const toppings = recipe.filter(entry => !complements.has(entry.id));
      return {
        id: item.slug, name: item.name, description: item.description, badge: item.badge, categoryId: item.category,
        ...photo(item, localSource.products),
        toppings: toppings.map(entry => entry.id),
        toppingQuantities: Object.fromEntries(toppings.map(entry => [entry.id, entry.quantity])),
        addons: recipe.filter(entry => complements.has(entry.id)).map(entry => entry.id)
      };
    })
  };
}

// Última cópia pública, para a loja abrir mesmo com o Supabase fora do ar.
export function readSaved(storage, now = Date.now()) {
  try {
    const saved = JSON.parse(storage.getItem(savedKey));
    if (!saved || !(now - saved.savedAt < savedLimit)) return null;
    return { savedAt: saved.savedAt, data: saved.data, source: toSource(saved.data) };
  } catch { return null; }
}

export function writeSaved(storage, data, savedAt = Date.now()) {
  try { storage.setItem(savedKey, JSON.stringify({ savedAt, data })); } catch { /* sem espaço ou bloqueado: só não haverá cópia */ }
}
