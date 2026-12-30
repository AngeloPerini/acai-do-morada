import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import * as local from '../data.js';
import { buildCatalog, setCatalog } from '../catalog.js';
import { calculateTotal, createProductOrder, getProduct, startingPrice } from '../order.js';
import { isRemote, readSaved, savedKey, toSource, writeSaved } from '../remote.js';
import { createProject } from '../scripts/local-supabase.mjs';

let project;
let data;
const catalog = async user => (await project.as(user, 'select public.get_store_catalog() as result'))[0].result;
before(async () => { project = await createProject(); data = await catalog(null); });
after(async () => { setCatalog(local); await project.close(); });

test('sem configuração a loja usa data.js', () => assert.equal(isRemote, false));

test('catálogo do banco equivale ao de data.js: itens, preços, receitas, fotos e contato', () => {
  const [remote, bundled] = [buildCatalog(toSource(data)), buildCatalog(local)];
  const pick = (list, ...names) => list.map(item => Object.fromEntries(names.map(name => [name, item[name]])));
  assert.deepEqual(pick(remote.sizes, 'id', 'label', 'description', 'price', 'included', 'grams'), pick(bundled.sizes, 'id', 'label', 'description', 'price', 'included', 'grams'));
  assert.deepEqual(pick(remote.toppings, 'id', 'name', 'image', 'alt'), pick(bundled.toppings, 'id', 'name', 'image', 'alt'));
  assert.deepEqual(pick(remote.products, 'id', 'name', 'description', 'image', 'alt', 'available'), pick(bundled.products, 'id', 'name', 'description', 'image', 'alt', 'available'));
  assert.deepEqual(remote.products.map(item => [...item.toppings].sort()), bundled.products.map(item => [...item.toppings].sort()));
  assert.deepEqual(remote.addons, []);
  for (const field of ['whatsapp', 'whatsappDisplay', 'address', 'instagram']) assert.equal(remote.business[field], local.business[field], field);
  setCatalog(toSource(data));
  const prices = remote.products.map(startingPrice);
  setCatalog(local);
  assert.deepEqual(prices, bundled.products.map(startingPrice));
});

test('receita com quantidade, complemento e ingrediente oculto', () => {
  const copy = structuredClone(data);
  copy.addons.push({ slug: 'colher', name: 'Colher', price: 1, can_be_included: false });
  copy.products[0].recipe = [{ addon: 'granola', quantity: 4 }, { addon: 'colher', quantity: 1 }];
  copy.products[1].recipe = [{ addon: 'banana', quantity: 1 }, { addon: null, quantity: 1 }];
  setCatalog(toSource(copy));
  const product = getProduct('tradicional');
  assert.equal(product.available, true);
  assert.equal(calculateTotal(createProductOrder(product)), 23.5, '20 + uma porção extra + complemento');
  assert.equal(getProduct('banana-morango').available, false);
  setCatalog(local);
});

test('dados inválidos do banco não chegam à tela', () => {
  for (const bad of [null, {}, { ...data, sizes: null }, { message: 'erro' }]) assert.throws(() => toSource(bad), TypeError);
  const source = toSource({ ...data, store: { whatsapp: 'javascript:1', instagram: '"><script>', address: null } });
  assert.equal(source.business.whatsapp, local.business.whatsapp);
  assert.equal(source.business.instagram, '');
  assert.equal(source.business.address, local.business.address);
});

test('cópia salva: volta igual, expira em 7 dias e ignora conteúdo corrompido', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(readSaved(storage), null);
  writeSaved(storage, data, 1000);
  assert.deepEqual(readSaved(storage, 2000).data, data);
  assert.equal(readSaved(storage, 1000 + 8 * 86400000), null);
  for (const bad of ['{', 'null', '{"savedAt":1000,"data":{}}']) { values.set(savedKey, bad); assert.equal(readSaved(storage, 2000), null, bad); }
  assert.equal(readSaved(undefined), null);
  assert.doesNotThrow(() => writeSaved(undefined, data));
});

test('ADMIN logado recebe o mesmo catálogo do visitante', async () => {
  assert.deepEqual(await catalog(await project.addUser('um', 'ADMIN')), data);
});
