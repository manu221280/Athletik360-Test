const PREFIX='a360-test-';
const CACHE=PREFIX+'2026-12-14-s1g';
const ASSETS=['./','./build.js?v=2026-12-14-s1g','./index.html','./storage-v2.js?v=2026-12-14-s1g','./sources.js?v=2026-12-14-s1g','./domain/energy.js?v=2026-12-14-s1g','./domain/trend.js?v=2026-12-14-s1g','./domain/progress.js?v=2026-12-14-s1g','./domain/macros.js?v=2026-12-14-s1g','./domain/gymrun.js?v=2026-12-14-s1g','./domain/body.js?v=2026-12-14-s1g','./domain/training.js?v=2026-12-14-s1g','./domain/muscles.js?v=2026-12-14-s1g','./domain/workouts.js?v=2026-12-14-s1g','./domain/load.js?v=2026-12-14-s1g','./domain/season.js?v=2026-12-14-s1g','./domain/regeneration.js?v=2026-12-14-s1g','./domain/stats.js?v=2026-12-14-s1g','./domain/goal.js?v=2026-12-14-s1g','./domain/backup.js?v=2026-12-14-s1g','./engine/safety.js?v=2026-12-14-s1g','./engine/rules/energy.js?v=2026-12-14-s1g','./engine/resolver.js?v=2026-12-14-s1g','./engine/explain.js?v=2026-12-14-s1g','./engine/context.js?v=2026-12-14-s1g','./ui/nutrition.js?v=2026-12-14-s1g','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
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
