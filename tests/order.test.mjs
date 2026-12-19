import assert from 'node:assert/strict';
import test from 'node:test';
import { addons, business, orderSettings, products, sizes, toppings } from '../data.js';
import { addCartItem, calculateTotal, cartMessage, cartQuantity, cartTotal, clearCart, cloneOrder, createOrder, createProductOrder, editCartItem, formatBRL, getProduct, orderMessage, persistCart, productMessage, recoverCart, removeCartItem, toppingQuantity, whatsappUrl } from '../order.js';

test('mantém os quatro produtos, tamanhos e preços do Stitch', () => {
  assert.deepEqual(products.map(item => item.price), [16.90, 21.90, 24.90, 25.90]);
  assert.deepEqual(sizes.map(item => [item.id, item.price]), [['300', 15.90], ['500', 21.90], ['700', 27.90]]);
  assert.equal(toppings.length, 11);
  assert.equal(addons.length, 4);
  assert.equal(orderSettings.includedToppings, 3);
  assert.equal(orderSettings.extraToppingPrice, 2.50);
});

test('gera mensagens únicas e links seguros para os produtos', () => {
  const messages = products.map(item => productMessage(item));
  assert.equal(new Set(messages).size, 4);
  for (const product of products) {
    const url = new URL(whatsappUrl(productMessage(product)));
    assert.equal(url.origin, 'https://wa.me');
    assert.equal(url.pathname, '/5579998523375');
    assert.equal(url.searchParams.get('text'), `Olá, quero finalizar o pedido do ${product.name} (${formatBRL(product.price)}).`);
  }
  assert.equal(getProduct('especial'), products[2]);
  assert.equal(business.address, 'Rua B, 1523');
});

test('calcula tamanho, quantidade, acompanhamentos extras e complementos', () => {
  const order = createOrder();
  assert.equal(calculateTotal(order), 21.90);
  order.sizeId = '300';
  assert.equal(calculateTotal(order), 15.90);
  order.sizeId = '700';
  order.quantity = 2;
  order.toppings.push('chocobol', 'granola');
  order.addons.push('avela-extra', 'leite-po-extra', 'kit');
  assert.equal(calculateTotal(order), 80.80);
  order.toppings = [];
  order.addons = [];
  assert.equal(calculateTotal(order), 55.80);
});

test('inclui os itens selecionados e quantidade na mensagem final', () => {
  const order = createOrder();
  order.toppings.push('chocobol');
  order.addons.push('morango-extra', 'kit');
  order.quantity = 2;
  const message = orderMessage(order);
  assert.match(message, /Produto: Açaí de 500 ml/);
  assert.match(message, /Quantidade: 2/);
  assert.match(message, /- Banana em rodelas \(quantidade: 1\)\n- Morangos frescos \(quantidade: 1\)\n- Leite em pó \(quantidade: 1\)\n- Chocobol \(quantidade: 1\)/);
  assert.match(message, /- Morango fresco extra\n- Colher extra \+ guardanapo/);
  assert.match(message, /Total estimado: R\$ 55,80/);
  assert.equal(new URL(whatsappUrl(message)).searchParams.get('text'), message);
});

test('quantidades de acompanhamentos e receitas dos clássicos usam a mesma regra de preços', () => {
  const order = createOrder();
  order.toppingQuantities.banana = 2;
  assert.equal(toppingQuantity(order, 'banana'), 2);
  assert.equal(calculateTotal(order), 24.40);
  order.quantity = 2;
  assert.equal(calculateTotal(order), 48.80);
  const special = createProductOrder(getProduct('especial'));
  assert.equal(calculateTotal(special), 24.90);
  special.toppingQuantities.banana = 2;
  assert.equal(calculateTotal(special), 27.40);
  special.sizeId = '300';
  assert.equal(calculateTotal(special), 21.40);
  assert.equal(calculateTotal(createProductOrder(getProduct('tradicional'))), 16.90);
});

test('mantém copos independentes, edita, remove, limpa e recupera sem compartilhar objetos', () => {
  const cart = [];
  const first = createOrder();
  first.sizeId = '300';
  const second = createOrder();
  const third = createOrder();
  third.toppings = ['chocobol'];
  addCartItem(cart, first, '1');
  addCartItem(cart, second, '2');
  addCartItem(cart, third, '3');
  assert.equal(cartQuantity(cart), 3);
  assert.equal(cartTotal(cart), 59.70);
  assert.equal(new Set(cart.map(item => item.id)).size, 3);
  assert.notEqual(cart[1].order.toppings, cart[0].order.toppings);
  const changed = cloneOrder(cart[1].order);
  changed.quantity = 2;
  changed.toppingQuantities.banana = 2;
  assert.equal(editCartItem(cart, '2', changed), true);
  assert.equal(cart[1].order.quantity, 2);
  assert.equal(cart[2].order.quantity, 1);
  assert.equal(cartTotal(cart), 86.60);
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  assert.equal(persistCart(cart, storage), true);
  assert.deepEqual(recoverCart(storage), cart);
  assert.equal(removeCartItem(cart, '1'), true);
  assert.equal(cartQuantity(cart), 3);
  clearCart(cart);
  assert.deepEqual(cart, []);
  assert.equal(cartTotal(cart), 0);
});

test('mensagem inclui todos os copos, gramas, quantidades, preços e subtotais', () => {
  const cart = [];
  const order = createOrder();
  order.toppingQuantities.banana = 2;
  order.quantity = 2;
  addCartItem(cart, order, '1');
  addCartItem(cart, createProductOrder(getProduct('tradicional')), '2');
  const message = cartMessage(cart);
  assert.match(message, /Copo 1: Açaí de 500 ml/);
  assert.match(message, /Quantidade de copos: 2/);
  assert.match(message, /Quantidade de açaí: 1000 g/);
  assert.match(message, /Preço individual: R\$ 24,40/);
  assert.match(message, /Banana em rodelas \(quantidade: 2 por copo\)/);
  assert.match(message, /Subtotal do copo: R\$ 48,80/);
  assert.match(message, /Copo 2: Açaí Tradicional \(500 ml\)/);
  assert.match(message, /Valor total: R\$ 65,70/);
  assert.equal(new URL(whatsappUrl(message)).searchParams.get('text'), message);
});

test('recupera dados antigos e rejeita itens inválidos sem usar preços armazenados', () => {
  const storage = { getItem: () => JSON.stringify([{ id: 'old', order: { sizeId: '300', quantity: 1, toppings: ['banana'], addons: [], price: 1 } }]) };
  assert.deepEqual(recoverCart(storage), [{ id: 'old', order: { sizeId: '300', quantity: 1, toppings: ['banana'], toppingQuantities: { banana: 1 }, addons: [] } }]);
  assert.equal(calculateTotal(recoverCart(storage)[0].order), 15.90);
  assert.equal(addCartItem([], { ...createOrder(), quantity: 0 }), null);
});

test('não inventa preços indisponíveis e não compartilha arrays padrão', () => {
  const first = createOrder();
  const second = createOrder();
  first.toppings.push('granola');
  assert.equal(second.toppings.length, 3);
  assert.equal(formatBRL(null), null);
  assert.equal(calculateTotal({ ...second, sizeId: 'inexistente' }), null);
  assert.doesNotMatch(orderMessage({ ...second, sizeId: 'inexistente' }), /Total estimado/);
});
