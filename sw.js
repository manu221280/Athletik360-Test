const PREFIX='a360-test-';
const CACHE=PREFIX+'2026-12-15-s1j';
const ASSETS=['./','./build.js?v=2026-12-15-s1j','./index.html','./storage-v2.js?v=2026-12-15-s1j','./sources.js?v=2026-12-15-s1j','./domain/energy.js?v=2026-12-15-s1j','./domain/trend.js?v=2026-12-15-s1j','./domain/progress.js?v=2026-12-15-s1j','./domain/macros.js?v=2026-12-15-s1j','./domain/gymrun.js?v=2026-12-15-s1j','./domain/body.js?v=2026-12-15-s1j','./domain/training.js?v=2026-12-15-s1j','./domain/muscles.js?v=2026-12-15-s1j','./domain/workouts.js?v=2026-12-15-s1j','./domain/load.js?v=2026-12-15-s1j','./domain/season.js?v=2026-12-15-s1j','./domain/regeneration.js?v=2026-12-15-s1j','./domain/stats.js?v=2026-12-15-s1j','./domain/goal.js?v=2026-12-15-s1j','./domain/backup.js?v=2026-12-15-s1j','./engine/safety.js?v=2026-12-15-s1j','./engine/rules/energy.js?v=2026-12-15-s1j','./engine/resolver.js?v=2026-12-15-s1j','./engine/explain.js?v=2026-12-15-s1j','./engine/context.js?v=2026-12-15-s1j','./ui/nutrition.js?v=2026-12-15-s1j','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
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
