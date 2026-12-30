import { orderSettings } from './data.js';
import { emptySource, findProduct, findSize, getCatalog, setCatalog } from './catalog.js';
import { animate, flyToCart, setupParallax, setupReveal, showToast } from './effects.js';
import { addCartItem, calculateTotal, cartHasIssues, cartKey, cartMessage, cartQuantity, cartTotal, clearCart, cloneOrder, createOrder, createProductOrder, editCartItem, formatBRL, itemIssues, orderDetails, orderImage, orderIssues, orderMessage, orderTitle, persistCart, productMessage, recoverCart, refreshLabels, removeCartItem, startingPrice, toppingPrice, toppingQuantity, whatsappUrl } from './order.js';
import { setupPwa } from './pwa.js';
import { fetchCatalog, isRemote, readSaved, toSource, writeSaved } from './remote.js';

const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = (name, classes = '') => `<span class="material-symbols-outlined text-label-lg ${classes}" aria-hidden="true">${name}</span>`;
const showcaseLimit = 12;

let storage;
try { storage = window.localStorage; } catch (error) { console.warn('Armazenamento local indisponível.', error); }

// Com o Supabase, a página abre com a última cópia salva e confere em seguida.
const saved = isRemote ? readSaved(storage) : null;
let hasCatalog = !isRemote || Boolean(saved);
let loadFailed = false;
let appliedData = saved ? JSON.stringify(saved.data) : '';
let confirmedAt = saved?.savedAt ?? 0;
if (isRemote) setCatalog(saved?.source ?? emptySource);

// Item sem foto usa um espaço neutro com as cores da marca.
function picture(item, classes, size) {
  if (!item?.image) return `<div class="${classes} bg-light-secondary-container text-light-primary flex items-center justify-center">${icon('icecream')}</div>`;
  return `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.alt ?? item.name ?? '')}" class="${classes} object-cover" ${size} loading="lazy">`;
}

const drop = '<svg viewBox="0 0 40 48" class="absolute top-2.5 right-2.5 w-6 h-7 drop-shadow-md" fill="none"><path d="M20 3C20 3 32 18 32 28C32 35.2 26.6 41 20 41C13.4 41 8 35.2 8 28C8 18 20 3 20 3Z" fill="#831ADA"></path><path d="M15 26C15 22 17 17 18 15" stroke="#F5D9FF" stroke-width="2" stroke-linecap="round" opacity="0.8"></path></svg>';
const berries = '<svg viewBox="0 0 48 48" class="absolute bottom-2 left-2.5 w-8 h-8 drop-shadow-sm" fill="none"><circle cx="14" cy="30" r="4" fill="#831ADA" opacity="0.75"></circle><circle cx="24" cy="36" r="2.8" fill="#4E1A6B" opacity="0.7"></circle><circle cx="32" cy="28" r="2.2" fill="#FACC15" opacity="0.85"></circle></svg>';

function renderProducts() {
  $('#products-grid').innerHTML = getCatalog().products.map(product => {
    const price = startingPrice(product);
    return `
    <article data-component-id="card-action" data-component-type="card" data-component-variant="action" class="product-card-interactive bg-light-surface-container-lowest rounded-xl overflow-hidden shadow-sm border border-light-outline-variant/40 flex flex-col justify-between">
      <div>
        <div class="relative aspect-[4/3] overflow-hidden bg-light-surface-container-low">
          ${picture(product, 'product-card-img w-full h-full', 'width="800" height="597"')}
          <div aria-hidden="true" class="card-splash-deco pointer-events-none absolute inset-0">${drop}${berries}</div>
          ${product.badge ? `<span class="absolute top-3 left-3 px-gutter-md py-gutter-xs rounded-full btn-gradient-yellow bg-tropical-yellow text-on-tropical-yellow font-label text-label-sm shadow-sm">${escapeHtml(product.badge)}</span>` : ''}
        </div>
        <div class="p-gutter-lg flex flex-col gap-gutter-xs">
          <h3 class="font-headline text-title-lg text-light-primary" data-design-text-token="title-lg">${escapeHtml(product.name)}</h3>
          <p class="font-body text-body-md text-light-on-surface-variant text-pretty" data-design-text-token="body-md">${escapeHtml(product.description ?? '')}</p>
        </div>
      </div>
      <footer class="px-gutter-lg pb-gutter-lg pt-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        ${product.available ? `<div class="flex flex-col">
          <span class="font-label text-label-sm text-light-on-surface-variant" data-design-text-token="label-sm">A partir de</span>
          <span class="font-title text-title-lg text-light-primary tabular-nums whitespace-nowrap" data-design-text-token="title-lg">${formatBRL(price) ?? 'Consulte'}</span>
        </div>
        <button type="button" data-product-order="${escapeHtml(product.id)}" aria-label="Quero esse: ${escapeHtml(product.name)}" class="order-product-btn btn-gradient-purple inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg">
          <span data-design-text-token="label-lg">Quero esse</span>
        </button>` : '<p data-product-unavailable class="font-label text-label-md text-light-on-surface-variant">Indisponível no momento</p>'}
        ${product.available ? `<a href="${escapeHtml(whatsappUrl(productMessage(product)))}" target="_blank" rel="noopener noreferrer" data-product-whatsapp="${escapeHtml(product.id)}" aria-label="Pedir pelo WhatsApp: ${escapeHtml(product.name)}" class="w-full font-label text-label-sm text-light-secondary underline py-gutter-xs">Pedir pelo WhatsApp</a>` : ''}
      </footer>
    </article>`;
  }).join('');
}

let showAllIngredients = false;
function renderIngredients() {
  const { toppings } = getCatalog();
  const visible = showAllIngredients ? toppings : toppings.slice(0, showcaseLimit);
  $('#ingredients-grid').innerHTML = visible.map(topping => `
    <article class="bg-light-surface-container-lowest rounded-xl p-gutter-md shadow-sm border border-light-outline-variant/30 flex flex-col items-center gap-gutter-sm text-center transition-transform duration-state-change hover:-translate-y-1">
      <div class="w-full aspect-square rounded-lg overflow-hidden bg-light-surface-container-low">
        ${picture(topping, 'w-full h-full', 'width="480" height="480"')}
      </div>
      <span class="font-title text-label-lg text-light-on-surface" data-design-text-token="label-lg">${escapeHtml(topping.name)}</span>
    </article>`).join('');
  $('#ingredients-more').hidden = toppings.length <= showcaseLimit;
  $('#ingredients-more').setAttribute('aria-expanded', String(showAllIngredients));
  $('#ingredients-more-label').textContent = showAllIngredients ? 'Ver menos' : 'Ver mais';
  $('#ingredients-more-icon').textContent = showAllIngredients ? 'expand_less' : 'expand_more';
}

const sizeBase = 'size-option-btn rounded-xl p-gutter-md text-left flex flex-col gap-gutter-xs transition-colors duration-state-change';
const chipBase = 'topping-chip inline-flex min-h-11 items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors duration-state-change';
const includedText = size => (size.included === 1 ? '1 acompanhamento incluso' : `${size.included} acompanhamentos inclusos`);

function policyText(size) {
  if (!size) return '';
  const prices = extraPrices();
  const lowest = prices.filter(price => price !== null).sort((a, b) => a - b)[0];
  const extra = lowest === undefined ? 'a consultar' : prices.length > 1 ? `a partir de ${formatBRL(lowest)}` : `+ ${formatBRL(lowest)}`;
  return `Até ${size.included} inclusos • extras ${extra}`;
}

const extraPrices = () => [...new Set(getCatalog().toppings.map(toppingPrice))];

function renderSizes() {
  $('#size-options').innerHTML = getCatalog().sizes.map(size => `
    <button type="button" data-size-id="${escapeHtml(size.id)}" aria-pressed="false" class="${sizeBase}">
      <span class="font-title text-title-md text-light-on-surface">${escapeHtml(size.label)}</span>
      ${size.description ? `<span class="font-body text-label-md text-light-on-surface-variant">${escapeHtml(size.description)}</span>` : ''}
      <span class="font-title text-label-lg text-light-primary tabular-nums">${formatBRL(size.price) ?? 'Consulte'}</span>
      <span class="font-label text-label-sm text-light-on-surface-variant">${escapeHtml(includedText(size))}</span>
    </button>`).join('');
}

function renderToppings() {
  // O preço só aparece em cada opção quando não é igual para todas.
  const showPrice = extraPrices().length > 1;
  $('#toppings-options').innerHTML = getCatalog().toppings.map(topping => `
    <div class="inline-flex items-center gap-gutter-xs">
      <button type="button" data-topping="${escapeHtml(topping.id)}" aria-pressed="false" class="${chipBase}">
        <span>${escapeHtml(topping.name)}${showPrice ? ` · ${formatBRL(toppingPrice(topping)) ?? 'Consulte'}` : ''}</span>
      </button>
      <span data-topping-controls="${escapeHtml(topping.id)}" hidden class="cart-topping-quantity"><button type="button" data-topping-quantity="${escapeHtml(topping.id)}" data-delta="-1" aria-label="Diminuir ${escapeHtml(topping.name)}">${icon('remove')}</button><span data-topping-count="${escapeHtml(topping.id)}">1</span><button type="button" data-topping-quantity="${escapeHtml(topping.id)}" data-delta="1" aria-label="Aumentar ${escapeHtml(topping.name)}">${icon('add')}</button></span>
    </div>`).join('');
}

function renderAddons() {
  $('#addons-options').innerHTML = getCatalog().addons.map(addon => `
    <label class="flex items-center justify-between gap-gutter-sm p-gutter-md rounded-lg border border-light-outline-variant/60 cursor-pointer hover:bg-light-surface-container-low transition-colors duration-state-change">
      <span class="flex items-center gap-gutter-sm">
        <input type="checkbox" class="addon-checkbox rounded text-light-primary focus:ring-light-secondary" data-addon="${escapeHtml(addon.id)}">
        <span class="font-body text-body-md text-light-on-surface">${escapeHtml(addon.label || addon.name)}</span>
      </span>
      <span class="font-label text-label-md ${addon.price === 0 ? 'text-light-tertiary' : 'text-light-primary tabular-nums'}">${addon.price === 0 ? 'Grátis' : formatBRL(addon.price) ? `+ ${formatBRL(addon.price)}` : 'Consulte'}</span>
    </label>`).join('');
}

// Seções e links do menu acompanham o catálogo: sem itens, somem juntos.
function renderSections() {
  const { products, sizes, toppings, addons } = getCatalog();
  const visible = { cardapio: products.length > 0 || isLoading(), acompanhamentos: toppings.length > 0, 'monte-seu-acai': sizes.length > 0 };
  for (const [id, show] of Object.entries(visible)) {
    $(`#${id}`).hidden = !show;
    document.querySelectorAll(`a[href="#${id}"]`).forEach(link => { link.hidden = !show; });
  }
  $('#toppings-step').hidden = !toppings.length;
  $('#addons-step').hidden = !addons.length;
  $('#summary-toppings-row').hidden = !toppings.length;
  $('#summary-addons-row').hidden = !addons.length;
  $('#cart-edit-toppings-row').hidden = !toppings.length;
  $('#store-paused').hidden = sizes.length > 0 || !hasCatalog;
  $('#cart-explore').hidden = !products.length && !sizes.length;
  let step = 0;
  document.querySelectorAll('[data-step]').forEach(element => {
    if (!element.closest('[data-step-block]').hidden) element.textContent = `${++step}.`;
  });
}

const order = createOrder();
let cart = [];
let editingId = null;
let editingOrder = null;
let cartFocus = null;
let editorFocus = null;
cart = recoverCart(storage);

function quantityControl(id, quantity, prefix, disabled) {
  const buttonClass = 'cart-quantity-btn rounded-full bg-light-surface-container-lowest text-light-primary inline-flex items-center justify-center hover:bg-light-secondary-container';
  return `<span class="inline-flex items-center gap-gutter-xs bg-light-surface-container-low rounded-full p-gutter-xs">
    <button type="button" data-cart-action="${prefix}-decrease" data-id="${escapeHtml(id)}" aria-label="Diminuir quantidade" ${disabled || quantity <= 1 ? 'disabled' : ''} class="${buttonClass}">${icon('remove')}</button>
    <span class="px-gutter-xs font-label text-label-md text-light-on-surface tabular-nums">${quantity}</span>
    <button type="button" data-cart-action="${prefix}-increase" data-id="${escapeHtml(id)}" aria-label="Aumentar quantidade" ${disabled || quantity >= orderSettings.maxQuantity ? 'disabled' : ''} class="${buttonClass}">${icon('add')}</button></span>`;
}

const summaryChips = (names, classes) => names.map(name => `<span class="inline-flex items-center px-gutter-sm py-0.5 rounded-full border text-label-sm ${classes}">${escapeHtml(name)}</span>`).join('');

function updateSummary() {
  const size = findSize(order.sizeId);
  if (!size) return;
  const details = orderDetails(order);
  const total = calculateTotal(order);

  document.querySelectorAll('[data-size-id]').forEach(button => {
    const selected = button.dataset.sizeId === order.sizeId;
    button.setAttribute('aria-pressed', String(selected));
    button.className = `${sizeBase} ${selected ? 'size-selected-gradient border-2 border-light-primary bg-light-secondary-container/50' : 'border border-light-outline-variant hover:bg-light-secondary-container/40'}`;
    button.firstElementChild.classList.toggle('text-light-primary', selected);
    button.firstElementChild.classList.toggle('text-light-on-surface', !selected);
  });
  document.querySelectorAll('[data-topping]').forEach(button => {
    const selected = order.toppings.includes(button.dataset.topping);
    button.setAttribute('aria-pressed', String(selected));
    button.className = `${chipBase} ${selected ? 'chip-selected-gradient border-2 border-light-primary bg-light-primary text-light-on-primary' : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-secondary-container'}`;
    const currentIcon = button.querySelector('.material-symbols-outlined');
    if (selected && !currentIcon) button.insertAdjacentHTML('afterbegin', icon('check', 'is-check-pop'));
    if (!selected && currentIcon) currentIcon.remove();
    const controls = button.parentElement.querySelector('[data-topping-controls]');
    controls.hidden = !selected;
    const quantity = toppingQuantity(order, button.dataset.topping);
    controls.querySelector('[data-topping-count]').textContent = String(quantity);
    controls.querySelector('[data-delta="-1"]').disabled = quantity <= 1;
    controls.querySelector('[data-delta="1"]').disabled = quantity >= orderSettings.maxToppingQuantity;
  });
  document.querySelectorAll('[data-addon]').forEach(checkbox => { checkbox.checked = order.addons.includes(checkbox.dataset.addon); });
  $('#toppings-policy').textContent = policyText(size);
  $('#qty-value').textContent = String(order.quantity);
  $('#qty-decrease').disabled = order.quantity === 1;
  $('#qty-increase').disabled = order.quantity === orderSettings.maxQuantity;
  $('#summary-size').textContent = size.label;
  $('#summary-qty').textContent = order.quantity === 1 ? '1 copo' : `${order.quantity} copos`;
  $('#summary-toppings').innerHTML = summaryChips(details.toppings.map(item => `${item.name}${item.quantity > 1 ? ` ×${item.quantity}` : ''}`), 'bg-light-primary-container border-lilac-soft/25 text-light-on-primary') || 'Nenhum acompanhamento selecionado';
  $('#summary-addons').innerHTML = summaryChips(details.addons.map(item => item.name), 'bg-tropical-yellow/20 border-tropical-yellow/40 text-tropical-yellow') || 'Nenhum complemento extra';
  const totalText = total === null ? 'Consulte' : formatBRL(total);
  if ($('#summary-total').textContent !== totalText) animate($('#summary-total'), 'is-summary-pop');
  $('#summary-total').textContent = totalText;
  $('#whatsapp-checkout-btn').href = whatsappUrl(orderMessage(order));
}

function announce(message) { $('#cart-feedback').textContent = message; }

function syncCart() {
  $('#cart-notice').hidden = true;
  const saved = persistCart(cart, storage);
  renderCart();
  if (!saved) announce('O carrinho está disponível nesta página, mas não foi possível salvá-lo neste navegador.');
}

const issueText = issues => `${issues.map(issue => issue.name).join(', ')} ${issues.length > 1 ? 'ficaram indisponíveis' : 'ficou indisponível'}.`;

function renderCart() {
  const quantity = cartQuantity(cart);
  $('#cart-count').textContent = String(quantity);
  $('#cart-count').hidden = !quantity;
  $('#cart-toggle').setAttribute('aria-label', quantity ? `Abrir carrinho, ${quantity} ${quantity === 1 ? 'copo' : 'copos'}` : 'Abrir carrinho');
  $('#cart-items').hidden = !cart.length;
  $('#cart-empty').hidden = Boolean(cart.length);
  $('#cart-footer').hidden = !cart.length;
  $('#cart-items').innerHTML = cart.map((item, index) => {
    const current = item.order;
    const issues = hasCatalog ? itemIssues(item) : [];
    const details = orderDetails(current, item.labels);
    const subtotal = calculateTotal(current);
    const chips = [...details.toppings.map(topping => ({ ...topping, name: `${topping.name}${topping.quantity > 1 ? ` ×${topping.quantity}` : ''}` })), ...details.addons];
    const price = issues.length || !hasCatalog ? '—' : formatBRL(subtotal) ?? 'Consulte';
    return `<article data-cart-item="${escapeHtml(item.id)}" ${issues.length ? 'data-unavailable' : ''} class="bg-light-surface-container-lowest rounded-xl p-gutter-md border ${issues.length ? 'border-light-error/60' : 'border-light-outline-variant/40'} shadow-sm flex flex-col gap-gutter-sm">
      <div class="flex items-start gap-gutter-sm sm:gap-gutter-md">
        ${picture(orderImage(current), 'w-14 h-14 sm:w-16 sm:h-16 rounded-lg shrink-0', 'width="64" height="64"')}
        <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
          <div class="flex items-start justify-between gap-gutter-xs"><div class="flex flex-col"><span class="font-label text-label-sm text-light-secondary">Copo ${index + 1}</span><h3 class="font-headline text-title-md text-light-primary leading-snug">${escapeHtml(details.title)}</h3></div><span class="font-title text-title-md text-light-primary tabular-nums whitespace-nowrap">${price}</span></div>
          <div class="flex flex-wrap gap-gutter-xs">${chips.map(chip => `<span class="px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${chip.available || !hasCatalog ? 'bg-light-secondary-container/70 text-light-primary' : 'bg-light-error-container text-light-on-error-container line-through'}">${escapeHtml(chip.name)}</span>`).join('')}</div>
        </div>
      </div>
      ${issues.length ? `<p data-cart-issue class="flex items-start gap-gutter-xs rounded-lg bg-light-error-container text-light-on-error-container p-gutter-sm font-label text-label-md">${icon('warning')}<span>${escapeHtml(issueText(issues))} Substitua ou remova este copo.</span></p>` : ''}
      <div class="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant/30">
        ${quantityControl(item.id, current.quantity, 'item', issues.length > 0 || !hasCatalog)}
        <div class="flex items-center gap-gutter-xs"><button type="button" data-cart-action="edit" data-id="${escapeHtml(item.id)}" ${hasCatalog ? '' : 'disabled'} aria-label="${issues.length ? 'Substituir item do' : 'Editar'} copo ${index + 1}" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container/60 hover:bg-light-secondary-container text-light-primary font-label text-label-sm">${icon('edit')}<span>${issues.length ? 'Substituir' : 'Editar'}</span></button><button type="button" data-cart-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remover copo ${index + 1}" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full hover:bg-light-error-container/50 text-light-error font-label text-label-sm">${icon('delete')}<span>Remover</span></button></div>
      </div>
    </article>`;
  }).join('');
  const total = !hasCatalog ? '—' : formatBRL(cartTotal(cart)) ?? 'Consulte';
  const blocked = !hasCatalog || cartHasIssues(cart);
  $('#cart-subtotal').textContent = total;
  $('#cart-total').textContent = total;
  $('#cart-blocked').hidden = !blocked;
  $('#cart-blocked').textContent = hasCatalog ? 'Substitua ou remova os copos indisponíveis para finalizar. Eles não entram no total.' : isLoading() ? 'Conferindo os preços…' : 'Não foi possível conferir os preços agora. Seu carrinho está guardado.';
  $('#cart-checkout').setAttribute('aria-disabled', String(blocked));
  if (blocked) $('#cart-checkout').removeAttribute('href');
  else $('#cart-checkout').href = whatsappUrl(cartMessage(cart));
}

function setCartOpen(open, trigger) {
  if (open && $('#cart-overlay').hidden) cartFocus = trigger ?? document.activeElement;
  $('#cart-overlay').hidden = !open;
  $('#cart-toggle').setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('cart-open', open);
  if (open) $('#cart-close').focus();
  else if (cartFocus?.isConnected) cartFocus.focus();
}

const editingLabels = () => cart.find(item => item.id === editingId)?.labels;

function openEditor(id, trigger) {
  const item = cart.find(entry => entry.id === id);
  if (!item) return;
  editingId = id;
  editingOrder = cloneOrder(item.order);
  editorFocus = trigger ?? document.activeElement;
  $('#cart-edit-overlay').hidden = false;
  renderEditor();
  $('#cart-edit-close').focus();
}

function closeEditor() {
  editingId = null;
  editingOrder = null;
  $('#cart-edit-overlay').hidden = true;
  const target = editorFocus?.isConnected ? editorFocus : document.querySelector(`[data-cart-action="edit"][data-id="${CSS.escape(editorFocus?.dataset.id ?? '')}"]`);
  if (target) target.focus();
  else $('#cart-close').focus();
}

function renderEditor() {
  if (!editingOrder) return;
  const { products, sizes, toppings, addons } = getCatalog();
  const labels = editingLabels();
  const details = orderDetails(editingOrder, labels);
  const issues = orderIssues(editingOrder, labels);
  const image = orderImage(editingOrder);
  $('#cart-edit-image').hidden = !image.image;
  if (image.image) $('#cart-edit-image').src = image.image;
  $('#cart-edit-image').alt = image.alt ?? '';
  $('#cart-edit-title').textContent = `Editar ${orderTitle(editingOrder, labels)}`;

  $('#cart-edit-issue').hidden = !issues.length;
  $('#cart-edit-issue-text').textContent = issues.length ? `${issueText(issues)} Escolha outra opção para salvar.` : '';
  const productMissing = Boolean(editingOrder.productId) && !findProduct(editingOrder.productId);
  $('#cart-edit-products-row').hidden = !productMissing;
  $('#cart-edit-products').innerHTML = !productMissing ? '' : [...products.filter(product => product.available), { id: '', name: 'Açaí montado por mim' }].map(product => `<button type="button" data-edit-product="${escapeHtml(product.id)}" class="cart-topping px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm">${escapeHtml(product.name)}</button>`).join('');

  $('#cart-edit-sizes').innerHTML = sizes.map(size => `<button type="button" data-edit-size="${escapeHtml(size.id)}" aria-pressed="${editingOrder.sizeId === size.id}" class="rounded-xl p-gutter-sm border ${editingOrder.sizeId === size.id ? 'size-selected-gradient border-2 border-light-primary bg-light-secondary-container/60' : 'border-light-outline-variant'} text-left flex flex-col gap-gutter-xs"><span class="font-title text-label-lg text-light-primary">${escapeHtml(size.label)}</span><span class="font-label text-label-sm text-light-on-surface-variant">${formatBRL(size.price) ?? 'Consulte'}</span></button>`).join('');
  $('#cart-edit-policy').textContent = policyText(findSize(editingOrder.sizeId));
  const missing = kind => details[kind].filter(item => !item.available).map(item => `<button type="button" data-edit-missing="${kind}" data-id="${escapeHtml(item.id)}" aria-label="Retirar ${escapeHtml(item.name)}, indisponível" class="cart-topping inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm"><span class="line-through">${escapeHtml(item.name)}</span>${icon('close')}</button>`).join('');
  $('#cart-edit-toppings').innerHTML = missing('toppings') + toppings.map(topping => {
    const selected = editingOrder.toppings.includes(topping.id);
    const quantity = toppingQuantity(editingOrder, topping.id);
    return `<div class="inline-flex items-center gap-gutter-xs"><button type="button" data-edit-topping="${escapeHtml(topping.id)}" aria-pressed="${selected}" class="cart-topping inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${selected ? 'chip-selected-gradient bg-light-primary text-light-on-primary' : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface'}">${selected ? icon('check') : ''}${escapeHtml(topping.name)}</button>${selected ? `<span class="cart-topping-quantity"><button type="button" data-edit-topping-quantity="${escapeHtml(topping.id)}" data-delta="-1" aria-label="Diminuir ${escapeHtml(topping.name)}" ${quantity <= 1 ? 'disabled' : ''}>${icon('remove')}</button><span>${quantity}</span><button type="button" data-edit-topping-quantity="${escapeHtml(topping.id)}" data-delta="1" aria-label="Aumentar ${escapeHtml(topping.name)}" ${quantity >= orderSettings.maxToppingQuantity ? 'disabled' : ''}>${icon('add')}</button></span>` : ''}</div>`;
  }).join('');
  $('#cart-edit-toppings-row').hidden = !toppings.length && !editingOrder.toppings.length;
  $('#cart-edit-addons-row').hidden = !addons.length && !editingOrder.addons.length;
  $('#cart-edit-addons').innerHTML = missing('addons') + addons.map(addon => `<label class="flex items-center gap-gutter-xs text-light-on-surface font-label text-label-sm"><input type="checkbox" data-edit-addon="${escapeHtml(addon.id)}" ${editingOrder.addons.includes(addon.id) ? 'checked' : ''} class="rounded text-light-primary"><span>${escapeHtml(addon.label || addon.name)} ${addon.price ? `(+ ${formatBRL(addon.price)})` : addon.price === 0 ? '(Grátis)' : '(Consulte)'}</span></label>`).join('');
  $('#cart-edit-quantity').textContent = String(editingOrder.quantity);
  $('#cart-edit-decrease').disabled = editingOrder.quantity <= 1;
  $('#cart-edit-increase').disabled = editingOrder.quantity >= orderSettings.maxQuantity;
  $('#cart-edit-save').disabled = issues.length > 0;
  $('#cart-edit-total').textContent = issues.length ? '—' : formatBRL(calculateTotal(editingOrder)) ?? 'Consulte';
}

function toggleTopping(target, id) {
  if (target.toppings.includes(id)) {
    target.toppings = target.toppings.filter(value => value !== id);
    delete target.toppingQuantities[id];
  } else {
    target.toppings.push(id);
    target.toppingQuantities[id] = 1;
  }
}

function changeToppingQuantity(target, id, delta) {
  const quantity = toppingQuantity(target, id);
  if (quantity) target.toppingQuantities[id] = Math.min(orderSettings.maxToppingQuantity, Math.max(1, quantity + delta));
}

function addToCart(target, button, image) {
  if (!addCartItem(cart, target)) return announce('Este item ficou indisponível e não foi adicionado.');
  syncCart();
  flyToCart(button, image, orderImage(target).image);
  showToast('Adicionado ao carrinho!');
  announce('Produto adicionado ao carrinho.');
}

// Guarda o foco do teclado quando o elemento focado é redesenhado.
function keepFocus(update) {
  const active = document.activeElement;
  const selector = [...(active?.attributes ?? [])].filter(({ name }) => name === 'id' || name.startsWith('data-')).map(({ name, value }) => `[${name}="${CSS.escape(value)}"]`).join('');
  update();
  if (active?.isConnected !== false || !selector) return;
  const target = document.querySelector(selector) ?? (!$('#cart-edit-overlay').hidden ? $('#cart-edit-dialog') : !$('#cart-overlay').hidden ? $('#cart-drawer') : null);
  target?.focus({ preventScroll: true });
}

// Troca o catálogo com a página aberta, sem perder carrinho nem seleção.
export function applyCatalog(source) { keepFocus(() => replaceCatalog(source)); }

function replaceCatalog(source) {
  const first = !hasCatalog;
  const before = first ? null : { total: cartTotal(cart), blocked: cartHasIssues(cart) };
  setCatalog(source);
  hasCatalog = true;
  if (!order.sizeId) Object.assign(order, createOrder());
  const removed = first ? [] : orderIssues(order, builderLabels);
  if (!findSize(order.sizeId)) order.sizeId = getCatalog().sizes[0]?.id ?? null;
  for (const issue of removed) {
    if (issue.type === 'topping') toggleTopping(order, issue.id);
    if (issue.type === 'addon') order.addons = order.addons.filter(id => id !== issue.id);
  }
  renderCatalog();
  refreshLabels(cart);
  syncCart();
  if (editingId) renderEditor();
  if (before && cartHasIssues(cart) && !before.blocked) {
    showToast('Um item do carrinho ficou indisponível.');
    announce('Um item do carrinho ficou indisponível.');
  } else if (before && !cartHasIssues(cart) && !before.blocked && cartTotal(cart) !== before.total) {
    showToast('Os preços do carrinho foram atualizados.');
    announce('Os preços do carrinho foram atualizados.');
  } else if (removed.length) {
    showToast('O cardápio mudou. Confira sua seleção.');
    announce(`${issueText(removed)} Confira sua seleção.`);
  }
}

const isLoading = () => !hasCatalog && !loadFailed;

function renderStatus() {
  $('#catalog-loading').hidden = !isLoading();
  $('#catalog-error').hidden = hasCatalog || !loadFailed;
  $('#catalog-stale').hidden = !(hasCatalog && loadFailed);
}

const formatTime = time => new Date(time).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
let checking = null;
let lastCheck = 0;

// Busca o catálogo e só redesenha a página se algo mudou. Devolve false se não conseguiu.
// fresh: não aproveita uma busca em andamento, que pode ser anterior à mudança ou estar travada.
function refreshCatalog({ timeout = 8000, fresh = false } = {}) {
  if (checking && !fresh) return checking;
  const turn = ++lastCheck;
  checking = (async () => {
    try {
      const data = await fetchCatalog(timeout);
      if (turn !== lastCheck) return checking;
      const text = JSON.stringify(data);
      const source = toSource(data);
      confirmedAt = Date.now();
      loadFailed = false;
      if (!hasCatalog || text !== appliedData) {
        const first = !hasCatalog;
        applyCatalog(source);
        appliedData = text;
        // As seções acabaram de surgir: atende quem abriu um link como #monte-seu-acai.
        if (first && location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
      }
      writeSaved(storage, data, confirmedAt);
      return true;
    } catch (error) {
      if (turn !== lastCheck) return checking;
      console.warn('Não foi possível atualizar o cardápio.', error);
      loadFailed = true;
      if (!hasCatalog) { renderCatalog(); renderCart(); }
      return false;
    } finally {
      if (turn === lastCheck) {
        checking = null;
        renderStatus();
      }
    }
  })();
  return checking;
}

function setupRemote() {
  renderStatus();
  if (!isRemote) return;
  const refreshIfOld = age => { if (!document.hidden && Date.now() - confirmedAt > age) refreshCatalog(); };
  refreshCatalog();
  setInterval(refreshIfOld, 60000, 30000);
  document.addEventListener('visibilitychange', () => refreshIfOld(10000));
  window.addEventListener('online', () => refreshIfOld(0));
  $('#cart-toggle').addEventListener('click', () => refreshIfOld(10000));
  $('#catalog-retry').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    const ok = await refreshCatalog({ fresh: true });
    button.disabled = false;
    if (!ok) { announce('Ainda não foi possível carregar o cardápio.'); button.focus(); }
  });
}

// Confere o pedido com o banco antes de abrir o WhatsApp. Se algo mudou, o cliente revê
// primeiro; se o banco não responde, o pedido segue avisando que falta confirmar os valores.
let finishing = false;
async function finishOrder(event, link, getMessage, onChange) {
  if (link.getAttribute('aria-disabled') === 'true') return event.preventDefault();
  if (!isRemote) return;
  event.preventDefault();
  if (finishing) return;
  finishing = true;
  link.setAttribute('aria-busy', 'true');
  // A aba precisa abrir junto com o toque; depois da espera o navegador a bloquearia.
  const tab = window.open('', '_blank');
  if (tab) {
    tab.opener = null;
    tab.document.title = 'WhatsApp';
    tab.document.body.textContent = 'Conferindo seu pedido…';
  }
  try {
    const before = getMessage();
    const confirmed = await refreshCatalog({ timeout: 5000, fresh: true });
    const message = getMessage();
    if (message === null || message !== before) {
      tab?.close();
      onChange();
      return;
    }
    const note = `Preços vistos no site em ${formatTime(confirmedAt)}, sem conferência agora.\n`;
    const target = whatsappUrl(confirmed ? message : message.replace(/(Aguardo confirmação!)?$/, end => `${end ? '' : '\n'}${note}${end}`.trimEnd()));
    if (tab && !tab.closed) tab.location.replace(target);
    else window.location.href = target;
  } finally {
    finishing = false;
    link.removeAttribute('aria-busy');
  }
}

const skeleton = `<div aria-hidden="true" class="bg-light-surface-container-lowest rounded-xl overflow-hidden border border-light-outline-variant/40 motion-safe:animate-pulse"><div class="aspect-[4/3] bg-light-surface-container-high"></div><div class="p-gutter-lg flex flex-col gap-gutter-md"><div class="h-5 w-2/3 rounded-full bg-light-surface-container-high"></div><div class="h-4 rounded-full bg-light-surface-container"></div><div class="h-10 w-1/2 rounded-full bg-light-surface-container-high"></div></div></div>`;

let builderLabels = {};
function renderCatalog() {
  const { sizes, toppings, addons } = getCatalog();
  builderLabels = {
    size: findSize(order.sizeId)?.label ?? sizes[0]?.label,
    toppings: Object.fromEntries(toppings.map(item => [item.id, item.name])),
    addons: Object.fromEntries(addons.map(item => [item.id, item.name]))
  };
  renderStoreInfo();
  renderProducts();
  if (isLoading()) $('#products-grid').innerHTML = skeleton.repeat(4);
  renderIngredients();
  renderSizes();
  renderToppings();
  renderAddons();
  renderSections();
  updateSummary();
}

function setupCart() {
  $('#cart-checkout').addEventListener('click', event => finishOrder(event, event.currentTarget, () => (cartHasIssues(cart) || !cart.length ? null : cartMessage(cart)), () => {
    $('#cart-notice').hidden = false;
    announce($('#cart-notice').textContent);
  }));
  $('#whatsapp-checkout-btn').addEventListener('click', event => finishOrder(event, event.currentTarget, () => (findSize(order.sizeId) ? orderMessage(order) : null), () => {
    showToast('O cardápio mudou. Confira antes de finalizar.');
    announce('O cardápio mudou. Confira o resumo antes de finalizar.');
  }));
  $('#products-grid').addEventListener('click', event => {
    const link = event.target.closest('[data-product-whatsapp]');
    if (!link) return;
    const id = link.dataset.productWhatsapp;
    finishOrder(event, link, () => (findProduct(id)?.available ? productMessage(findProduct(id)) : null), () => {
      showToast('Este produto mudou. Confira antes de pedir.');
      announce('Este produto mudou. Confira antes de pedir.');
    });
  });
  $('#cart-toggle').addEventListener('click', event => setCartOpen($('#cart-overlay').hidden, event.currentTarget)); // o Safari não foca botões ao clicar
  $('#cart-close').addEventListener('click', () => setCartOpen(false));
  $('#cart-backdrop').addEventListener('click', () => setCartOpen(false));
  $('#cart-continue').addEventListener('click', () => setCartOpen(false));
  $('#cart-explore').addEventListener('click', () => { setCartOpen(false); ($('#cardapio').hidden ? $('#monte-seu-acai') : $('#cardapio')).scrollIntoView(); });
  $('#cart-clear').addEventListener('click', () => { clearCart(cart); syncCart(); ($('#cart-explore').hidden ? $('#cart-close') : $('#cart-explore')).focus(); announce('Carrinho limpo.'); });
  $('#products-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-product-order]');
    const product = button && findProduct(button.dataset.productOrder);
    if (product) addToCart(createProductOrder(product), button, button.closest('article').querySelector('img'));
  });
  $('#products-grid').addEventListener('touchstart', event => {
    const card = event.target.closest('.product-card-interactive');
    document.querySelectorAll('.product-card-interactive.is-tapped').forEach(other => { if (other !== card) other.classList.remove('is-tapped'); });
    if (!card) return;
    card.classList.add('is-tapped');
    setTimeout(() => card.classList.remove('is-tapped'), 1100);
  }, { passive: true });
  $('#ingredients-more').addEventListener('click', () => { showAllIngredients = !showAllIngredients; renderIngredients(); });
  $('#add-custom-order').addEventListener('click', event => addToCart(order, event.currentTarget));
  $('#cart-items').addEventListener('click', event => {
    const button = event.target.closest('[data-cart-action]');
    if (!button) return;
    const { id } = button.dataset;
    const action = button.dataset.cartAction;
    const item = cart.find(entry => entry.id === id);
    if (!item) return;
    if (action === 'edit') return openEditor(id, button);
    if (action === 'remove') {
      removeCartItem(cart, id);
      syncCart();
      const next = $('#cart-items').querySelector('[data-cart-action="remove"]') ?? ($('#cart-explore').hidden ? $('#cart-close') : $('#cart-explore'));
      next.focus();
      announce('Item removido do carrinho.');
    } else if (action === 'item-decrease' || action === 'item-increase') {
      const delta = action === 'item-decrease' ? -1 : 1;
      const updated = cloneOrder(item.order);
      updated.quantity = Math.min(orderSettings.maxQuantity, Math.max(1, updated.quantity + delta));
      if (editCartItem(cart, id, updated)) {
        syncCart();
        const next = document.querySelector(`[data-cart-action="${action}"][data-id="${CSS.escape(id)}"]`);
        if (next && !next.disabled) next.focus();
      }
    }
  });
  $('#cart-edit-close').addEventListener('click', closeEditor);
  $('#cart-edit-cancel').addEventListener('click', closeEditor);
  $('#cart-edit-backdrop').addEventListener('click', closeEditor);
  $('#cart-edit-save').addEventListener('click', () => {
    if (editCartItem(cart, editingId, editingOrder)) { syncCart(); closeEditor(); announce('Item atualizado.'); }
  });
  $('#cart-edit-products').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-product]');
    if (!button) return;
    const product = findProduct(button.dataset.editProduct);
    if (product) {
      editingOrder.productId = product.id;
      editingOrder.toppings = [...product.toppings];
      editingOrder.toppingQuantities = {};
    } else delete editingOrder.productId;
    renderEditor();
    $('#cart-edit-dialog').focus();
  });
  $('#cart-edit-dialog').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-missing]');
    if (!button) return;
    const kind = button.dataset.editMissing;
    editingOrder[kind] = editingOrder[kind].filter(id => id !== button.dataset.id);
    if (kind === 'toppings') delete editingOrder.toppingQuantities[button.dataset.id];
    renderEditor();
    $('#cart-edit-dialog').focus();
  });
  $('#cart-edit-sizes').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-size]');
    if (!button) return;
    editingOrder.sizeId = button.dataset.editSize;
    renderEditor();
    document.querySelector(`[data-edit-size="${CSS.escape(editingOrder.sizeId)}"]`).focus();
  });
  $('#cart-edit-toppings').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-topping], [data-edit-topping-quantity]');
    if (!button) return;
    const topping = button.dataset.editTopping;
    if (topping) toggleTopping(editingOrder, topping);
    else changeToppingQuantity(editingOrder, button.dataset.editToppingQuantity, Number(button.dataset.delta));
    renderEditor();
    const next = topping ? document.querySelector(`[data-edit-topping="${CSS.escape(topping)}"]`) : document.querySelector(`[data-edit-topping-quantity="${CSS.escape(button.dataset.editToppingQuantity)}"][data-delta="${button.dataset.delta}"]`);
    if (next && !next.disabled) next.focus();
  });
  $('#cart-edit-addons').addEventListener('change', event => {
    const checkbox = event.target.closest('[data-edit-addon]');
    if (!checkbox) return;
    const id = checkbox.dataset.editAddon;
    if (checkbox.checked) editingOrder.addons.push(id);
    else editingOrder.addons = editingOrder.addons.filter(value => value !== id);
    renderEditor();
    document.querySelector(`[data-edit-addon="${CSS.escape(id)}"]`).focus();
  });
  $('#cart-edit-decrease').addEventListener('click', () => { if (editingOrder.quantity > 1) { editingOrder.quantity--; renderEditor(); } });
  $('#cart-edit-increase').addEventListener('click', () => { if (editingOrder.quantity < orderSettings.maxQuantity) { editingOrder.quantity++; renderEditor(); } });
  document.addEventListener('keydown', event => {
    if ($('#cart-overlay').hidden) return;
    const editorOpen = !$('#cart-edit-overlay').hidden;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (editorOpen) closeEditor(); else setCartOpen(false);
    } else if (event.key === 'Tab') {
      const dialog = editorOpen ? $('#cart-edit-dialog') : $('#cart-drawer');
      const focusable = [...dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled)')].filter(element => element.getClientRects().length);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('storage', event => {
    if (event.key === cartKey || event.key === null) { cart = recoverCart(storage); if (editingId && !cart.some(item => item.id === editingId)) closeEditor(); renderCart(); }
  });
}

function setupMenu() {
  const toggle = $('#mobile-menu-toggle');
  const menu = $('#mobile-menu');
  const close = () => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menu');
    toggle.querySelector('span').textContent = 'menu';
  };
  toggle.addEventListener('click', () => {
    if (!menu.hidden) return close();
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Fechar menu');
    toggle.querySelector('span').textContent = 'close';
  });
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click', close));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) { close(); toggle.focus(); }
  });
  window.matchMedia('(min-width: 1024px)').addEventListener('change', event => { if (event.matches) close(); });
}

function setupOrder() {
  $('#size-options').addEventListener('click', event => {
    const button = event.target.closest('[data-size-id]');
    if (!button) return;
    order.sizeId = button.dataset.sizeId;
    updateSummary();
    animate(button, 'is-chip-selected-anim');
  });
  $('#qty-decrease').addEventListener('click', () => {
    if (order.quantity > 1) { order.quantity--; updateSummary(); }
  });
  $('#qty-increase').addEventListener('click', () => {
    if (order.quantity < orderSettings.maxQuantity) { order.quantity++; updateSummary(); }
  });
  $('#toppings-options').addEventListener('click', event => {
    const button = event.target.closest('[data-topping], [data-topping-quantity]');
    if (!button) return;
    if (button.dataset.topping) toggleTopping(order, button.dataset.topping);
    else changeToppingQuantity(order, button.dataset.toppingQuantity, Number(button.dataset.delta));
    updateSummary();
    if (button.dataset.topping) animate(button, order.toppings.includes(button.dataset.topping) ? 'is-chip-selected-anim' : 'is-chip-deselected-anim');
  });
  $('#addons-options').addEventListener('change', event => {
    const checkbox = event.target.closest('[data-addon]');
    if (!checkbox) return;
    const id = checkbox.dataset.addon;
    if (checkbox.checked) order.addons.push(id);
    else order.addons = order.addons.filter(value => value !== id);
    updateSummary();
  });
}

function renderStoreInfo() {
  const { business } = getCatalog();
  document.querySelectorAll('[data-whatsapp]').forEach(link => { link.href = whatsappUrl(business.messages[link.dataset.whatsapp]); });
  $('#store-phone').textContent = business.whatsappDisplay;
  $('#store-address').textContent = business.address;
  for (const [id, text] of [['#store-hours', business.hours], ['#store-delivery', business.delivery]]) {
    $(id).textContent = text ? `${id === '#store-hours' ? 'Horário' : 'Prazo'}: ${text}` : '';
    $(id).hidden = !text;
  }
  $('#store-instagram').hidden = !business.instagram;
  if (business.instagram) $('#store-instagram').href = business.instagram;
}

// Foto que não carrega (excluída ou servidor fora do ar) dá lugar ao espaço neutro.
function setupImages() {
  document.addEventListener('error', event => {
    const image = event.target;
    if (image.tagName !== 'IMG') return;
    if (image.id === 'cart-edit-image') image.hidden = true;
    else if (image.closest('#products-grid, #ingredients-grid, #cart-items')) image.outerHTML = picture({}, image.className.replace('object-cover', ''));
  }, true);
}

renderCatalog();
setupMenu();
setupOrder();
setupImages();
setupCart();
renderCart();
setupRemote();
setupReveal();
setupParallax();
setupPwa();
