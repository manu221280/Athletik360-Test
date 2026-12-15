const PREFIX='a360-test-';
const CACHE=PREFIX+'2026-12-15-s1l';
const ASSETS=['./','./build.js?v=2026-12-15-s1l','./index.html','./storage-v2.js?v=2026-12-15-s1l','./sources.js?v=2026-12-15-s1l','./domain/energy.js?v=2026-12-15-s1l','./domain/trend.js?v=2026-12-15-s1l','./domain/progress.js?v=2026-12-15-s1l','./domain/macros.js?v=2026-12-15-s1l','./domain/gymrun.js?v=2026-12-15-s1l','./domain/body.js?v=2026-12-15-s1l','./domain/training.js?v=2026-12-15-s1l','./domain/muscles.js?v=2026-12-15-s1l','./domain/workouts.js?v=2026-12-15-s1l','./domain/load.js?v=2026-12-15-s1l','./domain/season.js?v=2026-12-15-s1l','./domain/regeneration.js?v=2026-12-15-s1l','./domain/stats.js?v=2026-12-15-s1l','./domain/goal.js?v=2026-12-15-s1l','./domain/backup.js?v=2026-12-15-s1l','./engine/safety.js?v=2026-12-15-s1l','./engine/rules/energy.js?v=2026-12-15-s1l','./engine/resolver.js?v=2026-12-15-s1l','./engine/explain.js?v=2026-12-15-s1l','./engine/context.js?v=2026-12-15-s1l','./ui/nutrition.js?v=2026-12-15-s1l','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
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
