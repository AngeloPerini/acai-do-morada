import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { errorMessage, escapeHtml, formatPrice, hideImpact, parseInteger, parsePrice, passwordProblem, priceInput, publicStatus, reorder, sizeActivationProblem, slugify, whatsappDigits } from '../admin/rules.js';
import { sizes, toppings } from '../data.js';
import { createProject } from '../scripts/local-supabase.mjs';

const state = {
  categories: [{ id: 'c1', name: 'Frutas', is_active: false }],
  sizes: [{ id: 's1', name: '300 ml', is_active: true }, { id: 's2', name: '700 ml', is_active: false }],
  addons: [{ id: 'a1', name: 'Banana', is_active: true, category_id: null }, { id: 'a2', name: 'Kiwi', is_active: true, category_id: 'c1' }],
  products: [{ id: 'p1', name: 'Copo A', is_active: true, category_id: null }, { id: 'p2', name: 'Copo B', is_active: true, category_id: null }],
  recipes: [{ product_id: 'p1', addon_id: 'a1' }, { product_id: 'p2', addon_id: 'a2' }]
};

test('preço aceita formatos brasileiros e recusa o resto', () => {
  assert.deepEqual(['20', '20,5', '20.50', 'R$ 1.234,50', '', ' 0 '].map(parsePrice), [20, 20.5, 20.5, 1234.5, null, 0]);
  for (const bad of ['-1', '1.234', '20,555', 'abc', 'NaN', '1e3', '2,50,00', 'Infinity']) assert.throws(() => parsePrice(bad), /Preço inválido/, bad);
  assert.equal(priceInput(2.5), '2,50');
  assert.deepEqual([null, 0, 2.5].map(value => formatPrice(value)), ['Consulte', 'Grátis', 'R$ 2,50']);
});

test('números, identificadores, WhatsApp e senha', () => {
  assert.equal(parseInteger('', 'Peso'), null);
  assert.equal(parseInteger('300', 'Peso'), 300);
  for (const bad of ['3,5', '-1', 'x', '999999999']) assert.throws(() => parseInteger(bad, 'Peso'), /Peso/);
  assert.equal(slugify('Açaí do Verão!'), 'acai-do-verao');
  assert.equal(slugify('Banana', ['banana', 'banana-2']), 'banana-3');
  assert.equal(slugify('🍓'), 'item');
  assert.equal(whatsappDigits('(79) 99852-3375'), '5579998523375');
  assert.throws(() => whatsappDigits('123'));
  assert.match(passwordProblem('curta', 'curta'), /12 caracteres/);
  assert.match(passwordProblem('a'.repeat(12), 'b'.repeat(12)), /não são iguais/);
  assert.equal(escapeHtml('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
});

test('situação na loja e consequência de ocultar', () => {
  assert.equal(publicStatus(state, 'products', state.products[0]).label, 'Visível');
  assert.equal(publicStatus(state, 'products', state.products[1]).label, 'Indisponível: falta Kiwi');
  assert.equal(publicStatus(state, 'addons', state.addons[1]).label, 'Oculto pela categoria');
  assert.match(hideImpact(state, 'addons', state.addons[0]), /Copo A/);
  assert.match(hideImpact(state, 'sizes', state.sizes[0]), /único tamanho/);
  assert.equal(hideImpact(state, 'products', state.products[0]), '');
  assert.match(sizeActivationProblem({ price: null, included_addons: 3 }), /preço/);
  assert.match(sizeActivationProblem({ price: 20, included_addons: null }), /inclusos/);
  assert.equal(sizeActivationProblem({ price: 20, included_addons: 0 }), '');
});

test('ordem muda só o necessário e respeita os limites', () => {
  const list = [{ id: 'a', sort_order: 10 }, { id: 'b', sort_order: 20 }, { id: 'c', sort_order: 30 }];
  assert.deepEqual(reorder(list, 'c', -1).map(({ item, sort_order }) => [item.id, sort_order]), [['c', 20], ['b', 30]]);
  assert.deepEqual(reorder(list, 'a', -1), []);
  assert.deepEqual(reorder(list, 'c', 1), []);
});

test('erros viram mensagens claras, sem detalhe técnico', () => {
  assert.equal(errorMessage({ code: 'invalid_credentials' }), 'E-mail ou senha incorretos.');
  assert.match(errorMessage({ code: '23503', message: 'violates foreign key' }), /em uso/);
  assert.match(errorMessage({ message: 'Failed to fetch' }), /Sem conexão/);
  assert.match(errorMessage({ code: 'XX000', message: 'segredo interno' }), /^Não foi possível concluir/);
});

let project;
before(async () => { project = await createProject(); });
after(() => project.close());

test('carga inicial do banco é igual ao catálogo do site', async () => {
  const rows = await project.as(null, 'select slug, price::float as price, included_addons as included, acai_grams as grams from sizes order by sort_order');
  assert.deepEqual(rows, sizes.filter(size => size.active !== false).map(({ id, price, included, grams }) => ({ slug: id, price, included, grams })));
  const addons = await project.as(null, 'select slug, price::float as price from addons order by sort_order');
  assert.deepEqual(addons, toppings.map(({ id }) => ({ slug: id, price: 2.5 })));
});

test('banco: dois ADMIN iguais, nenhum OWNER e contas sem cadastro barradas', async () => {
  const [one, two, stranger] = [await project.addUser('um', 'ADMIN'), await project.addUser('dois', 'ADMIN'), await project.addUser('fora')];
  assert.deepEqual((await project.db.query('select role, status from admin_users')).rows, [{ role: 'ADMIN', status: 'ACTIVE' }, { role: 'ADMIN', status: 'ACTIVE' }]);
  for (const admin of [one, two]) {
    assert.equal((await project.as(admin, "update sizes set acai_grams = 310 where slug = '300' returning slug")).length, 1);
    assert.equal((await project.as(admin, 'select * from admin_users')).length, 1, 'cada ADMIN só enxerga o próprio cadastro');
    await assert.rejects(project.as(admin, "update store_settings set whatsapp = '5511999999999'"), { code: '42501' });
    assert.equal((await project.as(admin, "update admin_users set role = 'OWNER' returning role")).length, 0);
  }
  for (const user of [null, stranger]) {
    assert.equal((await project.as(user, "select * from sizes where slug = '700'")).length, 0);
  }
  assert.equal((await project.as(stranger, "update sizes set price = 1 where slug = '300' returning slug")).length, 0);
  await assert.rejects(project.as(stranger, "insert into categories (slug, name) values ('x', 'X')"), { code: '42501' });
});
