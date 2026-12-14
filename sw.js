const prefix='market-list-static-'
const version=prefix+'2'
const shell=['./','./index.html','./style.css','./app.mjs','./ui.mjs','./model.mjs','./storage.mjs',
  './settings.mjs','./excel.mjs','./zip.mjs','./layout.mjs','./render.mjs','./pdf.mjs',
  './manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch.png']
self.addEventListener('install',event=>event.waitUntil(
  caches.open(version).then(cache=>cache.addAll(shell.map(path=>new Request(path,{cache:'reload'}))))
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith(prefix)&&name!==version) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope)) return
  event.respondWith(caches.open(version).then(async cache=>
    await cache.match(request,{ignoreSearch:true})||fetch(request)))
})
