import { orderSettings } from './data.js';
import { findAddon, findProduct, findSize, findTopping, getCatalog, knownName } from './catalog.js';

export const getProduct = findProduct;

export function formatBRL(value) {
  if (value === null || value === undefined) return null;
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export function whatsappUrl(message) {
  return `https://wa.me/${getCatalog().business.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function productMessage(product) {
  const price = formatBRL(startingPrice(product));
  return `Olá, quero finalizar o pedido do ${product.name}${price ? ` (a partir de ${price})` : ''}.`;
}

function defaultSizeId() { return getCatalog().sizes[0]?.id ?? null; }

export function createOrder() {
  return { sizeId: defaultSizeId(), quantity: 1, toppings: orderSettings.defaultToppings.filter(findTopping), toppingQuantities: {}, addons: [] };
}

export function createProductOrder(product) {
  return { sizeId: defaultSizeId(), quantity: 1, toppings: [...product.toppings], toppingQuantities: { ...product.toppingQuantities }, addons: [...(product.addons ?? [])], productId: product.id };
}

export function toppingQuantity(order, id) {
  return order.toppings.includes(id) ? (order.toppingQuantities?.[id] ?? 1) : 0;
}

export function toppingPrice(topping) {
  return topping.price === undefined ? orderSettings.extraToppingPrice : topping.price;
}

// Cada porção ocupa uma vaga inclusa do tamanho. As vagas cobrem as porções mais caras,
// então o total não depende da ordem em que o cliente escolhe.
function extraToppingsTotal(order, size) {
  const portions = order.toppings.flatMap(id => {
    const topping = findTopping(id);
    return topping ? Array(toppingQuantity(order, id)).fill(toppingPrice(topping)) : [];
  });
  if (portions.length <= size.included) return 0;
  if (portions.some(price => price == null)) return null;
  return portions.sort((a, b) => b - a).slice(size.included).reduce((sum, price) => sum + price, 0);
}

export function calculateTotal(order) {
  const size = findSize(order.sizeId);
  if (!size) return null;
  const selectedAddons = order.addons.map(findAddon).filter(Boolean);
  const values = [size.price, extraToppingsTotal(order, size), ...selectedAddons.map(item => item.price)];
  if (values.some(value => value === null || value === undefined)) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) * 100) * order.quantity / 100;
}

// Menor preço real do copo pronto entre os tamanhos à venda.
export function startingPrice(product) {
  const prices = getCatalog().sizes.map(size => calculateTotal({ ...createProductOrder(product), sizeId: size.id })).filter(price => price !== null);
  return prices.length ? Math.min(...prices) : null;
}

// O que ficou indisponível em um copo. labels guarda o último nome visto de cada item.
export function orderIssues(order, labels = {}) {
  const issues = [];
  if (order.productId && !findProduct(order.productId)) issues.push({ type: 'product', id: order.productId, name: labels.product ?? 'Este produto' });
  if (!findSize(order.sizeId)) issues.push({ type: 'size', id: order.sizeId, name: labels.size ? `O tamanho ${labels.size}` : 'O tamanho escolhido' });
  for (const id of order.toppings) if (!findTopping(id)) issues.push({ type: 'topping', id, name: labels.toppings?.[id] ?? 'Um acompanhamento' });
  for (const id of order.addons) if (!findAddon(id)) issues.push({ type: 'addon', id, name: labels.addons?.[id] ?? 'Um complemento' });
  return issues;
}

export const itemIssues = item => orderIssues(item.order, item.labels);
export const cartHasIssues = cart => cart.some(item => itemIssues(item).length > 0);

export function orderTitle(order, labels = {}) {
  const size = findSize(order.sizeId)?.label ?? labels.size ?? '';
  const product = order.productId ? findProduct(order.productId)?.name ?? labels.product ?? 'Copo pronto' : null;
  return product ? `${product} (${size})` : `Açaí de ${size}`;
}

export function orderDetails(order, labels = {}) {
  const size = findSize(order.sizeId);
  return {
    title: orderTitle(order, labels),
    grams: size?.grams == null ? null : size.grams * order.quantity,
    toppings: order.toppings.map(id => ({ id, name: findTopping(id)?.name ?? labels.toppings?.[id] ?? 'Acompanhamento', quantity: toppingQuantity(order, id), available: Boolean(findTopping(id)) })),
    addons: order.addons.map(id => ({ id, name: findAddon(id)?.name ?? labels.addons?.[id] ?? 'Complemento', available: Boolean(findAddon(id)) }))
  };
}

export function orderImage(order) {
  const { products } = getCatalog();
  return findProduct(order.productId) ?? products.find(item => item.id === 'tradicional') ?? products[0] ?? {};
}

export function orderMessage(order) {
  const details = orderDetails(order);
  const total = calculateTotal(order);
  return [
    'Olá! Quero finalizar meu pedido:',
    '',
    `Produto: ${details.title}`,
    `Quantidade: ${order.quantity}`,
    ...(details.grams === null ? [] : [`Quantidade de açaí: ${details.grams} g`]),
    'Acompanhamentos:',
    ...(details.toppings.length ? details.toppings.map(item => `- ${item.name} (quantidade: ${item.quantity})`) : ['- Nenhum']),
    'Complementos:',
    ...(details.addons.length ? details.addons.map(item => `- ${item.name}`) : ['- Nenhum']),
    ...(total === null ? [] : [`Total estimado: ${formatBRL(total)}`]),
    'Aguardo confirmação!'
  ].join('\n');
}

// Copos com item indisponível ficam fora do total até serem resolvidos.
export function cartTotal(cart) {
  const totals = cart.filter(item => !itemIssues(item).length).map(item => calculateTotal(item.order));
  return totals.some(total => total === null) ? null : totals.reduce((sum, total) => sum + Math.round(total * 100), 0) / 100;
}

export function cartMessage(cart) {
  const total = cartTotal(cart);
  return [
    'Olá! Quero finalizar meu pedido:',
    '',
    ...cart.flatMap((item, index) => {
      const order = item.order;
      const details = orderDetails(order, item.labels);
      const subtotal = calculateTotal(order);
      const unit = subtotal === null ? null : Math.round(subtotal * 100 / order.quantity) / 100;
      return [
        `Copo ${index + 1}: ${details.title}`,
        `Quantidade de copos: ${order.quantity}`,
        ...(details.grams === null ? [] : [`Quantidade de açaí: ${details.grams} g`]),
        ...(unit === null ? [] : [`Preço individual: ${formatBRL(unit)}`]),
        'Acompanhamentos:',
        ...(details.toppings.length ? details.toppings.map(topping => `- ${topping.name} (quantidade: ${topping.quantity} por copo)`) : ['- Nenhum']),
        'Complementos:',
        ...(details.addons.length ? details.addons.map(addon => `- ${addon.name}`) : ['- Nenhum']),
        ...(subtotal === null ? [] : [`Subtotal do copo: ${formatBRL(subtotal)}`]),
        ''
      ];
    }),
    ...(total === null ? [] : [`Valor total: ${formatBRL(total)}`]),
    'Aguardo confirmação!'
  ].join('\n');
}

export function cloneOrder(order) {
  return { ...order, toppings: [...order.toppings], toppingQuantities: { ...order.toppingQuantities }, addons: [...order.addons] };
}

const validId = id => typeof id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) && id.length <= 80;
const validCount = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;

// Confere só o formato. Itens fora do catálogo são mantidos para o cliente decidir.
export function normalizeOrder(value) {
  if (!value || !validId(value.sizeId) || !validCount(value.quantity, orderSettings.maxQuantity) || !Array.isArray(value.toppings) || !Array.isArray(value.addons)) return null;
  if (value.productId && !validId(value.productId)) return null;
  const selected = [...new Set(value.toppings.filter(validId))];
  const quantities = {};
  for (const id of selected) {
    const quantity = value.toppingQuantities?.[id] ?? 1;
    if (!validCount(quantity, orderSettings.maxToppingQuantity)) return null;
    quantities[id] = quantity;
  }
  return {
    sizeId: value.sizeId, quantity: value.quantity, toppings: selected, toppingQuantities: quantities,
    addons: [...new Set(value.addons.filter(validId))],
    ...(value.productId ? { productId: value.productId } : {})
  };
}

const cleanLabel = value => (typeof value === 'string' && value ? value.slice(0, 120) : undefined);

function buildLabels(order, previous) {
  const old = previous && typeof previous === 'object' ? previous : {};
  const named = (ids, kind, stored) => Object.fromEntries(ids.map(id => [id, knownName(kind, id) ?? cleanLabel(stored?.[id])]).filter(([, name]) => name));
  return {
    size: knownName('sizes', order.sizeId) ?? cleanLabel(old.size) ?? '',
    ...(order.productId ? { product: knownName('products', order.productId) ?? cleanLabel(old.product) ?? 'Copo pronto' } : {}),
    toppings: named(order.toppings, 'toppings', old.toppings),
    addons: named(order.addons, 'addons', old.addons)
  };
}

export function refreshLabels(cart) {
  for (const item of cart) item.labels = buildLabels(item.order, item.labels);
}

export const cartKey = 'acai-do-morada:cart:v1';

function storageError(error) {
  console.warn('Não foi possível acessar o carrinho no armazenamento local.', error);
}

export function recoverCart(storage) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(cartKey);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) throw new TypeError('Formato de carrinho inválido');
    const ids = new Set();
    // Um registro corrompido é descartado sozinho, sem apagar os outros copos.
    return data.flatMap(item => {
      if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return [];
      const order = normalizeOrder(item.order);
      if (!order) return [];
      ids.add(item.id);
      return [{ id: item.id, order, labels: buildLabels(order, item.labels) }];
    });
  } catch (error) {
    storageError(error);
    return [];
  }
}

export function persistCart(cart, storage) {
  if (!storage) return false;
  try {
    storage.setItem(cartKey, JSON.stringify(cart));
    return true;
  } catch (error) {
    storageError(error);
    return false;
  }
}

export function addCartItem(cart, order, id) {
  const normalized = normalizeOrder(order);
  if (!normalized || orderIssues(normalized).length) return null;
  const item = { id: id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`, order: normalized, labels: buildLabels(normalized) };
  cart.push(item);
  return item;
}

export function editCartItem(cart, id, order) {
  const item = cart.find(entry => entry.id === id);
  const normalized = normalizeOrder(order);
  if (!item || !normalized || orderIssues(normalized).length) return false;
  item.order = normalized;
  item.labels = buildLabels(normalized);
  return true;
}

export function removeCartItem(cart, id) {
  const index = cart.findIndex(item => item.id === id);
  if (index < 0) return false;
  cart.splice(index, 1);
  return true;
}

export function clearCart(cart) {
  cart.splice(0);
}

export function cartQuantity(cart) {
  return cart.reduce((sum, item) => sum + item.order.quantity, 0);
}
