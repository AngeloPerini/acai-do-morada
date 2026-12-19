import { addons, business, orderSettings, products, sizes, toppings } from './data.js';
import { calculateTotal, createOrder, formatBRL, orderMessage, productMessage, whatsappUrl } from './order.js';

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
        <a href="${escapeHtml(whatsappUrl(productMessage(product)))}" target="_blank" rel="noopener noreferrer" data-product-order="${escapeHtml(product.id)}" aria-label="Quero esse: ${escapeHtml(product.name)}" class="order-product-btn inline-flex items-center justify-center px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change">
          <span data-design-text-token="label-lg">Quero esse</span>
        </a>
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
    <button type="button" data-topping="${escapeHtml(topping.id)}" aria-pressed="false" class="${chipBase} bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-secondary-container">
      <span>${escapeHtml(topping.name)}</span>
    </button>`).join('');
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
  });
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
    const button = event.target.closest('[data-topping]');
    if (!button) return;
    const id = button.dataset.topping;
    if (order.toppings.includes(id)) order.toppings = order.toppings.filter(value => value !== id);
    else order.toppings.push(id);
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
updateSummary();
setupReveal();
