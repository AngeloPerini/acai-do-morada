// Animações do novo design. Nenhuma altera o estado do pedido.
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function animate(element, ...classes) {
  if (!element) return;
  element.classList.remove(...classes);
  void element.offsetWidth;
  element.classList.add(...classes);
}

let toastTimer;
export function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.querySelector('[data-toast-text]').textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2400);
}

function splash(x, y) {
  const wrap = document.createElement('div');
  wrap.className = 'acai-splash-wrap';
  wrap.style.left = `${x - 28}px`;
  wrap.style.top = `${y - 28}px`;
  const ring = document.createElement('span');
  ring.className = 'acai-splash-ring';
  wrap.append(ring);
  for (const [tx, ty, color] of [[-18, -16, '#831ADA'], [18, -14, '#FACC15'], [-20, 10, '#4E1A6B'], [16, 14, '#831ADA'], [0, -22, '#350051']]) {
    const dot = document.createElement('span');
    dot.className = 'acai-splash-dot';
    dot.style.setProperty('--tx', `${tx}px`);
    dot.style.setProperty('--ty', `${ty}px`);
    dot.style.background = color;
    wrap.append(dot);
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 420);
}

export function flyToCart(button, image, source) {
  const target = document.querySelector('#cart-toggle');
  const impact = () => {
    animate(target, 'is-cart-wobbling', 'is-cart-pulsing');
    animate(document.querySelector('#cart-count'), 'is-badge-popping');
  };
  animate(button, 'is-btn-clicked');
  if (reducedMotion() || !source) return impact();

  let start = (image ?? button).getBoundingClientRect();
  if (start.bottom < 0 || start.top > window.innerHeight) start = button.getBoundingClientRect();
  const startX = start.left + start.width / 2;
  const startY = start.top + start.height / 2;
  const clone = document.createElement('img');
  clone.src = source;
  clone.alt = '';
  clone.className = 'fly-product-clone';
  clone.setAttribute('aria-hidden', 'true');
  document.body.append(clone);

  const begin = performance.now();
  const step = now => {
    const raw = Math.max(0, Math.min(1, (now - begin) / 740));
    const t = raw < .5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
    const end = target.getBoundingClientRect();
    const endX = end.left + end.width / 2;
    const endY = end.top + end.height / 2;
    const controlX = (startX + endX) / 2 - Math.min(110, Math.abs(endX - startX) * .28);
    const controlY = Math.min(startY, endY) - 120;
    const x = (1 - t) ** 2 * startX + 2 * (1 - t) * t * controlX + t ** 2 * endX;
    const y = (1 - t) ** 2 * startY + 2 * (1 - t) * t * controlY + t ** 2 * endY;
    clone.style.transform = `translate3d(${x - 34}px, ${y - 34}px, 0) scale(${1 - .72 * t}) rotate(${-8 + 18 * t}deg)`;
    clone.style.opacity = raw > .85 ? String(Math.max(0, 1 - (raw - .85) * 6)) : '.96';
    if (raw < 1) return requestAnimationFrame(step);
    clone.remove();
    splash(endX, endY);
    impact();
  };
  requestAnimationFrame(step);
}

export function setupReveal() {
  if (!('IntersectionObserver' in window) || reducedMotion()) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal-on-scroll').forEach(element => {
    if (element.getBoundingClientRect().top < window.innerHeight) element.classList.add('is-visible');
    observer.observe(element);
  });
  document.documentElement.classList.add('motion-ready');
}

export function setupParallax() {
  const weakDevice = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || navigator.connection?.saveData;
  if (reducedMotion() || weakDevice || !('IntersectionObserver' in window)) {
    document.documentElement.classList.add('low-perf-device');
    return;
  }
  const active = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) active[entry.isIntersecting ? 'add' : 'delete'](entry.target);
  }, { rootMargin: '120px 0px' });
  document.querySelectorAll('[data-parallax-section]').forEach(section => observer.observe(section));
  let waiting = false;
  window.addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      if (window.innerWidth < 640) return;
      for (const section of active) {
        const box = section.getBoundingClientRect();
        const offset = box.top + box.height / 2 - window.innerHeight / 2;
        section.querySelectorAll('[data-parallax-layer]').forEach(layer => {
          const y = Math.max(-48, Math.min(48, offset * (Number(layer.dataset.parallaxSpeed) || 0)));
          layer.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        });
      }
    });
  }, { passive: true });
}
