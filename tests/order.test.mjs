import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import * as source from '../data.js';
import { getCatalog, setCatalog } from '../catalog.js';
import { addCartItem, calculateTotal, cartHasIssues, cartMessage, cartQuantity, cartTotal, clearCart, cloneOrder, createOrder, createProductOrder, editCartItem, formatBRL, getProduct, itemIssues, orderMessage, persistCart, productMessage, recoverCart, refreshLabels, removeCartItem, startingPrice, toppingQuantity, whatsappUrl } from '../order.js';

const { business, orderSettings } = source;
const hide = (kind, ...ids) => ({ ...source, [kind]: source[kind].map(item => (ids.includes(item.id) ? { ...item, active: false } : item)) });
const memory = value => {
  const data = new Map(value === undefined ? [] : [['acai-do-morada:cart:v1', JSON.stringify(value)]]);
  return { getItem: key => data.get(key) ?? null, setItem: (key, text) => data.set(key, text) };
};
afterEach(() => setCatalog(source));

test('valores oficiais: 300 ml por R$ 20 com 3 inclusos e 500 ml por R$ 30 com 4', () => {
  const { sizes, products, toppings, addons } = getCatalog();
  assert.deepEqual(sizes.map(item => [item.id, item.price, item.included]), [['300', 20, 3], ['500', 30, 4]]);
  assert.equal(products.length, 4);
  assert.equal(toppings.length, 11);
  assert.equal(addons.length, 0);
  assert.equal(orderSettings.extraToppingPrice, 2.50);
  assert.equal(source.sizes.length, 3, '700 ml continua cadastrado');
  assert.equal(source.addons.length, 4, 'complementos continuam cadastrados');
});

test('contato e endereço permanecem os do projeto', () => {
  assert.equal(business.whatsapp, '5579998523375');
  assert.equal(business.whatsappDisplay, '(79) 99852-3375');
  assert.equal(business.address, 'Rua B, 1523');
});

test('gera mensagens únicas e links seguros para os produtos', () => {
  const { products } = getCatalog();
  assert.equal(new Set(products.map(productMessage)).size, 4);
  for (const product of products) {
    const url = new URL(whatsappUrl(productMessage(product)));
    assert.equal(url.origin + url.pathname, 'https://wa.me/5579998523375');
    assert.equal(url.searchParams.get('text'), `Olá, quero finalizar o pedido do ${product.name} (a partir de ${formatBRL(startingPrice(product))}).`);
  }
});

test('cobra só o que passa dos inclusos de cada tamanho', () => {
  const order = createOrder();
  assert.equal(order.sizeId, '300');
  assert.equal(order.toppings.length, 3);
  assert.equal(calculateTotal(order), 20);
  order.toppings.push('granola');
  assert.equal(calculateTotal(order), 22.50);
  order.sizeId = '500';
  assert.equal(calculateTotal(order), 30);
  order.toppings.push('chocobol');
  assert.equal(calculateTotal(order), 32.50);
  order.quantity = 2;
  assert.equal(calculateTotal(order), 65);
  order.toppings = [];
  assert.equal(calculateTotal(order), 60);
});

test('porções repetidas ocupam vagas inclusas', () => {
  const order = createOrder();
  order.toppingQuantities.banana = 2;
  assert.equal(toppingQuantity(order, 'banana'), 2);
  assert.equal(calculateTotal(order), 22.50);
  order.sizeId = '500';
  assert.equal(calculateTotal(order), 30);
});

test('com preços individuais, as vagas cobrem os mais caros em qualquer ordem', () => {
  const prices = { banana: 1, morango: 5, granola: 2, mm: 4 };
  setCatalog({ ...source, toppings: source.toppings.map(item => (item.id in prices ? { ...item, price: prices[item.id] } : item)) });
  const base = { sizeId: '300', quantity: 1, toppingQuantities: {}, addons: [] };
  assert.equal(calculateTotal({ ...base, toppings: ['banana', 'morango', 'granola', 'mm'] }), 21);
  assert.equal(calculateTotal({ ...base, toppings: ['mm', 'granola', 'morango', 'banana'] }), 21);
});

test('copos prontos custam o preço do tamanho e anunciam o menor preço real', () => {
  assert.deepEqual(getCatalog().products.map(startingPrice), [20, 20, 22.50, 20]);
  const special = createProductOrder(getProduct('especial'));
  assert.equal(calculateTotal(special), 22.50);
  special.sizeId = '500';
  assert.equal(calculateTotal(special), 30);
});

test('mantém copos independentes, edita, remove, limpa e recupera', () => {
  const cart = [];
  addCartItem(cart, createOrder(), '1');
  addCartItem(cart, { ...createOrder(), sizeId: '500' }, '2');
  addCartItem(cart, { ...createOrder(), sizeId: '500', toppings: ['chocobol'] }, '3');
  assert.equal(cartQuantity(cart), 3);
  assert.equal(cartTotal(cart), 80);
  assert.notEqual(cart[1].order.toppings, cart[0].order.toppings);
  const changed = cloneOrder(cart[1].order);
  changed.quantity = 2;
  changed.toppingQuantities.banana = 3;
  assert.equal(editCartItem(cart, '2', changed), true);
  assert.equal(cart[2].order.quantity, 1);
  assert.equal(cartTotal(cart), 20 + 65 + 30);
  const storage = memory();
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
  addCartItem(cart, { ...createOrder(), sizeId: '500', quantity: 2, toppingQuantities: { banana: 3 } }, '1');
  addCartItem(cart, createProductOrder(getProduct('tradicional')), '2');
  const message = cartMessage(cart);
  assert.match(message, /Copo 1: Açaí de 500 ml\nQuantidade de copos: 2\nQuantidade de açaí: 1000 g\nPreço individual: R\$ 32,50/);
  assert.match(message, /Banana em rodelas \(quantidade: 3 por copo\)/);
  assert.match(message, /Subtotal do copo: R\$ 65,00/);
  assert.match(message, /Copo 2: Açaí Tradicional \(300 ml\)/);
  assert.match(message, /Valor total: R\$ 85,00/);
  assert.equal(new URL(whatsappUrl(message)).searchParams.get('text'), message);
});

test('mensagem do montador traz itens, quantidade e total', () => {
  const order = createOrder();
  order.toppings.push('chocobol');
  order.quantity = 2;
  const message = orderMessage(order);
  assert.match(message, /Produto: Açaí de 300 ml\nQuantidade: 2/);
  assert.match(message, /- Banana em rodelas \(quantidade: 1\)\n- Morangos frescos \(quantidade: 1\)\n- Leite em pó \(quantidade: 1\)\n- Chocobol \(quantidade: 1\)/);
  assert.match(message, /Total estimado: R\$ 45,00/);
});

test('item oculto sai da loja e não entra em carrinho novo', () => {
  setCatalog(hide('sizes', '300'));
  assert.deepEqual(getCatalog().sizes.map(item => item.id), ['500']);
  assert.equal(createOrder().sizeId, '500');
  assert.equal(addCartItem([], { ...createOrder(), sizeId: '300' }), null);
  assert.equal(addCartItem([], { ...createOrder(), sizeId: '700' }), null);
  assert.equal(addCartItem([], { ...createOrder(), addons: ['kit'] }), null);

  setCatalog(hide('toppings', 'morango'));
  assert.deepEqual(createOrder().toppings, ['banana', 'leite-po']);
  assert.deepEqual(getCatalog().products.filter(item => !item.available).map(item => item.id), ['banana-morango', 'especial']);
  assert.equal(addCartItem([], createProductOrder(getProduct('especial'))), null);
});

test('categoria oculta esconde seus produtos e acompanhamentos', () => {
  const categorized = {
    ...source,
    categories: [{ id: 'c1' }, { id: 'c2', active: false }],
    products: source.products.map((item, index) => ({ ...item, categoryId: index ? 'c1' : 'c2' })),
    toppings: source.toppings.map(item => (item.id === 'granola' ? { ...item, categoryId: 'c2' } : item))
  };
  setCatalog(categorized);
  assert.equal(getCatalog().products.length, 3);
  assert.equal(getCatalog().toppings.some(item => item.id === 'granola'), false);
  setCatalog({ ...categorized, categories: [{ id: 'c1' }, { id: 'c2' }] });
  assert.equal(getCatalog().products.length, 4);
});

test('carrinho preserva copo com item oculto, avisa, exclui do total e aceita troca', () => {
  const cart = [];
  addCartItem(cart, createOrder(), '1');
  addCartItem(cart, { ...createOrder(), sizeId: '500', toppings: ['granola'] }, '2');
  const storage = memory();
  persistCart(cart, storage);

  // Simula o Supabase: o item oculto nem vem na resposta.
  setCatalog({ ...source, sizes: source.sizes.filter(item => item.id === '300'), toppings: source.toppings.filter(item => item.id !== 'granola') });
  const recovered = recoverCart(storage);
  assert.equal(recovered.length, 2);
  assert.deepEqual(itemIssues(recovered[0]), []);
  assert.deepEqual(itemIssues(recovered[1]).map(issue => issue.name), ['O tamanho 500 ml', 'Granola']);
  assert.equal(cartHasIssues(recovered), true);
  assert.equal(cartTotal(recovered), 20);
  assert.equal(editCartItem(recovered, '2', recovered[1].order), false);
  assert.equal(editCartItem(recovered, '2', { ...recovered[1].order, sizeId: '300', toppings: [] }), true);
  assert.equal(cartHasIssues(recovered), false);
  assert.equal(cartTotal(recovered), 40);

  setCatalog(source);
  const restored = recoverCart(storage);
  refreshLabels(restored);
  assert.equal(cartHasIssues(restored), false, 'reativar o item remove o aviso');
});

test('carrinho antigo com 700 ml e complemento não é apagado', () => {
  const cart = recoverCart(memory([
    { id: 'a', order: { sizeId: '700', quantity: 1, toppings: ['banana'], addons: ['avela-extra'] } },
    { id: 'b', order: { sizeId: '300', quantity: 1, toppings: ['banana'], addons: [], price: 1 } }
  ]));
  assert.deepEqual(itemIssues(cart[0]).map(issue => issue.name), ['O tamanho 700 ml', 'Creme de avelã extra']);
  assert.equal(cartTotal(cart), 20, 'preço salvo no navegador é ignorado');
});

test('registro corrompido é descartado sozinho', () => {
  const valid = { id: 'ok', order: { sizeId: '300', quantity: 1, toppings: [], addons: [] } };
  const cart = recoverCart(memory([
    valid, valid, null, { id: 'x' }, { id: 'y', order: { ...valid.order, quantity: 0 } },
    { id: 'z', order: { ...valid.order, sizeId: '<img src=x>' } }
  ]));
  assert.deepEqual(cart.map(item => item.id), ['ok']);
  assert.deepEqual(recoverCart(memory({ nada: true })), []);
  assert.equal(addCartItem([], { ...createOrder(), quantity: 0 }), null);
});

test('não inventa preços indisponíveis', () => {
  setCatalog({ ...source, toppings: source.toppings.map(item => ({ ...item, price: null })) });
  const order = createOrder();
  assert.equal(calculateTotal(order), 20);
  order.toppings.push('granola');
  assert.equal(calculateTotal(order), null);
  assert.doesNotMatch(orderMessage(order), /Total estimado/);
  assert.equal(formatBRL(null), null);
});

test('loja sem nenhum item não quebra os cálculos', () => {
  setCatalog({ categories: [], sizes: [], products: [], toppings: [], addons: [] });
  const order = createOrder();
  assert.equal(order.sizeId, null);
  assert.equal(calculateTotal(order), null);
  assert.equal(addCartItem([], order), null);
});

test('todos os ícones usados existem na fonte reduzida', () => {
  const available = new Set(JSON.parse(readFileSync(new URL('./icons.json', import.meta.url), 'utf8')));
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const used = new Set([...read('code.html').matchAll(/material-symbols-outlined[^>]*>([a-z_]+)</g)].map(match => match[1]));
  for (const match of read('app.js').matchAll(/icon\('([a-z_]+)'/g)) used.add(match[1]);
  const panel = read('admin/app.js');
  for (const match of panel.matchAll(/icon(?:\(|: )'([a-z_]+)'/g)) used.add(match[1]);
  for (const match of panel.matchAll(/button\('\w+', '([a-z_]+)'/g)) used.add(match[1]);
  for (const name of ['close', 'menu', 'expand_less', 'expand_more', 'photo_camera']) used.add(name);
  assert.deepEqual([...used].filter(name => !available.has(name)), []);
});
