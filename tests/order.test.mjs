import assert from 'node:assert/strict';
import test from 'node:test';
import { addons, business, orderSettings, products, sizes, toppings } from '../data.js';
import { calculateTotal, createOrder, formatBRL, getProduct, orderMessage, productMessage, whatsappUrl } from '../order.js';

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
  assert.match(message, /- Banana em rodelas\n- Morangos frescos\n- Leite em pó\n- Chocobol/);
  assert.match(message, /- Morango fresco extra\n- Colher extra \+ guardanapo/);
  assert.match(message, /Total estimado: R\$ 55,80/);
  assert.equal(new URL(whatsappUrl(message)).searchParams.get('text'), message);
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
