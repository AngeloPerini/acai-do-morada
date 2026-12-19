import { addons, business, orderSettings, products, sizes, toppings } from './data.js';

export function formatBRL(value) {
  if (value === null || value === undefined) return null;
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export function whatsappUrl(message) {
  return `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function productMessage(product) {
  const price = formatBRL(product.price);
  return `Olá, quero finalizar o pedido do ${product.name}${price ? ` (${price})` : ''}.`;
}

export function createOrder() {
  return { sizeId: orderSettings.defaultSize, quantity: 1, toppings: [...orderSettings.defaultToppings], toppingQuantities: {}, addons: [] };
}

export function createProductOrder(product) {
  return { sizeId: orderSettings.defaultSize, quantity: 1, toppings: [...product.toppings], toppingQuantities: {}, addons: [], productId: product.id };
}

export function toppingQuantity(order, id) {
  return order.toppings.includes(id) ? (order.toppingQuantities?.[id] ?? 1) : 0;
}

export function basePrice(order) {
  const size = sizes.find(item => item.id === order.sizeId);
  const product = getProduct(order.productId);
  if (!product) return size?.price;
  const reference = sizes.find(item => item.id === orderSettings.defaultSize);
  if (size?.price == null || reference?.price == null || product.price == null) return null;
  return Math.round((product.price + size.price - reference.price) * 100) / 100;
}

export function calculateTotal(order) {
  const product = getProduct(order.productId);
  const selectedAddons = addons.filter(item => order.addons.includes(item.id));
  const toppingCount = order.toppings.reduce((sum, id) => sum + toppingQuantity(order, id), 0);
  const included = Math.max(orderSettings.includedToppings, product?.toppings.length ?? 0);
  const extraToppings = Math.max(0, toppingCount - included);
  const values = [basePrice(order), ...selectedAddons.map(item => item.price)];
  if (values.some(value => value === null || value === undefined)) return null;
  if (extraToppings && (orderSettings.extraToppingPrice === null || orderSettings.extraToppingPrice === undefined)) return null;
  const unit = values.reduce((sum, value) => sum + value, 0) + extraToppings * orderSettings.extraToppingPrice;
  return Math.round(unit * 100) * order.quantity / 100;
}

export function orderTitle(order) {
  const product = getProduct(order.productId);
  const size = sizes.find(item => item.id === order.sizeId);
  return product ? `${product.name} (${size?.label ?? ''})` : `Açaí de ${size?.label ?? ''}`;
}

export function orderDetails(order) {
  const chosenToppings = order.toppings.map(id => toppings.find(item => item.id === id)).filter(Boolean);
  const chosenAddons = order.addons.map(id => addons.find(item => item.id === id)).filter(Boolean);
  const size = sizes.find(item => item.id === order.sizeId);
  return {
    title: orderTitle(order),
    grams: size?.grams == null ? null : size.grams * order.quantity,
    toppings: chosenToppings.map(item => ({ name: item.name, quantity: toppingQuantity(order, item.id) })),
    addons: chosenAddons
  };
}

export function orderImage(order) {
  return getProduct(order.productId) ?? products.find(item => item.id === 'tradicional');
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

export function cartTotal(cart) {
  const totals = cart.map(item => calculateTotal(item.order));
  return totals.some(total => total === null) ? null : totals.reduce((sum, total) => sum + Math.round(total * 100), 0) / 100;
}

export function cartMessage(cart) {
  const total = cartTotal(cart);
  return [
    'Olá! Quero finalizar meu pedido:',
    '',
    ...cart.flatMap((item, index) => {
      const order = item.order;
      const details = orderDetails(order);
      const subtotal = calculateTotal(order);
      const unit = subtotal === null ? null : Math.round(subtotal * 100 / order.quantity) / 100;
      return [
        `Copo ${index + 1}: ${details.title}`,
        `Quantidade de copos: ${order.quantity}`,
        ...(details.grams === null ? [] : [`Quantidade de açaí: ${details.grams} g`]),
        ...(unit === null ? [] : [`Preço individual: ${formatBRL(unit)}`]),
        'Acompanhamentos:',
        ...(details.toppings.length ? details.toppings.map(item => `- ${item.name} (quantidade: ${item.quantity} por copo)`) : ['- Nenhum']),
        'Complementos:',
        ...(details.addons.length ? details.addons.map(item => `- ${item.name}`) : ['- Nenhum']),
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

function validQuantity(quantity) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= orderSettings.maxQuantity;
}

function validToppingQuantity(quantity) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= orderSettings.maxToppingQuantity;
}

export function normalizeOrder(value) {
  if (!value || !sizes.some(size => size.id === value.sizeId) || !validQuantity(value.quantity) || !Array.isArray(value.toppings) || !Array.isArray(value.addons)) return null;
  if (value.productId && !getProduct(value.productId)) return null;
  const selected = [...new Set(value.toppings.filter(id => toppings.some(item => item.id === id)))];
  const quantities = {};
  for (const id of selected) {
    const quantity = value.toppingQuantities?.[id] ?? 1;
    if (!validToppingQuantity(quantity)) return null;
    quantities[id] = quantity;
  }
  return {
    sizeId: value.sizeId, quantity: value.quantity, toppings: selected, toppingQuantities: quantities,
    addons: [...new Set(value.addons.filter(id => addons.some(item => item.id === id)))],
    ...(value.productId ? { productId: value.productId } : {})
  };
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
    const cart = data.map(item => {
      if (!item || typeof item.id !== 'string' || !item.id) return null;
      const order = normalizeOrder(item.order);
      return order ? { id: item.id, order } : null;
    }).filter(Boolean);
    if (cart.length !== data.length || new Set(cart.map(item => item.id)).size !== cart.length) throw new TypeError('Itens de carrinho inválidos');
    return cart;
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
  if (!normalized) return null;
  const item = { id: id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`, order: normalized };
  cart.push(item);
  return item;
}

export function editCartItem(cart, id, order) {
  const item = cart.find(entry => entry.id === id);
  const normalized = normalizeOrder(order);
  if (!item || !normalized) return false;
  item.order = normalized;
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

export function getProduct(id) {
  return products.find(item => item.id === id);
}
