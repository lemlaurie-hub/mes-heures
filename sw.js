/*
 * Service worker de Mes heures.
 *
 * L'application est utilisable hors ligne : les fichiers nécessaires sont
 * conservés dans un cache versionné. Changer CACHE force le remplacement de
 * l'ancienne version après un déploiement.
 */
const CACHE='mes-heures-v73-pointage';
const ASSETS=['./','./index.html','./styles.css','./week-history.css','./planning-window.css','./core.js','./domain.js','./v17.js','./actual-day.js','./ui.js','./reprise.js','./projection-detail.js','./manifest.webmanifest','./icon.svg'].map(path=>/\.(js|css)$/.test(path)?path+'?v=73':path);

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE)
      .then(cache=>cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'}))))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key.startsWith('mes-heures-') && key!==CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

// Garder ensemble la page et ses scripts jusqu'à la prochaine installation.
// La vérification manuelle et les requêtes hors application passent par le réseau.
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
  if(url.searchParams.has('check'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(event.request);
    if(cached)return cached;
    if(event.request.mode==='navigate')return cache.match('./index.html');
    return fetch(event.request);
  })());
});
