/* Build injects JARD_VERSION and JARD_ASSETS above this file. */
const PREFIX='jard-app-v1-';
const CACHE=PREFIX+JARD_VERSION;
const ASSETS=new Set(JARD_ASSETS);
const root=new URL('/',self.location.origin).href;
const absolute=path=>new URL(path,self.location.origin).href;
async function fetchAsset(path){
 const response=await fetch(absolute(path),{cache:'reload',credentials:'omit',redirect:'error'});
 if(!response.ok||response.type==='opaque')throw Error('Unavailable application asset '+path);
 const type=response.headers.get('content-type')||'';
 if(path.endsWith('.js')&&!/javascript|ecmascript/i.test(type))throw Error('Unexpected script content type');
 if(path.endsWith('.css')&&!/text\/css/i.test(type))throw Error('Unexpected stylesheet content type');
 if(path!=='/'&&/text\/html/i.test(type))throw Error('Unexpected HTML for asset');
 return response;
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try{
   const html=await fetchAsset('/');
   if(!/text\/html/i.test(html.headers.get('content-type')||''))throw Error('Invalid app shell');
   const source=await html.clone().text();
   const urls=[...source.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>new URL(m[1],root));
   const scripts=urls.filter(u=>u.origin===self.location.origin&&u.pathname.startsWith('/assets/')&&u.pathname.endsWith('.js'));
   if(!scripts.length||scripts.some(u=>!ASSETS.has(u.pathname)))throw Error('Application shell and asset versions do not match');
   // Only the anonymous, local-first root shell and explicit build assets are stored.
   for(let i=0;i<JARD_ASSETS.length;i+=8)await Promise.all(JARD_ASSETS.slice(i,i+8).map(async path=>cache.put(absolute(path),await fetchAsset(path))));
   await cache.put(root,html);
  }catch(e){await caches.delete(CACHE);throw e;}
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  // Activation is deferred by the browser until existing controlled windows close.
  for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   try{return await fetch(request);}catch{
    const cached=await (await caches.open(CACHE)).match(root);
    if(!cached)return new Response('JARD: open online once to prepare offline mode.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    // Never hydrate a root SSR document at a different URL. Navigate home first.
    return url.pathname==='/'&&!url.search?cached:Response.redirect(root,302);
   }
  })());return;
 }
 if(url.search||!ASSETS.has(url.pathname))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);const saved=await cache.match(absolute(url.pathname));
  return saved||fetch(request);
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='JARD_STATUS'||!event.ports[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);const keys=new Set((await cache.keys()).map(r=>r.url));
  event.ports[0].postMessage({version:JARD_VERSION,ready:keys.has(root)&&JARD_ASSETS.every(p=>keys.has(absolute(p)))});
 })());
});
