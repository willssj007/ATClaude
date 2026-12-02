'use strict';
(function () {
  G.load();
  G.go('home', {}, { noPush: true });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });
})();
