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
  for (const image of await page.locator('img').all()) {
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
  expect(await page.locator('img').count()).toBe(19);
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
  const favicon = page.locator('link[rel="icon"]');
  await expect(favicon).toHaveAttribute('type', 'image/png');
  await expect(favicon).toHaveAttribute('sizes', '1254x1254');
  const faviconUrl = new URL(await favicon.getAttribute('href'), page.url());
  expect(faviconUrl.pathname).toMatch(/\/images\/logo-acai-do-morada(?:-[A-Za-z0-9_-]+)?\.png$/);
  const response = await page.request.get(faviconUrl.href);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/png');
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
  } finally { child.kill(); }
});

test('cada produto e botão de contato tem mensagem própria', async ({ page, context }) => {
  await page.goto('/');
  const products = ['Açaí Tradicional', 'Açaí com Banana e Morango', 'Açaí Especial', 'Açaí Crocante'];
  for (const [index, product] of products.entries()) {
    const link = page.locator('[data-product-order]').nth(index);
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
