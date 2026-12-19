import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';

const whatsapp = 'https://wa.me/5579998523375';

test('produtos, imagens, links e fontes são carregados sem erro', async ({ page }) => {
  const errors = [];
  const failures = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  await page.goto('/');
  await expect(page.locator('#products-grid article')).toHaveCount(4);
  await expect(page.locator('#ingredients-grid article')).toHaveCount(11);
  for (const image of await page.locator('body > div:first-child img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  const fonts = await page.evaluate(async () => {
    const families = ['16px Alata', '16px "Instrument Sans"', '16px "Material Symbols Outlined"'];
    await Promise.all(families.map(family => document.fonts.load(family)));
    await document.fonts.ready;
    return families.map(family => document.fonts.check(family));
  });
  expect(fonts).toEqual([true, true, true]);
  expect(await page.locator('body > div:first-child img').count()).toBe(19);
  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
  for (const link of await page.locator('a').all()) {
    const href = await link.getAttribute('href');
    expect(href).not.toBe('#');
    if (href.startsWith('#')) await expect(page.locator(href)).toHaveCount(1);
    if (href.startsWith(whatsapp)) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(new URL(href).searchParams.get('text')).toBeTruthy();
    }
  }
  const footer = page.locator('body > div > footer');
  await expect(footer).toContainText('Rua B, 1523');
  await expect(footer).toContainText('(79) 99852-3375');
  await expect(footer).not.toContainText('Rua das Palmeiras');
  await expect(footer).not.toContainText('@acaidomorada');
});

test('logo oficial carrega no cabeçalho, rodapé e favicon sem distorção', async ({ page }) => {
  await page.goto('/');
  const logos = page.locator('header img, body > div > footer img');
  await expect(logos).toHaveCount(2);
  for (const logo of await logos.all()) {
    await logo.scrollIntoViewIfNeeded();
    await expect.poll(() => logo.evaluate(image => image.complete && image.naturalWidth === 1254 && image.naturalHeight === 1254)).toBe(true);
    const proportions = await logo.evaluate(image => ({ width: image.clientWidth, height: image.clientHeight, fit: getComputedStyle(image).objectFit }));
    expect(proportions.width).toBe(proportions.height);
    expect(proportions.fit).toBe('contain');
    expect(new URL(await logo.getAttribute('src'), page.url()).pathname).toMatch(/\/images\/logo-acai-do-morada(?:-[A-Za-z0-9_-]+)?\.png$/);
  }
  expect(await logos.first().evaluate(image => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, 1, 1).data[3];
  })).toBe(0);
  const favicon = page.locator('link[rel="icon"][sizes="1254x1254"]');
  await expect(favicon).toHaveAttribute('type', 'image/png');
  await expect(favicon).toHaveAttribute('sizes', '1254x1254');
  const faviconUrl = new URL(await favicon.getAttribute('href'), page.url());
  expect(faviconUrl.pathname).toMatch(/\/images\/logo-acai-do-morada(?:-[A-Za-z0-9_-]+)?\.png$/);
  const response = await page.request.get(faviconUrl.href);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
  for (const path of ['favicon.ico', 'favicon.png', 'apple-touch-icon.png']) {
    const icon = await page.request.get(new URL(path, page.url()).href);
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toMatch(path.endsWith('.ico') ? /image\/x-icon/ : /image\/png/);
  }
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('sizes', '180x180');
  expect(await page.locator('header img').getAttribute('src')).toBe(await favicon.getAttribute('href'));
  expect(await page.locator('body > div > footer img').getAttribute('src')).toBe(await favicon.getAttribute('href'));
});

test('caminhos relativos funcionam sob um subdiretório do GitHub Pages', async ({ page }, testInfo) => {
  const port = testInfo.project.name === 'webkit' ? '4175' : '4174';
  const child = spawn(process.execPath, ['scripts/server.mjs'], { env: { ...process.env, PORT: port, BASE_PATH: '/acai-do-morada' }, stdio: 'ignore' });
  try {
    await expect.poll(async () => {
      try { return (await page.request.get(`http://127.0.0.1:${port}/acai-do-morada/`)).status(); }
      catch { return 0; }
    }).toBe(200);
    await page.goto(`http://127.0.0.1:${port}/acai-do-morada/`);
    await expect(page.locator('#products-grid article')).toHaveCount(4);
    await expect.poll(() => page.locator('img').first().evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    expect(await page.locator('#summary-total').textContent()).toBe('R$ 21,90');
    expect((await page.request.get(`http://127.0.0.1:${port}/acai-do-morada/fonts/alata.woff2`)).status()).toBe(200);
    expect((await page.request.get(`http://127.0.0.1:${port}/acai-do-morada/images/logo-acai-do-morada.png`)).status()).toBe(200);
    expect((await page.request.get(`http://127.0.0.1:${port}/acai-do-morada/favicon.ico`)).status()).toBe(200);
  } finally { child.kill(); }
});

test('carrinho vazio, adição, edição independente, remoção, persistência e WhatsApp', async ({ page, context }) => {
  await page.goto('/');
  const toggle = page.locator('#cart-toggle');
  await toggle.click();
  await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
  await page.getByRole('button', { name: 'Explorar cardápio' }).click();
  await page.getByRole('button', { name: 'Quero esse: Açaí Tradicional' }).click();
  await page.locator('#cart-close').click();
  await page.locator('[data-size-id="300"]').click();
  await page.locator('#add-custom-order').click();
  await expect(page.locator('#cart-items article')).toHaveCount(2);
  await expect(page.locator('#cart-total')).toHaveText('R$ 32,80');
  await page.locator('#cart-close').click();
  await page.locator('[data-size-id="500"]').click();
  await page.locator('#add-custom-order').click();
  await page.locator('#cart-close').click();
  await page.locator('[data-topping="morango"]').click();
  await page.locator('[data-topping="chocobol"]').click();
  await page.locator('#add-custom-order').click();
  await expect(page.locator('#cart-items article')).toHaveCount(4);
  await expect(page.locator('#cart-count')).toHaveText('4');
  const cards = page.locator('#cart-items article');
  await cards.nth(2).getByRole('button', { name: 'Editar copo 3' }).click();
  await expect(page.locator('#cart-edit-dialog')).toBeVisible();
  await page.locator('#cart-edit-toppings [data-edit-topping="banana"]').click();
  await page.locator('#cart-edit-toppings [data-edit-topping="granola"]').click();
  await page.locator('#cart-edit-toppings [data-edit-topping-quantity="granola"][data-delta="1"]').click();
  await page.locator('#cart-edit-increase').click();
  await page.locator('#cart-edit-save').click();
  await expect(cards.nth(2)).toContainText('Granola ×2');
  await expect(cards.nth(2)).toContainText('R$ 48,80');
  await expect(cards.nth(3)).toContainText('Chocobol');
  await expect(cards.nth(3)).not.toContainText('Granola');
  await expect(page.locator('#cart-total')).toHaveText('R$ 103,50');
  await page.reload();
  await expect(page.locator('#cart-count')).toHaveText('5');
  await toggle.click();
  await expect(cards).toHaveCount(4);
  const checkout = new URL(await page.locator('#cart-checkout').getAttribute('href'));
  expect(checkout.origin + checkout.pathname).toBe(whatsapp);
  const message = checkout.searchParams.get('text');
  expect(message).toContain('Copo 1: Açaí Tradicional (500 ml)');
  expect(message).toContain('Copo 2: Açaí de 300 ml');
  expect(message).toContain('Quantidade de açaí: 1000 g');
  expect(message).toContain('Granola (quantidade: 2 por copo)');
  expect(message).toContain('Subtotal do copo: R$ 48,80');
  expect(message).toContain('Valor total: R$ 103,50');
  await context.route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp' }));
  const popupPromise = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  const popup = await popupPromise;
  expect(popup.url()).toContain('wa.me/5579998523375');
  await popup.close();
  await cards.nth(0).getByRole('button', { name: 'Remover copo 1' }).click();
  await expect(cards).toHaveCount(3);
  await expect(page.locator('#cart-total')).toHaveText('R$ 86,60');
  await page.locator('#cart-clear').click();
  await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
  await expect(page.locator('#cart-count')).toBeHidden();
  await page.reload();
  await expect(page.locator('#cart-count')).toBeHidden();
  await toggle.click();
  await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
});

test('carrinho e edição são acessíveis no mobile e fecham por Escape', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quero esse: Açaí Especial' }).click();
  const drawer = page.locator('#cart-drawer');
  expect(await drawer.evaluate(element => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }))).toEqual({ width: 320, height: 740 });
  await page.getByRole('button', { name: 'Editar copo 1' }).click();
  await expect(page.locator('#cart-edit-title')).toContainText('Açaí Especial');
  await page.locator('#cart-edit-toppings [data-edit-topping="morango"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cart-edit-overlay')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Editar copo 1' })).toBeFocused();
  await expect(page.locator('#cart-items')).toContainText('Morangos frescos');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cart-overlay')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Quero esse: Açaí Especial' })).toBeFocused();
});

test('cada produto e botão de contato tem mensagem própria', async ({ page, context }) => {
  await page.goto('/');
  const products = ['Açaí Tradicional', 'Açaí com Banana e Morango', 'Açaí Especial', 'Açaí Crocante'];
  for (const [index, product] of products.entries()) {
    const link = page.locator('[data-product-whatsapp]').nth(index);
    const url = new URL(await link.getAttribute('href'));
    expect(url.origin + url.pathname).toBe(whatsapp);
    expect(url.searchParams.get('text')).toContain(product);
    expect(url.searchParams.get('text')).toMatch(/R\$ \d+,\d{2}/);
  }
  const messages = await page.locator('[data-whatsapp]').evaluateAll(links => links.map(link => new URL(link.href).searchParams.get('text')));
  expect(messages).toHaveLength(4);
  expect(new Set(messages).size).toBe(4);
  await context.route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp' }));
  const popupPromise = page.waitForEvent('popup');
  await page.locator('[data-whatsapp="hero"]').click();
  const popup = await popupPromise;
  expect(popup.url()).toContain('wa.me/5579998523375');
  await popup.close();
  await expect(page).toHaveURL('/');
});

test('personalização atualiza preço, resumo e URL final', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#summary-total')).toHaveText('R$ 21,90');
  await expect(page.locator('#qty-decrease')).toBeDisabled();
  for (const [id, price] of [['300', 'R$ 15,90'], ['500', 'R$ 21,90'], ['700', 'R$ 27,90']]) {
    await page.locator(`[data-size-id="${id}"]`).click();
    await expect(page.locator('#summary-size')).toHaveText(`${id} ml`);
    await expect(page.locator('#summary-total')).toHaveText(price);
    const url = new URL(await page.locator('#whatsapp-checkout-btn').getAttribute('href'));
    expect(url.searchParams.get('text')).toContain(`Produto: Açaí de ${id} ml`);
  }
  await page.locator('[data-topping="chocobol"]').click();
  await page.locator('[data-addon="avela-extra"]').check();
  await page.locator('[data-addon="kit"]').check();
  await page.locator('#qty-increase').click();
  await expect(page.locator('#summary-total')).toHaveText('R$ 69,80');
  await expect(page.locator('#summary-toppings')).toContainText('Chocobol');
  await expect(page.locator('#summary-addons')).toContainText('Colher extra + guardanapo');
  const url = new URL(await page.locator('#whatsapp-checkout-btn').getAttribute('href'));
  expect(url.searchParams.get('text')).toContain('Quantidade: 2');
  expect(url.searchParams.get('text')).toContain('- Chocobol');
  expect(url.searchParams.get('text')).toContain('- Creme de avelã extra');
  expect(url.searchParams.get('text')).toContain('R$ 69,80');
  await page.locator('[data-topping="chocobol"]').click();
  await page.locator('[data-addon="avela-extra"]').uncheck();
  await page.locator('[data-addon="kit"]').uncheck();
  await page.locator('#qty-decrease').click();
  await expect(page.locator('#summary-total')).toHaveText('R$ 27,90');
  for (const id of ['banana', 'morango', 'leite-po']) await page.locator(`[data-topping="${id}"]`).click();
  await expect(page.locator('#summary-toppings')).toHaveText('Nenhum acompanhamento selecionado');
  await expect(page.locator('#summary-addons')).toHaveText('Nenhum complemento extra');
  await expect(page.locator('#qty-decrease')).toBeDisabled();
});

for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
  test(`layout e menu em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('#products-grid article')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    if (viewport.width < 768) {
      const menu = page.locator('#mobile-menu-toggle');
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#mobile-menu')).toBeVisible();
      await page.locator('#mobile-menu a[href="#delivery"]').click();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#mobile-menu')).toBeHidden();
      await expect(page).toHaveURL(/#delivery$/);
      await menu.click();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
    } else {
      await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
    }
    await page.locator('#monte-seu-acai').scrollIntoViewIfNeeded();
    await expect(page.locator('#whatsapp-checkout-btn')).toBeVisible();
  });
}
