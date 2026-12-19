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
  return { sizeId: orderSettings.defaultSize, quantity: 1, toppings: [...orderSettings.defaultToppings], addons: [] };
}

export function calculateTotal(order) {
  const size = sizes.find(item => item.id === order.sizeId);
  const selectedAddons = addons.filter(item => order.addons.includes(item.id));
  const extraToppings = Math.max(0, order.toppings.length - orderSettings.includedToppings);
  const values = [size?.price, ...selectedAddons.map(item => item.price)];
  if (values.some(value => value === null || value === undefined)) return null;
  if (extraToppings && (orderSettings.extraToppingPrice === null || orderSettings.extraToppingPrice === undefined)) return null;
  const unit = values.reduce((sum, value) => sum + value, 0) + extraToppings * orderSettings.extraToppingPrice;
  return Math.round(unit * 100) * order.quantity / 100;
}

export function orderMessage(order) {
  const size = sizes.find(item => item.id === order.sizeId);
  const chosenToppings = order.toppings.map(id => toppings.find(item => item.id === id)?.name).filter(Boolean);
  const chosenAddons = order.addons.map(id => addons.find(item => item.id === id)?.name).filter(Boolean);
  const total = calculateTotal(order);
  return [
    'Olá! Quero finalizar meu pedido:',
    '',
    `Produto: Açaí de ${size?.label ?? ''}`,
    `Quantidade: ${order.quantity}`,
    'Acompanhamentos:',
    ...(chosenToppings.length ? chosenToppings.map(name => `- ${name}`) : ['- Nenhum']),
    'Complementos:',
    ...(chosenAddons.length ? chosenAddons.map(name => `- ${name}`) : ['- Nenhum']),
    ...(total === null ? [] : [`Total estimado: ${formatBRL(total)}`]),
    'Aguardo confirmação!'
  ].join('\n');
}

export function getProduct(id) {
  return products.find(item => item.id === id);
}
