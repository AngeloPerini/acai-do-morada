import { readFileSync } from 'node:fs';
import { expect, item, login, test } from './fixtures.js';

test('login: recusa senha errada e conta sem cadastro, entra, mantém ao recarregar e sai', async ({ page, backend }) => {
  await page.goto('/admin/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page.locator('body')).not.toContainText(/cadastre-se|criar conta/i);
  const enter = async (email, password) => {
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar' }).click();
  };
  await enter(backend.admin.email, 'senha-errada');
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  const stranger = await backend.project.addUser('fora');
  await enter(stranger.email, stranger.password);
  await expect(page.getByRole('alert').first()).toHaveText('Esta conta não tem acesso ao painel.');
  await enter(backend.admin.email, backend.admin.password);
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
  await expect(page.locator('header')).toContainText('Administrador');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  if (await page.getByRole('button', { name: 'Abrir menu' }).isVisible()) await page.getByRole('button', { name: 'Abrir menu' }).click();
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar no painel' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test('ADMIN não vê nem alcança as funções do OWNER; OWNER alcança', async ({ page, backend }) => {
  const second = await backend.project.addUser('dois', 'ADMIN');
  await login(page, second, '#/administradores');
  await expect(page.locator('#view h1')).toHaveText('Visão geral');
  await expect(page.locator('nav a', { hasText: 'Administradores' })).toHaveCount(0);
  await page.goto('/admin/#/configuracoes');
  await expect(page.getByLabel('WhatsApp')).toBeDisabled();
  await page.getByLabel('Horário de funcionamento').fill('Teste de horário');
  await page.getByRole('button', { name: 'Salvar dados' }).click();
  await expect(page.locator('#toast')).toHaveText('Dados salvos.');
  expect(await backend.query('select opening_hours, whatsapp from store_settings')).toEqual([{ opening_hours: 'Teste de horário', whatsapp: '5579998523375' }]);
  await page.getByRole('button', { name: 'Sair' }).click();

  const owner = await backend.project.addUser('dona', 'OWNER');
  await login(page, owner, '#/administradores');
  await expect(page.locator('#view li')).toHaveCount(3);
  await page.locator('#view li', { hasText: 'Admin dois' }).getByRole('button', { name: 'Desativar' }).click();
  await page.locator('#confirm').click();
  await expect(page.locator('#view li', { hasText: 'Admin dois' })).toContainText('Inativo');
});

test('desativar uma conta derruba o painel aberto na próxima ação', async ({ page, backend }) => {
  await login(page, backend.admin, '#/tamanhos');
  await backend.query("update admin_users set status = 'INACTIVE'");
  await item(page, '500').getByRole('button', { name: 'Ocultar 500 ml' }).click();
  await expect(page.getByRole('alert').first()).toHaveText('Esta conta não tem acesso ao painel.');
  expect(await backend.query("select is_active from sizes where slug = '500'")).toEqual([{ is_active: true }]);
});

test('visibilidade de tamanhos, produtos, adicionais e categorias', async ({ page, backend }) => {
  await login(page, backend.admin, '#/tamanhos');
  const status = slug => item(page, slug).locator('[data-status]');
  const publicSlugs = async table => (await backend.project.as(null, `select slug from ${table} order by sort_order`)).map(row => row.slug);

  await expect(status('700')).toHaveText('Oculto');
  const color = slug => status(slug).evaluate(element => getComputedStyle(element).backgroundColor);
  expect(await color('300')).toBe('rgb(197, 255, 200)');
  expect(await color('700')).toBe('rgb(234, 231, 236)');
  await item(page, '700').getByRole('button', { name: 'Exibir 700 ml' }).click();
  await expect(page.locator('#toast')).toHaveText('Informe o preço para exibir este tamanho na loja.');
  await item(page, '500').getByRole('button', { name: 'Ocultar 500 ml' }).click();
  await expect(status('500')).toHaveText('Oculto');
  expect(await publicSlugs('sizes')).toEqual(['300']);
  await item(page, '300').getByRole('button', { name: 'Ocultar 300 ml' }).click();
  await expect(page.locator('#dialog')).toContainText('único tamanho visível');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await item(page, '500').getByRole('button', { name: 'Exibir 500 ml' }).click();
  await expect(status('500')).toHaveText('Visível');
  expect(await publicSlugs('sizes')).toEqual(['300', '500']);

  await page.goto('/admin/#/produtos');
  await item(page, 'tradicional').getByRole('button', { name: /^Ocultar/ }).click();
  await expect(status('tradicional')).toHaveText('Oculto');
  await page.goto('/admin/#/adicionais');
  await item(page, 'morango').getByRole('button', { name: /^Ocultar/ }).click();
  await expect(page.locator('#dialog')).toContainText('Açaí com Banana e Morango, Açaí Especial');
  await page.locator('#confirm').click();
  await expect(status('morango')).toHaveText('Oculto');
  await page.goto('/admin/#/produtos');
  await expect(status('especial')).toHaveText('Indisponível: falta Morangos frescos');

  await page.goto('/admin/#/categorias');
  await expect(page.locator('#list')).toContainText('Nada cadastrado ainda');
  await page.getByRole('button', { name: 'Adicionar categoria' }).click();
  await page.getByLabel('Nome').fill('Crocantes');
  await page.getByLabel('Exibir na loja').check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(status('crocantes')).toHaveText('Visível');
  await page.goto('/admin/#/produtos');
  await item(page, 'crocante').getByRole('button', { name: 'Editar Açaí Crocante' }).click();
  await page.getByLabel('Categoria').selectOption({ label: 'Crocantes' });
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('#dialog')).toBeHidden();
  await page.goto('/admin/#/categorias');
  await item(page, 'crocantes').getByRole('button', { name: 'Excluir Crocantes' }).click();
  await page.locator('#confirm').click();
  await expect(page.locator('#toast')).toContainText('Oculte em vez de excluir');
  await item(page, 'crocantes').getByRole('button', { name: 'Ocultar Crocantes' }).click();
  await expect(page.locator('#dialog')).toContainText('Açaí Crocante');
  await page.locator('#confirm').click();
  await expect(status('crocantes')).toHaveText('Oculto');
  expect(await publicSlugs('products')).toEqual(['banana-morango', 'especial']);
});

test('peso, preço e inclusos são editáveis; valores inválidos não são gravados', async ({ page, backend }) => {
  await login(page, backend.admin, '#/tamanhos');
  await item(page, '300').getByRole('button', { name: 'Editar 300 ml' }).click();
  await expect(page.getByLabel('Peso do açaí (g)')).toHaveValue('300');
  await expect(page.getByLabel('Preço (R$)')).toHaveValue('20,00');
  await page.getByLabel('Preço (R$)').fill('vinte');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('Preço inválido');
  await page.getByLabel('Preço (R$)').fill('');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('Informe o preço');
  await page.getByLabel('Preço (R$)').fill('21,50');
  await page.getByLabel('Peso do açaí (g)').fill('280');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(item(page, '300')).toContainText('R$ 21,50');
  await expect(item(page, '300')).toContainText('280 g de açaí');
  expect(await backend.query("select price::float as price, acai_grams, included_addons from sizes where slug = '300'")).toEqual([{ price: 21.5, acai_grams: 280, included_addons: 3 }]);
});

test('produto novo com receita e foto; troca, remoção da foto e exclusão', async ({ page, backend }) => {
  await login(page, backend.admin, '#/produtos');
  await page.getByRole('button', { name: 'Adicionar produto' }).click();
  await page.getByLabel('Nome').fill('Copo <b>Teste</b>');
  await page.locator('#dialog').getByLabel('Granola').check();
  await page.locator('#dialog').getByLabel('Paçoca').check();
  await page.getByLabel('Foto', { exact: true }).setInputFiles({ name: 'nota.png', mimeType: 'image/png', buffer: Buffer.from('isto não é imagem') });
  await page.getByLabel('Exibir na loja').check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('não é uma imagem');
  await page.getByLabel('Foto', { exact: true }).setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: readFileSync('public/icons/icon-192.png') });
  await page.getByRole('button', { name: 'Salvar' }).click();
  const row = item(page, 'copo-b-teste-b');
  await expect(row).toContainText('Copo <b>Teste</b>');
  await expect(row).toContainText('Granola, Paçoca');
  await expect(row.locator('[data-status]')).toHaveText('Visível');
  await expect.poll(() => row.locator('img').evaluate(image => image.naturalWidth)).toBe(192);
  expect(await backend.query('select count(*)::int as total from storage.objects')).toEqual([{ total: 1 }]);

  await row.getByRole('button', { name: /^Editar/ }).click();
  await page.locator('#dialog').getByLabel('Granola').uncheck();
  await page.getByLabel('Remover a foto enviada').check();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(row).not.toContainText('Granola');
  await expect(row.locator('img')).toHaveCount(0);
  expect(await backend.query('select count(*)::int as total from storage.objects')).toEqual([{ total: 0 }]);
  await row.getByRole('button', { name: /^Excluir/ }).click();
  await page.locator('#confirm').click();
  await expect(row).toHaveCount(0);
});

test('mudança feita pelo outro ADMIN não é sobrescrita', async ({ page, backend }) => {
  await login(page, backend.admin, '#/adicionais');
  await item(page, 'granola').getByRole('button', { name: 'Editar Granola' }).click();
  await backend.query("update addons set price = 3.75 where slug = 'granola'");
  await page.getByLabel('Preço (R$)').fill('9,99');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toContainText('alterado por outra pessoa');
  expect(await backend.query("select price::float as price from addons where slug = 'granola'")).toEqual([{ price: 3.75 }]);
  page.once('dialog', dialog => dialog.accept());
  await page.keyboard.press('Escape');
  await expect(item(page, 'granola')).toContainText('R$ 3,75');
});

test('ordem, busca e filtro', async ({ page, backend }) => {
  await login(page, backend.admin, '#/produtos');
  await item(page, 'crocante').getByRole('button', { name: 'Subir Açaí Crocante' }).click();
  await expect(page.locator('#list li').nth(2)).toContainText('Açaí Crocante');
  expect((await backend.query('select slug from products order by sort_order')).map(row => row.slug)).toEqual(['tradicional', 'banana-morango', 'crocante', 'especial']);
  await page.getByLabel('Buscar').fill('ACAI TRAD');
  await expect(page.locator('#list li')).toHaveCount(1);
  await page.getByLabel('Buscar').fill('zzz');
  await expect(page.locator('#list')).toContainText('Nenhum item encontrado');
  await page.goto('/admin/#/adicionais');
  await page.getByLabel('Mostrar').selectOption('hidden');
  await expect(page.locator('#list li')).toHaveCount(4);
});

test('trocar a senha exige a atual; link de recuperação cria uma nova', async ({ page, backend }) => {
  const original = backend.admin.password;
  const next = `${original}-nova`;
  await login(page, backend.admin, '#/configuracoes');
  const change = async current => {
    await page.getByLabel('Senha atual').fill(current);
    await page.getByLabel(/^Nova senha/).fill(next);
    await page.getByLabel('Repita a nova senha').fill(next);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
  };
  await change('errada');
  await expect(page.locator('#password-form [role="alert"]')).toHaveText('A senha atual está incorreta.');
  await change(original);
  await expect(page.locator('#toast')).toContainText('Senha alterada');
  expect(backend.admin.password).toBe(next);
  await page.getByRole('button', { name: 'Sair' }).click();

  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await page.getByLabel('E-mail').fill(backend.admin.email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByRole('alert').first()).toContainText('Se o e-mail tiver uma conta');
  await page.goto('about:blank');
  await page.goto(backend.outbox[0].link);
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible();
  await page.getByLabel(/^Nova senha/).fill(`${next}-2`);
  await page.getByLabel('Repita a nova senha').fill(`${next}-2`);
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
  expect(page.url()).not.toContain('access_token');

  const other = await page.context().newPage();
  await other.goto(`${backend.url}/admin/#error=access_denied&error_code=otp_expired`);
  await expect(other.getByRole('alert').first()).toContainText('O link expirou');
});

test('layout com 0, 1 e muitos itens em celular, tablet e computador', async ({ page, backend }) => {
  await login(page, backend.admin);
  const check = async label => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${label} ${width}px`).toBe(0);
    }
  };
  const paths = ['visao-geral', 'precos', 'produtos', 'tamanhos', 'adicionais', 'categorias', 'configuracoes'];
  const visit = async label => {
    for (const path of paths) {
      await page.goto('about:blank');
      await page.goto(`/admin/#/${path}`);
      await expect(page.locator('#view h1')).toBeVisible();
      await check(`${label} ${path}`);
    }
  };
  await visit('padrão');
  const long = 'Nome comprido de item com palavra-muito-muito-muito-longa-sem-nenhum-espaço';
  await backend.query("insert into categories (slug, name) select 'c-' || n, $1 || n from generate_series(1, 25) n", [long]);
  await backend.query("insert into products (slug, name, is_active, sort_order) select 'p-' || n, $1 || n, n % 2 = 0, 100 + n from generate_series(1, 40) n", [long]);
  await backend.query("insert into addons (slug, name, is_active, sort_order) select 'a-' || n, $1 || n, n % 2 = 0, 300 + n from generate_series(1, 40) n", [long]);
  await visit('muitos');
  await backend.query('delete from product_addons');
  for (const table of ['products', 'addons', 'categories', 'sizes']) await backend.query(`delete from ${table}`);
  await visit('vazio');
  await page.goto('/admin/#/visao-geral');
  await expect(page.locator('#view')).toContainText('Nenhum tamanho está visível');
});

test('menu do celular abre, fecha e navega; janela cabe na tela', async ({ page, backend }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await login(page, backend.admin);
  const menu = page.getByRole('button', { name: 'Abrir menu' });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('#drawer').getByRole('link', { name: 'Produtos' }).click();
  await expect(page.locator('#view h1')).toHaveText('Produtos');
  await expect(page.locator('#drawer')).toBeHidden();
  await item(page, 'especial').getByRole('button', { name: /^Editar/ }).click();
  const box = await page.locator('#dialog').boundingBox();
  expect(box.x >= 0 && box.x + box.width <= 320 && box.y >= 0 && box.y + box.height <= 640).toBe(true);
  expect(await page.locator('#dialog').evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeInViewport();
});

test('painel fica fora do cache da loja', async ({ page, backend }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await login(page, backend.admin, '#/produtos');
  const urls = await page.evaluate(async () => {
    const found = [];
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) found.push(request.url);
    return found;
  });
  expect(urls.length).toBeGreaterThan(5);
  expect(urls.filter(url => new RegExp(`admin|painel|supabase|:${backend.api}/`).test(url))).toEqual([]);
  expect(await page.goto('/').then(() => page.content())).not.toContain('painel-');
});

test('botões ficam bloqueados enquanto uma mudança é gravada', async ({ page, backend }) => {
  await login(page, backend.admin, '#/produtos');
  let release;
  const held = new Promise(done => { release = done; });
  await page.route('**/rest/v1/products*', async route => { if (route.request().method() === 'PATCH') await held; await route.fallback(); });
  await item(page, 'crocante').getByRole('button', { name: /^Ocultar/ }).click();
  const edit = item(page, 'especial').getByRole('button', { name: /^Editar/ });
  await expect(edit).toHaveAttribute('aria-disabled', 'true');
  // Trocar de página no meio não libera os botões antes da hora.
  await page.goto(`${backend.url}/admin/#/tamanhos`);
  await expect(item(page, '300').getByRole('button', { name: /^Editar/ })).toHaveAttribute('aria-disabled', 'true');
  release();
  await item(page, '300').getByRole('button', { name: /^Editar/ }).click();
  await expect(page.locator('#dialog')).toBeVisible();
  expect(await backend.query("select is_active from products where slug = 'crocante'")).toEqual([{ is_active: false }]);
});

test('login: o olho mostra e oculta a senha sem apagar, enviar nem tirar o foco', async ({ page, backend }) => {
  await page.goto('/admin/');
  const field = page.getByLabel('Senha', { exact: true });
  await page.getByLabel('E-mail').fill(backend.admin.email);
  await field.fill(backend.admin.password);
  await expect(field).toHaveAttribute('type', 'password');
  await field.evaluate(element => element.setSelectionRange(3, 3));
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await expect(field).toHaveAttribute('type', 'text');
  await expect(field).toHaveValue(backend.admin.password);
  await expect(field).toBeFocused();
  expect(await field.evaluate(element => element.selectionStart)).toBe(3);
  await expect(page.locator('#reveal')).toHaveText('visibility_off');
  await expect(page.getByRole('heading', { name: 'Entrar no painel' })).toBeVisible();
  await page.getByRole('button', { name: 'Ocultar senha' }).press('Enter');
  await expect(field).toHaveAttribute('type', 'password');
  await expect(field).toHaveValue(backend.admin.password);
  await expect(page.locator('#reveal')).toHaveText('visibility');
  // Entra com a senha visível e com a tecla Enter do teclado.
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await field.press('Enter');
  await expect(page.getByRole('heading', { name: 'Visão geral' })).toBeVisible();
});

test.describe('celular', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 664 } });
  const inside = (page, selector, top, bottom) => expect.poll(() => page.locator(selector).evaluate((element, limits) => {
    const box = element.getBoundingClientRect();
    return box.top >= limits.top - 1 && box.bottom <= limits.bottom + 1;
  }, { top, bottom }), { message: `${selector} entre ${top} e ${bottom}` }).toBe(true);
  const noSideScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

  test('Android: teclado encolhe a página, o cartão não sai do lugar e nada fica encoberto', async ({ page }) => {
    await page.goto('/admin/');
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /interactive-widget=resizes-content/);
    await expect(page.locator('#login input:focus')).toHaveCount(0);
    for (const [width, full, open] of [[390, 664, 380], [360, 560, 300], [320, 480, 230]]) {
      await page.setViewportSize({ width, height: full });
      await page.evaluate(() => document.activeElement.blur());
      const before = await page.locator('.access > .card').boundingBox();
      await page.getByLabel('Senha', { exact: true }).tap();
      await page.setViewportSize({ width, height: open });
      await inside(page, '#password', 0, open);
      await inside(page, '#login [type="submit"]', 0, open);
      if (open === 380) expect((await page.locator('.access > .card').boundingBox()).y).toBe(before.y);
      await page.getByLabel('E-mail').tap();
      await inside(page, '[name="email"]', 0, open);
      await noSideScroll(page);
      await page.evaluate(() => document.activeElement.blur());
      await page.setViewportSize({ width, height: full });
      if (full >= 560) await expect.poll(async () => (await page.locator('.access > .card').boundingBox()).y).toBe(before.y);
    }
  });

  // O navegador de teste não tem teclado: aqui a área visível do iPhone é simulada.
  test('iPhone: teclado cobre a página, campo e botão continuam à vista, no login e no preço', async ({ page, backend }) => {
    await page.addInitScript(() => {
      const view = Object.assign(new EventTarget(), { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: view, configurable: true });
      window.keyboard = height => { view.height = innerHeight - height; view.dispatchEvent(new Event('resize')); };
    });
    await page.goto('/admin/');
    const card = page.locator('.access > .card');
    const before = await card.boundingBox();
    await page.getByLabel('Senha', { exact: true }).tap();
    await page.evaluate(() => window.keyboard(400));
    await inside(page, '#password', 0, 264);
    await inside(page, '#login [type="submit"]', 0, 264);
    await page.getByLabel('E-mail').focus();
    await inside(page, '[name="email"]', 0, 264);
    await noSideScroll(page);
    await page.evaluate(() => { document.activeElement.blur(); window.keyboard(0); });
    await expect.poll(async () => (await card.boundingBox()).y).toBe(before.y);
    expect(await page.evaluate(() => scrollY)).toBe(0);

    await login(page, backend.admin, '#/precos');
    await page.getByRole('button', { name: 'Alterar preço de 300 ml' }).tap();
    await page.evaluate(() => window.keyboard(300));
    await inside(page, '#price-form [name="price"]', 0, 364);
    await inside(page, '#price-form [type="submit"]', 0, 364);
    await page.goto('about:blank');
    await page.goto('/admin/#/tamanhos');
    await item(page, '300').getByRole('button', { name: /^Editar/ }).tap();
    await page.getByLabel('Acompanhamentos inclusos').focus();
    await page.evaluate(() => window.keyboard(300));
    await inside(page, '#item-form [name="included_addons"]', 0, 364);
    await inside(page, '#item-form [type="submit"]', 0, 364);
  });
});

test('preços: tamanho, acompanhamento e complemento mudam só o próprio valor', async ({ page, backend }) => {
  await login(page, backend.admin, '#/produtos');
  // O caminho natural: abrir o produto e, dali, chegar aos preços.
  await expect(item(page, 'tradicional')).toContainText('300 ml R$ 20,00 · 500 ml R$ 30,00');
  await item(page, 'tradicional').getByRole('button', { name: /^Editar/ }).click();
  await page.locator('#dialog').getByRole('button', { name: 'Alterar preços' }).click();
  await expect(page.locator('#view h1')).toHaveText('Preços');
  await expect(page.locator('#dialog')).toBeHidden();

  const row = slug => page.locator(`[data-price="${slug}"]`);
  const snapshot = () => backend.query("select slug, price::text, included_addons as extra, is_active, sort_order from sizes union all select slug, price::text, null, is_active, sort_order from addons order by sort_order, slug");
  const before = await snapshot();
  const change = async (slug, text) => {
    await row(slug).getByRole('button', { name: /^Alterar preço/ }).click();
    await page.getByLabel('Preço (R$)').fill(text);
    await page.getByRole('button', { name: 'Salvar' }).click();
  };
  await change('300', '21,9');
  await expect(page.locator('#toast')).toHaveText('Preço de 300 ml: R$ 21,90.');
  await expect(row('300')).toContainText('R$ 21,90');
  await expect(row('300')).toContainText('3 acompanhamentos inclusos');
  await change('granola', 'R$ 3.05');
  await expect(row('granola')).toContainText('R$ 3,05');
  await change('kit', '1,00');
  await expect(row('kit')).toContainText('R$ 1,00');
  await change('700', '1.234,56');
  await expect(row('700')).toContainText('R$ 1234,56');
  const saved = { 300: '21.90', granola: '3.05', kit: '1.00', 700: '1234.56' };
  expect(await snapshot()).toEqual(before.map(item => ({ ...item, price: saved[item.slug] ?? item.price })));
  await page.reload();
  await expect(row('300')).toContainText('R$ 21,90');

  for (const [text, message] of [['vinte', 'Preço inválido'], ['-5', 'Preço inválido'], ['20,999', 'Preço inválido'], ['', 'Informe o preço'], ['0', 'Informe o preço']]) {
    await change('300', text);
    await expect(page.getByRole('alert')).toContainText(message);
    page.once('dialog', dialog => dialog.accept());
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialog')).toBeHidden();
  }
  // Sem conexão: avisa, mantém o que foi digitado e grava na nova tentativa.
  await page.route('**/rest/v1/sizes*', route => (route.request().method() === 'PATCH' ? route.abort() : route.fallback()));
  await change('300', '22,00');
  await expect(page.getByRole('alert')).toContainText('Sem conexão');
  await expect(page.getByLabel('Preço (R$)')).toHaveValue('22,00');
  await page.unroute('**/rest/v1/sizes*');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(row('300')).toContainText('R$ 22,00');
});

test('painel instalado usa a logo oficial e abre no painel', async ({ page, backend, browserName }) => {
  await page.goto('/admin/');
  const href = await page.evaluate(() => document.querySelector('link[rel="manifest"]').href);
  const manifest = await (await page.request.get(href)).json();
  expect(new URL(manifest.start_url, href).href).toBe(`${backend.url}/admin/`);
  expect(new URL(manifest.scope, href).href).toBe(`${backend.url}/admin/`);
  expect(manifest.icons.map(icon => `${icon.sizes} ${icon.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
  const store = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.icons.map(icon => new URL(icon.src, href).href)).toEqual(store.icons.map(icon => new URL(icon.src, `${backend.url}/`).href));
  const links = await page.evaluate(() => [...document.querySelectorAll('link[rel="apple-touch-icon"], link[rel="icon"]')].map(link => link.href));
  expect(links).toHaveLength(3);
  for (const url of [...links, ...manifest.icons.map(icon => new URL(icon.src, href).href)]) expect((await page.request.get(url)).status(), url).toBe(200);
  if (browserName !== 'chromium') return;
  // O próprio Chrome lê o manifesto, já com a política de segurança da página.
  const client = await page.context().newCDPSession(page);
  const read = await client.send('Page.getAppManifest');
  expect(read.errors).toEqual([]);
  expect(JSON.parse(read.data).name).toBe('Painel Açaí do Morada');
  const { installabilityErrors } = await client.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.map(error => error.errorId).filter(id => id !== 'in-incognito')).toEqual([]);
});
