/* Offline shell only. Room requests, player sessions, and API data are never cached. */
const shell='shuttle-shell-__BUILD_ID__';
const files=['/','/style.css','/avatar.js','/court.js','/motion.js','/arena-art.js','/layout.js','/profile.js','/install.js','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(shell).then(cache=>cache.addAll(files))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('shuttle-shell-')&&key!==shell).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin||!files.includes(url.pathname))return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).catch(async()=>await(await caches.open(shell)).match('/')||Response.error()));return;
 }
 event.respondWith(fetch(req).catch(async()=>await(await caches.open(shell)).match(url.pathname)||Response.error()));
});
