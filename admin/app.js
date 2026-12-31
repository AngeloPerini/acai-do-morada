import { createRow, currentAdmin, deleteRow, imageUrl, isConfigured, loadCatalog, moveRow, removeImage, saveRecipe, supabase, updateRow, uploadImage } from './api.js';
import { isTouch, setupKeyboard } from './keyboard.js';
import { errorMessage, escapeHtml as e, formatPrice, hideImpact, isOnSale, linkedItems, parseInteger, parsePrice, passwordProblem, pendingInfo, priceInput, publicStatus, recipeOf, sizeActivationProblem, whatsappDigits } from './rules.js';

const $ = (selector, root = document) => root.querySelector(selector);
const root = $('#app');
const dialog = $('#dialog');
const icon = (name, size = 'text-title-lg') => `<span class="material-symbols-outlined ${size}" aria-hidden="true">${name}</span>`;
const logo = '<img src="../images/logo-acai-do-morada-256.webp" alt="" width="40" height="40" class="w-10 h-10 rounded-full border border-light-outline-variant/40 p-0.5 object-contain shrink-0">';

// Fotos que já acompanham o site, usadas enquanto o item não tem foto enviada pelo painel.
const sitePhotos = {
  products: { prefix: 'produto', slugs: ['tradicional', 'banana-morango', 'especial', 'crocante'] },
  addons: { prefix: 'acompanhamento', slugs: ['banana', 'morango', 'chocobol', 'mm', 'leite-po', 'leite-condensado', 'granola', 'pacoca', 'confetes', 'calda', 'avela'] }
};

const kinds = {
  products: { title: 'Produtos', icon: 'icecream', path: 'produtos', one: 'produto', add: 'Adicionar produto', text: 'Copos prontos do cardápio. O preço vem do tamanho escolhido pelo cliente; para mudar, use Preços.' },
  sizes: { title: 'Tamanhos e porções', icon: 'straighten', path: 'tamanhos', one: 'tamanho', add: 'Adicionar tamanho', text: 'Volume, peso do açaí, preço e quantos acompanhamentos estão inclusos.' },
  addons: { title: 'Adicionais', icon: 'cookie', path: 'adicionais', one: 'adicional', add: 'Adicionar item', text: 'Acompanhamentos ocupam as vagas inclusas do copo. Complementos são sempre cobrados.' },
  categories: { title: 'Categorias', icon: 'category', path: 'categorias', one: 'categoria', add: 'Adicionar categoria', text: 'Grupos de produtos e adicionais. Ocultar uma categoria tira da loja todos os itens dela.' }
};

let user = null;
let admin = null;
let state = null;
let search = '';
let filter = 'all';
let busy = false;
let loginNotice = '';
let recovering = /type=recovery/.test(location.hash);
const linkError = /error_code=|error=/.test(location.hash);
const isOwner = () => admin?.role === 'OWNER';

let toastTimer;
function toast(message, isError = false) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.toggle('is-error', isError);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.textContent = ''; }, isError ? 8000 : 3500);
}

/* ---------- Acesso ---------- */

function accessPage(title, body) {
  document.title = `${title} — Açaí do Morada`;
  root.innerHTML = `<main class="access bg-light-primary">
    <div class="card w-full max-w-md p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
      <div class="flex items-center gap-gutter-sm">${logo}<span class="font-headline text-title-lg text-light-primary">Açaí do Morada</span></div>
      <h1 class="font-headline text-headline-md text-light-primary">${title}</h1>${body}
    </div></main>`;
}

const formError = '<p data-error role="alert" hidden class="rounded-lg bg-light-error-container text-light-on-error-container p-gutter-md font-label text-label-md"></p>';
function showFormError(form, message) {
  const element = $('[data-error]', form);
  element.textContent = message;
  element.hidden = !message;
  if (message) element.scrollIntoView({ block: 'nearest' });
}

// Impede envio duplo e mostra o erro no próprio formulário.
function onSubmit(form, action) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('[type="submit"]', form);
    if (button.disabled) return;
    button.disabled = true;
    showFormError(form, '');
    try { await action(form.elements); }
    catch (error) { showFormError(form, error instanceof Error && !error.code && !error.status && error.name === 'Error' ? error.message : errorMessage(error)); }
    finally { button.disabled = false; }
  });
}

function showLogin() {
  accessPage('Entrar no painel', `
    ${loginNotice ? `<p role="alert" class="rounded-lg bg-light-secondary-container p-gutter-md font-body text-body-md">${e(loginNotice)}</p>` : ''}
    <form id="login" class="flex flex-col gap-gutter-md">
      <label class="field">E-mail<input name="email" type="email" autocomplete="username" required></label>
      <div class="field"><label for="password">Senha</label>
        <div class="password"><input id="password" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required><button type="button" id="reveal" aria-label="Mostrar senha" aria-controls="password" class="btn-icon">${icon('visibility')}</button></div></div>
      ${formError}
      <button type="submit" class="btn-primary">${icon('login', 'text-title-md')}Entrar</button>
      <button type="button" id="forgot" class="btn text-light-secondary">Esqueci minha senha</button>
    </form>`);
  loginNotice = '';
  onSubmit($('#login'), async ({ email, password }) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
    if (error) throw error;
  });
  $('#forgot').addEventListener('click', showForgot);
  setupReveal($('#reveal'), $('#password'));
  // No celular, focar sozinho abriria o teclado antes de a pessoa ver a tela.
  if (!isTouch()) $('#login').elements.email.focus();
}

function setupReveal(button, field) {
  // Sem tirar o foco do campo: o teclado do celular continua aberto.
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', () => {
    const { selectionStart, selectionEnd } = field;
    const show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
    button.innerHTML = icon(show ? 'visibility_off' : 'visibility');
    if (document.activeElement === field) field.setSelectionRange(selectionStart, selectionEnd);
  });
}

function showForgot() {
  accessPage('Recuperar senha', `<form id="recover" class="flex flex-col gap-gutter-md">
      <p class="hint">Enviaremos um link para criar uma nova senha.</p>
      <label class="field">E-mail<input name="email" type="email" autocomplete="username" required></label>
      ${formError}
      <button type="submit" class="btn-primary">Enviar link</button>
      <button type="button" id="back" class="btn text-light-secondary">Voltar</button>
    </form>`);
  $('#back').addEventListener('click', showLogin);
  onSubmit($('#recover'), async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: `${location.origin}${location.pathname}` });
    if (error) throw error;
    // Mesma resposta para qualquer e-mail: não revela quem tem conta.
    loginNotice = 'Se o e-mail tiver uma conta, o link chegará em alguns minutos.';
    showLogin();
  });
}

const newPasswordFields = `
  <label class="field">Nova senha<input name="password" type="password" autocomplete="new-password" minlength="12" required><span class="hint">Mínimo de 12 caracteres.</span></label>
  <label class="field">Repita a nova senha<input name="confirmation" type="password" autocomplete="new-password" required></label>`;

async function changePassword({ password, confirmation }) {
  const problem = passwordProblem(password.value, confirmation.value);
  if (problem) throw new Error(problem);
  const { error } = await supabase.auth.updateUser({ password: password.value });
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'others' });
}

function showNewPassword() {
  accessPage('Criar nova senha', `<form id="new-password" class="flex flex-col gap-gutter-md">${newPasswordFields}${formError}<button type="submit" class="btn-primary">Salvar senha</button></form>`);
  onSubmit($('#new-password'), async fields => {
    await changePassword(fields);
    recovering = false;
    history.replaceState(null, '', location.pathname);
    await enter();
    toast('Senha alterada.');
  });
}

async function leave(notice = '') {
  loginNotice = notice;
  admin = null;
  state = null;
  if (dialog.open) dialog.close();
  await supabase.auth.signOut({ scope: 'local' });
  showLogin();
}

// Relê cadastro e catálogo. Quem foi desativado sai aqui, mesmo com a sessão aberta.
async function refresh() {
  const current = await currentAdmin(user.id);
  if (!current) {
    await leave('Esta conta não tem acesso ao painel.');
    return false;
  }
  admin = current;
  state = await loadCatalog(isOwner());
  return true;
}

async function enter() {
  try { if (await refresh()) showPanel(); }
  catch (error) {
    accessPage('Não foi possível abrir', `<p class="font-body text-body-md">${e(errorMessage(error))}</p><button type="button" id="retry" class="btn-primary">${icon('refresh', 'text-title-md')}Tentar de novo</button><button type="button" id="quit" class="btn text-light-secondary">Sair</button>`);
    $('#retry').addEventListener('click', enter);
    $('#quit').addEventListener('click', () => leave());
  }
}

/* ---------- Estrutura ---------- */

function routes() {
  return [
    { path: 'visao-geral', title: 'Visão geral', icon: 'dashboard', render: overview },
    { path: 'precos', title: 'Preços', icon: 'shopping_bag', render: pricesPage },
    ...Object.entries(kinds).map(([kind, info]) => ({ ...info, kind, render: () => catalogPage(kind) })),
    ...(isOwner() ? [{ path: 'administradores', title: 'Administradores', icon: 'group', render: adminsPage }] : []),
    { path: 'configuracoes', title: 'Configurações', icon: 'settings', render: settingsPage }
  ];
}
const currentRoute = () => routes().find(route => `#/${route.path}` === location.hash) ?? routes()[0];

function showPanel() {
  root.innerHTML = `
    <aside id="drawer" class="drawer bg-light-surface-container-lowest border-r border-light-outline-variant/50 flex flex-col pt-[env(safe-area-inset-top)]">
      <div class="h-16 px-gutter-md flex items-center gap-gutter-sm border-b border-light-outline-variant/40">${logo}
        <div class="flex flex-col flex-1 min-w-0"><span class="font-headline text-title-md text-light-primary leading-tight">Açaí do Morada</span><span class="font-label text-label-sm text-light-on-surface-variant">Painel</span></div>
        <button type="button" data-menu="close" aria-label="Fechar menu" class="btn-icon lg:hidden">${icon('close')}</button>
      </div>
      <nav aria-label="Menu do painel" class="flex-1 p-gutter-md flex flex-col gap-gutter-xs overflow-y-auto">
        ${routes().map(route => `<a href="#/${route.path}" class="nav-link">${icon(route.icon, 'text-title-md')}${route.title}</a>`).join('')}
        <a href="../" target="_blank" rel="noopener" class="nav-link">${icon('open_in_new', 'text-title-md')}Ver loja</a>
      </nav>
      <div class="p-gutter-md border-t border-light-outline-variant/40"><button type="button" id="logout" class="nav-link w-full text-light-error">${icon('logout', 'text-title-md')}Sair</button></div>
    </aside>
    <div id="drawer-backdrop" data-menu="close" hidden class="fixed inset-0 z-30 bg-light-on-surface/40 lg:hidden"></div>
    <div class="lg:pl-64">
      <header class="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant/50 pt-[env(safe-area-inset-top)]">
        <div class="h-16 px-gutter-md md:px-gutter-xl flex items-center gap-gutter-md">
          <button type="button" data-menu="open" aria-label="Abrir menu" aria-controls="drawer" aria-expanded="false" class="btn-icon lg:hidden">${icon('menu')}</button>
          <span class="flex-1"></span>
          <div class="flex flex-col items-end leading-tight min-w-0"><span class="font-label text-label-md truncate max-w-[60vw]">${e(admin.full_name)}</span><span class="font-label text-label-sm text-light-secondary">${isOwner() ? 'Proprietário' : 'Administrador'}</span></div>
        </div>
      </header>
      <main id="view" class="max-w-6xl mx-auto p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-lg"></main>
    </div>`;
  $('#logout').addEventListener('click', () => leave());
  render(true);
}

function setMenu(open) {
  $('#drawer').classList.toggle('is-open', open);
  $('#drawer-backdrop').hidden = !open;
  $('[data-menu="open"]').setAttribute('aria-expanded', String(open));
  $(open ? '#drawer [data-menu="close"]' : '[data-menu="open"]').focus();
}

function render(focusTitle = false) {
  if (!admin || !$('#view')) return;
  const route = currentRoute();
  const focusKey = document.activeElement?.dataset.focus;
  document.title = `${route.title} — Painel Açaí do Morada`;
  document.querySelectorAll('.nav-link[href^="#"]').forEach(link => {
    if (link.hash === `#/${route.path}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#view').innerHTML = route.render();
  $('#store-form') && setupSettings();
  if (focusTitle) $('#view h1').focus();
  else if (focusKey) $(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus();
  markBusy();
}

const heading = (title, text, action = '') => `<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
  <div class="flex flex-col gap-gutter-xs"><h1 tabindex="-1" class="font-headline text-headline-lg-mobile md:text-headline-lg text-light-primary outline-none">${title}</h1><p class="font-body text-body-md text-light-on-surface-variant">${text}</p></div>${action}</div>`;

/* ---------- Visão geral ---------- */

function overview() {
  const card = (kind, name) => {
    const items = state[kind];
    const visible = items.filter(item => publicStatus(state, kind, item).tone === 'on').length;
    return `<a href="#/${kinds[kind].path}" class="card min-w-0 p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-xs hover:border-light-secondary">
      <span class="flex items-center justify-between font-label text-label-md text-light-on-surface-variant">${name}<span class="text-light-secondary">${icon(kinds[kind].icon, 'text-title-md')}</span></span>
      <span class="font-headline text-headline-lg text-light-primary">${items.length}</span>
      <span class="font-label text-label-sm text-light-on-surface-variant">${visible} à venda ou visíveis</span></a>`;
  };
  const notes = pendingInfo(state);
  return `${heading('Visão geral', 'O que está cadastrado e o que o cliente consegue ver. Mudanças chegam à loja em até um minuto.')}
    <section aria-label="Resumo do cardápio" class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">${card('products', 'Produtos')}${card('sizes', 'Tamanhos')}${card('addons', 'Adicionais')}${card('categories', 'Categorias')}</section>
    ${state.sizes.some(size => size.is_active) ? '' : `<p role="status" class="rounded-xl p-gutter-lg bg-light-error-container text-light-on-error-container font-body text-body-md">Nenhum tamanho está visível. A loja não recebe pedidos pelo site.</p>`}
    <section class="card p-gutter-lg flex flex-col gap-gutter-md"><h2 class="font-headline text-title-lg text-light-primary">Informações pendentes</h2>
      ${notes.length ? `<ul class="flex flex-col gap-gutter-sm">${notes.map(note => `<li class="flex gap-gutter-sm font-body text-body-md"><span class="text-light-secondary">${icon('info', 'text-title-md')}</span><span class="min-w-0 break-words">${e(note)}</span></li>`).join('')}</ul>` : '<p class="font-body text-body-md">Tudo preenchido.</p>'}
    </section>`;
}

/* ---------- Preços ---------- */

const includedText = count => (count === null ? 'Inclusos não informados' : count === 1 ? '1 acompanhamento incluso' : `${count} acompanhamentos inclusos`);
const priceGroups = () => [
  { kind: 'sizes', title: 'Tamanhos', text: 'Preço do copo. Vale para todos os produtos vendidos naquele tamanho.', items: state.sizes, detail: item => includedText(item.included_addons) },
  { kind: 'addons', title: 'Acompanhamentos', text: 'Preço de cada porção além das inclusas no copo.', items: addonGroup(true), detail: item => item.portion_label },
  { kind: 'addons', title: 'Complementos', text: 'Preço cobrado sempre que o cliente escolher.', items: addonGroup(false), detail: item => item.portion_label }
];

function pricesPage() {
  const row = (kind, item, detail) => `<li data-price="${e(item.slug)}" class="row"><div class="row-main flex flex-col"><span class="font-title text-title-md">${e(item.name)}</span>${detail ? `<span class="hint">${e(detail)}</span>` : ''}</div>
    <div class="row-info"><span class="font-title text-title-md text-light-primary tabular-nums">${formatPrice(item.price, 'Sem preço')}</span>${statusBadge(kind, item)}</div>
    <div class="row-actions"><button type="button" data-action="price" data-kind="${kind}" data-id="${item.id}" data-focus="price-${item.id}" aria-label="Alterar preço de ${e(item.name)}" class="btn-soft">${icon('edit', 'text-title-md')}Alterar preço</button></div></li>`;
  return `${heading('Preços', 'Todos os valores da loja em um só lugar. Mudanças chegam à loja em até um minuto.')}
    ${priceGroups().filter(group => group.items.length).map(({ kind, title, text, items, detail }) => `<section class="flex flex-col gap-gutter-md"><div><h2 class="font-headline text-title-lg text-light-primary">${title}</h2><p class="hint">${text}</p></div>
      <ul class="card divide-y divide-light-outline-variant/30">${items.map(item => row(kind, item, detail(item))).join('')}</ul></section>`).join('') || '<p class="card p-gutter-xl text-center font-body text-body-md">Cadastre um tamanho para definir o preço.</p>'}`;
}

function openPrice(kind, item) {
  const { text } = priceGroups().find(group => group.kind === kind && group.items.some(row => row.id === item.id));
  openDialog(`<form id="price-form" class="p-gutter-lg flex flex-col gap-gutter-md" novalidate><h2 id="dialog-title" class="font-headline text-title-lg text-light-primary break-words">Preço de ${e(item.name)}</h2>
    <p class="font-body text-body-md">${text}</p>${priceField(item, kind)}${formError}
    <div class="flex flex-wrap justify-end gap-gutter-sm"><button type="button" data-close class="btn-soft">Cancelar</button><button type="submit" class="btn-primary">${icon('save', 'text-title-md')}Salvar</button></div></form>`);
  $('#price-form').elements.price.select();
  submitItem($('#price-form'), kind, item, async fields => {
    const price = parsePrice(fields.price.value);
    const problem = kind === 'sizes' && item.is_active && sizeActivationProblem({ ...item, price });
    if (problem) throw new Error(problem);
    await updateRow(kind, item, { price });
    return `Preço de ${item.name}: ${formatPrice(price)}.`;
  });
}

/* ---------- Catálogo ---------- */

function photo(kind, item, classes) {
  const site = sitePhotos[kind];
  const source = item.image_path ? imageUrl(item.image_path) : site?.slugs.includes(item.slug) ? `../images/${site.prefix}-${item.slug}.webp` : '';
  return source ? `<img src="${e(source)}" alt="" loading="lazy" class="${classes} object-cover bg-light-surface-container-low">` : `<span class="${classes} bg-light-secondary-container text-light-primary flex items-center justify-center">${icon('image')}</span>`;
}

// Nomes completos: o Tailwind só gera as classes que encontra escritas no código.
const badges = { on: 'badge-on', off: 'badge-off', warn: 'badge-warn' };
function statusBadge(kind, item) {
  const status = publicStatus(state, kind, item);
  return `<span data-status class="${badges[status.tone]}">${e(status.label)}</span>`;
}

function actions(kind, item, position, count) {
  const button = (action, name, label, extra = '') => `<button type="button" data-action="${action}" data-kind="${kind}" data-id="${item.id}" data-focus="${action}-${item.id}" aria-label="${label} ${e(item.name)}" title="${label}" class="btn-icon ${extra}">${icon(name)}</button>`;
  const move = search || filter !== 'all' || count < 2 ? '' : `${position > 0 ? button('up', 'arrow_upward', 'Subir') : ''}${position < count - 1 ? button('down', 'arrow_downward', 'Descer') : ''}`;
  return `<div class="row-actions flex-wrap justify-end">${move}${item.is_active ? button('toggle', 'visibility_off', 'Ocultar') : button('toggle', 'visibility', 'Exibir')}${button('edit', 'edit', 'Editar')}${button('delete', 'delete', 'Excluir', 'text-light-error')}</div>`;
}

const categoryName = item => state.categories.find(category => category.id === item.category_id)?.name;
const info = text => `<span class="font-body text-body-md text-light-on-surface-variant">${text}</span>`;

const rowInfo = {
  products: item => {
    const recipe = recipeOf(state, item.id).map(id => state.addons.find(addon => addon.id === id)?.name).filter(Boolean);
    return `${item.badge ? `<span class="badge bg-tropical-yellow text-on-tropical-yellow">${e(item.badge)}</span>` : ''}${categoryName(item) ? info(e(categoryName(item))) : ''}${info(e(productPrices()))}${info(recipe.length ? e(recipe.join(', ')) : 'Sem acompanhamentos na receita')}`;
  },
  sizes: item => `<span class="font-title text-title-md text-light-primary tabular-nums">${formatPrice(item.price, 'Sem preço')}</span>${info(item.included_addons === null ? 'Inclusos não informados' : item.included_addons === 1 ? '1 incluso' : `${item.included_addons} inclusos`)}${info(item.acai_grams === null ? 'Peso não informado' : `${item.acai_grams} g de açaí`)}`,
  categories: item => { const count = linkedItems(state, item.id).length; return info(count === 1 ? '1 item vinculado' : `${count} itens vinculados`); }
};

function listRow(kind, item, position, count) {
  return `<li data-item="${e(item.slug)}" class="row"><div class="row-main flex items-center gap-gutter-md">${kind === 'products' ? photo(kind, item, 'w-14 h-14 rounded-lg shrink-0') : ''}
      <div class="flex flex-col min-w-0"><span class="font-title text-title-md">${e(item.name)}</span><span class="hint">${e(item.description)}</span></div></div>
    <div class="row-info">${rowInfo[kind](item)}${statusBadge(kind, item)}</div>${actions(kind, item, position, count)}</li>`;
}

function addonCard(item, position, count) {
  return `<li data-item="${e(item.slug)}" class="card overflow-hidden flex flex-col">${photo('addons', item, 'w-full aspect-[4/3]')}
    <div class="p-gutter-md flex-1 flex flex-col items-start gap-gutter-xs"><span class="font-title text-title-md text-light-primary">${e(item.name)}</span><span class="font-title text-title-md tabular-nums">${formatPrice(item.price)}</span>
      ${item.portion_label ? `<span class="hint">${e(item.portion_label)}</span>` : ''}${categoryName(item) ? `<span class="hint">${e(categoryName(item))}</span>` : ''}${statusBadge('addons', item)}</div>
    <div class="px-gutter-sm pb-gutter-sm">${actions('addons', item, position, count)}</div></li>`;
}

const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const addonGroup = included => state.addons.filter(item => item.can_be_included === included);

function catalogList(kind) {
  const matches = item => plain(`${item.name} ${item.description ?? ''}`).includes(plain(search)) && (filter === 'all' || (publicStatus(state, kind, item).tone === 'on') === (filter === 'visible'));
  const empty = text => `<p class="card p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">${text}</p>`;
  if (!state[kind].length) return empty(`Nada cadastrado ainda. Use “${kinds[kind].add}” para começar.`);
  if (!state[kind].some(matches)) return empty('Nenhum item encontrado com esta busca.');
  if (kind !== 'addons') {
    const items = state[kind].filter(matches);
    return `<ul class="card divide-y divide-light-outline-variant/30">${items.map((item, index) => listRow(kind, item, index, items.length)).join('')}</ul>`;
  }
  return [['Acompanhamentos', true], ['Complementos', false]].map(([title, included]) => {
    const items = addonGroup(included).filter(matches);
    return items.length ? `<section class="flex flex-col gap-gutter-md"><h2 class="font-headline text-title-lg text-light-primary">${title}</h2><ul class="card-grid">${items.map((item, index) => addonCard(item, index, items.length)).join('')}</ul></section>` : '';
  }).join('');
}

function catalogPage(kind) {
  const page = kinds[kind];
  const option = (value, label) => `<option value="${value}" ${filter === value ? 'selected' : ''}>${label}</option>`;
  return `${heading(page.title, page.text, `<button type="button" data-action="add" data-kind="${kind}" data-focus="add" class="btn-primary shrink-0">${icon('add', 'text-title-md')}${page.add}</button>`)}
    <div class="flex flex-col sm:flex-row gap-gutter-md"><label class="field flex-1">Buscar<input id="search" type="search" value="${e(search)}" autocomplete="off"></label>
      <label class="field sm:w-56">Mostrar<select id="filter">${option('all', 'Todos')}${option('visible', 'À venda ou visíveis')}${option('hidden', 'Ocultos ou indisponíveis')}</select></label></div>
    <div id="list" data-kind="${kind}" class="flex flex-col gap-gutter-xl">${catalogList(kind)}</div>`;
}

// Enquanto uma mudança é gravada, os botões aparecem bloqueados em vez de ignorar o toque.
function markBusy() {
  root.setAttribute('aria-busy', busy);
  for (const button of root.querySelectorAll('[data-action], button[type="submit"]')) {
    if (busy) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
  }
}
function setBusy(value) { busy = value; markBusy(); }

// Executa uma mudança, relê tudo do banco e só então redesenha.
async function run(task, success) {
  if (busy) return;
  setBusy(true);
  let failure = null;
  try { await task(); } catch (error) { failure = error; }
  try {
    if (!await refresh()) return;
    render();
    toast(failure ? errorMessage(failure) : success, Boolean(failure));
  } catch (error) { toast(errorMessage(failure ?? error), true); }
  finally { setBusy(false); }
}

/* ---------- Janelas ---------- */

let opener = null;
let dirty = false;
function openDialog(html) {
  opener = document.activeElement?.dataset.focus;
  dirty = false;
  dialog.innerHTML = html;
  dialog.showModal();
}
function closeDialog(force = false) {
  if (!force && dirty && !window.confirm('Descartar as alterações?')) return;
  dialog.close();
}
dialog.addEventListener('close', () => { dialog.innerHTML = ''; if (opener) $(`[data-focus="${CSS.escape(opener)}"]`)?.focus(); });
dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
dialog.addEventListener('input', () => { dirty = true; });
dialog.addEventListener('click', event => { 
  if (event.target.closest('[data-close], [data-prices]')) closeDialog();
  if (event.target.closest('[data-prices]') && !dialog.open) location.hash = '#/precos';
});

function confirmDialog({ title, text, button, danger, action }) {
  openDialog(`<div class="p-gutter-lg flex flex-col gap-gutter-md"><h2 id="dialog-title" class="font-headline text-title-lg text-light-primary">${e(title)}</h2><p class="font-body text-body-md">${e(text)}</p>
    <div class="flex flex-wrap justify-end gap-gutter-sm"><button type="button" data-close class="btn-soft">Cancelar</button><button type="button" id="confirm" class="${danger ? 'btn-danger' : 'btn-primary'}">${button}</button></div></div>`);
  $('#confirm').addEventListener('click', () => { closeDialog(true); action(); });
}

const input = (label, name, value, attributes = '', hint = '') => `<label class="field">${label}<input name="${name}" value="${e(value)}" ${attributes}>${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
const priceField = (item, kind) => input('Preço (R$)', 'price', priceInput(item.price), 'inputmode="decimal" autocomplete="off" placeholder="0,00"', kind === 'sizes' ? 'Obrigatório para o tamanho aparecer na loja.' : 'Vazio aparece como “Consulte”; zero, como “Grátis”.');
const productPrices = () => state.sizes.filter(size => size.is_active).map(size => `${size.name} ${formatPrice(size.price)}`.replaceAll(' ', '\u00a0')).join(' · ') || 'Nenhum tamanho visível';
const descriptionField = item => `<label class="field">Descrição<textarea name="description" rows="2" maxlength="500">${e(item.description)}</textarea></label>`;
const categoryField = item => state.categories.length ? `<label class="field">Categoria<select name="category_id"><option value="">Sem categoria</option>${state.categories.map(category => `<option value="${category.id}" ${category.id === item.category_id ? 'selected' : ''}>${e(category.name)}${category.is_active ? '' : ' (oculta)'}</option>`).join('')}</select></label>` : '';
const imageField = (kind, item) => `<fieldset class="flex flex-wrap items-center gap-gutter-md">${photo(kind, item, 'w-20 h-20 rounded-lg shrink-0')}
  <div class="flex-1 min-w-[200px] flex flex-col gap-gutter-sm"><label class="field">Foto<input name="image" type="file" accept="image/jpeg,image/png,image/webp" class="w-full text-label-md file:mr-gutter-sm file:min-h-11 file:px-gutter-md file:rounded-full file:border-0 file:bg-light-secondary-container file:text-light-primary"></label>
  ${item.image_path ? '<label class="flex items-center gap-gutter-sm font-label text-label-md"><input name="remove_image" type="checkbox" class="rounded text-light-primary">Remover a foto enviada</label>' : ''}</div></fieldset>
  ${input('Descrição da foto', 'image_alt', item.image_alt, 'maxlength="200"', 'Lida em voz alta para quem não enxerga a imagem.')}`;

const formFields = {
  products: item => `${input('Nome', 'name', item.name, 'required maxlength="120"')}${descriptionField(item)}${input('Selo', 'badge', item.badge, 'maxlength="40"', 'Opcional. Exemplo: Mais pedido.')}${categoryField(item)}
    <div class="rounded-lg bg-light-secondary-container p-gutter-md flex flex-col items-start gap-gutter-xs"><span class="font-label text-label-md">Preço por tamanho</span><span class="font-title text-title-md text-light-primary tabular-nums">${e(productPrices())}</span><span class="hint">O valor é o mesmo para todos os produtos do tamanho.</span><button type="button" data-prices class="btn-soft bg-light-surface-container-lowest">${icon('edit', 'text-title-md')}Alterar preços</button></div>
    <fieldset class="flex flex-col gap-gutter-sm"><legend class="font-label text-label-md mb-gutter-xs">Receita</legend><p class="hint">Cada item ocupa uma vaga inclusa do tamanho. O que passar é cobrado como extra.</p>
      <div class="flex flex-wrap gap-gutter-sm">${state.addons.filter(addon => addon.can_be_included || recipeOf(state, item.id).includes(addon.id)).map(addon => `<label class="inline-flex items-center gap-gutter-sm min-h-11 px-gutter-md rounded-full border border-light-outline-variant font-label text-label-md"><input type="checkbox" name="recipe" value="${addon.id}" ${recipeOf(state, item.id).includes(addon.id) ? 'checked' : ''} class="rounded text-light-primary">${e(addon.name)}${isOnSale(state, addon) ? '' : ' (oculto)'}</label>`).join('') || '<span class="hint">Cadastre acompanhamentos primeiro.</span>'}</div></fieldset>
    ${imageField('products', item)}`,
  sizes: item => `${input('Nome', 'name', item.name, 'required maxlength="80" placeholder="300 ml"')}${descriptionField(item)}
    <div class="grid sm:grid-cols-2 gap-gutter-md">${input('Volume (ml)', 'volume_ml', item.volume_ml, 'required inputmode="numeric"')}${input('Peso do açaí (g)', 'acai_grams', item.acai_grams, 'inputmode="numeric"', 'Vai na mensagem do pedido. Vazio não aparece.')}${priceField(item, 'sizes')}${input('Acompanhamentos inclusos', 'included_addons', item.included_addons, 'inputmode="numeric"')}</div>`,
  addons: item => `${input('Nome', 'name', item.name, 'required maxlength="80"')}
    <label class="field">Tipo<select name="can_be_included"><option value="true" ${item.can_be_included === false ? '' : 'selected'}>Acompanhamento: pode ocupar vaga inclusa</option><option value="false" ${item.can_be_included === false ? 'selected' : ''}>Complemento: sempre cobrado</option></select></label>
    <div class="grid sm:grid-cols-2 gap-gutter-md">${priceField(item, 'addons')}${input('Porção', 'portion_label', item.portion_label, 'maxlength="80"', 'Opcional. Exemplo: 30 g.')}</div>${categoryField(item)}${imageField('addons', item)}`,
  categories: item => `${input('Nome', 'name', item.name, 'required maxlength="80"')}${descriptionField(item)}`
};

const textValue = field => field.value.trim() || null;

function readForm(kind, fields) {
  const name = fields.name.value.trim();
  if (!name) throw new Error('Informe o nome.');
  const values = { name, is_active: fields.is_active.checked };
  for (const field of ['description', 'badge', 'portion_label', 'image_alt']) if (fields[field]) values[field] = textValue(fields[field]);
  if (fields.category_id) values.category_id = fields.category_id.value || null;
  if (fields.price) values.price = parsePrice(fields.price.value);
  if (kind === 'addons') values.can_be_included = fields.can_be_included.value === 'true';
  if (kind === 'sizes') {
    values.volume_ml = parseInteger(fields.volume_ml.value, 'Volume', { min: 1, max: 10000 });
    if (values.volume_ml === null) throw new Error('Informe o volume.');
    values.acai_grams = parseInteger(fields.acai_grams.value, 'Peso', { min: 1, max: 10000 });
    values.included_addons = parseInteger(fields.included_addons.value, 'Acompanhamentos inclusos', { max: 20 });
    const problem = values.is_active && sizeActivationProblem(values);
    if (problem) throw new Error(problem);
  }
  return values;
}

async function saveItem(kind, item, fields) {
  const values = readForm(kind, fields);
  const file = fields.image?.files[0];
  let uploaded = null;
  let saved;
  try {
    if (file) values.image_path = uploaded = await uploadImage(kind, file);
    else if (fields.remove_image?.checked) values.image_path = null;
    // Produto novo nasce oculto até a receita estar gravada.
    saved = item.id ? await updateRow(kind, item, values) : await createRow(kind, kind === 'products' ? { ...values, is_active: false } : values, state[kind]);
  } catch (error) {
    if (uploaded) await removeImage(uploaded);
    throw error;
  }
  if (item.image_path && 'image_path' in values) await removeImage(item.image_path);
  if (kind === 'products') {
    try {
      const recipe = [...dialog.querySelectorAll('[name="recipe"]:checked')].map(box => box.value);
      await saveRecipe(saved.id, recipe, recipeOf(state, saved.id));
      if (!item.id && values.is_active) await updateRow(kind, saved, { is_active: true });
    } catch (error) {
      console.warn('Receita não gravada por completo.', error.message);
      throw Object.assign(new Error(item.id ? 'O produto foi salvo, mas a receita não. Abra o produto e confira.' : 'O produto foi criado como oculto, mas a receita não foi salva. Abra o produto e confira.'), { friendly: true, partial: true });
    }
  }
}

function openForm(kind, item) {
  const title = item.id ? `Editar ${item.name}` : kinds[kind].add;
  const impact = item.id && item.is_active ? hideImpact(state, kind, item) : '';
  openDialog(`<form id="item-form" class="flex flex-col" novalidate>
    <div class="sticky top-0 z-10 bg-light-surface-container-lowest flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-md border-b border-light-outline-variant/40"><h2 id="dialog-title" class="font-headline text-title-lg text-light-primary min-w-0 break-words">${e(title)}</h2><button type="button" data-close aria-label="Fechar" class="btn-icon shrink-0">${icon('close')}</button></div>
    <div class="p-gutter-lg flex flex-col gap-gutter-md">${formFields[kind](item)}
      <label class="flex items-start gap-gutter-sm font-label text-label-lg"><input name="is_active" type="checkbox" ${item.is_active ? 'checked' : ''} class="mt-0.5 w-5 h-5 rounded text-light-primary"><span>Exibir na loja${impact ? `<span class="hint block">Ao ocultar: ${e(impact)}</span>` : ''}</span></label></div>
    <div class="sticky bottom-0 bg-light-surface-container-lowest flex flex-col gap-gutter-sm px-gutter-lg py-gutter-md border-t border-light-outline-variant/40">${formError}<div class="flex flex-wrap justify-end gap-gutter-sm"><button type="button" data-close class="btn-soft">Cancelar</button><button type="submit" class="btn-primary">${icon('save', 'text-title-md')}Salvar</button></div></div></form>`);
  if (!isTouch()) $('#item-form').elements.name.focus();
  submitItem($('#item-form'), kind, item, async fields => { await saveItem(kind, item, fields); return 'Salvo.'; });
}

// Grava, fecha a janela e relê do banco. Em caso de erro, mantém a janela aberta com o que foi digitado.
function submitItem(form, kind, item, save) {
  onSubmit(form, async fields => {
    let success;
    try { success = await save(fields); }
    catch (error) {
      if (!error.partial) {
        // Conflito ou acesso revogado: relê, para a próxima tentativa partir do dado atual.
        if (error.friendly || error.code) await refresh();
        const latest = state?.[kind].find(row => row.id === item.id);
        if (latest) Object.assign(item, { updated_at: latest.updated_at, image_path: latest.image_path });
        if (admin) render();
        throw error;
      }
      closeDialog(true);
      return run(() => { throw error; });
    }
    closeDialog(true);
    await run(async () => {}, success);
  });
}

function toggle(kind, item) {
  const change = () => run(() => updateRow(kind, item, { is_active: !item.is_active }), item.is_active ? `${item.name} foi ocultado.` : `${item.name} foi ativado.`);
  if (!item.is_active) {
    const problem = kind === 'sizes' && sizeActivationProblem(item);
    return problem ? toast(problem, true) : change();
  }
  const impact = hideImpact(state, kind, item);
  if (!impact) return change();
  return confirmDialog({ title: `Ocultar ${item.name}?`, text: impact, button: 'Ocultar', action: change });
}

root.addEventListener('click', event => {
  const menu = event.target.closest('[data-menu]');
  if (menu) return setMenu(menu.dataset.menu === 'open');
  const button = event.target.closest('[data-action]');
  if (!button || busy) return;
  const { action, kind, id } = button.dataset;
  if (action === 'add') return openForm(kind, { is_active: false });
  if (kind === 'admin_users') return changeAdmin(action, state.admins.find(row => row.user_id === id));
  const item = state[kind].find(row => row.id === id);
  if (action === 'edit') openForm(kind, { ...item });
  if (action === 'price') openPrice(kind, { ...item });
  if (action === 'toggle') toggle(kind, item);
  if (action === 'up' || action === 'down') run(() => moveRow(kind, kind === 'addons' ? addonGroup(item.can_be_included) : state[kind], id, action === 'up' ? -1 : 1), 'Ordem atualizada.');
  if (action === 'delete') confirmDialog({ title: `Excluir ${item.name}?`, text: 'A exclusão é definitiva. Para tirar da loja e poder voltar depois, use Ocultar.', button: 'Excluir', danger: true, action: () => run(() => deleteRow(kind, item), `${item.name} foi excluído.`) });
});

function updateList(event) {
  if (event.target.id === 'search') search = event.target.value;
  else if (event.target.id === 'filter') filter = event.target.value;
  else return;
  $('#list').innerHTML = catalogList($('#list').dataset.kind);
  markBusy();
}
root.addEventListener('input', updateList);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && $('#drawer.is-open')) setMenu(false); });

/* ---------- Administradores (só OWNER) ---------- */

function adminsPage() {
  return `${heading('Administradores', 'Quem acessa o painel. Novas contas são criadas no Supabase.')}
    <ul class="card divide-y divide-light-outline-variant/30">${state.admins.map(row => {
    const button = (action, label) => `<button type="button" data-action="${action}" data-kind="admin_users" data-id="${row.user_id}" data-focus="${action}-${row.user_id}" class="btn-soft">${label}</button>`;
    return `<li class="row"><div class="row-main flex flex-col"><span class="font-title text-title-md">${e(row.full_name)}</span><span class="hint">${e(row.email)}</span></div>
        <div class="row-info">${info(row.role === 'OWNER' ? 'Proprietário' : 'Administrador')}<span class="${row.status === 'ACTIVE' ? badges.on : badges.off}">${row.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}</span></div>
        <div class="row-actions flex-wrap gap-gutter-sm">${row.user_id === user.id ? info('Sua conta') : `${button('role', row.role === 'OWNER' ? 'Tornar administrador' : 'Tornar proprietário')}${button('status', row.status === 'ACTIVE' ? 'Desativar' : 'Reativar')}`}</div></li>`;
  }).join('')}</ul>`;
}

function changeAdmin(action, row) {
  const values = action === 'role' ? { role: row.role === 'OWNER' ? 'ADMIN' : 'OWNER' } : { status: row.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' };
  confirmDialog({ title: `Alterar o acesso de ${row.full_name}?`, text: action === 'role' ? 'A função define se a pessoa pode gerenciar administradores e os dados da loja.' : 'A mudança vale na hora, mesmo com o painel aberto.', button: 'Alterar', action: () => run(() => updateRow('admin_users', row, values, 'user_id'), 'Acesso alterado.') });
}

/* ---------- Configurações ---------- */

function settingsPage() {
  const store = state.store ?? {};
  const locked = isOwner() ? '' : 'disabled';
  return `${heading('Configurações', 'Dados da loja e da sua conta.')}
    <form id="store-form" class="card p-gutter-lg flex flex-col gap-gutter-md" novalidate><h2 class="font-headline text-title-lg text-light-primary">Dados da loja</h2>
      <div class="grid sm:grid-cols-2 gap-gutter-md">${input('Horário de funcionamento', 'opening_hours', store.opening_hours, 'maxlength="200"')}${input('Prazo de entrega', 'delivery_estimate', store.delivery_estimate, 'maxlength="120"')}
        ${input('Nome da loja', 'name', store.name, `maxlength="120" ${locked}`)}${input('WhatsApp', 'whatsapp', store.whatsapp, `inputmode="tel" ${locked}`)}${input('Endereço', 'address', store.address, `maxlength="200" ${locked}`)}${input('Instagram', 'instagram', store.instagram, `maxlength="31" ${locked}`)}</div>
      ${isOwner() ? '' : `<p class="hint flex items-center gap-gutter-xs">${icon('lock', 'text-title-md')}Nome, WhatsApp, endereço e Instagram são exclusivos do proprietário.</p>`}
      ${formError}<button type="submit" class="btn-primary self-start">${icon('save', 'text-title-md')}Salvar dados</button></form>
    <form id="password-form" class="card p-gutter-lg flex flex-col gap-gutter-md" novalidate><h2 class="font-headline text-title-lg text-light-primary">Trocar senha</h2><p class="hint">Conta: ${e(admin.email)}</p>
      <input type="email" autocomplete="username" value="${e(admin.email)}" hidden readonly>
      <div class="grid sm:grid-cols-2 gap-gutter-md"><label class="field sm:col-span-2">Senha atual<input name="current" type="password" autocomplete="current-password" required></label>${newPasswordFields}</div>
      ${formError}<button type="submit" class="btn-primary self-start">${icon('lock_reset', 'text-title-md')}Trocar senha</button></form>`;
}

function setupSettings() {
  onSubmit($('#store-form'), async fields => {
    const values = { opening_hours: textValue(fields.opening_hours), delivery_estimate: textValue(fields.delivery_estimate) };
    if (isOwner()) {
      const instagram = textValue(fields.instagram)?.replace(/^@/, '') ?? null;
      if (!textValue(fields.name)) throw new Error('Informe o nome da loja.');
      if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) throw new Error('Instagram inválido. Informe só o nome do perfil.');
      Object.assign(values, { name: textValue(fields.name), address: textValue(fields.address), whatsapp: whatsappDigits(fields.whatsapp.value), instagram });
    }
    await run(() => updateRow('store_settings', state.store, values), 'Dados salvos.');
  });
  onSubmit($('#password-form'), async fields => {
    const problem = passwordProblem(fields.password.value, fields.confirmation.value);
    if (problem) throw new Error(problem);
    // Confere a senha atual: uma aba esquecida aberta não basta para trocá-la.
    const { error } = await supabase.auth.signInWithPassword({ email: admin.email, password: fields.current.value });
    if (error) throw error.code === 'invalid_credentials' ? new Error('A senha atual está incorreta.') : error;
    await changePassword(fields);
    $('#password-form').reset();
    toast('Senha alterada. As outras sessões foram encerradas.');
  });
}

/* ---------- Início ---------- */

setupKeyboard();
window.addEventListener('hashchange', () => {
  search = '';
  filter = 'all';
  if ($('#drawer.is-open')) setMenu(false);
  if (dialog.open) closeDialog(true);
  render(true);
});

if (window.top !== window.self) {
  root.textContent = 'O painel não pode ser aberto dentro de outro site.';
} else if (!isConfigured) {
  accessPage('Painel não configurado', '<p class="font-body text-body-md">Falta informar o endereço e a chave pública do Supabase. O passo a passo está em docs/supabase.md.</p>');
} else {
  if (linkError) loginNotice = 'O link expirou ou já foi usado. Peça outro em “Esqueci minha senha”.';
  // Fora do callback: chamar o Supabase dentro dele trava o cliente.
  supabase.auth.onAuthStateChange((event, session) => setTimeout(() => {
    user = session?.user ?? null;
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    if (recovering && user) { if (!$('#new-password')) showNewPassword(); return; }
    if (event === 'INITIAL_SESSION' && !user) { recovering = false; if (linkError) history.replaceState(null, '', location.pathname); showLogin(); }
    else if (user && !admin && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) enter();
    else if (event === 'SIGNED_OUT' && admin) { admin = null; state = null; if (dialog.open) dialog.close(); loginNotice = 'Sua sessão terminou. Entre de novo.'; showLogin(); }
  }, 0));
}
