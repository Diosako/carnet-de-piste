// Carnet de piste : ouverture hors connexion et notifications.
const V = 'carnet-1', API = 'https://pozywtghgwsusnfvmzfk.supabase.co/functions/v1/carnet-app';
const FICHIERS = ['./', 'app.webmanifest', 'b400.woff2', 'b600.woff2', 'c600.woff2', 'c700.woff2', 'c900i.woff2', 'icone-192.png', 'icone-512.png', 'badge.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('carnet-') && k !== V && k !== 'carnet-prive').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (e.request.mode === 'navigate') { // la dernière version si le réseau répond, sinon celle du téléphone
    e.respondWith(Promise.race([fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put('./', k)); } return r; }), new Promise((_, n) => setTimeout(n, 3500))]).catch(() => caches.match('./', { cacheName: V })).then(r => r || caches.match('./')));
    return;
  }
  e.respondWith(caches.match(e.request, { cacheName: V }).then(r => r || fetch(e.request)));
});
const jeton = async () => (await (await caches.open('carnet-prive')).match('prive-jeton'))?.text();
const montrer = (titre, o) => self.registration.showNotification(titre, { icon: 'icone-192.png', badge: 'badge.png', lang: 'fr', ...o });
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil((async () => {
    if (d.type === 'repos') { // rien si l'appli est ouverte devant toi, elle sonne déjà ; rien non plus si tu as passé le repos
      const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (l.some(c => c.visibilityState === 'visible')) return;
      const r = await (await caches.open('carnet-prive')).match('prive-repos'); if (r && (await r.text()) !== d.id) return;
      return montrer(d.titre, { body: d.texte, tag: 'repos', renotify: true, vibrate: [200, 100, 200] });
    }
    const seance = d.type === 'rappel' || d.type === 'relance';
    return montrer(d.titre || 'Carnet de piste', { body: d.texte || '', tag: seance ? 'seance' : 'info', renotify: seance, data: { jour: d.jour }, actions: seance ? [{ action: 'fait', title: 'C’est fait' }, { action: 'ouvrir', title: 'Ouvrir' }] : [] });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const jour = e.notification.data?.jour;
  if (e.action === 'fait' && jour) {
    e.waitUntil((async () => {
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'fait', jeton: await jeton(), jour }) });
        if (!r.ok) throw 0;
        (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage('maj'));
        return montrer('Séance notée', { body: 'Coup placé : 100 PV de moins pour le boss. Ouvre l’appli pour le voir.', tag: 'seance' });
      } catch { return montrer('Pas de réseau', { body: 'Ouvre l’appli et touche « C’est déjà fait ».', tag: 'seance' }); }
    })());
    return;
  }
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => { const c = l.find(c => c.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./'); }));
});
