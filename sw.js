// Network-first app shell: iPhone users receive new versions without reinstalling.
const CACHE = 'wealthpilot-v2.0';
const SHELL = ['./', './index.html', './app.css', './app.js', './catalog.js', './app.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if(url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  event.respondWith(
    fetch(event.request, {cache:'no-store'}).then(response => {
      if(response.ok){
        const copy=response.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put(event.request,copy)).catch(()=>{}));
      }
      return response;
    }).catch(async () => {
      const match=await caches.match(event.request,{ignoreSearch:true});
      return match || Response.error();
    })
  );
});
