import { expect, item, login, test } from './fixtures.js';

// Voltar para a aba faz a loja conferir o cardápio; aqui o relógio é adiantado para isso.
async function openStore(page, path = '/') {
  await page.clock.install();
  await page.goto(path);
  await expect(page.locator('#products-grid article').first()).toBeVisible();
}
const nextCheck = page => page.clock.fastForward(61000);
const savedCatalog = page => page.evaluate(() => localStorage.getItem('acai-do-morada:catalog:v1'));

test('o que o ADMIN muda no painel aparece na loja aberta', async ({ page, context, backend }) => {
  await openStore(page);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 20,00');
  const panel = await context.newPage();
  await login(panel, backend.admin, '#/tamanhos');
  const edit = async (slug, fill) => {
    await item(panel, slug).getByRole('button', { name: /^Editar/ }).click();
    await fill();
    await panel.getByRole('button', { name: 'Salvar' }).click();
    await expect(panel.locator('#dialog')).toBeHidden();
  };
  await edit('300', async () => { await panel.getByLabel('Preço (R$)').fill('21,00'); await panel.getByLabel('Acompanhamentos inclusos').fill('2'); await panel.getByLabel('Peso do açaí (g)').fill('280'); });
  await edit('700', async () => { await panel.getByLabel('Preço (R$)').fill('41'); await panel.getByLabel('Acompanhamentos inclusos').fill('5'); await panel.getByLabel('Exibir na loja').check(); });
  await panel.goto(`${backend.url}/admin/#/adicionais`);
  await edit('granola', () => panel.getByLabel('Preço (R$)').fill('4,00'));
  await edit('kit', async () => { await panel.getByLabel('Preço (R$)').fill('0'); await panel.getByLabel('Exibir na loja').check(); });
  await panel.goto(`${backend.url}/admin/#/produtos`);
  await item(panel, 'crocante').getByRole('button', { name: /^Ocultar/ }).click();
  await expect(item(panel, 'crocante').locator('[data-status]')).toHaveText('Oculto');
  await panel.goto(`${backend.url}/admin/#/configuracoes`);
  await panel.getByLabel('Horário de funcionamento').fill('Teste 13h às 22h');
  await panel.getByRole('button', { name: 'Salvar dados' }).click();
  await expect(panel.locator('#toast')).toHaveText('Dados salvos.');

  await nextCheck(page);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 21,00');
  await expect(page.locator('[data-size-id="300"]')).toContainText('2 acompanhamentos inclusos');
  await expect(page.locator('#size-options button')).toHaveCount(3);
  await expect(page.locator('[data-size-id="700"]')).toContainText('R$ 41,00');
  await expect(page.locator('#products-grid article')).toHaveCount(3);
  await expect(page.locator('#products-grid')).not.toContainText('Crocante');
  await expect(page.locator('[data-topping="granola"]')).toContainText('R$ 4,00');
  await expect(page.locator('#addons-step')).toContainText('Kit colher + guardanapo');
  await expect(page.locator('#store-hours')).toHaveText('Horário: Teste 13h às 22h');
  // 21 + banana, morango e leite em pó com 2 inclusos = um extra de 2,50.
  await expect(page.locator('#summary-total')).toHaveText('R$ 23,50');
  expect(new URL(await page.locator('#whatsapp-checkout-btn').getAttribute('href')).searchParams.get('text')).toContain('Quantidade de açaí: 280 g');
});

test('dois ADMIN ao mesmo tempo: as duas mudanças chegam à loja', async ({ page, browser, backend }) => {
  await openStore(page);
  const second = await backend.project.addUser('dois', 'ADMIN');
  const panels = await Promise.all([backend.admin, second].map(async account => {
    const panel = await (await browser.newContext({ baseURL: backend.url })).newPage();
    await login(panel, account, '#/tamanhos');
    return panel;
  }));
  const open = (panel, slug) => item(panel, slug).getByRole('button', { name: /^Editar/ }).click();
  await Promise.all([open(panels[0], '300'), open(panels[1], '500')]);
  await panels[0].getByLabel('Preço (R$)').fill('22');
  await panels[1].getByLabel('Preço (R$)').fill('33');
  await Promise.all(panels.map(panel => panel.getByRole('button', { name: 'Salvar' }).click()));
  for (const panel of panels) await expect(panel.locator('#dialog')).toBeHidden();
  // No mesmo item, o segundo a salvar é avisado e nada é sobrescrito.
  await panels[1].reload();
  await Promise.all(panels.map(panel => open(panel, '300')));
  await panels[0].getByLabel('Preço (R$)').fill('23');
  await panels[0].getByRole('button', { name: 'Salvar' }).click();
  await expect(panels[0].locator('#dialog')).toBeHidden();
  await panels[1].getByLabel('Preço (R$)').fill('99');
  await panels[1].getByRole('button', { name: 'Salvar' }).click();
  await expect(panels[1].getByRole('alert')).toContainText('alterado por outra pessoa');
  await nextCheck(page);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 23,00');
  await expect(page.locator('[data-size-id="500"]')).toContainText('R$ 33,00');
  for (const panel of panels) await panel.context().close();
});

test('finalizar confere de novo: preço mudado e item oculto param o pedido', async ({ page, context, backend }) => {
  await context.route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp' }));
  await openStore(page);
  await page.locator('[data-product-order="tradicional"]').click();
  await page.locator('#add-custom-order').click();
  await page.locator('#cart-toggle').click();
  await expect(page.locator('#cart-total')).toHaveText('R$ 40,00');

  // A página ainda mostra o preço antigo quando o cliente toca em finalizar.
  await backend.query("update sizes set price = 24 where slug = '300'");
  let popup = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  await expect.poll(async () => (await popup).isClosed()).toBe(true);
  await expect(page.locator('#cart-notice')).toBeVisible();
  await expect(page.locator('#cart-total')).toHaveText('R$ 48,00');

  await backend.query("update addons set is_active = false where slug = 'morango'");
  popup = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  await expect.poll(async () => (await popup).isClosed()).toBe(true);
  await expect(page.locator('[data-cart-issue]')).toContainText('Morangos frescos ficou indisponível');
  await expect(page.locator('#cart-checkout')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#cart-total')).toHaveText('R$ 24,00');
  await page.getByRole('button', { name: 'Substituir item do copo 2' }).click();
  await page.locator('[data-edit-missing="toppings"]').click();
  await page.locator('#cart-edit-save').click();

  popup = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  await (await popup).waitForURL(/wa\.me\/5579998523375/);
  const message = new URL((await popup).url()).searchParams.get('text');
  expect(message).toContain('Valor total: R$ 48,00');
  expect(message).not.toMatch(/Morangos|sem conferência/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('acai-do-morada:cart:v1')).length)).toBe(2);

  // Também no botão do montador e no link direto do produto.
  await page.locator('#cart-close').click();
  await backend.query("update sizes set price = 25 where slug = '300'");
  popup = page.waitForEvent('popup');
  await page.locator('#whatsapp-checkout-btn').click();
  await expect.poll(async () => (await popup).isClosed()).toBe(true);
  await expect(page.locator('#summary-total')).toHaveText('R$ 25,00');
  await backend.query("update products set is_active = false where slug = 'tradicional'");
  popup = page.waitForEvent('popup');
  await page.locator('[data-product-whatsapp="tradicional"]').click();
  await expect.poll(async () => (await popup).isClosed()).toBe(true);
  await expect(page.locator('[data-product-whatsapp="tradicional"]')).toHaveCount(0);
});

test('Supabase fora do ar: usa a última cópia, avisa, finaliza e se recupera', async ({ page, context, backend }) => {
  await context.route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp' }));
  await openStore(page);
  await expect.poll(() => savedCatalog(page)).toBeTruthy();
  expect(await savedCatalog(page)).not.toMatch(/token|chave|@|admin/i);
  await expect(page.locator('#catalog-stale')).toBeHidden();
  backend.network.mode = 'down';
  await page.reload();
  await expect(page.locator('#catalog-stale')).toBeVisible();
  await expect(page.locator('#products-grid article')).toHaveCount(4);
  await page.locator('[data-product-order="tradicional"]').click();
  await page.locator('#cart-toggle').click();
  const popup = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  await (await popup).waitForURL(/wa\.me/);
  const message = new URL((await popup).url()).searchParams.get('text');
  expect(message).toMatch(/Valor total: R\$ 20,00\nPreços vistos no site em .+, sem conferência agora\.\nAguardo confirmação!$/);
  backend.network.mode = 'ok';
  await nextCheck(page);
  await expect(page.locator('#catalog-stale')).toBeHidden();
});

test('primeira visita: carregando, erro com nova tentativa e carrinho guardado', async ({ page, backend }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('acai-do-morada:cart:v1')) localStorage.setItem('acai-do-morada:cart:v1', JSON.stringify([{ id: 'a', order: { sizeId: '500', quantity: 1, toppings: ['banana'], addons: [] }, labels: { size: '500 ml', toppings: { banana: 'Banana em rodelas' } } }]));
  });
  backend.network.mode = 'hang';
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('#products-grid .motion-safe\\:animate-pulse')).toHaveCount(4);
  await expect(page.locator('#catalog-loading')).toHaveText('Carregando o cardápio…');
  await expect(page.locator('#monte-seu-acai')).toBeHidden();
  await expect(page.locator('#catalog-error')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#cardapio')).toBeHidden();
  await expect(page.locator('#store-paused')).toBeHidden();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
  await page.locator('#cart-toggle').click();
  await expect(page.locator('#cart-items article')).toContainText('Açaí de 500 ml');
  await expect(page.locator('[data-cart-issue]')).toHaveCount(0);
  await expect(page.locator('#cart-blocked')).toContainText('Seu carrinho está guardado');
  await expect(page.locator('#cart-checkout')).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  backend.network.mode = 'ok';
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('#products-grid article')).toHaveCount(4);
  await expect(page.locator('#catalog-error')).toBeHidden();
  await page.locator('#cart-toggle').click();
  await expect(page.locator('#cart-total')).toHaveText('R$ 30,00');
});

test('loja sem produtos, sem tamanhos e com foto quebrada continua de pé', async ({ page, backend }) => {
  await backend.query('delete from products');
  await page.goto('/#monte-seu-acai');
  await expect(page.locator('#size-options button')).toHaveCount(2);
  await expect(page.locator('#monte-seu-acai')).toBeInViewport();
  await expect(page.locator('#cardapio')).toBeHidden();
  await backend.query('update sizes set is_active = false');
  await page.reload();
  await expect(page.locator('#store-paused')).toBeVisible();
  await expect(page.locator('#monte-seu-acai')).toBeHidden();
  await backend.query("update sizes set is_active = true where slug = '300'");
  await backend.query("insert into products (slug, name, is_active, image_path) values ('sem-foto', '<b>Nome</b>', true, 'products/00000000-0000-4000-8000-000000000001.webp')");
  await page.reload();
  const card = page.locator('#products-grid article');
  await expect(card).toContainText('<b>Nome</b>');
  await card.scrollIntoViewIfNeeded();
  await expect(card.locator('img')).toHaveCount(0);
});

test('sessão do painel não vaza para a loja nem para o armazenamento permanente', async ({ page, backend }) => {
  await login(page, backend.admin);
  const headers = [];
  page.on('request', request => { if (request.url().includes('get_store_catalog')) headers.push(request.headers()); });
  await page.goto('/');
  await expect(page.locator('#size-options button')).toHaveCount(2);
  expect(headers.length).toBeGreaterThan(0);
  for (const sent of headers) expect(sent.authorization).toBeUndefined();
  const stored = await page.evaluate(async () => {
    const found = [JSON.stringify(localStorage)];
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) found.push(request.url);
    return found.join('\n');
  });
  expect(stored).not.toMatch(/access_token|refresh_token|rest\/v1|auth\/v1/);
});

test('teclado não perde o lugar quando o cardápio muda', async ({ page, backend }) => {
  await openStore(page);
  await page.locator('[data-topping="granola"]').focus();
  await backend.query("update sizes set price = 26 where slug = '300'");
  await nextCheck(page);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 26,00');
  await expect(page.locator('[data-topping="granola"]')).toBeFocused();
});

test('preço alterado na página Preços chega à loja aberta e ao pedido', async ({ page, context, backend }) => {
  await openStore(page);
  await expect(page.locator('#summary-total')).toHaveText('R$ 20,00');
  const panel = await context.newPage();
  await login(panel, backend.admin, '#/precos');
  for (const [slug, price, shown] of [['300', '21,90', 'R$ 21,90'], ['granola', '3,05', 'R$ 3,05']]) {
    await panel.locator(`[data-price="${slug}"]`).getByRole('button').click();
    await panel.getByLabel('Preço (R$)').fill(price);
    await panel.getByRole('button', { name: 'Salvar' }).click();
    await expect(panel.locator(`[data-price="${slug}"]`)).toContainText(shown);
  }
  await nextCheck(page);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 21,90');
  await expect(page.locator('[data-size-id="300"]')).toContainText('3 acompanhamentos inclusos');
  await expect(page.locator('[data-size-id="500"]')).toContainText('R$ 30,00');
  await expect(page.locator('[data-topping="granola"]')).toContainText('R$ 3,05');
  await expect(page.locator('#summary-total')).toHaveText('R$ 21,90');
  expect(new URL(await page.locator('#whatsapp-checkout-btn').getAttribute('href')).searchParams.get('text')).toContain('21,90');
});
