const PREFIX='a360-test-';
const CACHE=PREFIX+'2026-12-16-p6c';
const ASSETS=['./','./build.js?v=2026-12-16-p6c','./index.html','./storage-v2.js?v=2026-12-16-p6c','./sources.js?v=2026-12-16-p6c','./domain/energy.js?v=2026-12-16-p6c','./domain/trend.js?v=2026-12-16-p6c','./domain/progress.js?v=2026-12-16-p6c','./domain/macros.js?v=2026-12-16-p6c','./domain/gymrun.js?v=2026-12-16-p6c','./domain/body.js?v=2026-12-16-p6c','./domain/training.js?v=2026-12-16-p6c','./domain/muscles.js?v=2026-12-16-p6c','./domain/swap.js?v=2026-12-16-p6c','./domain/sportblock.js?v=2026-12-16-p6c','./domain/workouts.js?v=2026-12-16-p6c','./domain/load.js?v=2026-12-16-p6c','./domain/season.js?v=2026-12-16-p6c','./domain/regeneration.js?v=2026-12-16-p6c','./domain/stats.js?v=2026-12-16-p6c','./domain/goal.js?v=2026-12-16-p6c','./domain/backup.js?v=2026-12-16-p6c','./engine/safety.js?v=2026-12-16-p6c','./engine/rules/energy.js?v=2026-12-16-p6c','./engine/resolver.js?v=2026-12-16-p6c','./engine/explain.js?v=2026-12-16-p6c','./engine/context.js?v=2026-12-16-p6c','./ui/nutrition.js?v=2026-12-16-p6c','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install', event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))),self.clients.claim()]))});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
 const req=event.request;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).then(resp=>{if(resp.ok){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{})}return resp}).catch(()=>caches.open(CACHE).then(c=>c.match(req).then(r=>r||c.match('./index.html')))));
 }else{
  event.respondWith(caches.open(CACHE).then(c=>c.match(req)).then(cached=>cached||fetch(req)));
 }
});
