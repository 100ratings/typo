'use strict';
const VERSION='1.0.17';
const CACHE='typo-local-'+VERSION;
const ASSETS=['./','./index.html','./styles.css?v='+VERSION,'./categories.js?v='+VERSION,'./engine.js?v='+VERSION,'./app.js?v='+VERSION,'./dictionary.txt?v='+VERSION,'./manifest.webmanifest?v='+VERSION,'./assets/typologo.png?v='+VERSION,'./assets/fourthfloor.png?v='+VERSION,'./assets/icon-180.png?v='+VERSION,'./assets/icon-192.png?v='+VERSION,'./assets/icon-512.png?v='+VERSION,'./assets/favicon-16x16.png?v='+VERSION,'./assets/favicon-32x32.png?v='+VERSION,'./assets/favicon.ico?v='+VERSION];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('typo-local-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);if(req.method!=='GET'||u.origin!==self.location.origin)return;
 if(u.pathname.endsWith('/version.json')){e.respondWith(fetch(req,{cache:'no-store'}));return;}
 if(req.mode==='navigate'){
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const saved=await c.match('./index.html')||await c.match('./');
    // Regular launches use the installed shell immediately. Explicit version
    // reloads still go to the network; version.json is always network-only.
    if(saved&&!u.searchParams.has('v')&&!u.searchParams.has('t'))return saved;
    try{const r=await fetch(req,{cache:'no-store'});if(r.ok)return r;}catch(_){}
    return saved||Response.error();
  })());
  return;
 }
 e.respondWith((async()=>{const c=await caches.open(CACHE);const saved=await c.match(req);if(saved)return saved;const r=await fetch(req);if(r.ok&&u.searchParams.get('v')===VERSION)await c.put(req,r.clone());return r;})());
});
