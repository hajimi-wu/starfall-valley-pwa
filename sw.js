'use strict';
const revision='ae157a942f06504e';
const files=[
  "index.html",
  "manifest.json",
  "style.css",
  "icons/star.svg",
  "icons/star-192.png",
  "icons/star-512.png",
  "icons/mask-512.png",
  "icons/apple-180.png",
  "game.js",
  "assets/land.webp",
  "assets/props.webp",
  "assets/army.webp",
  "assets/units.webp",
  "assets/attack.webp",
  "assets/equipment.webp",
  "assets/skills.webp",
  "assets/faces.webp",
  "assets/sky.webp"
];
'use strict';
// The build writes a content revision and the exact file list for this scope.
const prefix='starfall-cache:'+self.registration.scope+':';
const slot=prefix+revision;
const root=self.registration.scope;
const absolute=files.map(path=>new URL(path,root).href);
const approved=new Set(absolute);
const home=new URL('index.html',root).href;
async function send(type,done=0){
 const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 for(const client of list)if(client.url.startsWith(root))client.postMessage({type,done,total:files.length})
}
async function copyOne(cache,url){
 const reply=await fetch(url,{cache:'reload',credentials:'same-origin'});
 if(!reply.ok||reply.status!==200||!reply.url.startsWith(root))throw Error('Resource not found: '+url);
 if(url!==home&&/text\/html/i.test(reply.headers.get('content-type')||''))throw Error('Unexpected HTML: '+url);
 await cache.put(url,reply)
}
async function hydrate(missing){
 const cache=await caches.open(slot);
 let done=absolute.length-missing.length;
 async function copy(){
  while(missing.length){
   const url=missing.shift();
   await copyOne(cache,url);await send('GAME_PROGRESS',++done)
  }
 }
 await Promise.all(Array.from({length:Math.min(4,missing.length)},copy))
}
self.addEventListener('install',e=>{
 e.waitUntil(hydrate(absolute.slice()).catch(async error=>{await send('GAME_ERROR');throw error}))
});
// Let active games finish on their original assets. A full update takes over
// once the previous windows close. Keep unrelated sites on this origin intact.
self.addEventListener('activate',e=>{
 e.waitUntil((async()=>{
  let previous=(await caches.keys()).filter(id=>id.startsWith(prefix)&&id!==slot);
  await Promise.all(previous.map(id=>caches.delete(id)));
  await self.clients.claim();await send('GAME_READY')
 })())
});
let checking;
self.addEventListener('message',e=>{
 if(e.data?.type!=='CHECK_GAME')return;
 if(!checking)checking=(async()=>{
  let cache=await caches.open(slot),stored=new Set((await cache.keys()).map(r=>r.url));
  const missing=absolute.filter(url=>!stored.has(url));
  if(missing.length)await hydrate(missing);
  await send('GAME_READY')
 })().catch(()=>send('GAME_ERROR')).finally(()=>{checking=null});
 e.waitUntil(checking)
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const url=new URL(e.request.url);
 url.hash='';url.search='';
 let key=url.href===root?home:url.href;
 if(!approved.has(key))return;
 e.respondWith((async()=>{
  const cache=await caches.open(slot),hit=await cache.match(key);
  if(hit)return hit;
  await copyOne(cache,key);return cache.match(key)
 })())
});
