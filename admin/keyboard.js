// Teclado virtual. No Android a página encolhe sozinha (interactive-widget no admin.html).
// No iPhone o teclado cobre a página sem avisar o CSS: aqui a área visível vira variável.
const root = document.documentElement;
const view = window.visualViewport;
const isTyping = element => Boolean(element?.matches('input:not([type="checkbox"]):not([type="file"]), textarea'));

// Rola só o necessário para o campo e, se couber, o botão de enviar ficarem à vista.
function reveal() {
  const field = document.activeElement;
  if (!isTyping(field)) return;
  if (field.closest('dialog')) { field.scrollIntoView({ block: 'nearest' }); return; }
  const button = field.closest('.access form')?.querySelector('[type="submit"]');
  if (!button) return;
  const margin = 12;
  const top = (field.closest('.field') ?? field).getBoundingClientRect().top - margin;
  const visibleTop = view.offsetTop;
  const visibleBottom = visibleTop + view.height;
  const end = button.getBoundingClientRect().bottom + margin;
  const bottom = end - top <= view.height ? end : field.getBoundingClientRect().bottom + margin;
  if (bottom > visibleBottom) window.scrollBy(0, bottom - visibleBottom);
  else if (top < visibleTop) window.scrollBy(0, top - visibleTop);
}

function update() {
  if (view.scale > 1.05) return; // zoom com os dedos também muda a área visível
  const covered = Math.round(root.clientHeight - view.height);
  const open = covered > 120 && isTyping(document.activeElement);
  root.classList.toggle('keyboard-open', open);
  root.style.setProperty('--keyboard', open ? `${covered}px` : '0px');
  root.style.setProperty('--visible-height', `${Math.round(view.height)}px`);
  root.style.setProperty('--visible-top', open ? `${Math.round(view.offsetTop)}px` : '0px');
}

export const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

export function setupKeyboard() {
  if (!view || !isTouch()) return;
  view.addEventListener('resize', () => {
    update();
    reveal();
    // O Safari pode deixar a página deslocada depois que o teclado fecha.
    if (!isTyping(document.activeElement) && root.scrollHeight <= root.clientHeight) window.scrollTo(0, 0);
  });
  view.addEventListener('scroll', update);
  document.addEventListener('focusin', () => { update(); reveal(); });
}
