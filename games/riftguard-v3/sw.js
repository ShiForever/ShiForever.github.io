// Retire only the old V3 worker. Leave running tabs and saved games alone.
const scope = new URL(self.registration.scope);
self.addEventListener('activate', event => event.waitUntil((async () => {
  if (scope.pathname !== '/games/riftguard-v3/') return;
  try { await caches.delete('ue-data-v2:' + scope.pathname); }
  finally { await self.registration.unregister(); }
})()));
