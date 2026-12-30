// Catálogo visível da loja. Tudo que a interface e o carrinho consultam passa por aqui.
//
// A fonte é o Supabase (remote.js) ou, sem configuração, data.js. As duas chegam aqui
// no mesmo formato. Item com active: false, de categoria oculta ou ausente
// da resposta recebe o mesmo tratamento: não aparece e não entra em carrinhos novos.
import * as localSource from './data.js';

let current;

export function buildCatalog(source) {
  const isActive = item => item.active !== false;
  const categories = (source.categories ?? []).filter(isActive);
  const isVisible = item => isActive(item) && (!item.categoryId || categories.some(category => category.id === item.categoryId));
  const toppings = (source.toppings ?? []).filter(isVisible);
  const addons = (source.addons ?? []).filter(isVisible);
  const sizes = (source.sizes ?? []).filter(isActive);
  const products = (source.products ?? []).filter(isVisible).map(product => ({
    ...product,
    toppings: product.toppings ?? [],
    // Um copo pronto não pode ser vendido se um ingrediente da receita foi ocultado.
    available: sizes.length > 0 && (product.toppings ?? []).every(id => toppings.some(item => item.id === id)) && (product.addons ?? []).every(id => addons.some(item => item.id === id))
  }));
  // Nomes de tudo que a fonte informou, inclusive itens ocultos, só para avisos no carrinho.
  const names = Object.fromEntries(['products', 'sizes', 'toppings', 'addons'].map(kind =>
    [kind, new Map((source[kind] ?? []).map(item => [item.id, item.label && kind === 'sizes' ? item.label : item.name]))]));
  return { categories, sizes, products, toppings, addons, names, business: source.business ?? localSource.business };
}

export function setCatalog(source) { current = buildCatalog(source); }
export function getCatalog() { return current; }

export const findProduct = id => current.products.find(item => item.id === id);
export const findSize = id => current.sizes.find(item => item.id === id);
export const findTopping = id => current.toppings.find(item => item.id === id);
export const findAddon = id => current.addons.find(item => item.id === id);
export const knownName = (kind, id) => current.names[kind].get(id);

export const emptySource = { categories: [], sizes: [], products: [], toppings: [], addons: [] };

setCatalog(localSource);
