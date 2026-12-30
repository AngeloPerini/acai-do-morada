import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

const whatsapp = 'https://wa.me/5579998523375';
const textOf = async link => new URL(await link.getAttribute('href')).searchParams.get('text');

// Serve os módulos sem empacotar para poder trocar o catálogo com a página aberta.
async function openModules(page) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
  await page.route('http://modules.test/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    try { return route.fulfill({ contentType: types[extname(path)], body: readFileSync(resolve('dist', path)) }); }
    catch { return route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto('http://modules.test/');
  await expect(page.locator('#size-options button').first()).toBeVisible();
}
const applyChange = (page, change) => page.evaluate(async code => {
  const { applyCatalog } = await import('/app.js');
  const data = await import('/data.js');
  const source = structuredClone({ categories: data.categories, products: data.products, sizes: data.sizes, toppings: data.toppings, addons: data.addons });
  new Function('source', code)(source);
  applyCatalog(source);
}, change);

test('produtos, imagens, links e fontes são carregados sem erro', async ({ page }) => {
  const errors = [];
  const failures = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  await page.goto('/');
  await expect(page.locator('#products-grid article')).toHaveCount(4);
  await expect(page.locator('#ingredients-grid article')).toHaveCount(11);
  const images = page.locator('body > div:first-child img');
  await expect(images).toHaveCount(19);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true);
  }
  const fonts = await page.evaluate(async () => {
    const families = ['16px Alata', '16px "Instrument Sans"', '16px "Material Symbols Outlined"'];
    await Promise.all(families.map(family => document.fonts.load(family)));
    return families.map(family => document.fonts.check(family));
  });
  expect(fonts).toEqual([true, true, true]);
  expect(errors).toEqual([]);
  expect(failures).toEqual([]);
  for (const link of await page.locator('a:not([hidden])').all()) {
    const href = await link.getAttribute('href');
    expect(href).not.toBe('#');
    if (href.startsWith('#')) await expect(page.locator(href)).toHaveCount(1);
    if (href.startsWith('https://wa.me')) {
      expect(href.startsWith(whatsapp)).toBe(true);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(new URL(href).searchParams.get('text')).toBeTruthy();
    }
  }
  const footer = page.locator('body > div > footer');
  await expect(footer).toContainText('Rua B, 1523');
  await expect(footer).toContainText('(79) 99852-3375');
  for (const sample of ['Rua das Palmeiras', '@acaidomorada', '99999-9999', 'Terça a Domingo']) await expect(page.locator('body')).not.toContainText(sample);
});

test('preços oficiais e itens ocultos', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#size-options button')).toHaveCount(2);
  await expect(page.locator('[data-size-id="300"]')).toContainText('R$ 20,00');
  await expect(page.locator('[data-size-id="300"]')).toContainText('3 acompanhamentos inclusos');
  await expect(page.locator('[data-size-id="500"]')).toContainText('R$ 30,00');
  await expect(page.locator('[data-size-id="500"]')).toContainText('4 acompanhamentos inclusos');
  await expect(page.locator('#addons-step')).toBeHidden();
  await expect(page.locator('body > div:first-child')).not.toContainText('700 ml');
  await expect(page.locator('#ingredients-more')).toBeHidden();
});

test('logo oficial carrega no cabeçalho e rodapé sem distorção', async ({ page }) => {
  await page.goto('/');
  const logos = page.locator('.brand-logo');
  await expect(logos).toHaveCount(2);
  for (const logo of await logos.all()) {
    await logo.scrollIntoViewIfNeeded();
    await expect.poll(() => logo.evaluate(image => image.complete && image.naturalWidth === 256 && image.naturalHeight === 256)).toBe(true);
    const box = await logo.evaluate(image => ({ width: image.clientWidth, height: image.clientHeight, fit: getComputedStyle(image).objectFit }));
    expect(box.width).toBe(box.height);
    expect(box.fit).toBe('contain');
  }
});

test('PWA: manifesto, ícones, Service Worker e cache no subdiretório do GitHub Pages', async ({ page, context }, testInfo) => {
  const port = testInfo.project.name === 'webkit' ? '4175' : '4174';
  const base = `http://127.0.0.1:${port}/acai-do-morada/`;
  const child = spawn(process.execPath, ['scripts/server.mjs'], { env: { ...process.env, PORT: port, BASE_PATH: '/acai-do-morada' }, stdio: 'ignore' });
  try {
    await expect.poll(async () => { try { return (await page.request.get(base)).status(); } catch { return 0; } }).toBe(200);
    await page.goto(base);
    await expect(page.locator('#products-grid article')).toHaveCount(4);
    await expect(page.locator('#summary-total')).toHaveText('R$ 20,00');

    const manifestUrl = new URL(await page.locator('link[rel="manifest"]').getAttribute('href'), base).href;
    const manifest = await (await page.request.get(manifestUrl)).json();
    expect(new URL(manifest.start_url, manifestUrl).href).toBe(base);
    expect(new URL(manifest.scope, manifestUrl).href).toBe(base);
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map(item => `${item.sizes} ${item.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const item of [...manifest.icons, { src: 'apple-touch-icon.png', sizes: '180x180' }]) {
      const size = await page.evaluate(async url => { const image = new Image(); image.src = url; await image.decode(); return `${image.naturalWidth}x${image.naturalHeight}`; }, new URL(item.src, manifestUrl).href);
      expect(size).toBe(item.sizes);
    }

    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe(base);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await page.evaluate(async () => {
      await caches.open('outro-site');
      await fetch('admin/').catch(() => {});
      await fetch('images/produto-tradicional.webp', { headers: { Authorization: 'Bearer teste' } });
      await fetch('images/produto-especial.webp');
    });
    const cached = () => page.evaluate(async () => {
      const urls = [];
      for (const name of await caches.keys()) if (name.startsWith('acai-do-morada:')) for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
      return urls;
    });
    await expect.poll(async () => (await cached()).some(url => url.endsWith('produto-especial.webp'))).toBe(true);
    const urls = await cached();
    expect(urls.every(url => url.startsWith(base) && !url.includes('/admin'))).toBe(true);
    expect(await page.evaluate(() => caches.has('outro-site'))).toBe(true);

    // A recarga sem conexão é verificada só no Chromium.
    if (testInfo.project.name === 'chromium') {
      await page.locator('[data-product-order="tradicional"]').click();
      child.kill();
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator('#products-grid article')).toHaveCount(4);
      await expect(page.locator('#cart-count')).toHaveText('1');
      await expect(page.locator('#offline-notice')).toBeVisible();
      await context.setOffline(false);
      await expect(page.locator('#offline-notice')).toBeHidden();
    }
  } finally { child.kill(); }
});

test('convite de instalação aparece no Android e a ajuda no iPhone', async ({ browser }) => {
  const android = await browser.newPage();
  await android.goto('http://127.0.0.1:4173/');
  await expect(android.locator('#install-app')).toBeHidden();
  await android.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.prompted = true; };
    window.dispatchEvent(event);
  });
  await android.locator('#install-app').click();
  expect(await android.evaluate(() => window.prompted)).toBe(true);
  await expect(android.locator('#install-app')).toBeHidden();
  await android.close();

  const context = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });
  const iphone = await context.newPage();
  await iphone.goto('http://127.0.0.1:4173/');
  await iphone.locator('#install-app').click();
  await expect(iphone.locator('#install-help')).toContainText('Adicionar à Tela de Início');
  await context.close();
});

test('carrinho vazio, adição, edição independente, remoção, persistência e WhatsApp', async ({ page, context }) => {
  await page.goto('/');
  const toggle = page.locator('#cart-toggle');
  await toggle.click();
  await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
  await page.getByRole('button', { name: 'Explorar cardápio' }).click();
  await page.getByRole('button', { name: 'Quero esse: Açaí Tradicional' }).click();
  await expect(page.locator('#toast')).toContainText('Adicionado ao carrinho!');
  await expect(page.locator('#cart-overlay')).toBeHidden();
  await page.locator('#add-custom-order').click();
  await page.locator('[data-size-id="500"]').click();
  await page.locator('#add-custom-order').click();
  await page.locator('[data-topping="morango"]').click();
  await page.locator('[data-topping="chocobol"]').click();
  await page.locator('#add-custom-order').click();
  await expect(page.locator('#cart-count')).toHaveText('4');
  await toggle.click();
  const cards = page.locator('#cart-items article');
  await expect(cards).toHaveCount(4);
  await expect(page.locator('#cart-total')).toHaveText('R$ 100,00');
  await cards.nth(2).getByRole('button', { name: 'Editar copo 3' }).click();
  await page.locator('[data-edit-topping="banana"]').click();
  await page.locator('[data-edit-topping="granola"]').click();
  for (let count = 0; count < 2; count++) await page.locator('[data-edit-topping-quantity="granola"][data-delta="1"]').click();
  await page.locator('#cart-edit-increase').click();
  await expect(page.locator('#cart-edit-total')).toHaveText('R$ 65,00');
  await page.locator('#cart-edit-save').click();
  await expect(cards.nth(2)).toContainText('Granola ×3');
  await expect(cards.nth(2)).toContainText('R$ 65,00');
  await expect(cards.nth(3)).not.toContainText('Granola');
  await expect(page.locator('#cart-total')).toHaveText('R$ 135,00');
  await page.reload();
  await expect(page.locator('#cart-count')).toHaveText('5');
  await toggle.click();
  await expect(cards).toHaveCount(4);
  const message = await textOf(page.locator('#cart-checkout'));
  for (const part of ['Copo 1: Açaí Tradicional (300 ml)', 'Copo 2: Açaí de 300 ml', 'Quantidade de açaí: 1000 g', 'Granola (quantidade: 3 por copo)', 'Subtotal do copo: R$ 65,00', 'Valor total: R$ 135,00']) expect(message).toContain(part);
  await context.route('https://wa.me/**', route => route.fulfill({ status: 200, body: 'WhatsApp' }));
  const popupPromise = page.waitForEvent('popup');
  await page.locator('#cart-checkout').click();
  const popup = await popupPromise;
  await popup.waitForURL(/wa\.me\/5579998523375/);
  await popup.close();
  await cards.nth(0).getByRole('button', { name: 'Remover copo 1' }).click();
  await expect(cards).toHaveCount(3);
  await expect(page.locator('#cart-total')).toHaveText('R$ 115,00');
  await page.locator('#cart-clear').click();
  await expect(page.getByText('Seu carrinho está vazio')).toBeVisible();
  await page.reload();
  await expect(page.locator('#cart-count')).toBeHidden();
});

test('carrinho e edição são acessíveis no mobile e fecham por Escape', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Quero esse: Açaí Especial' }).click();
  await page.locator('#cart-toggle').click();
  const drawer = page.locator('#cart-drawer');
  expect(await drawer.evaluate(element => [element.getBoundingClientRect().width, element.getBoundingClientRect().height, element.scrollWidth])).toEqual([320, 740, 320]);
  await page.getByRole('button', { name: 'Editar copo 1' }).click();
  await expect(page.locator('#cart-edit-title')).toContainText('Açaí Especial');
  await page.locator('[data-edit-topping="morango"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#cart-edit-overlay')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Editar copo 1' })).toBeFocused();
  await expect(page.locator('#cart-items')).toContainText('Morangos frescos');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cart-overlay')).toBeHidden();
  await expect(page.locator('#cart-toggle')).toBeFocused();
});

test('cada produto e botão de contato tem mensagem própria', async ({ page }) => {
  await page.goto('/');
  for (const [index, product] of ['Açaí Tradicional', 'Açaí com Banana e Morango', 'Açaí Especial', 'Açaí Crocante'].entries()) {
    const message = await textOf(page.locator('[data-product-whatsapp]').nth(index));
    expect(message).toContain(product);
    expect(message).toMatch(/a partir de R\$ \d+,\d{2}/);
  }
  const messages = await page.locator('[data-whatsapp]').evaluateAll(links => links.map(link => new URL(link.href).searchParams.get('text')));
  expect(new Set(messages).size).toBe(4);
});

test('personalização atualiza preço, resumo e URL final', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#summary-total')).toHaveText('R$ 20,00');
  await expect(page.locator('#toppings-policy')).toHaveText('Até 3 inclusos • extras + R$ 2,50');
  await page.locator('[data-topping="chocobol"]').click();
  await expect(page.locator('#summary-total')).toHaveText('R$ 22,50');
  await page.locator('[data-size-id="500"]').click();
  await expect(page.locator('#toppings-policy')).toHaveText('Até 4 inclusos • extras + R$ 2,50');
  await expect(page.locator('#summary-size')).toHaveText('500 ml');
  await expect(page.locator('#summary-total')).toHaveText('R$ 30,00');
  await page.locator('[data-topping-quantity="chocobol"][data-delta="1"]').click();
  await page.locator('#qty-increase').click();
  await expect(page.locator('#summary-total')).toHaveText('R$ 65,00');
  await expect(page.locator('#summary-toppings')).toContainText('Chocobol ×2');
  const message = await textOf(page.locator('#whatsapp-checkout-btn'));
  for (const part of ['Produto: Açaí de 500 ml', 'Quantidade: 2', '- Chocobol (quantidade: 2)', 'R$ 65,00']) expect(message).toContain(part);
  for (const id of ['banana', 'morango', 'leite-po', 'chocobol']) await page.locator(`[data-topping="${id}"]`).click();
  await expect(page.locator('#summary-toppings')).toHaveText('Nenhum acompanhamento selecionado');
});

test('ocultar itens com a página aberta reorganiza a loja e preserva o carrinho', async ({ page }) => {
  await openModules(page);
  await page.locator('[data-size-id="500"]').click();
  await page.locator('#add-custom-order').click();
  await page.locator('[data-product-order="tradicional"]').click();
  await page.locator('[data-size-id="500"]').click();
  await applyChange(page, `
    source.sizes.find(item => item.id === '500').active = false;
    source.products = source.products.filter(item => item.id !== 'tradicional');
    source.toppings = source.toppings.filter(item => item.id !== 'morango');
  `);
  await expect(page.locator('#size-options button')).toHaveCount(1);
  await expect(page.locator('#summary-size')).toHaveText('300 ml');
  await expect(page.locator('#summary-toppings')).not.toContainText('Morangos');
  await expect(page.locator('#products-grid article')).toHaveCount(3);
  await expect(page.locator('[data-product-unavailable]')).toHaveCount(2);
  await page.locator('#cart-toggle').click();
  const cards = page.locator('#cart-items article');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0).locator('[data-cart-issue]')).toContainText('O tamanho 500 ml, Morangos frescos ficaram indisponíveis');
  await expect(cards.nth(1).locator('[data-cart-issue]')).toContainText('Açaí Tradicional ficou indisponível');
  await expect(page.locator('#cart-blocked')).toBeVisible();
  expect(await page.locator('#cart-checkout').getAttribute('href')).toBeNull();
  await cards.nth(0).getByRole('button', { name: 'Substituir item do copo 1' }).click();
  await expect(page.locator('#cart-edit-save')).toBeDisabled();
  await page.locator('[data-edit-size="300"]').click();
  await page.locator('[data-edit-missing="toppings"]').click();
  await page.locator('#cart-edit-save').click();
  await expect(cards.nth(0).locator('[data-cart-issue]')).toHaveCount(0);
  await cards.nth(1).getByRole('button', { name: 'Substituir item do copo 2' }).click();
  await page.locator('[data-edit-product="crocante"]').click();
  await page.locator('#cart-edit-save').click();
  await expect(cards.nth(1)).toContainText('Açaí Crocante');
  await expect(page.locator('#cart-blocked')).toBeHidden();
  await expect(page.locator('#cart-total')).toHaveText('R$ 40,00');
  expect(await textOf(page.locator('#cart-checkout'))).toContain('Valor total: R$ 40,00');
});

test('layout aceita qualquer quantidade de itens, inclusive zero', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openModules(page);
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const count of [1, 2, 3, 5, 14]) {
      await applyChange(page, `
        const many = (list, prefix) => Array.from({ length: ${count} }, (_, index) => ({ ...list[index % list.length], id: prefix + index, active: true, toppings: [], image: index % 2 ? null : list[index % list.length].image }));
        source.products = many(source.products, 'p');
        source.toppings = many(source.toppings, 't');
        source.sizes = many(source.sizes.slice(0, 2), 's');
      `);
      await expect(page.locator('#products-grid article')).toHaveCount(count);
      await expect(page.locator('#ingredients-more')).toBeVisible({ visible: count > 12 });
      const layout = await page.evaluate(() => {
        const grid = document.querySelector('#products-grid');
        const boxes = [...grid.children].map(child => child.getBoundingClientRect());
        return { overflow: document.documentElement.scrollWidth - innerWidth, widths: new Set(boxes.map(box => Math.round(box.width))).size, max: Math.max(...boxes.map(box => box.width)), grid: grid.clientWidth, perRow: boxes.filter(box => Math.abs(box.top - boxes[0].top) < 2).length };
      });
      expect(layout.overflow).toBe(0);
      expect(layout.widths).toBe(1);
      const columns = width < 640 ? 1 : width < 1024 ? 2 : 4;
      expect(layout.perRow).toBe(Math.min(count, columns));
      if (columns > 1) expect(layout.max).toBeLessThan(layout.grid / columns + 1);
    }
  }
  await applyChange(page, 'source.toppings = []; source.products = source.products.slice(0, 1);');
  await expect(page.locator('#acompanhamentos')).toBeHidden();
  await expect(page.locator('#toppings-step')).toBeHidden();
  await expect(page.locator('nav[aria-label="Navegação principal"] a[href="#acompanhamentos"]')).toBeHidden();
  await applyChange(page, 'source.sizes = []; source.products = []; source.toppings = [];');
  await expect(page.locator('#store-paused')).toBeVisible();
  await expect(page.locator('#cardapio')).toBeHidden();
  await expect(page.locator('#monte-seu-acai')).toBeHidden();
  await applyChange(page, 'source.addons.forEach(item => { item.active = true; });');
  await expect(page.locator('#store-paused')).toBeHidden();
  await expect(page.locator('#addons-step h3')).toHaveText('4. Adicionar complementos especiais');
  await expect(page.locator('#size-options button')).toHaveCount(2);
  expect(errors).toEqual([]);
});

for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
  test(`layout e menu em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('#products-grid article')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    const overlaps = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('header .brand-logo + span, header nav[aria-label="Navegação principal"] a, #cart-toggle, #mobile-menu-toggle')].map(element => element.getBoundingClientRect()).filter(box => box.width);
      return boxes.some((box, index) => boxes.slice(index + 1).some(other => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom));
    });
    expect(overlaps).toBe(false);
    if (viewport.width < 1024) {
      const menu = page.locator('#mobile-menu-toggle');
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await page.locator('#mobile-menu a[href="#delivery"]').click();
      await expect(page.locator('#mobile-menu')).toBeHidden();
      await expect(page).toHaveURL(/#delivery$/);
      await menu.click();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
    } else {
      await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible();
    }
    await page.locator('#whatsapp-checkout-btn').scrollIntoViewIfNeeded();
    await expect(page.locator('#whatsapp-checkout-btn')).toBeVisible();
  });
}
