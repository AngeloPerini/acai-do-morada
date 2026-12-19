import { addons, business, orderSettings, products, sizes, toppings } from './data.js';
import { addCartItem, basePrice, calculateTotal, cartKey, cartMessage, cartQuantity, cartTotal, clearCart, cloneOrder, createOrder, createProductOrder, editCartItem, formatBRL, getProduct, orderDetails, orderImage, orderTitle, persistCart, recoverCart, removeCartItem, toppingQuantity, orderMessage, productMessage, whatsappUrl } from './order.js';

const $ = selector => document.querySelector(selector);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = name => `<span class="material-symbols-outlined text-label-lg" aria-hidden="true">${name}</span>`;

function renderProducts() {
  $('#products-grid').innerHTML = products.map(product => `
    <article data-component-id="card-action" data-component-type="card" data-component-variant="action" class="h-full bg-light-surface-container-lowest rounded-xl overflow-hidden shadow-sm border border-light-outline-variant/40 flex flex-col justify-between transition-transform duration-state-change ease-state-change hover:-translate-y-1 hover:shadow-md">
      <div>
        <div class="relative aspect-[4/3] overflow-hidden bg-light-surface-container-low">
          <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.alt)}" class="w-full h-full object-cover transition-transform duration-surface-enter ease-surface-enter hover:scale-105" width="1200" height="896" loading="lazy">
          ${product.badge ? `<span class="absolute top-3 left-3 px-gutter-md py-gutter-xs rounded-full bg-tropical-yellow text-on-tropical-yellow font-label text-label-sm shadow-sm">${escapeHtml(product.badge)}</span>` : ''}
        </div>
        <div class="p-gutter-lg flex flex-col gap-gutter-xs">
          <h3 class="font-headline text-title-lg text-light-primary" data-design-text-token="title-lg">${escapeHtml(product.name)}</h3>
          <p class="font-body text-body-md text-light-on-surface-variant text-pretty" data-design-text-token="body-md">${escapeHtml(product.description)}</p>
        </div>
      </div>
      <footer class="px-gutter-lg pb-gutter-lg pt-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
        <div class="flex flex-col">
          <span class="font-label text-label-sm text-light-on-surface-variant" data-design-text-token="label-sm">A partir de</span>
          <span class="font-title text-title-lg text-light-primary tabular-nums" data-design-text-token="title-lg">${formatBRL(product.price) ?? 'Consulte'}</span>
        </div>
        <div class="flex flex-col items-end gap-gutter-xs">
          <button type="button" data-product-order="${escapeHtml(product.id)}" aria-label="Quero esse: ${escapeHtml(product.name)}" class="order-product-btn inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change">
            <span data-design-text-token="label-lg">Quero esse</span>
          </button>
          <a href="${escapeHtml(whatsappUrl(productMessage(product)))}" target="_blank" rel="noopener noreferrer" data-product-whatsapp="${escapeHtml(product.id)}" aria-label="Pedir pelo WhatsApp: ${escapeHtml(product.name)}" class="font-label text-label-sm text-light-secondary underline">Pedir pelo WhatsApp</a>
        </div>
      </footer>
    </article>`).join('');
}

function renderIngredients() {
  $('#ingredients-grid').innerHTML = toppings.map(topping => `
    <article class="bg-light-surface-container-lowest rounded-xl p-gutter-md shadow-sm border border-light-outline-variant/30 flex flex-col items-center gap-gutter-sm text-center transition-transform duration-state-change hover:-translate-y-1">
      <div class="w-full aspect-square rounded-lg overflow-hidden bg-light-surface-container-low">
        <img src="${escapeHtml(topping.image)}" alt="${escapeHtml(topping.alt)}" class="w-full h-full object-cover" width="1024" height="1024" loading="lazy">
      </div>
      <span class="font-title text-label-lg text-light-on-surface" data-design-text-token="label-lg">${escapeHtml(topping.name)}</span>
    </article>`).join('');
}

const sizeBase = 'size-option-btn rounded-xl p-gutter-md text-left flex flex-col gap-gutter-xs transition-colors duration-state-change';
const chipBase = 'topping-chip inline-flex min-h-11 items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full font-label text-label-md transition-colors duration-state-change';
function renderSizes() {
  $('#size-options').innerHTML = sizes.map(size => `
    <button type="button" data-size-id="${escapeHtml(size.id)}" aria-pressed="false" class="${sizeBase} border border-light-outline-variant hover:bg-light-secondary-container/40">
      <span class="font-title text-title-md text-light-on-surface">${escapeHtml(size.label)}</span>
      <span class="font-body text-label-md text-light-on-surface-variant">${escapeHtml(size.description)}</span>
      <span class="font-title text-label-lg text-light-primary tabular-nums">${formatBRL(size.price) ?? 'Consulte'}</span>
    </button>`).join('');
}

function renderToppings() {
  $('#toppings-options').innerHTML = toppings.map(topping => `
    <div class="inline-flex items-center gap-gutter-xs">
      <button type="button" data-topping="${escapeHtml(topping.id)}" aria-pressed="false" class="${chipBase} bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-secondary-container">
        <span>${escapeHtml(topping.name)}</span>
      </button>
      <span data-topping-controls="${escapeHtml(topping.id)}" hidden class="cart-topping-quantity"><button type="button" data-topping-quantity="${escapeHtml(topping.id)}" data-delta="-1" aria-label="Diminuir ${escapeHtml(topping.name)}">${icon('remove')}</button><span data-topping-count="${escapeHtml(topping.id)}">1</span><button type="button" data-topping-quantity="${escapeHtml(topping.id)}" data-delta="1" aria-label="Aumentar ${escapeHtml(topping.name)}">${icon('add')}</button></span>
    </div>`).join('');
  const price = formatBRL(orderSettings.extraToppingPrice);
  $('#toppings-policy').textContent = `Até ${orderSettings.includedToppings} inclusos • extras ${price ? `+ ${price}` : 'a consultar'}`;
}

function renderAddons() {
  $('#addons-options').innerHTML = addons.map(addon => `
    <label class="flex items-center justify-between gap-gutter-sm p-gutter-md rounded-lg border border-light-outline-variant/60 cursor-pointer hover:bg-light-surface-container-low transition-colors duration-state-change">
      <span class="flex items-center gap-gutter-sm">
        <input type="checkbox" class="addon-checkbox rounded text-light-primary focus:ring-light-secondary" data-addon="${escapeHtml(addon.id)}">
        <span class="font-body text-body-md text-light-on-surface">${escapeHtml(addon.label || addon.name)}</span>
      </span>
      <span class="font-label text-label-md ${addon.price === 0 ? 'text-light-tertiary' : 'text-light-primary tabular-nums'}">${addon.price === 0 ? 'Grátis' : formatBRL(addon.price) ? `+ ${formatBRL(addon.price)}` : 'Consulte'}</span>
    </label>`).join('');
}

const order = createOrder();
let cart = [];
let editingId = null;
let editingOrder = null;
let cartFocus = null;
let editorFocus = null;
let storage;
try { storage = window.localStorage; } catch (error) { console.warn('Armazenamento local indisponível.', error); }
cart = recoverCart(storage);

function quantityControl(id, quantity, prefix) {
  return `<span class="inline-flex items-center gap-gutter-xs bg-light-surface-container-low rounded-full p-gutter-xs">
    <button type="button" data-cart-action="${prefix}-decrease" data-id="${escapeHtml(id)}" aria-label="Diminuir quantidade" ${quantity <= 1 ? 'disabled' : ''} class="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-light-surface-container-lowest text-light-primary inline-flex items-center justify-center">${icon('remove')}</button>
    <span class="px-gutter-xs font-label text-label-md text-light-on-surface tabular-nums">${quantity}</span>
    <button type="button" data-cart-action="${prefix}-increase" data-id="${escapeHtml(id)}" aria-label="Aumentar quantidade" ${quantity >= orderSettings.maxQuantity ? 'disabled' : ''} class="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-light-surface-container-lowest text-light-primary inline-flex items-center justify-center">${icon('add')}</button></span>`;
}

function updateSummary() {
  const size = sizes.find(item => item.id === order.sizeId);
  const selectedToppings = order.toppings.map(id => toppings.find(item => item.id === id)?.name).filter(Boolean);
  const selectedAddons = order.addons.map(id => addons.find(item => item.id === id)?.name).filter(Boolean);
  const total = calculateTotal(order);

  document.querySelectorAll('[data-size-id]').forEach(button => {
    const selected = button.dataset.sizeId === order.sizeId;
    button.setAttribute('aria-pressed', String(selected));
    button.className = `${sizeBase} ${selected ? 'border-2 border-light-primary bg-light-secondary-container/50' : 'border border-light-outline-variant hover:bg-light-secondary-container/40'}`;
    button.firstElementChild.classList.toggle('text-light-primary', selected);
    button.firstElementChild.classList.toggle('text-light-on-surface', !selected);
  });
  document.querySelectorAll('[data-topping]').forEach(button => {
    const selected = order.toppings.includes(button.dataset.topping);
    button.setAttribute('aria-pressed', String(selected));
    button.className = `${chipBase} ${selected ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-secondary-container'}`;
    const currentIcon = button.querySelector('.material-symbols-outlined');
    if (selected && !currentIcon) button.insertAdjacentHTML('afterbegin', icon('check'));
    if (!selected && currentIcon) currentIcon.remove();
    const controls = document.querySelector(`[data-topping-controls="${button.dataset.topping}"]`);
    controls.hidden = !selected;
    const quantity = toppingQuantity(order, button.dataset.topping);
    controls.querySelector('[data-topping-count]').textContent = String(quantity);
    controls.querySelector('[data-delta="-1"]').disabled = quantity <= 1;
    controls.querySelector('[data-delta="1"]').disabled = quantity >= orderSettings.maxToppingQuantity;
  });
  document.querySelectorAll('[data-addon]').forEach(checkbox => { checkbox.checked = order.addons.includes(checkbox.dataset.addon); });
  $('#qty-value').textContent = String(order.quantity);
  $('#qty-decrease').disabled = order.quantity === 1;
  $('#qty-increase').disabled = order.quantity === orderSettings.maxQuantity;
  $('#summary-size').textContent = size.label;
  $('#summary-qty').textContent = order.quantity === 1 ? '1 copo' : `${order.quantity} copos`;
  $('#summary-toppings').textContent = selectedToppings.join(', ') || 'Nenhum acompanhamento selecionado';
  $('#summary-addons').textContent = selectedAddons.join(', ') || 'Nenhum complemento extra';
  $('#summary-total').textContent = total === null ? 'Consulte' : formatBRL(total);
  $('#whatsapp-checkout-btn').href = whatsappUrl(orderMessage(order));
}

function announce(message) { $('#cart-feedback').textContent = message; }

function syncCart() {
  const saved = persistCart(cart, storage);
  renderCart();
  if (!saved) announce('O carrinho está disponível nesta página, mas não foi possível salvá-lo neste navegador.');
}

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
    const details = orderDetails(current);
    const image = orderImage(current);
    const subtotal = calculateTotal(current);
    const chips = [...details.toppings.map(topping => `${topping.name}${topping.quantity > 1 ? ` ×${topping.quantity}` : ''}`), ...details.addons.map(addon => addon.name)];
    return `<article data-cart-item="${escapeHtml(item.id)}" class="bg-light-surface-container-lowest rounded-xl p-gutter-md border border-light-outline-variant/40 shadow-sm flex flex-col gap-gutter-sm">
      <div class="flex items-start gap-gutter-sm sm:gap-gutter-md">
        <img src="${escapeHtml(image.image)}" alt="${escapeHtml(image.alt)}" class="w-14 h-14 sm:w-16 sm:h-16 rounded-lg object-cover shrink-0">
        <div class="flex-1 min-w-0 flex flex-col gap-gutter-xs">
          <div class="flex items-start justify-between gap-gutter-xs"><div class="flex flex-col"><span class="font-label text-label-sm text-light-secondary">Copo ${index + 1}</span><h3 class="font-headline text-title-md text-light-primary">${escapeHtml(details.title)}</h3></div><span class="font-title text-title-md text-light-primary tabular-nums whitespace-nowrap">${subtotal === null ? 'Consulte' : formatBRL(subtotal)}</span></div>
          <div class="flex flex-wrap gap-gutter-xs">${chips.map(chip => `<span class="px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container/70 text-light-primary font-label text-label-sm">${escapeHtml(chip)}</span>`).join('')}</div>
        </div>
      </div>
      <div class="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant/30">
        ${quantityControl(item.id, current.quantity, 'item')}
        <div class="flex items-center gap-gutter-xs"><button type="button" data-cart-action="edit" data-id="${escapeHtml(item.id)}" aria-label="Editar copo ${index + 1}" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container/60 text-light-primary font-label text-label-sm">${icon('edit')}<span>Editar</span></button><button type="button" data-cart-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remover copo ${index + 1}" class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full text-light-error font-label text-label-sm">${icon('delete')}<span>Remover</span></button></div>
      </div>
    </article>`;
  }).join('');
  const total = cartTotal(cart);
  $('#cart-subtotal').textContent = total === null ? 'Consulte' : formatBRL(total);
  $('#cart-total').textContent = total === null ? 'Consulte' : formatBRL(total);
  $('#cart-checkout').href = whatsappUrl(cartMessage(cart));
}

function setCartOpen(open, trigger) {
  if (open && $('#cart-overlay').hidden) cartFocus = trigger ?? document.activeElement;
  $('#cart-overlay').hidden = !open;
  $('#cart-toggle').setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('cart-open', open);
  if (open) $('#cart-close').focus();
  else if (cartFocus?.isConnected) cartFocus.focus();
}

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
  const image = orderImage(editingOrder);
  $('#cart-edit-image').src = image.image;
  $('#cart-edit-image').alt = image.alt;
  $('#cart-edit-title').textContent = `Editar ${orderTitle(editingOrder)}`;
  $('#cart-edit-sizes').innerHTML = sizes.map(size => `<button type="button" data-edit-size="${escapeHtml(size.id)}" aria-pressed="${editingOrder.sizeId === size.id}" class="rounded-xl p-gutter-sm border ${editingOrder.sizeId === size.id ? 'border-2 border-light-primary bg-light-secondary-container/60' : 'border-light-outline-variant'} text-left flex flex-col gap-gutter-xs"><span class="font-title text-label-lg text-light-primary">${escapeHtml(size.label)}</span><span class="font-label text-label-sm text-light-on-surface-variant">${formatBRL(basePrice({ ...editingOrder, sizeId: size.id })) ?? 'Consulte'}</span></button>`).join('');
  $('#cart-edit-policy').textContent = `Até ${Math.max(orderSettings.includedToppings, getProduct(editingOrder.productId)?.toppings.length ?? 0)} inclusos • extras ${formatBRL(orderSettings.extraToppingPrice) ? `+ ${formatBRL(orderSettings.extraToppingPrice)}` : 'a consultar'}`;
  $('#cart-edit-toppings').innerHTML = toppings.map(topping => {
    const selected = editingOrder.toppings.includes(topping.id);
    const quantity = toppingQuantity(editingOrder, topping.id);
    return `<div class="inline-flex items-center gap-gutter-xs"><button type="button" data-edit-topping="${escapeHtml(topping.id)}" aria-pressed="${selected}" class="cart-topping inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${selected ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface'}">${selected ? icon('check') : ''}${escapeHtml(topping.name)}</button>${selected ? `<span class="cart-topping-quantity"><button type="button" data-edit-topping-quantity="${escapeHtml(topping.id)}" data-delta="-1" aria-label="Diminuir ${escapeHtml(topping.name)}" ${quantity <= 1 ? 'disabled' : ''}>${icon('remove')}</button><span>${quantity}</span><button type="button" data-edit-topping-quantity="${escapeHtml(topping.id)}" data-delta="1" aria-label="Aumentar ${escapeHtml(topping.name)}" ${quantity >= orderSettings.maxToppingQuantity ? 'disabled' : ''}>${icon('add')}</button></span>` : ''}</div>`;
  }).join('');
  $('#cart-edit-addons').innerHTML = addons.map(addon => `<label class="flex items-center gap-gutter-xs text-light-on-surface font-label text-label-sm"><input type="checkbox" data-edit-addon="${escapeHtml(addon.id)}" ${editingOrder.addons.includes(addon.id) ? 'checked' : ''} class="rounded text-light-primary"><span>${escapeHtml(addon.label || addon.name)} ${addon.price ? `(+ ${formatBRL(addon.price)})` : '(Grátis)'}</span></label>`).join('');
  $('#cart-edit-quantity').textContent = String(editingOrder.quantity);
  $('#cart-edit-decrease').disabled = editingOrder.quantity <= 1;
  $('#cart-edit-increase').disabled = editingOrder.quantity >= orderSettings.maxQuantity;
  const total = calculateTotal(editingOrder);
  $('#cart-edit-total').textContent = total === null ? 'Consulte' : formatBRL(total);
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

function addToCart(target, trigger) {
  if (!addCartItem(cart, target)) return;
  syncCart();
  setCartOpen(true, trigger);
  announce('Produto adicionado ao carrinho.');
}

function setupCart() {
  $('#cart-toggle').addEventListener('click', () => setCartOpen($('#cart-overlay').hidden));
  $('#cart-close').addEventListener('click', () => setCartOpen(false));
  $('#cart-backdrop').addEventListener('click', () => setCartOpen(false));
  $('#cart-continue').addEventListener('click', () => setCartOpen(false));
  $('#cart-explore').addEventListener('click', () => { setCartOpen(false); $('#cardapio').scrollIntoView(); });
  $('#cart-clear').addEventListener('click', () => { clearCart(cart); syncCart(); $('#cart-explore').focus(); announce('Carrinho limpo.'); });
  $('#products-grid').addEventListener('click', event => {
    const button = event.target.closest('[data-product-order]');
    if (button) addToCart(createProductOrder(getProduct(button.dataset.productOrder)), button);
  });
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
      const next = $('#cart-items').querySelector('[data-cart-action="remove"]') ?? $('#cart-explore');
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
  $('#cart-edit-sizes').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-size]');
    if (button) { editingOrder.sizeId = button.dataset.editSize; renderEditor(); }
  });
  $('#cart-edit-toppings').addEventListener('click', event => {
    const button = event.target.closest('[data-edit-topping], [data-edit-topping-quantity]');
    if (!button) return;
    const topping = button.dataset.editTopping;
    if (topping) toggleTopping(editingOrder, topping);
    else changeToppingQuantity(editingOrder, button.dataset.editToppingQuantity, Number(button.dataset.delta));
    renderEditor();
    const next = topping ? document.querySelector(`[data-edit-topping="${topping}"]`) : document.querySelector(`[data-edit-topping-quantity="${button.dataset.editToppingQuantity}"][data-delta="${button.dataset.delta}"]`);
    if (next && !next.disabled) next.focus();
  });
  $('#cart-edit-addons').addEventListener('change', event => {
    const checkbox = event.target.closest('[data-edit-addon]');
    if (!checkbox) return;
    const id = checkbox.dataset.editAddon;
    if (checkbox.checked) editingOrder.addons.push(id);
    else editingOrder.addons = editingOrder.addons.filter(value => value !== id);
    renderEditor();
    document.querySelector(`[data-edit-addon="${id}"]`).focus();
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
  window.matchMedia('(min-width: 768px)').addEventListener('change', event => { if (event.matches) close(); });
}

function setupOrder() {
  $('#size-options').addEventListener('click', event => {
    const button = event.target.closest('[data-size-id]');
    if (!button) return;
    order.sizeId = button.dataset.sizeId;
    updateSummary();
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

function setupWhatsApp() {
  document.querySelectorAll('[data-whatsapp]').forEach(link => {
    link.href = whatsappUrl(business.messages[link.dataset.whatsapp]);
  });
  if (business.instagram) {
    const link = document.createElement('a');
    link.href = business.instagram;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'inline-flex items-center gap-gutter-sm font-body text-body-md text-lilac-soft hover:text-light-on-primary';
    link.innerHTML = '<span class="material-symbols-outlined text-title-md" aria-hidden="true">photo_camera</span><span>Instagram</span>';
    $('[data-whatsapp="contact"]').before(link);
  }
}

function setupReveal() {
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const elements = document.querySelectorAll('.reveal-on-scroll');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  elements.forEach(element => {
    if (element.getBoundingClientRect().top < window.innerHeight) element.classList.add('is-visible');
    observer.observe(element);
  });
  document.documentElement.classList.add('motion-ready');
}

renderProducts();
renderIngredients();
renderSizes();
renderToppings();
renderAddons();
setupMenu();
setupOrder();
setupWhatsApp();
setupCart();
updateSummary();
renderCart();
setupReveal();
