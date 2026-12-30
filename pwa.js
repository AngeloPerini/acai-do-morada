// Instalação, Service Worker e aviso de conexão.
export function setupPwa() {
  const offline = document.querySelector('#offline-notice');
  const updateConnection = () => { offline.hidden = navigator.onLine; };
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
  updateConnection();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    // O endereço relativo mantém o escopo em /acai-do-morada/ no GitHub Pages.
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' })
      .catch(error => console.warn('Uso sem conexão indisponível.', error));
  }

  const install = document.querySelector('#install-app');
  const help = document.querySelector('#install-help');
  const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (installed) return;

  let installPrompt;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    install.hidden = false;
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; help.hidden = true; });

  // O iPhone não oferece instalação automática; o caminho é pelo menu Compartilhar.
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isApple) install.hidden = false;

  install.addEventListener('click', async () => {
    if (!installPrompt) {
      help.hidden = !help.hidden;
      install.setAttribute('aria-expanded', String(!help.hidden));
      return;
    }
    const prompt = installPrompt;
    installPrompt = null;
    install.hidden = true;
    await prompt.prompt();
  });
}
