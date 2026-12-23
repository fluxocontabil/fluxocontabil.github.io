// Portal do Cliente: recebe os avisos no celular. Não guarda nenhuma página nem dado do cliente.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titulo || 'Portal do Cliente', {
    body: d.corpo || 'Seu contador enviou uma novidade.', tag: d.tag, renotify: !!d.tag,
    icon: '../icon-192.png', vibrate: [90, 60, 140], data: { hash: d.hash || '' } }));
});
// Toque no aviso: abre o portal direto nos impostos
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.hash) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async abas => {
    const a = abas.find(x => x.url.startsWith(self.registration.scope));
    if (!a) return self.clients.openWindow(self.registration.scope + hash);
    if (hash) a.postMessage({ abrir: hash });
    return a.focus();
  }));
});
