const canUseServiceWorker = 'serviceWorker' in navigator;
const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

if (canUseServiceWorker && (location.protocol === 'https:' || isLocalhost)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .catch((error) => console.warn('[Titanes PWA] Service worker registration failed:', error));
  });
}
