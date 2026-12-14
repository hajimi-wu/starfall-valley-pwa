'use strict';
// The browser may leave its viewport in portrait even after accepting lock().
// Keep one logical landscape coordinate system for rendering, hits and gestures.
const StarScreen=(()=>{
 const root=document.documentElement,stage=document.getElementById('gameStage');
 const packaged=location.protocol==='file:'&&location.pathname.startsWith('/android_asset/');
 const launched=packaged||navigator.standalone===true||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches;
 const pref='starfall-screen-v1';
 let saved=0;
 try{saved=Number(localStorage.getItem(pref))}catch{}
 let enabled=launched||Math.abs(saved)===1,side=saved===-1?-1:1;
 let w=0,h=0,turn=0,changed=null;
 function layout(){
  const x=window.innerWidth,y=window.innerHeight;
  if(!x||!y)return;
  const next=enabled&&y>=x?side:0;
  const width=next?y:x,height=next?x:y;
  if(w===width&&h===height&&turn===next)return;
  w=width;h=height;turn=next;
  root.style.setProperty('--gw',w/100+'px');
  root.style.setProperty('--gh',h/100+'px');
  root.dataset.turn=String(turn);
  if(turn){
   stage.style.width=w+'px';stage.style.height=h+'px';
   stage.style.transform=turn===1?'translateX('+x+'px) rotate(90deg)':'translateY('+y+'px) rotate(-90deg)'
  }else{
   stage.style.width=stage.style.height=stage.style.transform=''
  }
  if(changed)changed()
 }
 function preferLandscape(){
  if(packaged||document.hidden)return;
  try{screen.orientation?.lock?.('landscape')?.catch(()=>{})}catch{}
 }
 function remember(){
  enabled=true;
  try{localStorage.setItem(pref,String(side))}catch{}
  layout()
 }
 function enter(dir){
  side=dir===-1?-1:1;remember();
  // This action runs directly inside the installation page's tap handler.
  try{
   if(!packaged&&!document.fullscreenElement&&root.requestFullscreen){
    Promise.resolve(root.requestFullscreen({navigationUI:'hide'})).then(preferLandscape,preferLandscape)
   }else preferLandscape()
  }catch{preferLandscape()}
 }
 function flip(){side=-side;remember()}
 function point(x,y){
  if(turn===1)return {x:y,y:h-x};
  if(turn===-1)return {x:w-y,y:x};
  return {x,y}
 }
 function box(node){
  let r=node.getBoundingClientRect();
  if(!turn)return r;
  const a=point(r.left,r.top),b=point(r.right,r.bottom);
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:r.height,height:r.width}
 }
 layout();
 window.addEventListener('resize',layout);
 window.addEventListener('pageshow',layout);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){layout();if(launched)preferLandscape()}});
 document.addEventListener('fullscreenchange',()=>{layout();if(document.fullscreenElement)preferLandscape()});
 if(launched)preferLandscape();
 return {packaged,enter,flip,point,box,listen(fn){changed=fn},get width(){return w},get height(){return h},get turn(){return turn}}
})();

;
'use strict';
window.StarApp=(()=>{
 const local=location.protocol==='file:',ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 const standalone=matchMedia('(display-mode: standalone)'),full=matchMedia('(display-mode: fullscreen)');
 let installed=navigator.standalone===true||standalone.matches||full.matches,promptEvent=null;
 let state=StarScreen.packaged?'安卓离线版':local?'本地文件版':'正在准备离线资源…',ready=false,failed=false,reg=null;
 function paint(){
  let help=StarScreen.packaged?'游戏资源已内置，可离线游玩。':local?'当前为本地版，可直接横屏游玩。':installed?'首次进入时请联网，等到显示「离线就绪」再断网。':
   ios?'用 Safari 打开本页，轻点「分享」→「添加到主屏幕」。如有「作为网页 App 打开」，请开启。添加后先联网打开一次。':
   '用手机系统浏览器打开，点菜单中的「安装应用」或「添加到主屏幕」。如在微信里，请先选「在浏览器中打开」。';
  if(!local&&!isSecureContext)help='当前连接只能在线游玩。请使用完整的 HTTPS 安装网址开启离线功能。';
  if(failed)help='请检查网络和浏览器存储空间，再点「重试缓存」。当前页面仍可在线游玩。';
  document.querySelectorAll('[data-offline]').forEach(n=>{n.textContent=state;n.dataset.ready=ready?'yes':'no'});
  document.querySelectorAll('[data-how]').forEach(n=>n.textContent=help);
  document.querySelectorAll('[data-install]').forEach(n=>{
   n.hidden=local||!!installed&&!failed;
   n.textContent=failed?'重试缓存':ios?'如何添加到主屏幕':promptEvent?'安装星陨峡谷':'安装到主屏幕'
  })
 }
 function setState(v,r=false,bad=false){state=v;ready=r;failed=bad;paint()}
 function fail(){if(!ready)setState('离线资源未备齐',false,true)}
 function verify(){
  let sw=reg?.active;
  if(sw&&sw.state==='activated')sw.postMessage({type:'CHECK_GAME'})
 }
 async function registerGame(){
  if(local)return;
  if(!window.isSecureContext||!('serviceWorker' in navigator)){setState('仅可在线游玩');return}
  try{
   reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
   function observe(){
    let worker=reg.installing;if(!worker)return;
    worker.addEventListener('statechange',()=>{
     if(worker.state==='redundant'&&!reg.active)fail();
     if(worker.state==='activated')verify();
     if(worker.state==='installed'&&reg.active&&ready)setState('新版已下载，重开生效',true)
    })
   }
   observe();reg.addEventListener('updatefound',observe);
   if(!reg.active&&!reg.installing&&!reg.waiting){fail();return}
   await navigator.serviceWorker.ready;verify()
  }catch{fail()}
 }
 if(!local&&'serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message',e=>{
   let d=e.data||{};
   if(d.type==='GAME_READY')setState(reg?.waiting?'新版已下载，重开生效':'离线就绪',true);
   if(d.type==='GAME_ERROR')fail();
   if(d.type==='GAME_PROGRESS'&&!ready)setState('缓存中 '+Math.floor(d.done*100/d.total)+'%')
  });
  navigator.serviceWorker.addEventListener('controllerchange',verify)
 }
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;paint()});
 window.addEventListener('appinstalled',()=>{installed=true;promptEvent=null;paint()});
 async function retry(){setState('正在检查缓存…');if(reg?.active)verify();else await registerGame()}
 window.addEventListener('online',()=>{if(failed)retry()});
 document.addEventListener('click',async e=>{
  if(!e.target.closest('[data-install]'))return;
  if(failed){retry();return}
  if(promptEvent){
   let ev=promptEvent;promptEvent=null;
   try{await ev.prompt();let answer=await ev.userChoice;if(answer.outcome==='accepted')installed=true;paint();return}catch{}
  }
  let d=document.getElementById('appHelp');if(d.showModal)d.showModal();else d.setAttribute('open','')
 });

 paint();registerGame();return {paint}
})();

;
'use strict';
const PI=Math.PI, TAU=PI*2, SIZE=6000, STEP=1/30;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), pt=(x,y)=>({x,y}),
 dist=(a,b)=>Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2), angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),
 offset=(p,a,r)=>pt(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r), flip=p=>pt(SIZE-p.x,SIZE-p.y),
 ratio=u=>u.hp/u.max, alive=u=>u&&u.hp>0, clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':'),
 radDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function segment(p,a,b){
 let x=b.x-a.x,y=b.y-a.y,k=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1),0,1);
 return dist(p,pt(a.x+x*k,a.y+y*k));
}
const core=pt(630,5370), spring=pt(285,5715), homes=[spring,flip(spring)], bases=[core,flip(core)];
const topRoad=[core,pt(510,4850),pt(470,3830),pt(500,2520),pt(470,1440),pt(640,640),pt(1440,470),pt(2520,500),pt(3830,470),pt(4850,510),flip(core)];
const roads=[topRoad,[core,...[1110,1720,2370,3000,3630,4280,4890].map(x=>pt(x,6000-x)),flip(core)],topRoad.map(p=>pt(6000-p.y,6000-p.x))];
const routes=roads.map(path=>{
 let points=[];
 for(let i=1;i<path.length;i++){
  let a=path[i-1],b=path[i],len=dist(a,b);
  for(let j=0;j<len;j+=82)points.push(offset(a,angle(a,b),j))
 }
 return [...points,path[path.length-1]]
});
function closestIndex(u,path){
 let best=Infinity,k=0;for(let i=0;i<path.length;i++){let d=dist(u,path[i]);if(d<best){k=i;best=d}}return k
}
const twins=list=>[...list,...list.map(flip)];
const rocks=twins([[1000,4100,185],[1100,3910,150],[1580,3480,160],[1770,3460,145],[1300,2660,175],[1100,2590,160],[1990,2820,140],[2050,2660,135],[2370,2160,150],[1880,1400,170],[1830,1230,120],[910,1700,135],[2820,940,170],[3070,950,140]].flatMap(([x,y,r])=>[{x,y,r},{x:6000-y,y:6000-x,r}])).map((p,i,a)=>({...p,r:a[i%(a.length/2)].r}));
// Keep only natural barriers outside the road network.
const terrain=rocks.filter((p,i)=>!roads.some(path=>path.slice(1).some((q,j)=>segment(p,path[j],q)<p.r+150))&&!rocks.slice(0,i).some(q=>dist(p,q)<70));
// Each continuous strip is a single hiding place, including its rounded ends.
// The road, river and camp clearings remain open. Mirror across the river and bases.
const bushes=[];
function brushStrip(kind,x,y,xx,yy,radius,reflect=true){
 const start=pt(x,y),end=pt(xx,yy);
 for(const swap of reflect?[false,true]:[false])for(const other of [false,true]){
  const map=p=>{let q=swap?pt(p.y,p.x):p;return other?flip(q):q};
  let a=map(start),b=map(end),len=dist(a,b),dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
  const clumps=[];
  const steps=Math.ceil(len/(radius*.9));
  for(let i=0;i<=steps;i++)clumps[i]=pt(a.x+dx*i*len/steps,a.y+dy*i*len/steps);
  bushes.push({kindName:kind,x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,a,b,dx,dy,len,radius,clumps,
   boxX:Math.abs(b.x-a.x)*.5+radius,boxY:Math.abs(b.y-a.y)*.5+radius})
 }
}
brushStrip('边路前草',218,925,218,1260,109);
brushStrip('边路后草',232,1645,232,1980,105);
brushStrip('河湾',1050,1050,1340,1340,123,false);
brushStrip('河口',812,2010,802,2295,104);
brushStrip('龙坑侧翼',1530,2220,1720,2460,108);
brushStrip('中路河岸',2520,2910,2910,2520,122,false);
brushStrip('野区入口',1880,4440,2140,4210,113);
function brushAt(p){
 for(let i=0;i<bushes.length;i++){
  const b=bushes[i];
  if(Math.abs(p.x-b.x)>b.boxX||Math.abs(p.y-b.y)>b.boxY)continue;
  let x=p.x-b.a.x,y=p.y-b.a.y,t=clamp(x*b.dx+y*b.dy,0,b.len);
  if((x-t*b.dx)**2+(y-t*b.dy)**2<=b.radius**2)return i
 }
 return -1
}
const camps=twins([[2470,4630],[1530,3060],[1020,3610],[1200,1950],[2130,5070],[3640,4920]].map(a=>pt(...a))).concat([pt(1990,2020),pt(4010,3980)]);
const keyCell=p=>Math.floor(p.x/300)+Math.floor(p.y/300)*32;
class Space{
 constructor(){this.bins=Array.from({length:720},()=>[])}
 fill(units){for(let b of this.bins)b.length=0;for(let u of units)if(alive(u))this.bins[keyCell(u)].push(u)}
 near(p,r){
  let result=[];
  for(let y=Math.max(0,Math.floor((p.y-r)/300));y<=Math.min(20,Math.floor((p.y+r)/300));y++)
  for(let x=Math.max(0,Math.floor((p.x-r)/300));x<=Math.min(20,Math.floor((p.x+r)/300));x++)
  for(let u of this.bins[y*32+x])if(alive(u)&&dist(p,u)<=r)result.push(u);
  return result
 }
}
class Nav{
 constructor(){this.set([])}
 set(extra){
  this.walls=[...terrain,...extra];this.cells=Array.from({length:3600},()=>[]);
  for(let w of this.walls)for(let y=Math.max(0,Math.floor((w.y-w.r-60)/100));y<=Math.min(59,Math.floor((w.y+w.r+60)/100));y++)
  for(let x=Math.max(0,Math.floor((w.x-w.r-60)/100));x<=Math.min(59,Math.floor((w.x+w.r+60)/100));x++)this.cells[x+y*60].push(w)
 }
 index(p){return Math.floor(p.x/100)+60*Math.floor(p.y/100)}
 center(k){return pt(k%60*100+50,Math.floor(k/60)*100+50)}
 open(p,r=32){return p.x>=r&&p.y>=r&&p.x<SIZE-r&&p.y<SIZE-r&&!this.cells[this.index(p)].some(w=>dist(p,w)<w.r+r)}
 land(p,r=32){
  if(this.open(p,r))return p;
  for(let j=30;j<=750;j+=30)for(let i=0;i<16;i++){let q=offset(p,i*PI/8,j);if(this.open(q,r))return q}
  return homes[0]
 }
 clear(p,q,r=32){let a=angle(p,q);for(let i=32;i<dist(p,q);i+=40)if(!this.open(offset(p,a,i),r))return false;return this.open(q,r)}
 path(from,to,r=32){
  let end=this.land(to,r);if(this.clear(from,end,r))return [end];
  let start=this.index(from),best=start,min=dist(from,end),cost=new Map([[start,0]]),prev=new Map(),todo=[{k:start,f:0}],seen=new Set();
  while(todo.length&&seen.size<900){
   let n=0;for(let i=1;i<todo.length;i++)if(todo[i].f<todo[n].f)n=i;
   let {k}=todo.splice(n,1)[0];if(seen.has(k))continue;seen.add(k);
   let p=k===start?from:this.center(k),d=dist(p,end);if(d<min){best=k;min=d}
   if(d<160&&this.clear(p,end,r)){best=k;min=0;break}
   for(let delta of [-61,-60,-59,-1,1,59,60,61]){
    let j=k+delta,q=this.center(j),len=dist(p,q),g=cost.get(k)+len;
    if(seen.has(j)||len>215||g>=(cost.get(j)??Infinity)||!this.clear(p,q,r))continue;
    cost.set(j,g);prev.set(j,k);todo.push({k:j,f:g+dist(q,end)*1.1})
   }
  }
  let path=min===0?[end]:[];while(best!==start){path.unshift(this.center(best));best=prev.get(best)}return path
 }
}
function walk(g,u,q,dt,direct=false){
 if(!q||u.root>0||u.stun>0||u.channel>0||u.recall>0||u.wind>0)return;
 let d=dist(u,q);if(d<5)return;
 let goal=q;
 if(!direct){
  if(!u.path?.length||!u.dest||dist(q,u.dest)>135||u.repath<=0){
   u.dest=pt(q.x,q.y);u.path=g.nav.path(u,q,u.r);u.repath=.82
  }
  if(u.path.length&&dist(u,u.path[0])<18)u.path.shift();
  goal=u.path[0]||q
 }
 let a=angle(u,goal),v=Math.min(d,u.speed*dt*(u.hero&&has(u,'rush')&&g.time-Math.max(u.lastHit,u.lastFight)>5?1.1:1)*(u.slow>0?.58:1)*(u.haste>0?1.25:1)*(u.boost>0?1.25:1));
 for(let dx of [0,.54,-.54,1.12,-1.12]){
  let next=offset(u,a+dx,v);
  if(g.nav.open(next,u.r)){u.face=a+dx;u.moving=true;u.stuck=0;Object.assign(u,next);return}
 }
 u.repath=0;u.stuck=(u.stuck||0)+dt;
 if(u.stuck>1){Object.assign(u,g.nav.land(offset(u,a,68),u.r));u.stuck=0}
}
class Pool{
 constructor(){this.free=[]}
 get(data){return Object.assign(this.free.pop()||{},data)}
 put(o){for(let k in o)delete o[k];if(this.free.length<400)this.free.push(o)}
}


;
'use strict';
const defaults=['w','s','a','d','j','q','e','r','f','b',' ','Tab','p','g','Escape'];
class TouchInput{
 constructor(){this.points=new Map();this.keys=new Set();this.mouse=pt(0,0);this.reset()}
 reset(keepCamera=false){
  this.points.clear();this.keys.clear();this.joy=this.aim=this.hit=this.to=null;this.keyCancel=false;
  if(!keepCamera)this.look=null;
  this.vec=pt(0,0)
 }
 start(id,type,p,center){
  if(this.points.has(id))return;
  let h={id,type,start:p,p,center:center||p,time:performance.now()};
  if(type==='joy'){if(this.joy)return;this.joy=h;this.to=null}
  if(type.startsWith('cast')){if(this.aim)return;this.aim=h;h.slot=+type.slice(-1)}
  if(['attack','farm','tower'].includes(type)){if(this.hit)return;this.hit=h}
  this.points.set(id,h);return h
 }
 move(id,p){
  let h=this.points.get(id);if(!h)return;h.p=p;
  if(h===this.joy){let a=angle(h.center,p);this.vec=dist(p,h.center)>5?offset(pt(0,0),a,1):pt(0,0)}
  return h
 }
 stop(id){
  let h=this.points.get(id);if(!h)return;
  if(h===this.joy){this.vec=pt(0,0);this.joy=null}
  if(h===this.aim)this.aim=null;
  if(h===this.hit)this.hit=null;
  this.points.delete(id);return h
 }
}
const input=new TouchInput();
function centerCamera(){
 if(!game)return;
 for(let p of input.points.values())if(p.type==='pan'||p.type==='map')input.stop(p.id);
 input.look=null;cam.x=game.me.x;cam.y=game.me.y;
 if(el('recenter'))el('recenter').hidden=true
}
function bindInput(){
 const pos=e=>StarScreen.point(e.clientX,e.clientY), center=el=>{let b=StarScreen.box(el);return pt(b.x+b.width/2,b.y+b.height/2)};
 function update(h){
  if(!h)return;
  let {p,start,type}=h;
  if(type==='joy'){
   let k=el('joy'),v=offset(h.center,angle(h.center,p),Math.min(dist(h.center,p),k.offsetWidth*.36)),c=center(k);
   el('stick').style.transform='translate('+(v.x-c.x)+'px,'+(v.y-c.y)+'px)'
  }
  if(h===input.aim){
   let z=el('cancel');z.hidden=false;h.cancel=dist(p,center(z))<z.offsetWidth*.64;z.classList.toggle('danger',h.cancel)
  }
  if(type==='map'){
   if(dist(h.start,h.p)>12)h.dragged=true;
   let b=StarScreen.box(el('map'));
   input.look=pt(clamp((p.x-b.x)/b.width,0,1)*SIZE,clamp((p.y-b.y)/b.height,0,1)*SIZE)
  }
  if(type==='pan'&&(h.dragged||dist(start,p)>6)){
   h.dragged=true;
   input.look=pt(clamp(h.origin.x+(start.x-p.x)/cam.z,0,SIZE),clamp(h.origin.y+(start.y-p.y)/cam.z/tilt,0,SIZE))
  }
 }
 window.addEventListener('pointerdown',e=>{
  unlockSound();
  if(!playing()||e.target.closest('button,select,input,.panel'))return;
  let node=e.target.closest('[data-touch]'),type=node?.dataset.touch,p=pos(e);
  if(!type&&e.target!==el('arena')&&e.target!==el('hud'))return;
  if(e.button===2){
   if(input.aim){input.stop(input.aim.id);el('cancel').hidden=true}
   else input.to=game.nav.land(screenWorld(p));return
  }
  if(!type&&game.watch)type='pan';
  if(!type&&e.pointerType!=='mouse'&&p.x<StarScreen.width*.35&&p.y>StarScreen.height*.55&&cfg.float)type='joy';
  if(!type)type='pan';
  if((type==='pan'||type==='map')&&[...input.points.values()].some(v=>v.type==='pan'||v.type==='map'))return;
  if(game.me.hp<=0&&!['map','pan'].includes(type))return;
  if(!type||game.watch&&!['map','pan'].includes(type))return;
  let h=input.start(e.pointerId,type,p,type==='joy'&&!cfg.float?center(el('joy')):p);
  if(!h)return;
  if(h===input.hit)playerAttack(h.type);
  if(h===input.joy)game.me.recall=0;
  h.previousLook=input.look;h.origin=pt(cam.x,cam.y);h.mouse=e.pointerType==='mouse';
  e.target.setPointerCapture?.(e.pointerId);e.preventDefault();input.move(h.id,p);update(h)
 });
 window.addEventListener('pointermove',e=>{
  input.mouse=pos(e);update(input.move(e.pointerId,input.mouse));
  if(input.aim?.keyboard)input.aim.p=input.mouse
 });
 function end(e,canceled){
  let h=canceled?input.points.get(e.pointerId):input.move(e.pointerId,pos(e));if(!h)return;if(!canceled)update(h);
  let target=h===input.aim?aimPoint(h):null;
  input.stop(h.id);
  if(h.type==='joy')el('stick').style.transform='';
  if(h.type==='map'){
   let q=input.look;if(canceled)input.look=h.previousLook;
   if(!canceled&&!h.dragged&&performance.now()-h.time>450&&!game.watch){input.look=h.previousLook;signalMenu(q)}
  }
  if(h.type==='pan'){
   if(canceled)input.look=h.previousLook;
   if(h.mouse&&!h.dragged&&!canceled&&!game.watch)playerAttack('attack')
  }
  if(target){el('cancel').hidden=true;if(!canceled&&!h.cancel&&playing())useSkill(h.slot,target)}
 }
 window.addEventListener('pointerup',e=>end(e,false));
 window.addEventListener('pointercancel',e=>end(e,true));
 window.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('blur',suspend);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()});
 StarScreen.listen(()=>{resetTouches();resize();layoutPads()});
 window.addEventListener('wheel',e=>{if(playing())cam.zoom=clamp(cam.zoom-e.deltaY*.0008,.7,1.45)},{passive:true});
 function key(e,down){
  if(e.target.matches('input,select,textarea')||e.ctrlKey||e.metaKey||e.altKey)return;
  let k=e.key.length===1?e.key.toLowerCase():e.key;
  if(remapping>=0&&down){changeKey(k);e.preventDefault();return}
  if(!game||game.winner>=0)return;
  let n=cfg.keys.indexOf(k);if(k.startsWith('Arrow'))n=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(k);
  if(n<0&&!/^[1-6]$/.test(k))return;
  e.preventDefault();if(e.repeat)return;
  if(n===14&&down){paused?closePanel():suspend();return}
  if(game.watch&&![10,11,12].includes(n))return
  if(n===11&&!down&&panel==='stats'){closePanel();return}
  if(!playing())return;
  if(down)unlockSound();
  if(n>=0&&n<4){down?input.keys.add(n):input.keys.delete(n);input.to=null}
  if(n===4){if(down){let h=input.start(k,'attack',input.mouse);if(h)playerAttack('attack')}else input.stop(k)}
  if(n>=5&&n<=8){
   if(down){let h=input.start(k,'cast'+(n-5),input.mouse);if(h)h.keyboard=true}
   else if(input.aim?.id===k){let h=input.stop(k);useSkill(n-5,aimPoint(h))}
  }
  if(!down)return;
  if(n===9)recall(game,game.me);
  if(n===10)centerCamera()
  if(n===11)statsPanel();
  if(n===12)shop();
  if(n===13)signalMenu(screenWorld(input.mouse));
  if(n<0)quickBuy(+k-1)
 }
 window.addEventListener('keydown',e=>key(e,true));window.addEventListener('keyup',e=>key(e,false))
}
function aimPoint(h){
 let u=game.me,s=spec(u,h.slot);
 if(h.keyboard)return screenWorld(h.p);
 if(dist(h.p,h.start)<7){
  let t=choose(game,u,'attack',s.range+120);return t?pt(t.x,t.y):offset(u,u.face,s.range)
 }
 return offset(u,angle(h.start,h.p),s.range*Math.min(1,dist(h.start,h.p)/(StarScreen.height*.16)))
}
function playerStep(g,u,dt){
 for(let h of input.points.values())if(h.mouse&&!h.dragged&&h.type==='pan'&&performance.now()-h.time>160)playerAttack('attack');
 if(u.lock&&(!visible(g,u.team,u.lock)||dist(u,u.lock)>950||!alive(u.lock)))u.lock=null;
 let b=input.keys,x=+b.has(3)-b.has(2),y=+b.has(1)-b.has(0),v=x||y?pt(x,y):input.vec;
 if(input.hit)playerAttack(input.hit.type);
 if(v.x||v.y){input.to=null;u.recall=0;walk(g,u,offset(u,Math.atan2(v.y,v.x),90),dt,true)}
 else if(input.to){u.recall=0;walk(g,u,input.to,dt);if(dist(u,input.to)<30)input.to=null}
}
function playerAttack(type){
 let u=game.me;if(!alive(u)||game.watch)return;
 u.recall=0;u.attackDisplay=game.time+.55;u.displayType=type;
 let t=choose(game,u,type,basicRadius(u));
 if(t&&attack(game,u,t))return;
 if(type==='attack'&&u.range<250){
  t=choose(game,u,type,520);if(t)input.to=pt(t.x,t.y)
 }
}
function useSkill(slot,q){if(!game.watch)cast(game,game.me,slot,q)}





;
'use strict';
const lanes=['对抗路','中路','发育路','打野','游走'],modes=['标准对战','快速对战','单人训练营','自动观战'],levels=['入门','普通','困难','大师','巅峰'];
const spellNames=['闪现','惩戒','治疗','疾跑','净化','狂暴','眩晕','终结'];
const spellInfo=['向指定方向瞬移，可越过薄墙','对附近野怪造成真实伤害','为附近友军恢复生命','提升移速并解除减速','解除控制并短暂免控','提升攻速和吸血','眩晕周围敌人','对残血敌人造成斩杀伤害'];
const heroes=[
['影刃·澜风','刺客',3,'39efd9',145,'破绽追猎|目标生命低于40%时追加20%真实伤害','疾风突刺|突刺斩击，命中英雄后4秒内可再次突刺|5|dash|395|85','旋风斩|两段旋斩回血，积累剑意强化普攻|6|self|236','绝影瞬狱杀|短暂蓄力后多段拖拽，参与击杀刷新突刺|16|dash|540|126'],
['星穹·琉璃','法师',1,'72cfff',456,'星辉印记|三层星印引爆，范围眩晕0.8秒，同一目标1秒内只引爆一次','流星火雨|星弹首次命中分裂为三枚追踪弹|4.5|line|850|55','引力奇点|0.5秒后牵引并减速范围内敌人|8|area|660|195','超新星湮灭|获得护盾，原地引导1.5秒贯穿光束|18|line|1240|88'],
['苍穹·逐日','射手',2,'ffcc47',525,'连弩箭雨|连续三击同一目标后射出三支穿透箭，重叠伤害递减','疾步射击|4秒内攻速增加40%，移速增加25%，普攻附加16%攻击力伤害|6|self|525','震荡陷阱|布置陷阱，触发时定身1.2秒并暴露目标|7|area|600|130','日冕穿云箭|全图贯穿，随距离增伤并眩晕至多1.5秒|20|line|8500|75'],
['玄甲·镇岳','坦克',0,'edaf67',155,'玄武之躯|每承受4次直接攻击获得6.5%生命护盾，冷却3秒','裂地重击|扇形打击并减速|5|fan|300','铁壁守护|提升双抗并给队友护盾|8|self|380','山崩地裂|跃向落点并范围击飞|17|area|485|238'],
['灵羽·青禾','辅助',4,'79fa95',418,'生生不息|治疗低血量队友时效果提升60%','灵泉|治疗范围内血量比例最低的友方英雄|5|self|650','羽之守护|为最虚弱友军解除控制并施加护盾|8|self|640','万物复苏|生成持续4秒的治疗领域|20|area|520|340'],
['赤霄·焚天','战士',0,'ff6a37',180,'余烬|命中燃烧目标恢复3.5%生命，间隔0.4秒','烈焰横扫|点燃面前扇形范围|4.8|fan|310','踏火突进|冲刺并点燃路径敌人|7|dash|380|85','红莲怒放|范围爆发，引爆灼烧造成额外伤害|16|self|330'],
['夜行·幽月','刺客',3,'bc83ff',137,'背影|从背后攻击增伤35%','隐月|隐身加速3秒，攻击会解除|9|self|330','瞬步|闪到目标背后并斩击|5|area|480|155','残月|影分身连续追击三次|17|area|490|205'],
['霜华·凝雪','法师',1,'80e9ff',440,'积寒|三次技能命中冻结目标，同一目标1.8秒内只冻结一次','冰棱|发射穿透冰锥|4|line|800|52','冰环|周身冰环伤害并减速|7|self|360','暴雪|持续降雪并叠加冰冻|18|area|650|270'],
['雷鸣·天衡','战士',0,'be9aff',171,'蓄雷|每三次普攻触发雷击','雷引|雷电跳向附近敌人|5|area|450|230','电光|冲刺并获得格挡护盾|7|dash|345|88','惊蛰|范围落雷并眩晕|16|area|435|230'],
['神弦·追星','射手',2,'ff9c6c',548,'凝神|静止超过1秒提升射程','贯日|蓄力0.45秒后射出贯穿箭|5|line|980|45','后跳|后跳并散射，同一敌人后续命中伤害递减|7|fan|530','追猎|标记目标后远距离狙击|18|line|1640|76'],
['磐石·岩魁','坦克',4,'69d5c9',163,'磐石|附近友军承伤降低14%','冲撞|推开路径敌人|6|dash|345|108','石门|造成范围伤害并升起持续3秒的石墙|9|area|450|110','断峡|前方裂地击飞并减速|17|line|620|144'],
['星灯·月遥','辅助',4,'ffa8de',430,'同行|身边有友方英雄时双方回蓝','灯途|群体加速3秒|6|self|500','探星|揭示草丛并造成范围伤害|7|area|740|255','星幕|提升友方攻击与攻速5秒|19|self|585'],
['万象·玄机','法师',1,'769bff',457,'共鸣|靠近自己的灵偶时技能增伤','灵偶|部署能自动攻击的灵偶|6|area|540|125','移形|与灵偶交换位置，两端造成伤害，重叠只生效一次|8|self|225','封阵|结阵定身并持续打击|19|area|650|246'],
['血影·赤瞳','刺客',3,'fc5276',149,'血潮|低血量时获得额外吸血','赤痕|消耗当前生命的6%穿刺|4|dash|370|83','掠生|夺取范围内敌人生命|6|self|236','逆命|爆发后延迟恢复已损生命|17|self|268'],
['流光·飞羽','射手',2,'55baff',498,'流光|每移动600距离强化下次普攻','弹羽|飞羽在敌人之间弹射|5|area|580|255','翻滚|快速换位并积攒能量|6|dash|285|45','羽阵|三轮环形穿透羽箭，每轮对同一敌人只造成一次伤害|17|self|630']
].map(([full,role,lane,color,range,...list],id)=>({full,name:full.split('·')[1],role,lane,color:'#'+color,range,id,
 skills:list.map((v,i)=>{let [name,desc,cd,type,range,r]=v.split('|');return {name,desc,cd:+cd||0,type,range:+range||0,r:+r||0,cost:[0,35,48,78][i]}})}));
function spec(u,i){return i===3?{name:spellNames[u.spell],desc:spellInfo[u.spell],cost:0,cd:[65,25,45,42,42,46,48,55][u.spell],type:u.spell?'self':'dash',range:[360,420,480,180,180,300,250,270][u.spell],r:u.spell?0:35}:heroes[u.id].skills[i+1]}
function lineup(id,lane,rand=Math.random){
 let team=[];for(let k=0;k<5;k++){
  let set=heroes.filter(h=>h.lane===k&&h.id!==id);team.push(k===lane?id:set[Math.floor(rand()*set.length)].id)
 }return team
}
function learn(u,i){
 if(u.points>0&&u.rank[i]<[6,6,3][i]&&(i<2||u.lv>=4+u.rank[2]*4)){u.rank[i]++;u.points--;return true}
 return false
}
function autoLearn(u){while(u.points>0)if(!learn(u,2)&&!learn(u,u.rank[0]<=u.rank[1]?0:1))break}
function basicRadius(u){return reach(u)+10}
function reach(u){return u.range+(u.hero&&u.id===9&&u.still>1?135:0)+(u.hero&&u.id===0&&u.stack?148:0)}


;
'use strict';
const categories=['物攻','法术','防御','移动','打野','辅助','组件'];
const attrs={atk:'攻击',ap:'法强',as:'攻速',crit:'暴击',mult:'暴伤',pen:'物穿',mpen:'法穿',life:'吸血',vamp:'法吸',cdr:'冷却缩减',ten:'韧性',speed:'移速',max:'生命',mana:'法力',regen:'回血',mpreg:'回蓝',armor:'护甲',mr:'法抗'};
const items=[], recipes=[
 ['星芒','流光刃',{atk:12}],['星尘','秘法书',{ap:24}],['玄铁','坚壁',{max:110}],['轻羽','踏风履',{speed:20}],['兽牙','狩猎印',{atk:13}],['萤石','祈愿灯',{max:95}]
];
function item(name,cost,stats,cat,perk='',desc='',parts=[]){
 let id=items.length;
 items.push({tier:id<36?3:id%2?2:1,name,cost,stats,cat,perk,desc,parts,id,text:Object.entries(stats).map(([a,n])=>attrs[a]+'+'+(n<1?Math.round(n*100)+'%':n)).join('  ')})
}
const effects={
 edge:'暴击时追加9%伤害',pierce:'额外忽略18%防御',swift:'普攻使自己加速1秒',execute:'对残血增伤15%',spark:'每4秒攻击附加雷伤',drain:'残血时额外吸血',arc:'施法后强化下一次普攻',focus:'法术强度增加20%',frost:'技能命中减速',flame:'技能命中灼烧',spring:'每秒回复最大法力的2%',ward:'低血量时获得护盾，冷却30秒',rebirth:'阵亡后原地复活，冷却150秒',thorn:'反弹普攻实际扣血量的16%作为法术伤害',wall:'减免8%伤害',heal:'治疗效果提升20%',boot:'脱战时加速',hunt:'对野怪增伤35%，额外获得金币',aura:'附近友军获得减伤',active:'被治疗时回复量提高 8%。主动为周围英雄加盾，冷却45秒',rush:'脱战时移速提高 10%。主动使全队附近英雄加速，冷却35秒'
};
[
[['落日辉',1500,{atk:66,crit:.19,mult:.20},'edge'],['逐风',1250,{atk:40,as:.38,crit:.14},'swift'],['夜阑',1420,{atk:65,pen:47,cdr:.1},'pierce'],['噬月',1600,{atk:80,life:.21},'drain'],['穹顶雷光',1450,{atk:40,as:.35,crit:.2},'spark'],['破晓虹',1840,{atk:115},'execute'],['惊鸿',1380,{atk:56,as:.22,cdr:.1},'arc'],['断浪',1520,{atk:70,life:.1,pen:40},'pierce']],
[['星海冠',1820,{ap:165},'focus'],['流火',1450,{ap:95,max:320},'flame'],['幽泉',1300,{ap:95,mana:370,cdr:.15},'spring'],['天镜',1590,{ap:118,mpen:53},'pierce'],['寒玉',1400,{ap:82,max:500},'frost'],['夺灵',1340,{ap:87,vamp:.19,cdr:.1},'drain'],['极光',1510,{ap:129,speed:12},'spark'],['星轨',1500,{ap:90,as:.24,cdr:.1},'arc']],
[['重山',1500,{armor:120,max:450},'thorn'],['云帷',1300,{mr:125,max:510},'ward'],['归墟',1990,{max:365,armor:85,mr:85},'rebirth'],['千岩',1580,{armor:115,max:750},'wall'],['翠微',1390,{mr:91,max:700,regen:23},'heal'],['守心',1320,{max:950,cdr:.1},'active'],['寒铜',1430,{max:380,armor:94,mana:440,cdr:.16},'frost'],['金鳞',1520,{max:790,ten:.22,mr:55},'wall']],
[['飞星履',650,{speed:48,as:.25},'boot'],['踏雪履',650,{speed:48,ten:.25,mr:38},'boot'],['听潮履',650,{speed:48,mpen:27},'spring'],['镇岳履',650,{speed:48,armor:54},'wall'],['蹑影履',650,{speed:55,cdr:.12},'boot']],
[['猎风印',1030,{atk:47,as:.18},'hunt'],['灵兽印',1030,{atk:42,ap:83,cdr:.1},'hunt'],['地脉印',1030,{atk:42,max:670,armor:39},'hunt']],
[['明灯',1080,{ap:46,max:390,mpreg:8},'heal'],['长庚',1200,{max:530,cdr:.1},'aura'],['清歌',1150,{speed:14,max:430},'rush'],['环月',1260,{max:560,armor:41},'active']]
].forEach((list,c)=>list.forEach(([name,cost,s,perk])=>item(name,cost,s,c,perk,effects[perk],[37+c*2,...(c===3?[]:[36+c*2])])));
recipes.forEach(([a,b,s],c)=>{item(a,200,s,6);item(b,440,Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v*2])),6,'','',[36+2*c,36+2*c])});
function recommend(u){
 if(u.items&&typeof game!=='undefined'&&game&&u===game.me&&!game.watch&&cfg.builds[u.id]?.length===6)return cfg.builds[u.id];
 let base=[[27,19,16,17,21,18],[26,9,8,11,13,18],[24,1,0,3,2,5],[29,25,2,3,5,18],[32,28,33,34,35,17]][u.lane];
 if(u.lane===4)return u.id===10?[33,27,16,35,17,18]:base;
 if(u.lane===3)return heroes[u.id].role==='法师'?[30,26,9,8,11,18]:base;
 if(heroes[u.id].role==='战士')return [25,2,3,16,17,5];
 if(heroes[u.id].role==='射手')return [24,1,0,3,2,5];
 if(heroes[u.id].role==='法师')return [26,9,8,11,13,18];return base
}
function has(u,p){return !!u.perks?.has(p)}
function stats(u){
 let h=heroes[u.id],tank=h.role==='坦克',close=h.range<250,l=u.lv-1;
 let old=u.max;
 Object.assign(u,{max:(tank?2210:close?1750:1420)+l*(tank?205:h.role==='战士'?155:close?148:139),mana:420+l*24,atk:(close?125:102)+l*(h.role==='射手'?11:8),as:(h.role==='射手'?1.24:1.06)+l*.032,
  speed:close?304:287,ap:h.role==='法师'?35+l*7:0,armor:(tank?87:close?55:34)+l*9,mr:37+l*6,regen:5+l*.7,mpreg:6+l*.5,cdr:0,life:0,vamp:0,crit:0,ten:0,pen:0,mpen:0,mult:1.75});
 u.perks=new Set();
 for(let i of u.items){let v=items[i];for(let k in v.stats)u[k]+=v.stats[k];u.perks.add(v.perk)}
 if(has(u,'focus'))u.ap*=1.2;
 u.hp=Math.min(u.max,u.hp+(u.hp>0?Math.max(0,u.max-old):0));u.mp=Math.min(u.mp,u.mana);u.cdr=Math.min(.4,u.cdr)
}
function quote(u,i){
 let bag=u.items.slice(),price=items[i].cost;
 function consume(id){
  let n=bag.indexOf(id);
  if(n>=0){bag.splice(n,1);price-=items[id].cost}
  else items[id].parts.forEach(consume)
 }
 items[i].parts.forEach(consume);
 return {bag,price,ok:price<=u.gold&&bag.length<6&&!(i<36&&bag.includes(i))&&!(items[i].cat===3&&bag.some(j=>items[j].cat===3))}
}
function buy(g,u,i){
 if(!items[i])return false;
 let {bag,price,ok}=quote(u,i);if(!ok)return false;
 u.items=[...bag,i];u.gold-=price;if(u.pre===i)u.pre=-1;stats(u);
 if(g.me===u)g.sound?.('buy');return true
}
function sell(u,n){if(u.items[n]!=null){u.gold+=Math.floor(items[u.items.splice(n,1)[0]].cost*.6);stats(u)}}
function nextItem(u){return u.pre>=0?u.pre:recommend(u).find(i=>!u.items.includes(i)&&!(items[i].cat===3&&u.items.some(j=>items[j].cat===3)))}
function active(g,u){
 if(!alive(u)||u.activeCD||u.stun||!has(u,'rush')&&!has(u,'active'))return;
 let guard=has(u,'active');u.activeCD=guard?45:35;
 for(let v of allies(g,u,u,520))guard?shield(v,270+u.lv*30,4):v.haste=4;
 g.fxAt('ring',u,'#7deac7',520)
}



;
'use strict';
// Compare cumulative earnings, never the player's unspent balance. Both teams
// use the same snapshot, taken before awarding any income for this second.
function need(u){return 155+u.lv*34}
function levelFill(u){return u.lv>=15?1:clamp(u.xp/need(u),0,1)}
function progressLevel(u){return u.lv>=15?15:u.lv+clamp((u.xp+(u.xpDue||0))/need(u),0,1)}
function recoveryRates(g){
 if(g.train)return;
 const sides=[[],[]],gold=[0,0],levels=[0,0];
 for(let u of g.heroes){
  sides[u.team].push(u);gold[u.team]+=u.earned;levels[u.team]+=progressLevel(u)
 }
 for(let u of g.heroes){
  let rival=1-u.team,count=sides[rival].length;if(!count)continue;
  let counterpart=sides[rival].find(v=>v.lane===u.lane);
  let avgLv=levels[rival]/count,avgGold=gold[rival]/count;
  let target=.65*avgLv+.35*(counterpart?progressLevel(counterpart):avgLv);
  let gap=target-progressLevel(u);
  u.xpAid=u.lv>=15?0:clamp((gap-.25)/1.85,0,1);
  let lag=avgGold*.6+(counterpart?.earned??avgGold)*.4-u.earned;
  let personal=clamp((lag-150)/1300,0,1);
  let team=clamp((gold[rival]-gold[u.team]-400)/3500,0,1);
  // Avoid paying a team bonus to a carry already far ahead of their opponents.
  u.goldAid=.14*personal+.21*team*clamp((lag+520)/520,0,1)
 }
}
function addExperience(g,u,n){
 if(u.lv>=15){u.xp=u.xpDue=0;return}
 u.xp+=n;
 while(u.lv<15&&u.xp+1e-8>=need(u)){
  u.xp=Math.max(0,u.xp-need(u));u.lv++;u.points++;stats(u);
  if(u!==g.me||g.autoLearn||g.watch)autoLearn(u);
  u.levelAt=g.time;
  if(alive(u))g.fxAt('ring',u,'#ffef85',115);
  if(u===g.me)g.sound?.('level')
 }
 if(u.lv===15)u.xp=u.xpDue=u.xpAid=0
}
function gain(g,u,gold,xp,source='reward'){
 const farm=source==='farm',bonus=farm&&!g.train?(u.goldAid||0):0;
 const n=Math.round(gold*g.pace*(1+bonus));
 u.gold+=n;u.earned+=n;
 if(bonus)u.recovered=(u.recovered||0)+n-Math.round(gold*g.pace);
 if(u.lv>=15||!xp)return;
 if(g.train&&source==='reward'){addExperience(g,u,xp);return}
 const value=xp*g.pace*(1+((farm||source==='takedown') ? .45 : 0)*(u.xpAid||0));
 u.xpDue=(u.xpDue||0)+value
}
function growthStep(g,dt){
 if(g.frame%30===1)recoveryRates(g);
 for(let u of g.heroes){
  if(u.dummy)continue;
  // Keep income during the respawn wait. Verified kills and lane presence
  // remain the main ways to earn extra gold.
  if(g.frame%30===0)gain(g,u,4,0);
  if(u.lv>=15)continue;
  let base=g.train?2:3.1+Math.min(2.1,g.time*g.pace/150)+5.1*(u.xpAid||0);
  let pending=u.xpDue||0;
  let transfer=Math.min(pending,(pending*5.8+72)*dt);
  u.xpDue=pending-transfer;
  addExperience(g,u,base*dt*g.pace+transfer)
 }
}
function rewardFarm(g,a,b){
 const nearby=g.heroes.filter(v=>v.team===a.team&&alive(v)&&!v.dummy&&(dist(v,b)<950||v===a));
 const share=[0,1,.89,.77,.70,.64][Math.min(5,nearby.length)];
 for(let v of nearby){
  const jungle=!!b.camp,large=b.type>=2;
  let amount=jungle?(has(v,'hunt')?103:79):large?84:52;
  let xp=jungle?94:large?85:63;
  gain(g,v,amount*(.78*share+(v===a?.24:0)),xp*share,'farm')
 }
}
function takedown(g,killer,b,source){
 const credited=g.heroes.filter(v=>v.team!==b.team&&(v===killer||b.due[v.uid]>g.time));
 let kills=b.streak||0,deaths=b.lostRun||0;
 let bonus=killer&&!g.train?Math.min(300,Math.max(0,kills-2)*65+Math.max(0,Math.floor((b.earned-killer.earned-550)/10))):0;
 let scale=g.train?1:Math.max(.45,1-deaths*.18);
 b.streak=0;b.lostRun=deaths+1;
 g.note((killer?.name||source.name)+' 击败 '+b.name+(bonus?'　终结赏金 +'+Math.round(bonus*g.pace):''));
 for(let v of credited){
  let kill=v===killer,part=kill?(credited.length>1?.7:1):.3/Math.max(1,credited.length-1);
  if(kill){v.kills++;v.streak=(v.streak||0)+1;v.lostRun=0;v.red=Math.max(v.red,b.red);v.blue=Math.max(v.blue,b.blue)}
  else v.assists++;
  if(v.id===0)v.cd[0]=0;
  gain(g,v,(kill?200:85)*scale+bonus*part,(kill?118:68)*scale+bonus*part*.25,'takedown')
 }
}

;
'use strict';
const timers='cdAttack action flash stun root slow haste boost frenzy immune shieldTime expose hide burn castTime wind channel guard rage red blue empower siege reviveCD activeCD stillCD recast protect proc wardCD recallLock barrierCD emberCD'.split(' ');
const mobNames=['赤焰兽','灵泉兽','岩甲兽','森林狼群','灵羽鸟','荆棘妖','星渊苍龙','远古星兽'];
function actor(g,team,p,kind,hp,atk,range,r,speed){
 let u={team,x:p.x,y:p.y,kind,hp,max:hp,atk,range,r,speed,face:team?2.36:-.78,armor:18,mr:12,ap:0,pen:0,mpen:0,ten:0,life:0,vamp:0,crit:0,mult:1.75,as:1,
 uid:++g.seq,shield:0,think:0,still:0,repath:0,marks:{},due:{},seen:[true,true],bush:-1,stack:0,kills:0,deaths:0,assists:0,output:0,taken:0,heal:0,demolish:0,control:0,absorbed:0,lv:1,lastHit:-20,lastFight:-20};
 for(let k of timers)u[k]=0;g.units.push(u);return u
}
function addHero(g,id,team,lane,p,spell){
 let h=heroes[id],u=actor(g,team,p,'hero',1550,115,h.range,32,275);
 Object.assign(u,{id,hero:true,name:h.name,color:h.color,lane,spell,route:lane===4?2:lane===3?1:lane,mana:450,mp:450,cd:[0,0,0,0],rank:[1,0,0],points:0,gold:350,earned:350,xp:0,items:[],pre:-1,auto:true,state:'出发',respawn:0});
 stats(u);u.hp=u.max;u.mp=u.mana;g.heroes.push(u);return u
}
function structure(g,team,p,lane,tier){
 let base=tier===3,hp=(base?11600:6500+tier*1300)*(g.fast?.9:2.55);
 let u=actor(g,team,p,base?'base':'tower',hp,base?330:264,650,base?107:65,0);
 Object.assign(u,{building:true,lane,tier,armor:50,name:base?'水晶':['外塔','内塔','高地塔'][tier],chain:0});
 g.buildings.push(u);return u
}
function vulnerable(g,u){
 return !u.building||u.tier===0||(u.tier===3?g.buildings.some(v=>v.team===u.team&&v.tier===2&&!alive(v)):!g.buildings.some(v=>v.team===u.team&&v.lane===u.lane&&v.tier===u.tier-1&&alive(v)))
}
function botUnit(g,t,p,lane,type){
 let scale=1+Math.min(4,g.time/460),n=['近卫','弓手','炮车','超级兵','星兽'][type];
 let u=actor(g,t,p,'minion',[480,345,795,1450,2600][type]*scale,[45,56,90,136,175][type]*scale,[99,355,470,150,240][type],[20,19,26,30,36][type],192);
 Object.assign(u,{lane,type,name:n,idx:t?routes[lane].length-4:3});
 if(g.siege[t]>g.time){u.atk*=1.45;u.hp=u.max*=1.5}return u
}
function wave(g){
 g.wave++;
 for(let t of [0,1])for(let i=0;i<3;i++){
  let types=[0,0,1];if(g.wave>=3&&g.wave%2)types.push(2);
  if(g.buildings.some(b=>b.team!==t&&b.lane===i&&b.tier===2&&!alive(b)))types.push(3);
  types.forEach((type,k)=>{let path=routes[i],p=path[t?path.length-4:3];botUnit(g,t,offset(p,k*1.6,67),i,type)})
 }
}
function spawnCamp(g,c){
 let boss=c.id>5,evolved=g.time>=720/g.pace,hp=(boss?(c.id===6?6300:9900):1100)*(1+g.time/700)*(boss&&evolved?1.35:1);
 let u=actor(g,2,c,'mob',hp,boss?201:63,boss?235:145,boss?54:32,177);
 Object.assign(u,{camp:c,boss,name:mobNames[c.id],color:c.id===1?'#60bcff':'#ff9751'});c.unit=u;c.at=Infinity;
 if(boss)g.note(u.name+' 已降临')
}
function recall(g,u){
 if(!alive(u)||u.stun||u.channel||u.recall||u.recallLock)return;
 if(!g.watch&&u===g.me&&(input.vec.x||input.vec.y||input.keys.size))return;
 u.recall=3;u.goal=null;u.target=null;u.wind=0;u.swing=null;
 if(u===g.me&&!g.watch)input.to=null
}
function visionRadius(u){return u.building?780:u.hero?915:560}
function visible(g,t,u){return alive(u)&&(g.watch&&t===-1||u.team===t||u.building||u.seen[t])}
function updateVision(g){
 let eyes=[[],[]];
 for(let u of g.units)if(alive(u)){
  u.bush=brushAt(u);
  if(u.team<2)eyes[u.team].push(u)
 }
 for(let u of g.units)if(alive(u)&&!u.building)for(let t=0;t<2;t++){
  if(u.team===t)continue;
  u.seen[t]=eyes[t].some(v=>dist(u,v)<visionRadius(v)&&(u.expose>0||((!u.hide||dist(u,v)<108)&&(u.bush<0||u.bush===v.bush||dist(u,v)<92))))
 }
 g.eyes=eyes;
 if(g.me.lock&&!visible(g,0,g.me.lock))g.me.lock=null
}
function choose(g,u,mode,r){
 let best=null,low=Infinity;
 for(let v of g.space.near(u,r+(u.hero?110:70))){
  let d=dist(u,v);
  if(v.team===u.team||!visible(g,u.team,v)||!vulnerable(g,v)||d>r+v.r)continue;
  if(mode==='tower'&&!v.building||mode==='farm'&&v.kind!=='minion')continue;
  if(mode==='attack'&&u.lock===v)return v;
  let s=mode==='farm'?v.hp:(v.hero?0:v.building?300000:v.kind==='mob'?200000:100000)+(g.priority===1?d:g.priority===2?ratio(v)*1000:v.hp);
  if(s<low){low=s;best=v}
 }return best
}
function towerStep(g,u){
 let near=g.space.near(u,u.range).filter(v=>v.team===1-u.team&&!v.building&&visible(g,u.team,v));
 let t=near.includes(u.aggro)&&g.time<u.until?u.aggro:near.find(v=>!v.hero)||near[0];
 if(u.target!==t){u.chain=0;u.target=t;u.cdAttack=Math.max(u.cdAttack,.38)}
 if(t&&u.cdAttack<=0){
  u.cdAttack=1.15;let n=u.atk*(1+Math.min(5,u.chain)*.25);if(t.hero)u.chain++;
  missile(g,u,t,830,u.team?'#ff674c':'#68eaff',()=>damage(g,u,t,n,'pure'))
 }
}
function minionStep(g,u,dt){
 if(u.think<=0){
  u.think=.24;let best=Infinity;u.target=null;
  for(let t of g.space.near(u,540)){
   if(t.team!==1-u.team||!visible(g,u.team,t)||!vulnerable(g,t))continue;
   let n=dist(t,u)+(t.hero?135:0);if(n<best){best=n;u.target=t}
  }
 }
 let t=u.target;
 if(alive(t)&&visible(g,u.team,t)){
  if(!attack(g,u,t))walk(g,u,t,dt);return
 }
 let path=routes[u.lane],sign=u.team?-1:1;
 while(path[u.idx+sign]&&dist(u,path[u.idx])<133)u.idx+=sign;
 walk(g,u,path[u.idx],dt)
}
function jungleStep(g,u,dt){
 let t=u.target;
 if(dist(u,u.camp)>575||!alive(t)||(t.hide||t.bush>=0&&u.bush!==t.bush)&&!t.expose||dist(t,u)>640){t=u.target=null}
 if(!t){
  if(dist(u,u.camp)>15)walk(g,u,u.camp,dt);
  if(g.time-u.lastHit>2)u.hp=Math.min(u.max,u.hp+u.max*.3*dt)
 }else if(!attack(g,u,t))walk(g,u,t,dt)
}
function refreshWalls(g){
 g.nav.set([...g.buildings.filter(alive),...g.walls])
}
class Match{
 constructor(opts={}){
  let {mode=0,id=1,lane=heroes[id].lane,spell=0,difficulty=1,seed=3421}=opts;
  this.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let teams=opts.teams||[lineup(id,lane,this.random),lineup(-1,-1,this.random)];
  Object.assign(this,{mode,watch:mode===3,train:mode===2,fast:mode===1,pace:mode===1?1.6:1,difficulty,priority:opts.priority||0,
   autoLearn:opts.autoLearn!==false,time:0,frame:0,seq:0,winner:-1,wave:0,nextWave:2,score:[0,0],units:[],heroes:[],buildings:[],events:[],shots:[],fx:[],zones:[],walls:[],nav:new Nav(),space:new Space(),pool:new Pool(),siege:[0,0],notes:[],plans:[{},{}],nextPlan:0,speed:1});
  for(let t of [0,1]){
   structure(this,t,bases[t],-1,3);
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    let path=roads[i],k=t?path.length-4+j:3-j;
    structure(this,t,path[k],i,j)
   }
   if(!this.train||!t)teams[t].forEach((h,k)=>{
    if(this.train&&k!==lane)return;
    let u=addHero(this,h,t,k,offset(homes[t],k*1.256,105),!t&&k===lane?spell:k===3?1:k===4?2:0);
    if(!t&&k===lane){this.me=u;u.auto=!!opts.autoBuy||this.watch}
   })
  }
  refreshWalls(this);
  this.camps=camps.map((p,i)=>({...this.nav.land(p,i>11?54:32),id:i>=12?i-6:i%6,at:i>=12?(i===12?120:300)/this.pace:3}));
  this.space.fill(this.units);updateVision(this)
 }
 note(text){this.notes.unshift({text,end:this.time+3});this.notes.length=Math.min(this.notes.length,4)}
 after(s,f){this.events.push({at:this.time+s,f})}
 fxAt(type,p,color,r=.1,life=.32,q=null,text=''){
  if(this.silent)return;
  this.fx.push(this.pool.get({type,x:p.x,y:p.y,color,r,life,max:life,q:q&&pt(q.x,q.y),text}))
 }
 tick(dt=STEP){
  if(this.winner>=0)return;this.time+=dt;this.frame++;
  growthStep(this,dt);
  if(!this.train&&this.time>=this.nextWave){wave(this);this.nextWave+=25/this.pace}
  for(let c of this.camps)if(c.at<=this.time)spawnCamp(this,c);
  if(this.walls.some(w=>w.end<=this.time)){this.walls=this.walls.filter(w=>w.end>this.time);refreshWalls(this)}
  this.space.fill(this.units);
  if(this.frame%4===1)updateVision(this);
  if(this.time>=this.nextPlan){planTeams(this);this.nextPlan=this.time+2.5}
  for(let i=this.events.length-1;i>=0;i--)if(this.events[i].at<=this.time)this.events.splice(i,1)[0].f();
  projectiles(this,dt);
  for(let i=this.fx.length-1;i>=0;i--)if((this.fx[i].life-=dt)<=0)this.pool.put(this.fx.splice(i,1)[0]);
  for(let u of this.units){
   if(this.winner>=0)break;
   if(!alive(u)){
    if(u.hero&&u.respawn<=this.time)respawn(this,u);
    continue
   }
   if(u.building){if(u.practice)continue;u.cdAttack=Math.max(0,u.cdAttack-dt);u.flash=Math.max(0,u.flash-dt);towerStep(this,u);continue}
   u.think-=dt;u.repath-=dt;u.still=u.moving?0:u.still+dt;u.moving=false;
   if(u.burn)burnStep(this,u,dt);
   for(let k of timers)if(u[k]>0)u[k]=Math.max(0,u[k]-dt);
   if(!u.shieldTime)u.shield=0;

   if(!alive(u))continue;
   if(u.swing&&!u.wind){let fn=u.swing;u.swing=null;if(!u.stun)fn()}
   if(u.team<2&&dist(u,homes[1-u.team])<318){damage(this,this.buildings[(1-u.team)*10],u,99999,'pure');continue}
   if(u.hero){
    heroTick(this,u,dt);
    if(u===this.me&&!this.watch&&u.recall&&(input.keys.size||input.to||input.vec.x||input.vec.y))u.recall=0;
    if(u.stun||u.channel||u.recall||u.dummy)continue;
    if(u===this.me&&!this.watch)playerStep(this,u,dt);
    else botStep(this,u,dt)
   }else if(!u.stun&&!u.channel){
    if(u.kind==='minion'&&!u.practice)minionStep(this,u,dt);
    if(u.kind==='mob')jungleStep(this,u,dt);
    if(u.kind==='pet'){if(this.time>u.end)u.hp=0;else{let t=choose(this,u,'attack',u.range);if(t)attack(this,u,t)}}
   }
   if(this.frame%3===0&&!u.root&&u.speed){
    for(let v of this.space.near(u,u.r+38)){
     let gap=u.r+v.r-dist(u,v);if(v===u||v.building||gap<=0)continue;
     let p=offset(u,angle(v,u),Math.min(8,gap*.35));if(this.nav.open(p,u.r))Object.assign(u,p)
    }
   }
  }
  if(this.frame%15===0)this.units=this.units.filter(u=>u.hero||u.building||alive(u))
 }
}







;
'use strict';
function allies(g,u,p,r){return g.heroes.filter(v=>alive(v)&&v.team===u.team&&dist(v,p)<=r).sort((a,b)=>ratio(a)-ratio(b))}
function foes(g,u,p,r){return g.space.near(p,r).filter(v=>v.team!==u.team&&!v.building&&!v.dummyInvincible)}
function shield(u,n,s){u.shield=Math.max(u.shield,n);u.shieldTime=Math.max(s,u.shieldTime)}
function restore(g,u,v,n){
 if(!alive(v))return;
 let amount=Math.max(0,Math.min(v.max-v.hp,n*(u.hero&&u.id===4&&ratio(v)<.4?1.6:1)*(has(u,'heal')?1.2:1)*(has(v,'active')?1.08:1)));
 v.hp+=amount;u.heal+=amount;if(amount>46)g.fxAt('text',v,'#65ffb7',24,.7,null,'+'+Math.floor(amount))
}
function control(u,v,key,s){
 if(v.immune||v.protect||v.boss||v.building)return;
 v[key]=Math.max(v[key],s*(1-Math.min(.6,v.ten)));if(key==='stun'){v.channel=0;v.swing=null;v.recall=0}
 u.control+=s
}
function ignite(u,v,s=3){
 if(v.protect||!alive(v))return;
 if(!v.burn)v.burnTick=.5;
 v.burn=s;v.burner=u
}
function burnStep(g,v,dt){
 if(!v.burn||!v.burner)return;
 v.burnTick=(v.burnTick??.5)-dt;
 if(v.burnTick>1e-6)return;
 v.burnTick+=.5;
 // Cap the health term on bosses. A refresh extends duration without free ticks.
 const hp=v.boss?Math.min(v.max,5000):v.max;
 damage(g,v.burner,v,14+(v.burner.lv||1)*.9+hp*.0065,'magic',true)
}
function damage(g,a,b,n,type='physical',passive=false,crit=false){
 if(!alive(b)||g.winner>=0||b.team===a.team||b.protect||!vulnerable(g,b))return 0;
 if(a.kind==='pet')a=a.owner;
 let magic=type==='magic',pure=type==='pure';
 if(b.building){
  // Progressively increase siege pressure after the twelve-minute evolution.
  if(!g.train&&g.time*g.pace>720)n*=1+Math.min(1.6,(g.time*g.pace-720)/245);
  // Fortification fades over the opening phase of a standard match.
  if(!g.fast&&!g.train)n*=.19+.81*Math.min(1,(g.time/685)**2);
  if(a.hero&&!g.space.near(b,690).some(v=>v.team===a.team&&v.kind==='minion'))n*=.11;
  if(a.hero)n*=.68;
  if(a.kind==='minion'&&a.type>1)n*=1.45
 }
 if(b.hero&&a.hero){
  for(let t of g.buildings)if(t.team===b.team&&alive(t)&&dist(a,t)<t.range&&dist(b,t)<t.range){
   t.aggro=a;t.until=g.time+2.1;
   if(t.target!==a){t.target=a;t.chain=0;t.cdAttack=Math.max(.25,t.cdAttack)}
  }
  b.due[a.uid]=g.time+8
 }
 if(a.hero){
  a.lastFight=g.time;
  if(a.empower)n*=1.21;if(a.rage)n*=1.18;
  if(a.id===6&&!b.building&&radDiff(b.face,angle(b,a))>2.1)n*=1.35;
  
  if(has(a,'hunt')&&b.camp)n*=1.35;
  if(has(a,'execute')&&ratio(b)<.35)n*=1.15;
  if(crit&&has(a,'edge'))n*=1.09
 }
 let bonus=a.hero&&a.id===0&&!b.building&&ratio(b)<.4?n*.2:0;
 if(!pure){
  let armor=(magic?b.mr:b.armor)+(b.guard?115:0);
  armor=armor*(has(a,'pierce')?.82:1)-(magic?a.mpen:a.pen);
  n*=235/(235+Math.max(0,armor));
  if(has(b,'wall'))n*=.92;
  if(b.hero&&g.heroes.some(v=>alive(v)&&v!==b&&v.team===b.team&&(v.id===10||has(v,'aura'))&&dist(v,b)<420))n*=.86
 }
 n+=bonus;
 if(b.kind==='mob'&&alive(a))b.target=a;
 b.expose=Math.max(b.expose,.42);b.recall=0;b.lastHit=g.time;b.flash=.105;
 let abs=Math.min(n,b.shield);b.shield-=abs;b.absorbed+=abs;n=Math.min(b.hp,n-abs);
 b.hp-=n;b.taken+=n;
 if(b.hero)a.output+=n;if(b.building)a.demolish+=n;
 if(b.hero&&alive(b)){
  if(b.id===3&&!passive&&!b.barrierCD&&++b.stack>=4){shield(b,b.max*.065,2);b.stack=0;b.barrierCD=3}
  if(has(b,'ward')&&ratio(b)<.32&&!b.wardCD){shield(b,b.max*.18,4);b.wardCD=30}
 }
 if(a.hero&&a.id===5&&n>0&&b.burn&&!passive&&!a.emberCD){
  restore(g,a,a,a.max*.035);a.emberCD=.4
 }
 if(magic&&a.vamp)restore(g,a,a,n*a.vamp);
 if(a===g.me||b===g.me||b.hero&&a.hero){
  g.fxAt('text',b,crit?'#ffcf50':magic?'#b8b0ff':a.team===0?'#fff1c4':'#ff8268',crit?43:30,.63,null,(crit?'暴 ':'')+Math.ceil(n));
  if(b===g.me)g.shake=Math.min(11,n/25);g.sound?.(crit?'crit':'hit')
 }
 if(!alive(b))fallen(g,a,b);
 return n
}
function fallen(g,a,b){
 b.hp=0;g.fxAt('burst',b,b.color||'#ffd083',b.building?240:90,.65);
 if(b.building){
  refreshWalls(g);g.note((b.team?'敌方':'我方')+b.name+'被摧毁');g.sound?.('tower');
  for(let h of g.heroes)if(h.team===a.team)gain(g,h,95,60);
  if(b.tier===3)g.winner=1-b.team;
  return
 }
 if(b.hero){
  g.fxAt('fall',b,b.color,96,.85);
  if(has(b,'rebirth')&&!b.reviveCD){b.reviveCD=150;b.reviving=true;b.respawn=g.time+2.5;return}
  b.deaths++;b.respawn=g.time+(5+b.lv*1.6+Math.min(18,g.time/45))/g.pace;
  if(b.dummy)b.respawn=g.time+3;
  if(b===g.me&&!g.watch){
   if(typeof resetTouches==='function')resetTouches();else input.reset()
  }
  let killer=a.hero?a:g.heroes.filter(h=>b.due[h.uid]>g.time).sort((x,y)=>b.due[y.uid]-b.due[x.uid])[0];
  g.score[1-b.team]++;g.sound?.('kill');
  takedown(g,killer,b,a);
  b.red=b.blue=0;b.due={};return
 }
 if(b.camp){
  b.camp.at=g.time+(b.boss?150:65)/g.pace;
  if(b.boss&&a.team<2){
   let evolved=g.time>720/g.pace;
   g.note((a.team?'敌方':'我方')+'夺取了'+b.name);
   for(let v of g.heroes)if(v.team===a.team){gain(g,v,evolved?225:148,135);v.empower=evolved?110:65}
   if(b.camp.id===7){
    g.siege[a.team]=g.time+(evolved?115:80);
    for(let k=0;k<3;k++){let m=botUnit(g,a.team,offset(bases[a.team],a.team?2.35:-.78,210),k,4);m.idx=a.team?routes[k].length-4:3}
   }
   return
  }
  if(a.hero&&b.camp.id<2)a[b.camp.id?'blue':'red']=68
 }
 if(!['minion','mob'].includes(b.kind))return;
 rewardFarm(g,a,b)
}
function respawn(g,u){
 let p=u.reviving||u.dummy?pt(u.x,u.y):homes[u.team];
 Object.assign(u,g.nav.land(p,u.r));u.hp=u.max*(u.reviving?.45:1);u.mp=u.mana;u.reviving=false;
 for(let t of timers)if(!['reviveCD','activeCD','wardCD','empower'].includes(t))u[t]=0;
 Object.assign(u,{protect:1.35,marks:{},shield:0,recall:0,think:0,path:null,swing:null,target:null,goal:null,lock:null});
 g.fxAt('ring',u,'#cffaff',180,.7)
}
function heroTick(g,u,dt){
 for(let i=0;i<4;i++)u.cd[i]=g.train&&g.noCD?0:Math.max(0,u.cd[i]-dt*(u.blue&&i<3?1.3:1));
 if(has(u,'boot')&&g.time-Math.max(u.lastHit,u.lastFight)>5)u.haste=Math.max(u.haste,.12);
 if(u.id===14&&u.still===0)u.stack=Math.min(600,u.stack+u.speed*dt);
 if(u.recall>0&&(u.recall-=dt)<=0){
  Object.assign(u,homes[u.team]);u.recall=0;u.hp=u.max;u.mp=u.mana;u.path=null;g.fxAt('ring',u,'#83fff8',210)
 }
 let home=dist(u,homes[u.team])<335;
 u.hp=Math.min(u.max,u.hp+dt*(home?u.max: u.regen+(g.time-u.lastHit>6?u.max*.008:0)));
 u.mp=Math.min(u.mana,u.mp+dt*(home||g.train&&g.infinite?10000:u.mpreg+(u.blue?25:0)+(has(u,'spring')?u.mana*.02:0)));
 if(g.frame%30===0){
  if(u.id===11){let mates=allies(g,u,u,470);if(mates.length>1)for(let v of mates)v.mp=Math.min(v.mana,v.mp+12)}
  let i=nextItem(u);if(i!=null&&(u.auto||i===u.pre))buy(g,u,i);
  if(u.auto&&has(u,'active')&&ratio(u)<.5)active(g,u)
 }
}
function missile(g,u,t,speed,color,fn){
 g.shots.push(g.pool.get({x:u.x,y:u.y,u,t,speed,color,fn,life:4,r:12}))
}
function beamShot(g,u,a,length,speed,r,color,fn,stop=false){
 g.shots.push(g.pool.get({x:u.x,y:u.y,u,a,speed,r,color,fn,life:length/speed,hit:new Set(),stop,travel:0}))
}
function projectiles(g,dt){
 for(let j=g.shots.length-1;j>=0;j--){
  let s=g.shots[j],step=s.speed*dt;s.life-=dt;
  if(s.t){
   if(!alive(s.t))s.life=0;
   else if(dist(s,s.t)<step+s.t.r){s.fn();s.life=0}
   else{s.a=angle(s,s.t);Object.assign(s,offset(s,s.a,step))}
  }else{
   Object.assign(s,offset(s,s.a,step));s.travel+=step;
   for(let v of foes(g,s.u,s,s.r+64)){
    if(s.hit.has(v)||dist(s,v)>s.r+v.r)continue;
    s.hit.add(v);s.fn(v,s.travel);if(s.stop){s.life=0;break}
   }
  }
  if(s.life<=0)g.pool.put(g.shots.splice(j,1)[0])
 }
 for(let j=g.zones.length-1;j>=0;j--){
  let z=g.zones[j];if(g.time>=z.next){z.fn(z);z.next=g.time+z.period}
  if(g.time>=z.end)g.zones.splice(j,1)
 }
}
function attack(g,u,t){
 if(!alive(t)||!alive(u)||u.stun||u.channel||u.recall||!vulnerable(g,t)||dist(u,t)>basicRadius(u)+t.r)return false;
 if(u.cdAttack>0||u.swing)return true;
 u.face=angle(u,t);u.wind=.105;u.action=.26;u.cdAttack=1/Math.min(3.4,u.as*(u.boost?1.4:1)*(u.frenzy?1.48:1)*(u.rage?1.25:1));u.expose=1.4;u.hide=0;
 let color=u.color||(u.team?'#ff9f79':'#96eaff'),crit=u.hero&&!t.building&&g.random()<u.crit;
 let n=u.atk*(crit?u.mult:1);
 if(u.hero){
  if(u.id===0&&u.stack>0){u.stack--;n*=1.52;dash(g,u,offset(t,angle(t,u),80))}
  if(u.id===2&&u.boost)n+=u.atk*.16;
  if(u.id===8&&++u.stack>=3){n*=1.74;u.stack=0;g.fxAt('bolt',u,color,22,.3,t)}
  if(u.id===14&&u.stack>=595){n*=1.85;u.stack=0}
  if(u.enhance){u.enhance=false;n+=u.atk*.65+u.ap*.36}
  if(t.building)n+=u.ap*.34
 }
 function hit(){
  if(!alive(t))return;
  const dealt=damage(g,u,t,n,'physical',false,crit);
  if(u.hero&&!t.building&&dealt>0){
   restore(g,u,u,dealt*(u.life+(u.frenzy?.25:0)+(ratio(u)<.4?((u.id===13?.32:0)+(has(u,'drain')?.18:0)):0)));
   if(u.red){ignite(u,t);control(u,t,'slow',1)}
   if(has(u,'spark')&&!u.proc){u.proc=4;damage(g,u,t,115+u.ap*.42,'magic')}
   if(has(u,'swift'))u.haste=1;
   if(has(t,'thorn'))damage(g,t,u,dealt*.16,'magic',true)
  }
 }
 u.swing=()=>{
  if(!alive(t))return;
  if(u.hero&&u.id===2){
   u.stack=u.lastTarget===t?u.stack+1:1;u.lastTarget=t;
   if(u.stack>=4&&!t.building){
    u.stack=0;
    const struck=new Set();
    for(let k=-1;k<=1;k++)beamShot(g,u,u.face+k*.095,760,1180,27,color,v=>{
     damage(g,u,v,n*(struck.has(v)?.15:1.16),'physical',false,crit);struck.add(v)
    });return
   }
  }
  if(u.range>=250)missile(g,u,t,1010,color,hit);
  else{g.fxAt('slash',u,color,u.range,.22,t);if(dist(u,t)<u.range+t.r+95)hit()}
 };return true
}
function dash(g,u,p){
 if(u.root||u.stun)return;
 let q=g.nav.land(p,u.r);g.fxAt('bolt',u,u.color,48,.23,q);Object.assign(u,q);u.path=null;u.repath=0
}







;
'use strict';
function cast(g,u,i,point){
 let s=spec(u,i),rank=i===3?1:u.rank[i],free=u.id===0&&i===0&&u.recast>0;
 if(!alive(u)||!rank||u.cd[i]>0&&!free||!free&&u.mp<s.cost||u.stun&&!(i===3&&u.spell===4)||u.channel||u.root&&(s.type==='dash'||u.id===3&&i===2||u.id===6&&i===1||u.id===9&&i===1||u.id===12&&i===1)||u.id===12&&i===1&&!alive(u.pet))return false;
 let origin=pt(u.x,u.y),a=angle(u,point),q=offset(u,a,Math.min(s.range,dist(u,point))),end=offset(u,a,s.range),r=s.r||s.range,c=u.color;
 let magic=['法师','辅助'].includes(heroes[u.id].role),power=magic?u.ap*(heroes[u.id].role==='法师'?.64:.78)+u.lv*6:u.atk*.87;
 let n=(96+power+rank*32)*(i===2?1.85:1)*(u.id===12&&alive(u.pet)&&dist(u.pet,u)<500?1.28:1);
 if(free)u.recast=0;else{u.mp-=s.cost;u.cd[i]=s.cd*(i===3?1:(1-u.cdr)*(1-.025*(rank-1)))}
 u.skillPose=i;u.face=a;u.recall=0;u.castTime=.28;u.hide=0;u.expose=.9;
 if(has(u,'arc'))u.enhance=true;
 if(g.me===u||dist(g.me,u)<820)g.sound?.(i===2?'ult':'cast');
 function hit(v,k=1){
  if(!alive(v)||v.building||v.protect)return;
  damage(g,u,v,n*k,magic?'magic':'physical');
  if(has(u,'frost'))control(u,v,'slow',1.25);
  if(has(u,'flame'))ignite(u,v);
  if(u.id===1||u.id===7){
   let key=u.uid,mark=v.marks[key];if(!mark||mark.end<g.time)mark={n:0};
   mark.end=g.time+5;v.marks[key]=mark;
   if(mark.ready>g.time)return;
   if(++mark.n>=3){
    mark.ready=g.time+(u.id===1?1:1.8);
    mark.n=0;
    if(u.id===1){
     g.fxAt('burst',v,c,155);
     for(let t of foes(g,u,v,160)){damage(g,u,t,90+u.ap*.36,'magic');control(u,t,'stun',.8)}
    }else control(u,v,'stun',1.18)
   }
  }
 }
 function disk(p,rad,fn=hit){
  g.fxAt('ring',p,c,rad,.38);
  for(let v of foes(g,u,p,rad))fn(v)
 }
 function strip(w,fn=hit){
  g.fxAt('bolt',origin,c,w,.29,end);
  for(let v of foes(g,u,origin,s.range+w))if(segment(v,origin,end)<w+v.r)fn(v)
 }
 function fan(fn){
  g.fxAt('slash',origin,c,s.range,.35,end);
  for(let v of foes(g,u,origin,s.range))if(radDiff(a,angle(origin,v))<1.05)fn(v)
 }
 function zone(p,rad,life,period,fn,delay=0,trap=false){
  g.zones.push({...pt(p.x,p.y),r:rad,u,c,end:g.time+life,next:g.time+delay,period,fn,trap})
 }
 function push(v,p,d){if(!v.boss)Object.assign(v,g.nav.land(offset(v,angle(v,p),Math.min(d,dist(v,p))),v.r))}
 function chain(){
  let p=origin,used=[];
  for(let j=0;j<4;j++){
   let source=j?p:q,t=foes(g,u,source,j?315:r).filter(v=>!used.includes(v)).sort((v,w)=>dist(source,v)-dist(source,w))[0];
   if(!t)break;
   g.fxAt('bolt',p,c,19,.25+j*.08,t);used.push(t);hit(t,1-j*.13);p=t
  }
 }
 if(i===3){
  g.fxAt('ring',u,'#ffe996',Math.min(s.range,370));
  switch(u.spell){
   case 0:dash(g,u,q);break;
   case 1:{let t=foes(g,u,u,r).filter(v=>v.camp).sort((a,b)=>b.max-a.max)[0];if(t)damage(g,u,t,680+u.lv*74,'pure');else u.cd[3]=0;break}
   case 2:for(let v of allies(g,u,u,r))restore(g,u,v,v.max*.21);break;
   case 3:u.slow=0;u.haste=6;break;
   case 4:u.stun=u.root=u.slow=0;u.immune=1.6;break;
   case 5:u.frenzy=5;break;
   case 6:disk(u,r,v=>control(u,v,'stun',1.1));break;
   case 7:disk(u,r,v=>damage(g,u,v,110+(v.max-v.hp)*.22,'pure'));break
  }
  return true
 }
 switch(u.id*3+i){
  case 0:strip(r,v=>{hit(v);if(v.hero&&!free)u.recast=4});dash(g,u,end);break;
  case 1:for(let j of [0,.29])g.after(j,()=>{if(alive(u))disk(u,r,v=>{hit(v,.59);restore(g,u,u,35+u.lv*3);u.stack=Math.min(3,u.stack+1)})});break;
  case 2:u.channel=.53;g.fxAt('bolt',origin,'#8dd8ef',25,.22,end);
   for(let j=0;j<3;j++)g.after(.19+j*.095,()=>{if(!alive(u)||!u.channel)return;
    strip(r,v=>{hit(v,.47);push(v,end,188);control(u,v,'stun',.23)});dash(g,u,offset(origin,a,[.8,.28,1][j]*s.range))});break;
  case 3:beamShot(g,u,a,s.range,1140,r,c,v=>{
    let list=foes(g,u,v,362).sort((b,d)=>dist(b,v)-dist(d,v));hit(v,.79);
    if(list.length)for(let j=0;j<3;j++){let t=list[j%list.length];missile(g,offset(v,a+TAU*j/3,90),t,650,c,()=>hit(t,.24))}
   },true);break;
  case 4:zone(q,r,.51,1,()=>disk(q,r,v=>{push(v,q,128);control(u,v,'slow',1.9);hit(v)}),.5);break;
  case 5:u.channel=1.55;shield(u,n*.72,1.65);
   for(let j=0;j<6;j++)g.after(.24*j,()=>{if(alive(u)&&u.channel)strip(r,v=>hit(v,.235))});break;
  case 6:u.boost=4;g.fxAt('ring',u,c,110);break;
  case 7:zone(q,r,18,.1,z=>{if(foes(g,u,z,r).length){
   disk(z,r,v=>{hit(v,.86);control(u,v,'root',1.2);v.expose=4});z.end=0
  }},.28,true);break;
  case 8:beamShot(g,u,a,s.range,1370,r,c,(v,d)=>{hit(v,.78+Math.min(1.24,d/2300));control(u,v,'stun',Math.min(1.5,.35+d/1850))});break;
  case 9:fan(v=>{hit(v);control(u,v,'slow',2)});break;
  case 10:u.guard=4;for(let v of allies(g,u,u,r))shield(v,n*1.2,4);g.fxAt('ring',u,c,r);break;
  case 11:zone(q,r,.36,1,()=>{if(alive(u)){dash(g,u,q);disk(u,r,v=>{hit(v);control(u,v,'stun',1.23)})}},.32);break;
  case 12:case 13:{
   let t=allies(g,u,u,r)[0]||u;
   if(i){shield(t,n*1.52,4);t.stun=t.root=t.slow=0;t.immune=.6}else restore(g,u,t,n*1.28);
   g.fxAt('bolt',u,c,32,.42,t);g.fxAt('ring',t,c,104);break
  }
  case 14:zone(q,r,4,.6,z=>{for(let v of allies(g,u,z,r))restore(g,u,v,n*.25);g.fxAt('ring',z,c,r,.6)});break;
  case 15:fan(v=>{ignite(u,v);hit(v)});break;
  case 16:strip(r,v=>{hit(v,.82);ignite(u,v)});dash(g,u,end);break;
  case 17:disk(u,r,v=>{hit(v,v.burn?1.52:1);v.burn=0});break;
  case 18:u.expose=0;u.hide=u.haste=3;g.fxAt('burst',u,c,106);break;
  case 19:{let t=foes(g,u,q,r)[0];dash(g,u,t?offset(t,t.face+PI,75):q);disk(u,r);break}
  case 20:{let t=foes(g,u,q,r)[0];for(let j=0;j<3;j++)g.after(j*.18,()=>{if(alive(u)){let p=alive(t)?t:q;g.fxAt('slash',offset(p,j*2,80),c,168,.27,p);disk(p,r,v=>hit(v,.46))}});break}
  case 21:beamShot(g,u,a,s.range,1090,r,c,v=>hit(v));break;
  case 22:disk(u,r,v=>{hit(v);control(u,v,'slow',2.1)});break;
  case 23:zone(q,r,3,.52,z=>disk(z,r,v=>{hit(v,.28);control(u,v,'slow',.64)}));break;
  case 24:case 42:chain();break;
  case 25:strip(r);dash(g,u,end);shield(u,n,2);break;
  case 26:zone(q,r,.4,1,z=>disk(z,r,v=>{hit(v);control(u,v,'stun',1.12)}),.35);break;
  case 27:u.channel=.56;g.fxAt('bolt',u,c,14,.45,end);g.after(.45,()=>{if(alive(u)&&u.channel)beamShot(g,u,a,s.range,1570,r,c,v=>hit(v,1.42))});break;
  case 28:{
   const struck=new Set();dash(g,u,offset(u,a+PI,195));
   for(let j=-2;j<=2;j++)beamShot(g,u,a+j*.19,740,1180,31,c,v=>{
    hit(v,struck.has(v)?.12:.72);struck.add(v)
   });break
  }
  case 29:strip(r,v=>{v.expose=4;g.after(.45,()=>{if(alive(v))missile(g,u,v,1720,c,()=>hit(v,1.25))})});break;
  case 30:strip(r,v=>{hit(v);if(!v.boss)Object.assign(v,g.nav.land(offset(v,a,182)));control(u,v,'stun',.55)});dash(g,u,end);break;
  case 31:disk(q,r);for(let j=-1;j<=1;j++)g.walls.push({...offset(q,a+PI/2,j*116),r:69,end:g.time+3});
   refreshWalls(g);for(let v of g.space.near(q,300))if(!v.building)Object.assign(v,g.nav.land(v,v.r));break;
  case 32:strip(r,v=>{hit(v);control(u,v,'stun',1);control(u,v,'slow',2)});break;
  case 33:for(let v of allies(g,u,u,r))v.haste=3;g.fxAt('ring',u,c,r);break;
  case 34:disk(q,r,v=>{hit(v);v.expose=5});zone(q,r,4,.25,z=>foes(g,u,z,r).forEach(v=>v.expose=1));break;
  case 35:for(let v of allies(g,u,u,r))v.rage=5;g.fxAt('ring',u,c,r);break;
  case 36:if(u.pet)u.pet.hp=0;
   u.pet=actor(g,u.team,g.nav.land(q),'pet',520+u.lv*58,n*.38,435,22,0);Object.assign(u.pet,{owner:u,color:c,end:g.time+12});disk(q,r);break;
  case 37:{
   const p=pt(u.pet.x,u.pet.y),struck=new Set();
   const swapHit=v=>{if(!struck.has(v)){struck.add(v);hit(v)}};
   Object.assign(u.pet,origin);dash(g,u,p);disk(p,r,swapHit);disk(origin,r,swapHit);break
  }
  case 38:zone(q,r,2.1,.49,z=>disk(z,r,v=>{hit(v,.32);control(u,v,'root',.37)}));break;
  case 39:u.hp*=.94;strip(r,v=>hit(v,1.24));dash(g,u,end);break;
  case 40:{
   let healed=0;
   disk(u,r,v=>{if(v.protect)return;hit(v,.95);if(healed<3){restore(g,u,u,n*(healed===0?.5:.16));healed++}});break
  }
  case 41:disk(u,r);g.after(1.3,()=>restore(g,u,u,(u.max-u.hp)*.64));break;
  case 43:dash(g,u,q);u.stack=Math.min(600,u.stack+420);break;
  case 44:for(let j=0;j<3;j++)g.after(j*.23,()=>{
   if(!alive(u))return;
   const struck=new Set();
   for(let k=0;k<14;k++)beamShot(g,u,a+k*TAU/14+(j-1)*.085,630,975,37,c,v=>{
    if(!struck.has(v)){struck.add(v);hit(v,.44)}
   })
  });break
 }
 return true
}



;
'use strict';
function planTeams(g){
 for(let t of [0,1]){
  let enemies=g.heroes.filter(h=>h.team!==t&&visible(g,t,h)),
   allies=g.heroes.filter(h=>h.team===t&&alive(h)),base=bases[t],
   risk=g.space.near(base,1280).filter(v=>v.team===1-t&&!v.building&&visible(g,t,v)).sort((a,b)=>dist(a,base)-dist(b,base)),
   diff=g.heroes.reduce((n,h)=>n+h.earned*(h.team===t?1:-1),0);
  let lane=[0,1,2].map(k=>{
   let path=routes[k],front=g.units.filter(u=>u.kind==='minion'&&alive(u)&&u.team===t&&u.lane===k).reduce((a,b)=>Math.max(a,t?path.length-1-b.idx:b.idx),0);
   return [k,front/path.length+(k===1?.066:0)-enemies.filter(e=>dist(e,path[closestIndex(e,path)])<390).length*.039]
  }).sort((a,b)=>b[1]-a[1])[0][0];
  let boss=g.camps.slice(12).reverse().find(c=>alive(c.unit));
  let veterans=g.time>210/g.pace,invade=diff>1050&&allies.length>=4;
  let group=veterans&&(Math.floor(g.time/48)%3!==1||g.time>560/g.pace);
  g.plans[t]={risk:risk[0]&&pt(risk[0].x,risk[0].y),lane,invade,group,boss:allies.length>=3&&(g.time%90<30||invade)&&boss?boss:null}
 }
}
function decide(g,u){
 let t=u.team,p=g.plans[t],diff=t?g.difficulty:Math.min(2,g.difficulty),home=homes[t],base=bases[t],health=ratio(u),mage=u.range>300,
 near=g.space.near(u,920),visibleFoes=near.filter(v=>v.team===1-t&&visible(g,t,v)),
 friends=near.filter(v=>v.team===t&&v!==u),mates=friends.filter(v=>v.hero),
 dangers=visibleFoes.filter(v=>v.hero),tower=visibleFoes.find(v=>v.building&&dist(v,u)<825),
 waveCover=tower&&friends.some(v=>v.kind==='minion'&&dist(v,tower)<620),
 risk=tower&&!waveCover&&g.time<1100,losing=dangers.length>mates.length+1&&health<.69;
 u.think=.47-diff*.079+g.random()*.075;
 u.target=null;u.goal=null;
 function go(state,q){u.state=state;u.goal=pt(q.x,q.y)}
 function away(v,d){return offset(u,angle(v,u),d)}
 if(health<.19+diff*.02||u.back&&health<.68||u.mp<25&&health<.5){
  u.back=true;
  if(dist(u,home)<300)return;
  if(!dangers.length&&!tower&&g.time-u.lastHit>1.45){u.state='回城';recall(g,u);return}
  if(u.spell===0&&dangers.length)cast(g,u,3,away(dangers[0],360));
  go('撤退',base);if(dist(u,base)<550)go('恢复',home);return
 }
 u.back=false;
 if(health<.52||dangers.length&&has(u,'rush'))active(g,u);
 if((risk&&dist(tower,u)<716||tower?.target===u&&health<.63)&&!p.risk){go('避塔',away(tower,290));return}
 if(losing&&diff>=2){go('回撤',base);return}
 let lane=u.route,def=p.risk,signal=g.signal,objective=null;
 if(def){objective=def;lane=routes.map((path,k)=>[k,dist(def,path[closestIndex(def,path)])]).sort((a,b)=>a[1]-b[1])[0][0]}
 else if(p.boss&&u.lane!==0&&u.lane!==2){objective=p.boss}
 else if(p.group&&(u.lane!==0||g.time>490/g.pace))lane=p.lane;
 if(t===0&&signal&&signal.end>g.time&&(dist(u,signal)<2750||u.lane===4||signal.i===6)){
  if(signal.i===1){go('撤退',base);return}
  objective=signal
 }
 let path=routes[lane],sign=t?-1:1,k=closestIndex(u,path);
 let target=null,lowest=Infinity;
 for(let v of visibleFoes){
  if(!vulnerable(g,v)||risk&&dist(tower,v)<640&&dist(u,v)>reach(u)+v.r)continue;
  let d=dist(u,v);if(v.hero&&d>755)continue;
  let value=d+(v.hero?(-175-(1-ratio(v))*diff*93):v.building?(waveCover?-138:340):v.hp<u.atk? -125:15);
  if(v.kind==='base')value-=420;
  if(value<lowest){target=v;lowest=value}
 }
 if(!target&&objective?.unit&&visible(g,t,objective.unit)&&dist(u,objective)<815)target=objective.unit;
 if(!target&&!objective&&u.lane===3&&!p.group){
  let camp=g.camps.slice(0,12).filter((c,i)=>alive(c.unit)&&((i<6)===(t===0)||p.invade)).sort((a,b)=>dist(u,a)-dist(u,b))[0];
  if(camp&&(!p.group||dist(u,camp)<900)){
   if(dist(u,camp)<700&&visible(g,t,camp.unit))target=camp.unit;else objective=camp
  }
 }
 if(!target&&u.lane===4&&!objective&&!p.group){
  let carry=g.heroes.find(v=>v.team===t&&v.lane===2&&alive(v));
  if(carry&&dist(u,carry)>355)objective=carry
 }
 let weak=allies(g,u,u,610)[0]||u;
 if(u.id===4&&ratio(weak)<.78){let i=weak.stun?1:ratio(weak)<.42&&u.rank[2]&&!u.cd[2]?2:u.cd[0]?1:0;if(cast(g,u,i,weak))return}
 if(u.spell===2&&ratio(weak)<.48&&dist(u,weak)<470)cast(g,u,3,u);
 if(target){
  u.target=target;let d=dist(u,target),r=reach(u)+target.r;
  u.state=target.building?'推塔':target.hero?'交战':target.camp?'打野':'清线';
  if(target.camp&&u.spell===1&&target.hp<660+u.lv*74&&d<420)cast(g,u,3,target);
  if(!target.building&&u.id!==4&&!u.wind){
   let combos=[[0,1,2],[1,0,2],[1,0,2],[2,1,0],[0,1,2],[1,0,2],[0,1,2],[2,0,1],[1,0,2],[2,0,1],[0,2,1],[2,1,0],[0,2,1],[0,1,2],[0,2,1]];
   for(let i of combos[u.id]){
    if(!u.rank[i]||u.cd[i]>0&&!(u.recast&&i===0)||i===2&&!target.hero&&!target.boss)continue;
    let s=spec(u,i);if(d>s.range+15||s.type==='dash'&&d<140&&u.id!==14||u.id===14&&i===1&&d>295||u.id===10&&i===1&&d<260)continue;
    let pred=target.moving?offset(target,target.face,(target.speed*.22)*diff/4):pt(target.x,target.y);
    if(u.id===14&&i===1)pred=away(target,275);
    if(diff<3)pred=offset(pred,g.random()*TAU,Math.min(90,d*.16)*(3-diff)*.46);
    if(cast(g,u,i,pred))break
   }
  }
  if(mage&&target.hero&&d<r*.58&&diff>0&&!u.wind)go('拉开距离',away(target,186));
  else if(d>r+5)go(u.state,target);
  return
 }
 if(objective&&dist(u,objective)>170){go(def?'守塔':'集结',objective);return}
 if(!p.group&&diff>0&&u.lane!==0&&g.time>45){
  let fight=g.heroes.find(v=>v.team===t&&v!==u&&alive(v)&&g.time-v.lastHit<1.8&&dist(u,v)<1350);
  if(fight){go('支援',fight);return}
 }
 if(risk){
  let spot=bushes.find(v=>dist(v,u)<410&&dist(v,tower)>735);
  go(spot?'埋伏':'等待兵线',spot||offset(tower,angle(tower,base),775));return
 }
 go('推进',path[clamp(k+sign*4,0,path.length-1)])
}
function botStep(g,u,dt){
 if(u.think<=0)decide(g,u);
 if(u.channel||u.stun||u.recall)return;
 if(alive(u.target)&&visible(g,u.team,u.target)){
  if(attack(g,u,u.target)&&u.state!=='拉开距离')return
 }
 if(u.goal&&dist(u,u.goal)>22)walk(g,u,u.goal,dt)
}


;
'use strict';
let ctx,ground,miniLand;
const side=['#59d8ff','#ff745e','#ffcd74'],dark=['#235190','#942f41','#9e5a33'];
function oval(x,y,r,h,c,stroke,w=2){
 ctx.beginPath();ctx.ellipse(x,y,r,h,0,0,TAU);
 if(c){ctx.fillStyle=c;ctx.fill()}if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke()}
}
function circle(x,y,r,c,stroke,w){oval(x,y,r,r,c,stroke,w)}
function poly(c,...p){
 ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fillStyle=c;ctx.fill()
}
function line(c,w,...p){
 ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<p.length;i++)ctx.lineTo(...p[i]);ctx.stroke()
}
function glow(x,y,r,c){
 let grad=ctx.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,c);grad.addColorStop(1,c.slice(0,7)+'00');circle(x,y,r,grad)
}
function gem(x,y,r,c){
 poly('#153955',x,y-r-5,x+r*.66,y,x,y+r+5,x-r*.66,y);
 poly(c,x,y-r,x+r*.56,y,x,y+r,x-r*.56,y);
 poly('#ffffffbd',x,y-r,x,y,x-r*.56,y);
 poly('#12356183',x,y+r,x+r*.56,y,x,y);
 poly('#fffdeb',x,y-r*.7,x+r*.16,y-r*.12,x,y+r*.38,x-r*.12,y)
}


;
'use strict';
const cam={x:0,y:0,z:1,zoom:1};
let gpu=false,tilt=1;
let fog,explored,view,mini;
function screenWorld(p){return pt(cam.x+(p.x-StarScreen.width*.5)/cam.z,cam.y+(p.y-StarScreen.height*.5)/cam.z/tilt)}
function initView(){
 view=el('arena');mini=el('map');if(!ground)makeLand();gpu=WorldGPU.init();tilt=gpu?.82:1;
 fog=document.createElement('canvas');fog.width=fog.height=300;
 explored=document.createElement('canvas');explored.width=explored.height=300;
 cam.x=game.me.x;cam.y=game.me.y;cam.zoom=1;resize()
}
function resize(){
 if(!game||!view)return;
 let d=Math.min(devicePixelRatio,[1,1.5,2][cfg.quality]);view.width=StarScreen.width*d;view.height=StarScreen.height*d;
 if(StarScreen.height>StarScreen.width)suspend()
}
function txt(x,y,s,c='#fff',size=23){
 ctx.font='bold '+size+'px Microsoft YaHei,sans-serif';ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#0a1a2c';ctx.strokeText(s,x,y);ctx.fillStyle=c;ctx.fillText(s,x,y)
}
function effect(f){
 let k=1-f.life/f.max,c=f.color,p=f.q;
 ctx.save();ctx.globalAlpha=Math.min(1,1.5*(1-k));
 if(f.type==='fall'){
  oval(f.x,f.y,51,24,'#0c293d99');
  for(let i=0;i<8;i++)gem(f.x+Math.sin(i*2+k)*40,f.y-k*(74+13*i),15*(1-k),c)
 }
 if(f.type==='text')txt(f.x+25,f.y-139-k*100,f.text,c,f.r);
 if(f.type==='slash'){
  let a=p?angle(f,p):0;
  ctx.beginPath();ctx.arc(f.x,f.y,f.r*(.64+.4*k),a-1+k*.7,a+.48+k*.7);ctx.lineWidth=23*(1-k)+1;ctx.strokeStyle=c;ctx.stroke()
 }
 if(f.type==='ring'||f.type==='burst'){
  circle(f.x,f.y,f.r*(.48+.52*k),c+'27',c,8);
  if(cfg.quality)for(let i=0;i<14;i++){
   let b=offset(f,TAU*i/14+k*.25,f.r*k*(1+i%3*.2));circle(b.x,b.y,6,c)
  }
 }
 if(f.type==='bolt'){
   ctx.globalCompositeOperation='lighter';
   let a=angle(f,p),d=dist(f,p);ctx.translate(f.x,f.y-47);ctx.rotate(a);
   for(let [w,col] of [[f.r*1.9,c+'23'],[f.r*1.2,c+'33'],[f.r*.66,c+'a8'],[f.r*.22,'#fff']])line(col,w,[0,0],[d,0]);
   if(cfg.quality&&f.r>=48)for(let j=0;j<16;j++){
    let x=d*((k+j*.453)%1),y=Math.sin(k*5+j*2.61)*f.r*.74;
    line(c+'c0',2,[x,y],[x+43,y*.91]);circle(x,y,3,'#fff')
   }
  }
 ctx.restore()
}
function spellField(z,t){
 let c=z.u.team===0?z.c:'#ff684e',r=z.r;
 ctx.save();ctx.translate(z.x,z.y);
 let band=ctx.createRadialGradient(0,0,0,0,0,r);
 band.addColorStop(0,c+'9c');band.addColorStop(.26,c+'2e');band.addColorStop(.81,c+'12');band.addColorStop(1,c+'77');
 circle(0,0,r,band,c,3);
 if(cfg.quality){
  ctx.globalCompositeOperation='lighter';ctx.rotate(t*.88);
  circle(0,0,r*.91,null,c+'cc',1.6);circle(0,0,r*.89,null,c+'94',1);
  for(let i=0;i<8;i++){
   ctx.rotate(PI/4);
   line(c+'88',1.8,[r*.91,0],[r*.23,r*.59],[0,r*.91]);
   poly('#fff8dcee',r,0,r*.925,r*.023,r*.76,0,r*.925,-r*.023);
   if(i%2)continue;
   ctx.beginPath();ctx.moveTo(r*.06,0);ctx.bezierCurveTo(r*.14,r*.61,-r*.64,r*.26,-r*.68,-r*.06);
   ctx.lineWidth=3;ctx.strokeStyle=c+'99';ctx.stroke()
  }
  glow(0,0,r*.27,c);circle(0,0,r*.051,'#fff')
 }
 ctx.restore()
}
function aimDraw(u,h){
 let s=spec(u,h.slot),q=aimPoint(h),a=angle(u,q),end=offset(u,a,s.range),c=h.cancel?'#ff7969':'#6efbff';
 circle(u.x,u.y,Math.min(1500,s.range),c+'16',c,3);
 if(s.type==='area')circle(q.x,q.y,s.r,c+'55',c,4);
 if(s.type==='fan'){ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.arc(u.x,u.y,s.range,a-1.05,a+1.05);ctx.closePath();ctx.fillStyle=c+'88';ctx.fill()}
 if(['line','dash'].includes(s.type)){
  if(s.type==='dash'&&(h.slot===3||u.id===14))end=q;
  line(c+'50',s.r*2,[u.x,u.y],[end.x,end.y]);line(c,5,[u.x,u.y],[end.x,end.y]);
  circle(end.x,end.y,40,game.nav.open(end)?c:'#ff6644')
 }
 txt(u.x,u.y+99,s.name+(s.type==='self'?'  可移动':u.id===1&&h.slot===2?'  引导 1.5s':''),c,27)
}
function fogMap(g){
 let f=fog.getContext('2d'),m=explored.getContext('2d');
 f.globalCompositeOperation='source-over';f.clearRect(0,0,300,300);f.fillStyle='#04132ed8';f.fillRect(0,0,300,300);
 f.globalCompositeOperation='destination-out';
 for(let v of g.eyes[0]){
  m.fillStyle='#fff';m.beginPath();m.arc(v.x/20,v.y/20,visionRadius(v)/20,0,TAU);m.fill()
 }
 f.globalAlpha=.39;f.drawImage(explored,0,0);f.globalAlpha=1;
 for(let v of g.eyes[0]){
  let x=v.x/20,y=v.y/20,r=visionRadius(v)/20;
  let gr=f.createRadialGradient(x,y,r*.84,x,y,r);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#fff0');f.fillStyle=gr;f.fillRect(x-r,y-r,r*2,r*2)
 }
}
function drawMini(g,list,w,h){
 let prev=ctx;ctx=mini.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(miniLand,0,0,300,300);
 if(!g.watch)ctx.drawImage(fog,0,0);
 ctx.lineWidth=2;ctx.strokeStyle='#ffffff98';ctx.strokeRect((cam.x-w)/20,(cam.y-h)/20,w/10,h/10);
 for(let c of g.camps)if(alive(c.unit))circle(c.x/20,c.y/20,c.id>5?7:3,'#ffc865');
 for(let u of list)if(u.team<2&&alive(u)&&!u.hero){ctx.fillStyle=side[u.team];let r=u.building?5:2.5;ctx.fillRect(u.x/20-r,u.y/20-r,r*2,r*2)}
 for(let u of list)if(u.hero&&alive(u)){
  circle(u.x/20,u.y/20,10,u===g.me?'#ffe774':side[u.team],'#142238',2);
  if(faces.complete&&faces.naturalWidth){ctx.save();ctx.clip();ctx.drawImage(faces,(u.id%5)*faces.width/5,Math.floor(u.id/5)*faces.height/3,faces.width/5,faces.height/3,u.x/20-8,u.y/20-8,16,16);ctx.restore()}
 }
 if(g.signal?.end>g.time)circle(g.signal.x/20,g.signal.y/20,15,null,'#ffed88',4);ctx=prev
}
function attackIndicator(g){
 let u=g.me;
 if(!alive(u)||g.watch||u.recall||cfg.rangeMode===2)return 0;
 let on=input.hit||u.attackDisplay>g.time;
 if(!on&&cfg.rangeMode===1)return 0;
 return input.aim ? .17 : on ? .96 : .61
}
function basicOverlay(g){
 let u=g.me,a=attackIndicator(g);
 if(!a)return;
 ctx.save();
 if(!gpu){
  ctx.globalAlpha=a;
  let r=basicRadius(u),v=ctx.createRadialGradient(u.x,u.y,r*.76,u.x,u.y,r);
  v.addColorStop(0,'#26dfff06');v.addColorStop(1,'#63efff44');
  circle(u.x,u.y,r,v,'#98f6ff',3.5);
  circle(u.x,u.y,r-9,null,'#bcf6ff70',1.6)
 }
 if(a>.9){
  let t=choose(g,u,input.hit?.type||u.displayType||'attack',basicRadius(u));
  if(t){
   let y=t.y-(gpu?elevation(t.x,t.y)*.93:0),r=t.r+11;
   ctx.globalAlpha=1;ctx.lineWidth=5;ctx.strokeStyle='#ffce78';
   for(let j=0;j<4;j++){
    let start=PI*.5*j+g.time*1.3;
    ctx.beginPath();ctx.arc(t.x,y,r,start,start+1.06);ctx.stroke()
   }
  }
 }
 ctx.restore()
}
function render(g,dt){
 let focus=input.look||g.me;cam.z=StarScreen.height/(gpu?870:960)*cam.zoom;
 let w=StarScreen.width/cam.z/2,h=StarScreen.height/cam.z/2/tilt;
 for(let [k,v] of [['x',w],['y',h]])cam[k]+=(clamp(focus[k],v*.87,6000-v*.87)-cam[k])*(input.look?1:1-Math.exp(-dt*11));
 let homeButton=el('recenter');
 if(homeButton){
  homeButton.hidden=!input.look||!!input.aim;
  if(!homeButton.hidden)homeButton.firstElementChild.style.transform='rotate('+Math.atan2((g.me.y-cam.y)*tilt,g.me.x-cam.x)+'rad)'
 }
 let shake=cfg.shake?(g.shake||0):0;g.shake=shake*.79;
 ctx=view.getContext('2d');let z=cam.z*view.width/StarScreen.width;
 ctx.resetTransform();ctx.clearRect(0,0,view.width,view.height);
 ctx.setTransform(z,0,0,z*tilt,view.width*.5-cam.x*z+Math.sin(g.frame*13)*shake,view.height*.5-cam.y*z*tilt);
 ctx.imageSmoothingQuality='low';ctx.lineCap='round';ctx.lineJoin='round';if(!gpu){ctx.fillStyle='#142e3f';ctx.fillRect(cam.x-w-60,cam.y-h-60,2*w+120,2*h+120);
 if(cam.x<w||cam.y<h||cam.x+w>6000||cam.y+h>6000){
  ctx.drawImage(miniLand,-430,-340,6860,6680);
  ctx.fillStyle='#0b2139bc';ctx.fillRect(-430,-340,6860,6680)
 }
 let x0=Math.max(0,Math.floor((cam.x-w-32)*.6)),y0=Math.max(0,Math.floor((cam.y-h-32)*.6)),sw=Math.min(3600-x0,Math.ceil((w+34)*1.2)),sh=Math.min(3600-y0,Math.ceil((h+34)*1.2));
 ctx.drawImage(ground,x0,y0,sw,sh,x0/.6,y0/.6,sw/.6,sh/.6);
 }
 let onscreen=(p,r=360)=>Math.abs(p.x-cam.x)<w+r&&Math.abs(p.y-cam.y)<h+r;
 let list=g.units.filter(v=>v.building||visible(g,g.watch?-1:0,v)),here=list.filter(v=>onscreen(v)).sort((a,b)=>a.y-b.y);
 if(gpu)WorldGPU.renderWorld(g,dt,here,onscreen,pt(Math.sin(g.frame*13)*shake/z,0));
 basicOverlay(g);
 if(cfg.quality)for(let j=-9;j<=9;j++){let x=(Math.floor(cam.x/96)+j)*96;oval(x,x+Math.sin(j*73)*182+Math.sin(x/232)*87+Math.cos(x/110)*28+Math.cos(g.time*2)*6,19+Math.sin(g.time*2+j)*7,6,null,'#98fff756',3)}
 if(!gpu)for(let b of bushes)if(onscreen(b,b.len/2+b.radius+60))drawBrush(b,g.time);
 if(!gpu)for(let b of g.walls)if(onscreen(b))imageAt(props[4],b.x,b.y,180,153);
 for(let t of g.buildings)if(alive(t)&&!t.practice&&t.team!==g.me.team&&dist(t,g.me)<(g.train?790:980)){let lock=t.target===g.me;circle(t.x,t.y,t.range,lock?'#ff211c33':'#ff99201c',lock?'#ff3726':'#ffc15a',5)}
 for(let t of here)if(t.building&&alive(t.target)&&alive(t)&&visible(g,g.watch?-1:0,t.target))line(side[t.team],t.cdAttack<.32?6:2,[t.x,t.y-139],[t.target.x,t.target.y-54]);
 for(let z of g.zones)if(!z.trap||z.u.team===0||g.watch){
  spellField(z,g.time)
 }
 for(let u of here){
  if(!gpu){u.building?building(u,g.time):figure(u,g.time);continue}
  
  if(u.building){
   if(!alive(u))imageAt(props[10],u.x,u.y,173,142);
   else if(!vulnerable(g,u))oval(u.x,u.y,97,94,null,side[u.team]+'b2',4)
  }
  if(u.hero){
   let y=u.y-elevation(u.x,u.y)*.93;
   if(u===g.me||u===g.me.lock){
    let color=u===g.me?'#8af6f9':'#ff826c';
    circle(u.x,y,58,null,color,3);circle(u.x,y,64,null,color+'88',2)
   }
   if(u.shield>0||u.protect)oval(u.x,y-86,76,105,'#65e6ff19','#b6eeffcc',3);
   if(u.recall){oval(u.x,y,86,78,null,'#abf6ff',6);txt(u.x,y+86,'回城 '+u.recall.toFixed(1))}
   if(u.bush>=0||u.hide)txt(u.x,y+74,u.expose?'暴露':'隐匿',u.expose?'#ffd39c':'#9bffd0',19);
   if(u.red||u.blue)circle(u.x,y,48,null,u.red?'#ff7447':'#51bfff',6)
  }
 }
 for(let s of g.shots)if(onscreen(s)){
  let p=offset(s,(s.a||0)+PI,Math.min(150,s.r*2+42));line(s.color+'aa',s.r*.67,[p.x,p.y-28],[s.x,s.y-28]);glow(s.x,s.y-28,s.r*1.9,s.color);circle(s.x,s.y-28,s.r*.39,'#fff')
 }
 for(let u of here)if(alive(u))health(u);
 for(let f of g.fx)effect(f);
 if(!g.watch){if(!g.fogReady||g.frame-g.lastFog>=4){fogMap(g);g.fogReady=true;g.lastFog=g.frame}ctx.drawImage(fog,0,0,6000,6000)}
 if(input.aim)aimDraw(g.me,input.aim);
 if(g.signal?.end>g.time)circle(g.signal.x,g.signal.y,130+Math.sin(g.time*5)*30,null,'#ffdf61',8);
 if(g.frame-g.miniFrame>=3||g.miniFrame==null){drawMini(g,list,w,h);g.miniFrame=g.frame}
}










;
const surfaceMaps=['assets/land.webp','assets/props.webp'];
;
'use strict';
// Right-handed coordinates. X across the lane, Y elevation, Z towards the camera.
const G3=(()=>{
 const I=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
 function mul(a,b){
  let m=I();
  for(let i=0;i<16;i+=4)for(let j=0;j<3;j++)m[i+j]=a[j]*b[i]+a[j+4]*b[i+1]+a[j+8]*b[i+2]+a[j+12]*b[i+3];
  return m
 }
 function pose(x=0,y=0,z=0,rx=0,ry=0,rz=0,scale=1){
  let m=I(),a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),e=Math.cos(rz),f=Math.sin(rz);
  m[0]=(c*e+d*b*f)*scale;m[1]=a*f*scale;m[2]=(c*b*f-d*e)*scale;
  m[4]=(-c*f+d*b*e)*scale;m[5]=a*e*scale;m[6]=(d*f+c*b*e)*scale;
  m[8]=a*d*scale;m[9]=-b*scale;m[10]=a*c*scale;m[12]=x;m[13]=y;m[14]=z;
  return m
 }
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],times=(v,s)=>[v[0]*s,v[1]*s,v[2]*s],
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>times(v,1/(Math.hypot(...v)||1));
 const palette=new Map();
 function rgb(hex){if(Array.isArray(hex))return hex;
  if(!palette.has(hex)){let n=parseInt(hex.slice(1),16);palette.set(hex,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255])}
  return palette.get(hex)
 }
 class Mesh{
  constructor(){this.v=[];this.b=0;this.mix=0;this.lit=0;this.bones=[];this.rest=[]}
  bone(name,parent,x,y,z){
   let i=this.bones.length;this.bones.push({name,parent,x,y,z});this.rest.push(add(this.rest[parent]||[0,0,0],[x,y,z]));this.b=i;return i
  }
  vertex(p,n,c,weight=this.mix){
   let b=this.b,parent=this.bones[b]?.parent;
   let pos=this.rest[b]?add(this.rest[b],p):p;
   this.v.push(...pos,...n,...rgb(c),b,parent>=0?parent:b,weight,this.lit)
  }
  tri(a,b,c,col,weights){
   let n=unit(cross(sub(b,a),sub(c,a)));
   this.vertex(a,n,col,weights?.[0]);this.vertex(b,n,col,weights?.[1]);this.vertex(c,n,col,weights?.[2])
  }
  quad(a,b,c,d,col,m1=0,m2=0){
   this.tri(a,b,c,col,[m1,m1,m2]);this.tri(a,c,d,col,[m1,m2,m2])
  }
  // Tapered polygonal solids along any axis. Radius pairs produce flattened armor and blades.
  rod(a,b,r,s,col,k=8,blend=0){
   let axis=unit(sub(b,a)),i=unit(cross(axis,Math.abs(axis[2])>.9?[0,1,0]:[0,0,1])),j=cross(axis,i);
   const ring=(p,d,t)=>add(p,add(times(i,Math.cos(t)*(d[0]??d)),times(j,Math.sin(t)*(d[1]??d))));
   let v=ring(a,r,0),w=ring(b,s,0);
   for(let n=1;n<=k;n++){
    let t=TAU*n/k,x=ring(a,r,t),y=ring(b,s,t);
    if(s&&r)this.quad(v,x,y,w,col,blend,0);
    else if(r)this.tri(v,x,b,col);else this.tri(a,y,w,col);
    if(r)this.tri(a,x,v,col);if(s)this.tri(b,w,y,col);
    v=x;w=y
   }return this
  }
  ball(p,r,c,k=8,m=5){
   let sample=(f,a)=>add(p,[r[0]*Math.cos(f)*Math.sin(a),r[1]*Math.sin(f),r[2]*Math.cos(f)*Math.cos(a)]);
   for(let h=0;h<m;h++){
    let f=PI*(h/m-.5),t=f+PI/m;
    for(let i=0;i<k;i++){
     let a=i*TAU/k,b=a+TAU/k;
     this.quad(sample(f,a),sample(t,a),sample(t,b),sample(f,b),c)
    }
   }return this
  }
  box(p,size,c){
   let [x,y,z]=size.map(d=>d/2);
   let a=[[-x,-y,-z],[-x,-y,z],[x,-y,z],[x,-y,-z],[-x,y,-z],[-x,y,z],[x,y,z],[x,y,-z]].map(v=>add(v,p));
   for(let q of [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])this.quad(...q.map(i=>a[i]),c)
   return this
  }
  crystal(p,w,h,col,n=6){
   this.lit=.7;this.rod(p,add(p,[0,h,0]),w,0,col,n);this.rod(p,add(p,[0,-h*.75,0]),w,0,col,n);this.lit=0;return this
  }
 }
 return {Mesh,I,mul,pose,add,sub,unit,cross,times,rgb}
})();

;
'use strict';
function elevation(x,z){
 let water=Math.abs(z-x-Math.sin(x/232)*87-Math.cos(x/110)*28);
 let wave=Math.cos(x*.0041)*Math.sin(z*.0045)*17+Math.sin(.0091*x+.007*z)*5;
 let bank=clamp((water-245)/142,0,1);
 return -12+(wave+12)*bank
}
function valleyFloor(){
 let m=new G3.Mesh(),N=100;
 let pos=(x,z)=>[x,elevation(x,z),z];
 for(let i=-5;i<N+5;i++)for(let j=-5;j<N+5;j++){
  let x=i*60,z=j*60;
  m.quad(pos(x,z),pos(x,z+60),pos(x+60,z+60),pos(x+60,z),'#ffffff')
 }
 return m
}
function terrainGroup(p,i){
 let m=new G3.Mesh(),r=p.r,rock=['#4e6a72','#46586c','#556367','#4d6b66'][i%4],moss=['#75974e','#618653','#559168'][i%3];
 function rand(n){let v=Math.sin((n+i*899)*12.339)*981.5;return v-Math.floor(v)}
 for(let j=0;j<6;j++){
  let a=j*TAU/5,x=j===5?0:Math.cos(a)*r*.61,z=j===5?0:Math.sin(a)*r*.58;
  let h=r*(.39+.42*rand(j)),R=r*(.42+.16*rand(j+20));
  m.rod([x,-22,z],[x-12,h,z-4],R*1.18,R*.94,rock,6);
  for(let l=0;l<3;l++){
   let a=rand(90+j*4+l)*6.28;
   m.ball([x+R*Math.cos(a),h*.36,z+R*Math.sin(a)],[R*.37,h*(.43+rand(50+j+l)*.21),R*.34],l===1?'#647981':rock,5,3)
  }
  m.rod([x-12,h,z-4],[x-8,h+14,z],R*.96,R*.82,'#94a88b',6);
  m.ball([x-7,h+10,z],[R*.93,13,R*.86],moss,7,3);
  if(j%2===0)m.rod([x,h*.51,z+20],[x+21,h+28,z+16],R*.38,R*.23,'#758284',5)
 }
 if(i%6===2){
  for(let s of [-1,1]){
   let x=s*r*.51;
   m.rod([x,35,0],[x,196,0],33,23,'#85928d',6);
   m.rod([x,175,0],[x,182,0],32,35,'#d8ae64',6);
   m.rod([x,188,0],[0,234,0],27,29,'#9aaa9e',6);
   m.crystal([x,210,0],12,30,'#9dfae3')
  }
 }else if(i%5!==1){
  let pink=i%7===3,colors=pink?['#a8386d','#e77897','#ffa9b7']:['#0e5043','#23725a','#44945b'];
  m.rod([0,43,0],[29,189,-15],24,13,'#503e34',7);
  for(let j=0;j<6;j++){
   let a=j*2.4,l=(j?75:8),x=Math.cos(a)*l,z=Math.sin(a)*l,y=202+(j?rand(47+j)*64:92);
   m.rod([17,120,0],[x,y,z],12,6,'#624d37',5);
   let d=55+rand(22+j)*51;
   for(let l=0;l<8;l++){
    let a=rand(j*31+l)*TAU;
    let v=[x+Math.sin(a)*d*.72,y+20+rand(j+l*18)*23,z+Math.cos(a)*d*.68];
    m.ball(v,[d*.38,d*.21,d*.36],colors[l%3],5,3)
   }
   for(let k=0;k<3;k++)m.ball([x-4*k,y+21*k,z],[d*(1-.2*k),37,d*(1-.18*k)],colors[k],7,4)
  }
 }
 return m
}
function monument(team,core=false){
 let m=new G3.Mesh(),gold='#e5b964',marble=team?'#803946':'#a0b9c6',base=team?'#492938':'#42596a',c=team?'#ff4637':'#31caff',gem=team?'#ffb069':'#86fbff',r=core?127:81;
 for(let [y,rad,col] of [[-10,1,base],[9,.94,marble],[18,.91,gold],[23,.84,base],[36,.72,marble],[51,.68,gold]])
  m.rod([0,y,0],[0,y+14,0],rad*r,rad*r*.92,col,12);
 if(!core){
  m.rod([0,58,0],[0,163,0],44,32,base,10);
  m.rod([0,147,0],[0,163,0],41,51,gold,10);
  m.rod([0,163,0],[0,180,0],52,37,marble,10)
 }
 let n=core?8:5;
 for(let i=0;i<n;i++){
  let a=TAU*i/n,at=(d,y)=>[Math.cos(a)*d,y,Math.sin(a)*d];
  if(core){
   m.rod(at(106,18),at(92,94),19,10,marble,6);m.crystal(at(92,99),12,28,gem);
   m.rod(at(111,29),at(119,39),15,11,gold,5);
   m.crystal(at(44,114),21,69,c)
  }else{
   m.rod(at(61,22),at(33,157),17,12,marble,6);
   m.rod(at(67,23),at(42,159),5,4,gold,5);
   m.rod(at(34,150),at(68,194),15,11,gold,5);
   m.rod(at(64,186),at(61,237),13,0,marble,5);
   m.crystal(at(55,150),9,19,c)
  }
 }
 return m
}
function coreGem(team,big){
 let m=new G3.Mesh(),c=team?'#ff392c':'#239cff';
 m.crystal([0,0,0],big?57:33,big?113:62,c,6);
 for(let j=0;j<24;j++){
  let a=j*PI/12,b=a+PI/12,r=big?103:54,at=t=>[Math.cos(t)*r,Math.sin(t)*r*.22,Math.sin(t)*r];
  m.rod(at(a),at(b),3,3,'#ffe782',5);
  if(j%6===0)m.crystal(at(a),6,13,'#fff9bc')
 }
 return m
}
function foliage(k){
 let m=new G3.Mesh();
 if(k>=3){
  let colors=k===4?['#a53b69','#e6668b','#ffb4c5']:['#0c4d41','#26745c','#69a558'];
  m.rod([0,-38,0],[9,136,-21],33,18,'#644238',7);
  for(let j=0;j<10;j++){
   let a=j*2.4,r=j<7?112:53,x=Math.sin(a)*r,z=Math.cos(a)*r,y=152+j*11;
   m.rod([7,82,-12],[x,y,z],18,8,'#855943',6);
   m.ball([x,y,z],[92,52,86],colors[0],7,4);
   m.ball([x-12,y+29,z],[87,37,84],colors[1],7,4);
   for(let n=0;n<4;n++)m.ball([x+42*Math.cos(n*3+j),y+55+9*n,z+38*Math.sin(n*3+j)],[46,22,42],colors[n%2+1],5,3)
  }
 }else if(k===2){
  for(let j=0;j<5;j++){
   let x=22*(j-2),z=19*Math.sin(j*45),r=38-9*Math.abs(2-j);
   m.ball([x,1,z],[r*1.28,r,r],j%2?'#597878':'#7d9283',6,4);
   m.ball([x-4,r*.7,z],[r,8,r*.75],'#6d975b',6,3)
  }
 }else{
  for(let j=0;j<32;j++){
   let a=j*2.4,r=Math.sqrt(j/32)*44,x=r*Math.cos(a),z=r*Math.sin(a);
   let p=[x*.6,-9,z*.6],q=[x+8,13+5*Math.cos(j),z+7],b=[x-6,15,z-6],tip=[x*1.53,24+11*Math.sin(j*315),z*1.6];
   m.tri(p,q,tip,j%2?'#478360':'#4d9459');m.tri(p,tip,b,j%3?'#93b441':'#9ecc71');
   if(j%4===0)m.ball([x,27+7*Math.sin(j*3),z],[6,5,6],k?'#efbcfc':'#ffe487',4,2)
  }
 }
 return m
}
function reeds(b,index){
 const m=new G3.Mesh(),base=elevation(b.x,b.y),r=b.radius;
 let seed=index+83;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const river=b.kindName==='中路河岸'||b.kindName==='河湾';
 // Scatter clumps in a rounded strip, following the bank height on both sides.
 for(let t=-b.len/2-r+8;t<b.len/2+r;t+=18){
  for(let s=-r+8;s<r;s+=17){
   const u=t+rand()*15,v=s+rand()*14;
   const edge=Math.hypot(Math.max(0,Math.abs(u)-b.len/2),v)/r;
   if(edge>1)continue;
   let x=u*b.dx-v*b.dy,z=u*b.dy+v*b.dx,y=elevation(b.x+x,b.y+z)-base-5;
   const h=(52+rand()*40)*(1-.42*edge**3),w=4.7+rand()*5;
   let stem=(river?['#247968','#258867','#308659']:['#337547','#528934','#28834a'])[Math.floor(rand()*3)];
   for(let j of [-1,1]){
    const bend=j*(9+rand()*14)+4,dz=rand()*18-9;
    let a=[x-w,y,z],e=[x+w,y,z+2],c=[x+bend*.54+w*.65,y+h*.62,z+dz*.6],d=[c[0]-w*1.3,c[1],c[2]-2];
    m.quad(a,e,c,d,stem);
    m.tri(d,c,[x+bend,y+h,z+dz],rand()<.13?'#ffe794':river?'#88e4a1':'#bce65c')
   }
  }
 }
 return m
}

;
'use strict';
// Rest-pose meshes for the fifteen heroes. Parts are authored in joint space and
// emitted in bind space. Soft hems, knees and elbows share parent influences.
const costumes=[
 ['#123853','#16202f','#52fff0','twin'],['#31539a','#edf5ff','#80ecff','star'],
 ['#ce8325','#ffe490','#ffdf77','sun'],['#794126','#472929','#ffc162','guard'],
 ['#127948','#74c46b','#afff95','bloom'],['#a52224','#dc4024','#ff833c','blaze'],
 ['#522484','#361943','#e379ff','shade'],['#407acb','#bcfaff','#98faff','frost'],
 ['#55269a','#cbbaff','#cc9aff','storm'],['#285844','#a33c18','#ffb850','hawk'],
 ['#426965','#918e7b','#51ffe3','rock'],['#bc447c','#ffb4d5','#ffdeb0','moon'],
 ['#1b3e85','#112039','#40c6ff','orbit'],['#7f163b','#ededff','#ff3a68','blood'],
 ['#146fb5','#204d9c','#6aefff','wing']
];
function heroMesh(id){
 const m=new G3.Mesh(),[silk,hair,light,key]=costumes[id],gold='#edb85c',ivory='#fff0bf',steel='#aecfe5',black='#10172c',shade='#232d46',skin='#ffcea0';
 const big=[3,10].includes(id),robe=[1,4,7,11,12].includes(id),arch=[2,9,14].includes(id),mask=[0,6,13].includes(id),stone=id===10;
 const trim=([0,6,7,8,13,14].includes(id)?steel:gold),waist=big?31:robe?15:19,shoulder=big?44:robe?25:30;
 const joint=(...p)=>m.bone(...p),rod=(...p)=>m.rod(...p),ball=(...p)=>m.ball(...p),crystal=(...p)=>m.crystal(...p);
 let root=joint('pelvis',-1,0,77,0);
 rod([0,-10,0],[0,7,0],[waist+4,14],[waist,14],black,10);
 rod([0,-3,0],[0,5,0],[waist+4,17],[waist+2,16],trim,10);crystal([0,1,18],6,8,light);
 for(let s of [-1,1]){
  let thigh=joint('thigh'+s,root,s*(big?16:11),-5,0);
  rod([0,2,0],[0,-34,0],big?16:10,big?13:7,stone?hair:shade,8,.23);
  rod([0,-8,0],[s*3,-24,1],big?19:12,big?16:11,silk,7);
  rod([s*2,-21,1],[s*3,-25,1],big?16:11,big?17:12,trim,7);
  let shin=joint('calf'+s,thigh,0,-34,0);
  rod([0,3,0],[0,-33,0],big?14:9,big?11:6,stone?hair:black,8,.4);
  rod([0,2,0],[0,-15,0],big?17:11,big?15:9,stone?silk:trim,7);
  crystal([0,-7,big?15:9],4,7,light);
  joint('foot'+s,shin,0,-30,0);
  ball([0,0,6],[big?15:9,8,big?24:17],stone?hair:silk,7,4);
  rod([0,3,10],[0,0,big?29:23],big?12:8,3,trim,6)
 }
 let chest=joint('chest',root,0,6,0);
 rod([0,-3,0],[0,33,0],[waist,14],[shoulder+1,big?24:17],stone?hair:silk,10,.48);
 rod([0,32,0],[0,46,0],[shoulder+1,big?24:17],[13,11],stone?silk:black,10);
 for(let s of [-1,1]){
  rod([0,11,15],[s*shoulder,34,4],3,5,trim,5);
  rod([s*6,35,13],[s*shoulder,42,2],4,7,ivory,6);
  rod([s*waist,4,0],[s*(waist+10),-23,-3],[6,15],[9,17],silk,6,.4);
  rod([s*(waist+9),-19,-3],[s*(waist+11),-25,-4],[9,17],[10,18],trim,6)
 }
 crystal([0,24,big?24:17],big?11:7,big?17:12,light);
 let neck=joint('head',chest,0,48,1),mass=big?25:23;
 rod([0,-5,0],[0,15,0],9,10,skin);
 ball([0,15,1],[mass,24,21],stone?hair:skin,12,8);
 ball([0,23,-4],[mass+3,22,24],hair,12,7);
 for(let s of [-1,1]){
  ball([s*9,14,20],[4.1,5,2.6],black,7,4);
  ball([s*9,15,22],[2,2.7,1.6],light,6,4);
  rod([s*4,18,21],[s*16,22,17],1.6,2.8,black,4);
  rod([s*15,32,3],[s*24,0,12],10,0,hair,7);
  rod([s*4,27,16],[s*23,35,1],3,4,trim);
  if(!mask)rod([s*14,30,3],[s*(big?43:31),big?54:46,-10],8,0,trim,6)
 }
 if(mask||stone)rod([0,-5,5],[0,10,6],[14,14],[23,20],stone?silk:black,9);
 if(id===3)rod([0,9,14],[0,-22,23],18,1,hair,8);
 if(id===6){
  ball([0,24,-6],[29,29,28],silk);
  rod([-22,18,5],[0,39,24],7,4,trim);rod([22,18,5],[0,39,24],7,4,trim)
 }
 if(id===7||id===11||id===3||id===1){
  for(let j=-2;j<=2;j++)crystal([j*9,36-Math.abs(j)*2,16-Math.abs(j)*3],6,21-Math.abs(j)*4,j%2?trim:light)
 }else if(!stone)for(let j=0;j<6;j++)rod([Math.cos(j)*14,30,Math.sin(j)*12],[Math.cos(j)*27,49+j%3*5,-19+j*3],10,0,hair,6);
 crystal([0,29,20],5,8,light);
 if(robe||mask||id===9||id===3){
  let h=joint('hair',neck,0,30,-18);
  for(let j=-1;j<=1;j++){
   let a=[j*8,3,1],b=[j*17,-22,-31],p=[j*32,-55,-46+Math.abs(j)*6];
   rod(a,b,11,13,hair,7,.26);rod(b,p,14,0,hair,7);
   rod([j*8,2,0],[j*10,-6,-12],12,12,trim,6)
  }
 }
 // The skirt and mantle have separate joints and a weighted transition at the waist.
 let skirt=joint('mantle',chest,0,33,-14);
 for(let j=-2;j<=2;j++){
  let c=j%2===0?silk:(id===14?ivory:shade);
  let a=[j*10-6,1,0],b=[j*10+6,1,0],p=[j*16+11,-40,-16],q=[j*16-11,-40,-16];
  m.quad(a,b,p,q,c,.78,0)
 }
 joint('hem',skirt,0,-40,-16);
 for(let j=-2;j<=2;j++){
  let y=robe?-62:mask?-45:-34;
  let p=[j*21+10,y+Math.abs(j)*6,-28],q=[j*21-10,y-6,-30];
  m.quad([j*16-11,0,0],[j*16+11,0,0],p,q,j%2?silk:(robe?ivory:shade),1,0);
  rod(q,p,1.6,1.6,trim,4)
 }
 if(robe){
  m.b=chest;for(let s of [-1,1]){
   rod([s*12,0,0],[s*25,-59,-11],[8,15],[17,22],silk,7,.42);
   rod([s*25,-59,-11],[s*25,-63,-11],[17,22],[18,23],ivory,7)
  }
 }
 if(id===14||id===11||id===1||id===4)for(let s of [-1,1]){
  joint('wing'+s,chest,13*s,32,-13);
  for(let i=0;i<(id===14?6:3);i++){
   let len=(id===14?86:51)-i*7;
   rod([s*3,-i*3,-4],[s*len,38-i*15,-23], [6,10],0,i%2?light:ivory,5)
  }
 }
 for(let s of [-1,1]){
  let arm=joint('arm'+s,chest,s*shoulder,32,0);
  let wide=big?19:robe?9:11;
  rod([0,1,0],[0,-28,0],wide,wide*.76,stone?hair:robe?ivory:shade,7,.24);
  ball([s*4,-2,-1],[wide+7,wide+3,wide+7],stone?hair:silk,8,4);
  rod([s*3,0,0],[s*6,-6,0],wide+7,wide+7,trim,8);
  rod([s*5,5,0],[s*(big?31:21),big?28:15,-5],wide*.81,0,stone?silk:trim,6);
  let elbow=joint('elbow'+s,arm,0,-27,0);
  rod([0,2,0],[0,-25,0],wide+.5,wide*.74,stone?hair:silk,8,.42);
  rod([0,-15,0],[0,-21,0],wide+2,wide+2,trim,7);crystal([0,-10,wide],4,7,light);
  let hand=joint('hand'+s,elbow,0,-25,0);
  ball([0,0,0],[wide,wide,wide],stone?silk:robe?skin:black,7,4);
  if(stone){
   ball([0,-4,6],[26,23,25],hair,7,4);
   for(let j=-1;j<=1;j++)crystal([j*13,4,24],6,13,light)
  }else if(s===-1&&id===3){
   rod([0,0,3],[0,0,16],45,43,trim,12);rod([0,0,17],[0,0,26],39,27,silk,12);
   for(let j=0;j<8;j++)crystal([30*Math.sin(j*PI/4),30*Math.cos(j*PI/4),24],4,8,ivory);
   crystal([0,0,28],18,26,light)
  }else if(s===-1&&arch){
   let last=[0,-61,0];for(let i=1;i<=8;i++){
    let p=[0,(i-4)*15,Math.sin(i*PI/8)*19];rod(last,p,4,5,i%2?trim:light,6);last=p
   }
   rod([0,-61,0],[0,0,-32],1,1,ivory,4);rod([0,61,0],[0,0,-32],1,1,ivory,4);
   rod([0,0,-34],[0,0,46],2,2,light,5);rod([0,0,39],[0,0,57],6,0,ivory,4)
  }else if(robe&&s===1){
   rod([0,-33,0],[0,74,0],3,3,trim,7);
   for(let i=-1;i<=1;i++)crystal([i*12,74+Math.abs(i)*5,0],9,i===0?24:13,i===0?light:trim);
   if(id===11||id===12)for(let j=0;j<12;j++){
    let a=TAU*j/12,b=TAU*(j+1)/12;rod([24*Math.cos(a),77+24*Math.sin(a),0],[24*Math.cos(b),77+24*Math.sin(b),0],2,2,trim,4)
   }
  }else if(mask||[3,5,8].includes(id)&&s===1){
   let L=mask?56:93;
   rod([0,-12,0],[0,13,0],3,4,trim,6);
   rod([-13,10,0],[13,10,0],3,4,gold,5);
   if(id===8||id===3){
    rod([0,10,0],[0,63,0],5,5,trim);
    m.box([0,62,0],[31,29,55],silk);m.box([0,62,0],[33,31,26],trim);crystal([0,64,30],9,19,light)
   }else{
    rod([0,11,0],[0,L*.73,3],[mask?7:15,4],[mask?6:12,3],trim,5);
    rod([0,L*.71,3],[0,L,12],mask?7:12,0,light,5);
    m.lit=.65;rod([0,12,5],[0,L*.81,7],4,1,light,5);m.lit=0
   }
  }
 }
 m.id=id;m.key=key;
 return m
}


;
'use strict';
const poseCache=new WeakMap();
// The simulation owns range and timing. Only the animated rig moves off the ground.
const clips=[
 ['lunge','spin','flurry'],['cast','gather','beam'],['ready','throw','draw'],
 ['slam','guard','leap'],['bless','ward','rise'],['sweep','lunge','spin'],
 ['hide','lunge','flurry'],['cast','bloom','rise'],['sweep','guard','slam'],
 ['draw','recoil','draw'],['lunge','lift','slam'],['bloom','cast','bless'],
 ['throw','blink','gather'],['lunge','gather','bloom'],['throw','roll','spin']
];
function ease01(x){x=clamp(x,0,1);return x*x*(3-2*x)}
function poseHero(mesh,u,t,dt){
 let st=poseCache.get(u);
 if(!st){
  st={x:u.x,z:u.y,yaw:PI/2-u.face,cycle:0,walk:0,hit:-2,cast:-2,bones:new Float32Array(21*16)};
  poseCache.set(u,st)
 }
 const {pose,mul}=G3;
 let aim=PI/2-u.face,d=dist(u,{x:st.x,y:st.z});
 st.yaw+=Math.atan2(Math.sin(aim-st.yaw),Math.cos(aim-st.yaw))*(1-Math.exp(-dt*19));
 st.x=u.x;st.z=u.y;
 let heavy=[3,10].includes(u.id),ranged=[2,9,14].includes(u.id),caster=[1,4,7,11,12].includes(u.id);
 let run=!!u.moving&&!u.stun&&!u.recall;
 st.walk+=(Number(run)-st.walk)*(1-Math.exp(-dt*13));
 if(d<100&&run)st.cycle+=d*TAU/(heavy?139:161);
 let walk=st.walk,p=st.cycle,breath=Math.sin(t*2.65+u.uid),step=Math.sin(p)*walk;
 if(u.action>0&&u.action>(st.lastA||0)){st.hit=t;st.period=clamp((u.cdAttack||.48)*.92,.26,.46)}
 if(u.castTime>0&&(u.castTime>(st.lastC||0)||st.slot!==u.skillPose)){
  st.cast=t;st.slot=u.skillPose;st.clip=clips[u.id][st.slot]||'ready';
  st.duration=st.clip==='beam'?1.83:st.clip==='roll'?.48:st.slot===2?.73:.56;
  st.until=t+st.duration
 }
 st.lastA=u.action;st.lastC=u.castTime;
 let clip=st.clip,elapsed=t-st.cast,spellPhase=clamp(elapsed/(st.duration||1),0,1);
 if(clip==='beam'&&u.stun)st.until=Math.min(t+.22,st.until);
 let cast=clip==='beam'?ease01(elapsed/.18)*ease01((st.until-t)/.28):Math.sin(PI*spellPhase);
 let attackPhase=clamp((t-st.hit)/(st.period||.46),0,1);
 let swing=ease01((t-st.hit)/.126)*(1-ease01((attackPhase-.35)/.65))*(1-cast);
 let strike=Math.cos(PI*ease01((attackPhase-.04)/.6))*swing;
 let pull=Math.max(cast,swing),power=u.skillPose===2?1.34:1,raise=cast*power;
 let turn=ease01(spellPhase),arc=4*spellPhase*(1-spellPhase);
 let bend=0,twist=0,spread=0,reach=0,duck=0,air=0,spin=0,roll=0;
 switch(clip){
  case 'spin':spin=TAU*turn;spread=1.03*cast;reach=-.67*cast;break;
  case 'flurry':twist=1.11*cast*Math.sin(3*TAU*spellPhase);bend=.27*cast;break;
  case 'roll':roll=TAU*turn;air=27*arc;duck=.84*cast;break;
  case 'leap':air=64*Math.max(0,Math.sin(PI*Math.min(1,elapsed/.36)));bend=-.31*air/64+.42*cast;duck=.4*cast;break;
  case 'recoil':air=32*arc;bend=-.36*cast;duck=.48*cast;break;
  case 'lunge':bend=.46*cast;twist=-.77*cast;duck=.4*cast;break;
  case 'guard':reach=.67*cast;twist=.58*cast;duck=.38*cast;break;
  case 'draw':twist=-.35*cast;bend=.12*cast;duck=.19*cast;break;
  case 'sweep':twist=1.31*cast*Math.cos(PI*turn);spread=.5*cast;break;
  case 'lift':reach=.67*cast;spread=.32*cast;bend=-.27*cast;break;
  case 'slam':bend=-.68*cast*Math.cos(PI*turn);reach=.58*cast*(1-turn);duck=.55*cast*turn;break;
  case 'gather':spread=.7*cast*Math.cos(PI*turn);twist=-.24*cast;break;
  case 'bless':reach=.6*cast;spread=.44*cast;break;
  case 'ward':spread=.86*cast;reach=-.54*cast;break;
  case 'rise':air=22*cast;spread=.74*cast;break;
  case 'bloom':spread=cast;reach=-.65*cast;break;
  case 'cast':twist=.68*cast;reach=-.35*cast;break;
  case 'throw':twist=-.82*cast*Math.cos(PI*turn);bend=.26*cast;break;
  case 'hide':duck=.72*cast;bend=.27*cast;break;
  case 'blink':spin=-TAU*turn;air=18*arc;break;
  case 'beam':bend=.27*cast;reach=-.64*cast;spread=-.35*cast;break;
  case 'ready':spread=.53*cast;bend=-.19*cast;break
 }
 let recall=u.recall?1:0;
 let globals=[];
 for(let [index,b] of mesh.bones.entries()){
  let {x,y,z}=b,rx=0,ry=0,rz=0,s=b.name.endsWith('-1')?-1:1;
  let phase=p+(s<0?PI:0),leg=Math.sin(phase)*walk,lift=Math.max(0,-Math.cos(phase))*walk;
  switch(b.name.replace(/-?1$/,'')){
   case 'pelvis':
    y+=walk*(2.8*Math.sin(2*p)-3)+breath*1.25-swing*4+raise*3+recall*8;
    y+=air-duck*21;ry=-step*.1+spin;rx=.08*walk+roll;rz=u.stun?.21*Math.sin(16*t):-.038*step;break;
   case 'chest':
    rx=.11*walk+.03*breath+.16*swing-.11*raise+recall*.18;
    rx+=bend;ry=twist+step*.26+(ranged?-.73*pull:caster?-.46*raise:1.05*strike+.52*cast);break;
   case 'head':rx=-.34-.12*walk+breath*.025+recall*.32;ry=step*-.15+(ranged?.63*pull:caster?.38*raise:-.68*strike);break;
   case 'thigh':rx=-leg*.65-.17-.48*lift-pull*.13-duck*.78;rz=s*(.13+.15*pull);break;
   case 'calf':rx=.26+lift*1.01+pull*.18+duck*1.56;break;
   case 'foot':rx=leg*.46-.26*lift-.18;ry=s*.15;break;
   case 'arm':
    rx=-.19+leg*.53*(1-pull);rz=s*(heavy?.44:.26);
    if(ranged){
     rx-=pull*(s<0?1.19:.79);rz+=s*pull*.19;ry=s*-.65*pull
    }else if(caster){
     rx-=(s>0?1.11:.61)*swing+(s>0?1.75:.91)*raise;
     rz+=s*(.31+.49*raise);ry=-s*pull*.62
    }else{
     rx-=(s>0?1.38:.77)*swing+raise*(u.skillPose===1?.77:1.45);
     ry=-s*(strike*1.46+.35*cast);rz+=s*(swing*.42+raise*.41)
    }
    rx-=reach;rz+=spread*s;
    if(clip==='throw'&&s>0)rx-=.74*cast*Math.cos(PI*turn);
    if(u.stun)rx=.35;
    if(recall)rz=s*1.15;break;
   case 'elbow':rx=-.57-Math.max(0,-leg)*.48+.32*pull;
    if(ranged&&s>0){rx-=pull*1.14;ry=-pull*.87}
    break;
   case 'hand':rx=1.25+leg*-.38+(caster?.8*raise:ranged?.58*pull:pull*1.63)+.09*breath;
    rz=s*(caster?-.68:ranged?-.26:-.8);ry=-s*strike*.7;break;
   case 'hair':rx=.12+walk*.72+Math.sin(t*4)*.11;ry=.2*step+.35*pull;break;
   case 'mantle':rx=.13+walk*.57+Math.sin(t*4)*.07+.28*raise;ry=step*.15;break;
   case 'hem':rx=.09+Math.sin(t*5.3)*.13+.17*walk;rz=.1*step;break;
   case 'wing':rz=s*(.16*breath+.37*raise);ry=s*(.17+.19*Math.sin(5*t));break
  }
  let local=pose(x,y,z,rx,ry,rz),world=b.parent<0?local:mul(globals[b.parent],local);
  globals.push(world);
  let [a,h,c]=mesh.rest[index];
  st.bones.set(mul(world,pose(-a,-h,-c)),16*index)
 }
 return st
}




;
'use strict';
// Local +Y is up, +Z is forward. All joint anchors and shape coordinates are in parent space.
function creatureKit(m){
 const {add,sub,unit,cross,times}=G3;
 const bone=(...p)=>m.bone(...p),rod=(...p)=>m.rod(...p),gem=(...p)=>m.crystal(...p);
 function oval(p,size,col,n=7,h=4){m.ball(p,size,col,n,h)}
 function spike(p,q,w,col,k=5){rod(p,q,w,0,col,k)}
 function bend(points,widths,col,n=6){
  for(let j=1;j<points.length;j++)rod(points[j-1],points[j],widths[j-1],widths[j],Array.isArray(col)?col[j-1]:col,n)
 }
 // A sharp longitudinal ridge with a darker return face for leaves, feather vanes and plates.
 function fin(p,q,width,col,trim=col,axis=[0,1,0]){
  let d=unit(sub(q,p)),w=unit(cross(d,axis));
  if(Math.hypot(...w)<.2)w=unit(cross(d,[0,0,1]));
  let normal=unit(cross(w,d)),center=add(p,times(sub(q,p),.39)),spine=add(center,times(normal,width*.62));
  let a=add(center,times(w,width)),b=add(center,times(w,-width));
  m.tri(p,a,spine,col);m.tri(a,q,spine,col);m.tri(q,b,spine,trim);m.tri(b,p,spine,trim);m.quad(b,q,a,p,col)
 }
 function ring(p,r,thick,col,plane=0,k=12){
  function at(a){
   let c=r*Math.cos(a),s=r*Math.sin(a);
   return add(p,plane===1?[c,0,s]:plane===2?[0,s,c]:[c,s,0])
  }
  for(let j=0;j<k;j++)rod(at(TAU*j/k),at(TAU*(j+1)/k),thick,thick,col,4)
 }
 function gaze(w,y,z,c,scale=1){
  for(let s of [-1,1]){
   let a=[s*w,y,z],b=[s*(w+7*scale),y+3*scale,z-scale];
   rod(a,b,4.4*scale,2*scale,'#101830',5);
   m.lit=.96;rod(add(a,[0,0,3.5*scale]),add(b,[0,0,3*scale]),2.35*scale,.8*scale,c,5);m.lit=0
  }
 }
 return {bone,rod,gem,oval,spike,fin,ring,gaze,bend}
}
const creatureMotion=new WeakMap();
function poseCreature(m,u,t,dt){
 const {pose,mul}=G3;
 let st=creatureMotion.get(u),angle=PI/2-u.face;
 if(!st||st.mesh!==m){
  st={mesh:m,x:u.x,z:u.y,yaw:angle,last:0,start:-5,phase:(u.uid||0)*.713,walk:0,bones:new Float32Array(16*m.bones.length),world:[]};creatureMotion.set(u,st)
 }
 let d=Math.hypot(u.x-st.x,u.y-st.z),walking=u.moving&&!u.stun;
 if(d<80&&walking)st.phase+=d*TAU/m.stride;
 st.x=u.x;st.z=u.y;
 st.walk+=(+!!walking-st.walk)*(1-Math.exp(-dt*17));
 st.yaw+=Math.atan2(Math.sin(angle-st.yaw),Math.cos(angle-st.yaw))*(1-Math.exp(-dt*17));
 if(u.action>st.last)st.start=t;
 st.last=u.action;
 let a=clamp((t-st.start)/(m.giant?.56:.39),0,1),strike=ease01(a/.34)*(1-ease01((a-.34)/.66));
 let lift=Math.sin(a*TAU)*Math.sin(PI*a),clock=t+(u.uid||0)*.31,breath=Math.sin(clock*3.15);
 let fly=m.fly,swim=m.float,phase=st.phase,walk=st.walk,step=Math.sin(phase)*walk,heavy=m.giant;
 for(let j=0;j<m.bones.length;j++){
  let b=m.bones[j],{x,y,z}=b,s=b.name.endsWith('-1')?-1:1;
  let p=phase+(s<0?PI:0),swing=Math.sin(p)*walk,high=Math.max(0,Math.cos(p))*walk;
  let rx=0,ry=0,rz=0;
  switch(b.name.replace(/-?1$/,'')){
   case 'body':
    y+=Math.sin(2*phase)*walk*(heavy?3:1.6)+breath*(fly?6:swim?7:1.08)-strike*(fly?10:3);
    if(m.cart){y-=breath*1.08;rx=-strike*.1;break}
    z+=strike*(heavy?16:6);rx=.09*walk+strike*(m.fourLegged?.24:.13);ry=.092*step+lift*(m.fourLegged?.19:.5);
    rz=swim?.065*breath:.04*step;break;
   case 'head':rx=-.1+strike*.22+breath*.042;ry=.12*Math.sin(clock*1.7)-step*.08;z+=strike*4;break;
   case 'jaw':rx=.09+.08*breath+.46*strike;break;
   case 'leg':case 'hind':rx=-swing*.52-.22*high;y+=high*5;break;
   case 'front':rx=swing*.59-strike*.72;y+=5*Math.max(0,-Math.cos(p))*walk;break;
   case 'ankle':rx=.55*high+.07*walk;break;
   case 'arm':rx=swing*.48-(s>0?1.42:.48)*strike;ry=-s*.45*lift;rz=s*(.04*breath+strike*.18);break;
   case 'draw':rx=-.08+strike*.17;ry=s*.9*strike;z-=s>0?10*strike:0;break;
   case 'wing':rz=s*(.18+.57*Math.sin(clock*(heavy?3.45:6.1))+.23*strike);ry=s*strike*.49;break;
   case 'tip':rz=s*(.4*Math.sin(clock*(heavy?3.45:6.1)-1.23)-.24);break;
   case 'tail':ry=.31*Math.sin(clock*3.6)+step*.32;rx=.14*breath;break;
   case 'tassel':ry=.41*Math.sin(clock*3.6-1);rx=.16*Math.cos(clock*4);break;
   case 'crest':rx=.17*breath+.34*walk;ry=.15*step;break;
   case 'halo':ry=clock*.86;break;
   case 'wheel':rx=st.phase;break;
   case 'launcher':z-=strike*14;rx=-.12*strike;break;
   case 'orb':y+=Math.sin(clock*3+s)*4;ry=clock*1.7;break
  }
  let mat=pose(x,y,z,rx,ry,rz);
  st.world[j]=b.parent<0?mat:mul(st.world[b.parent],mat);
  let base=m.rest[j];st.bones.set(mul(st.world[j],pose(-base[0],-base[1],-base[2])),16*j)
 }
 return st
}

;
'use strict';
const troopNames=['近卫','弓手','炮车','超级兵','星兽'];
function soldier(team,type){
 const m=new G3.Mesh(),{bone,rod,gem,oval,spike,fin,ring,bend,gaze}=creatureKit(m);
 const trim='#f5bf65',shine='#fff1bd',steel='#95b4d6',ink='#141b31',rim='#344562';
 const cloth=team?'#b6374b':'#245fc5',shadow=team?'#61223d':'#182e74',cap=team?'#ff6240':'#41bdff',fire=team?'#ffae5b':'#82ffff';
 m.stride=78;m.kind=type;
 if(type===2){
  // Two linked axle pairs and a floating power cell in a gold cradle.
  m.cart=true;m.stride=TAU*18;
  let root=bone('body',-1,0,26,0);
  m.box([0,0,0],[55,19,75],rim);
  m.box([0,9,0],[52,7,78],trim);m.box([0,13,0],[46,9,72],cloth);
  for(let s of [-1,1]){
   m.b=root;
   bend([[s*16,12,-26],[s*28,33,-16],[s*25,26,29]],[7,8,4],[cloth,trim]);
   fin([s*20,15,-10],[s*32,47,-43],10,cap,cloth);
   for(let j of [-1,1]){
    bone('wheel'+s,root,s*28,-7,24*j);
    rod([-7,0,0],[7,0,0],19,19,ink,10);
    rod([s*6,0,0],[s*9,0,0],17,15,trim,10);
    rod([s*9,0,0],[s*11,0,0],12,12,cloth,8);
    for(let k=0;k<5;k++){
     let a=k*TAU/5;
     rod([s*12,0,0],[s*12,Math.cos(a)*13,Math.sin(a)*13],2.4,1.4,shine,4)
    }
    oval([s*13,0,0],[4,6,6],cap,5,3)
   }
  }
  bone('launcher',root,0,29,0);
  rod([0,-6,-26],[0,6,39],19,13,shadow,9);
  for(let z of [-24,14,33])rod([0,z*.18,z],[0,z*.18+1,z+5],18,18,trim,9);
  rod([0,6,38],[0,6,42],13,13,ink,10);
  m.lit=.86;rod([0,6,42],[0,6,43],8,7,fire);m.lit=0;
  gem([0,19,-13],13,22,fire);
  return m
 }
 if(type===4){
  // A four-legged astral guardian with a banner saddle.
  m.fourLegged=true;m.giant=true;m.stride=135;
  let root=bone('body',-1,0,55,0);
  oval([0,3,0],[39,31,55],shadow,10,6);
  for(let j=-2;j<=2;j++){
   let z=j*16;
   rod([0,6,z-12],[0,6,z+5],39,32,j%2?cloth:rim,8);
   rod([0,6,z-12],[0,6,z-9],40,40,trim,8)
  }
  gem([0,46,0],17,36,fire);
  for(let s of [-1,1]){
   m.b=root;
   for(let j=0;j<3;j++)fin([s*20,22,-j*10],[s*(75-j*8),64-j*8,-59-j*10],13,cap,trim);
   for(let f of [-1,1]){
    bone((f>0?'front':'hind')+s,root,s*25,3,f*31);
    rod([0,1,0],[s*5,-38,0],17,11,cloth);rod([s*5,-31,0],[s*5,-40,0],13,14,trim);
    oval([s*6,-45,5],[15,13,22],rim)
   }
  }
  let head=bone('head',root,0,21,47);
  oval([0,1,0],[35,32,27],ink);
  for(let s of [-1,1]){
   for(let k=0;k<5;k++)fin([s*14,15-k*8,12],[s*(42+6*Math.sin(k)),50-k*20,-15],12,trim,cloth,[0,0,1]);
   spike([s*18,20,0],[s*33,57,-13],12,shine)
  }
  oval([0,-10,20],[21,11,15],trim);
  gem([0,21,21],9,19,cap);gaze(9,5,24,fire,1.36);
  bone('tail',root,0,4,-42);bend([[0,0,0],[0,20,-28],[0,48,-40]],[10,7,4],[trim,cloth]);gem([0,50,-42],10,18,fire);
  return m
 }
 const archer=type===1,elite=type===3;
 m.stride=elite?105:77;
 const root=bone('body',-1,0,30,0);
 rod([0,-6,0],[0,23,0],17,elite?27:20,cloth,8);
 rod([0,8,0],[0,13,0],19,19,trim,9);rod([0,11,0],[0,27,0],16,23,rim,8);
 for(let s of [-1,1]){
  m.b=root;
  rod([0,10,15],[s*20,24,7],2,4,trim,4);
  fin([s*9,16,-13],[s*20,-16,-25],12,cap,cloth,[0,0,-1]);
  let k=bone('leg'+s,root,s*9,0,0);
  rod([0,2,0],[0,-11,0],8,7,shadow);
  bone('ankle'+s,k,0,-12,0);
  rod([0,4,0],[0,-10,0],8,8,rim);rod([0,2,0],[0,5,0],9,9,trim);
  oval([0,-11,4],[9,7,13],ink,6,3);
  let arm=bone((archer?'draw':'arm')+s,root,s*(elite?26:19),21,0);
  oval([s*3,0,0],elite?[16,14,18]:[11,10,11],cloth,7,4);
  rod([s*4,-4,0],[s*4,-8,0],elite?17:12,elite?16:11,trim,7);
  if(elite)spike([s*4,8,0],[s*15,32,-6],8,trim);
  rod([s*4,-4,0],[s*6,-17,12],8,7,rim);
  oval([s*6,-16,14],[8,8,9],ink,6,4);
  if(archer){
   if(s<0){
    bend([[5,17,17],[0,6,28],[-4,-13,35],[0,-31,30],[6,-44,19]],[2,4,3,4,1],[trim,cloth,cloth,trim],5);
    rod([5,17,17],[6,-44,19],.8,.8,shine,4);
    rod([-4,-14,15],[-4,-14,47],1.6,1.6,cap,4);spike([-4,-14,44],[-4,-14,57],5,fire)
   }
  }else if(s<0){
   let r=elite?28:21;
   rod([-3,-14,14],[-3,-14,24],r,r,trim,6);
   rod([-3,-14,24],[-3,-14,29],r-3,r-5,cloth,6);
   gem([-3,-14,30],8,15,fire)
  }else if(elite){
   rod([6,-26,12],[6,22,17],3,4,trim);
   m.box([6,19,18],[26,22,37],rim);m.box([6,19,18],[27,23,18],trim);
   gem([6,19,37],9,13,fire)
  }else{
   rod([-3,-9,13],[15,-9,13],3,3,trim);
   bend([[6,-10,13],[10,19,14],[10,35,16]],[[6,3],[6,3],0],[steel,shine],5);
   spike([7,-7,16],[11,29,17],2,cap)
  }
 }
 m.b=root;gem([0,17,21],5,8,fire);
 if(archer){
  rod([9,2,-17],[21,31,-19],9,11,shadow,7);
  for(let j=0;j<3;j++)fin([14+j*6,25,-17],[19+j*6,50+j*3,-24],5,trim,shine,[0,0,1])
 }
 let head=bone('head',root,0,41,1),size=elite?24:21;
 oval([0,1,-1],[size,size,21],archer?cloth:shadow,9,5);
 oval([0,0,11],[16,14,12],ink,8,4);
 if(archer){
  spike([0,9,-5],[0,25,-31],18,cloth,7);
  for(let s of [-1,1])rod([0,16,15],[s*17,-3,15],3,4,cap,5);
  rod([0,-12,1],[0,-7,3],21,21,cloth,9)
 }else{
  rod([0,7,0],[0,16,0],size+2,size-3,cloth,10);
  rod([0,5,0],[0,9,0],size+2,size+3,trim,10);
  for(let s of [-1,1]){
   rod([s*16,5,12],[s*14,-12,15],5,4,trim,5);
   if(elite)spike([s*15,9,0],[s*37,33,-14],9,shine)
  }
  rod([0,6,22],[0,-11,21],3,1,trim,4)
 }
 gaze(5,0,22,fire,.77);gem([0,10,21],4,7,fire);
 if(!archer){
  bone('crest',head,0,18,0);
  bend([[0,0,0],[0,12,-9],[0,14,-23],[0,3,-38]],[6,9,7,0],[trim,cap,cloth],6)
 }
 return m
}

;
'use strict';
function beastMesh(id){
 const m=new G3.Mesh(),{bone,rod,gem,oval,spike,fin,ring,bend,gaze}=creatureKit(m);
 const stone='#433c52',ivory='#ffefbf',gold='#f2b854',night='#161b35',pale='#b2d5eb';
 const iron=['#472533','#153e83','#3d564f','#293653','#9b3533','#512e22','#145985','#2f2054'][id];
 const mid=['#a33d26','#2986b9','#6c8967','#5a7398','#e96422','#805334','#00a0b2','#6b3ba0'][id];
 const light=['#ff781c','#38ffff','#96dd68','#90d7ff','#ffba37','#a5f45e','#73ffed','#df92ff'][id];
 const accent=['#ffe37c','#9fd7ff','#cec789','#cbdfff','#fff690','#729d39','#f9d47b','#a762f6'][id];
 m.giant=id>=6;m.fourLegged=[2,3,7].includes(id);m.fly=id===4||id===6;m.float=id===1;
 let h=[63,88,36,49,82,58,105,70][id],root=bone('body',-1,0,h,0);
 m.stride=[113,105,89,120,143,164,182,179][id];
 function horn(s,p,length=1){
  let px=p[0],py=p[1],pz=p[2],at=(x,y,z)=>[px+x*s*length,py+y*length,pz+z*length];
  bend([p,at(14,10,-7),at(21,25,-17),at(18,47,-16)],[10*length,9*length,5*length,0],[gold,mid,accent],7)
 }
 function claw(p,s){
  for(let i=-1;i<=1;i++){
   let v=[p[0]+i*7*s,p[1],p[2]];spike(v,[v[0]+i*3*s,p[1]-3*s,p[2]+15*s],4.6*s,ivory)
  }
 }
 function leafRing(p,w,col1,col2){
  for(let j=0;j<7;j++){
   let a=TAU*j/7;
   fin(p,[p[0]+Math.sin(a)*w,p[1]+w*(.42+.28*Math.sin(5*j)),p[2]+Math.cos(a)*w],w*.27,col1,col2)
  }
 }
 function birdWing(s,dragon){
  let shoulder=bone('wing'+s,root,29*s,18,0);
  bend([[0,0,0],[28*s,18,4],[54*s,10,0]],[13,11,7],[iron,mid]);
  let edge=dragon?accent:ivory;
  for(let j=0;j<4;j++)fin([s*j*11,6,2],[s*(28+j*13),14-j*4,-54+j*6],15,mid,light);
  bone('tip'+s,shoulder,50*s,12,0);
  if(dragon){
   let last=[0,0,-49];
   for(let j=0;j<5;j++){
    let cur=[s*(22+j*18),23+j*6,-96+j*21];
    let c=[(cur[0]+last[0])*.48,(cur[1]+last[1])*.46-4,(cur[2]+last[2])*.46+4];
    m.tri([0,0,0],last,c,iron);m.tri([0,0,0],c,cur,mid);
    spike([0,0,0],cur,6,j===4?edge:light);
    rod(cur,c,1.2,1.6,accent,4);rod(c,last,1.6,1.2,accent,4);
    last=cur
   }
   spike([0,0,0],[s*18,32,12],8,edge)
  }else{
   for(let j=0;j<8;j++){
    let p=[s*(85-j*8),28-j*4,-j*11];
    fin([s*(20-j*3),1,2],p,11,j%2?accent:light,mid);
    fin([0,6,0],[p[0]*.72,p[1]+4,p[2]*.67],10,j%2?mid:iron,light)
   }
  }
 }
 if(id===0||id===1||id===5){
  const bark=id===5,ice=id===1;
  let torso=ice?32:39;
  rod([0,-34,0],[0,22,0],22,torso,iron,8);
  for(let i=0;i<8;i++){
   let a=i*TAU/8,x=Math.sin(a),z=Math.cos(a);
   rod([x*17,-29,z*17],[x*31,24,z*29],8,13,bark?'#966548':mid,5);
   if(!bark)spike([x*24,19,z*23],[x*35,45+(i%3)*9,z*36],11,i%2?iron:mid)
  }
  rod([0,-18,32],[0,6,33],16,20,ice?gold:iron,6);
  gem([0,1,41],14,23,light);
  if(ice){
   gem([0,-34,0],17,34,light);
   for(let s of [-1,1])fin([s*13,-3,-22],[s*18,-71,-38],16,mid,accent,[0,0,-1]);
   bone('halo',root,0,37,0);
   ring([0,0,0],59,1.8,gold,1,18);
   for(let k=0;k<5;k++)gem([59*Math.sin(k*TAU/5),0,59*Math.cos(k*TAU/5)],7,15,light)
  }else{
   for(let s of [-1,1]){
    bone('leg'+s,root,s*18,-19,0);
    rod([0,5,0],[s*7,-h+29,0],16,14,mid,7);
    oval([s*6,-h+31,6],[20,13,25],iron);
    if(bark)claw([s*6,-h+26,20],.95)
   }
  }
  for(let s of [-1,1]){
   let arm=bone('arm'+s,root,s*37,18,0);
   oval([s*8,0,0],[25,24,27],iron,7,4);
   if(bark){
    for(let j=0;j<3;j++){
     let p=[s*14,14,13-j*15];oval(p,[22,16,18],j%2?'#3e873e':'#639b34');leafRing(p,27,accent,light)
    }
   }else{
    for(let k=-1;k<2;k++){
     let p=[s*12,10,k*15];spike(p,[s*(32-Math.abs(k)*6),48-10*Math.abs(k),k*18],14,k===0?light:mid)
    }
   }
   bend([[s*4,-3,0],[s*19,-25,0],[s*24,-49,14]],[14,11,20],[mid,iron]);
   rod([s*19,-22,0],[s*20,-27,3],19,20,ice?gold:accent,8);
   oval([s*25,-54,21],[26,24,26],mid);
   for(let j=-1;j<2;j++){
    let x=s*26+j*13;
    bend([[x,-45,27],[x,-56,45],[x,-68,43]],[8,9,4],[iron,bark?mid:stone],5)
   }
   if(!bark)gem([s*39,-41,24],9,17,light)
  }
  let head=bone('head',root,0,34,21);
  oval([0,0,0],[25,26,22],iron,8,5);
  rod([0,-16,13],[0,-5,16],14,19,bark?mid:stone,7);
  for(let s of [-1,1]){
   rod([s*2,9,21],[s*20,15,8],4,8,ice?gold:mid,5);
   if(bark){
    bend([[s*14,13,-2],[s*30,36,-8],[s*48,43,-10],[s*57,66,-16]],[9,7,5,0],[iron,mid,mid]);
    spike([s*31,36,-8],[s*23,60,-2],5,mid);leafRing([s*47,44,-8],19,light,accent);
    for(let j=0;j<3;j++)fin([s*(6+j*4),-7,16],[s*(3+j*8),-32+j*5,21],7,'#457830',accent,[0,0,1])
   }else horn(s,[s*14,13,-3],ice?.68:.88)
  }
  gaze(6,2,21,light,1.34);
  if(bark){
   for(let j=0;j<6;j++){
    let a=TAU*j/6;oval([Math.cos(a)*12,28,Math.sin(a)*12],[9,10,10],'#ff8ca4',6,3)
   }
   gem([0,37,0],8,13,'#fff289')
  }else{
   gem([0,15,21],7,15,light);
   if(!ice){
    bone('crest',head,0,17,-6);
    for(let j=-2;j<=2;j++){
     let x=j*8;fin([x,0,0],[x*1.4,43-Math.abs(j)*10,-27+j*3],10,light,accent,[0,0,1])
    }
   }
  }
  return m
 }
 if(id===4||id===6){
  const drake=id===6;
  oval([0,0,0],drake?[39,42,67]:[31,33,41],iron,10,6);
  for(let i=0;i<5;i++){
   let y=18-i*9,z=drake?49:29;
   rod([0,y,z],[0,y-12,z-6],26-i*2,18-i*2,i%2?gold:accent,7)
  }
  for(let s of [-1,1]){
   birdWing(s,drake);
   bone('leg'+s,root,19*s,-18,-8);
   bend([[0,0,0],[s*7,-19,-8],[s*7,-32,6]],[11,7,5],[mid,gold]);
   claw([s*7,-33,6],drake?1.26:.85)
  }
  let tail=bone('tail',root,0,0,drake?-48:-29);
  if(drake){
   bend([[0,0,0],[0,5,-44],[0,18,-79]],[24,18,13],[mid,iron]);
   for(let j=0;j<4;j++)fin([0,12+j*4,-18*j],[0,45+j*3,-19*j-16],9,light,mid,[1,0,0]);
   bone('tassel',tail,0,18,-79);
   rod([0,0,0],[0,18,-68],14,2,mid,8);
   for(let j=-1;j<2;j++)fin([0,14,-41],[j*24,29,-89+Math.abs(j)*14],13,light,accent)
  }else for(let j=-2;j<=2;j++){
   let x=j*24,z=-120+Math.abs(j)*24;
   fin([0,0,-8],[x,14,z],14,mid,light);gem([x*.77,14,z*.78],7,9,accent)
  }
  m.b=root;
  if(drake){
   bend([[0,4,18],[0,22,46],[0,43,61]],[35,29,21],[mid,iron]);
   for(let j=0;j<5;j++)spike([0,24,j*20-52],[0,58+j*3,j*19-66],10,light)
  }
  let head=bone('head',root,0,drake?50:35,drake?65:24);
  oval([0,0,0],drake?[32,29,31]:[23,22,25],mid,9,5);
  for(let s of [-1,1]){
   if(drake){
    horn(s,[s*16,15,-5],1.14);
    for(let j=0;j<3;j++)fin([s*19,14-j*9,6],[s*(56-j*5),21-j*18,-29],12,j===0?gold:light,mid,[0,0,1]);
    bend([[s*12,-6,46],[s*39,-12,58],[s*61,-1,48],[s*84,4,17]],[3,2,2,0],[gold,accent,ivory],5)
   }else{
    fin([s*7,14,-7],[s*31,45,-30],11,light,accent,[0,0,1]);
    fin([s*8,10,14],[s*31,8,-19],8,ivory,light)
   }
  }
  gem([0,21,15],7,13,light);
  if(drake){
   rod([0,-4,17],[0,-7,55],20,15,iron,7);
   for(let s of [-1,1])spike([s*12,-11,41],[s*14,-31,37],5,ivory);
   gaze(11,6,26,light,1.53);
   bone('jaw',head,0,-14,11);rod([0,0,0],[0,-5,40],12,11,gold,7)
  }else{
   rod([0,-4,16],[0,-7,42],13,4,gold,6);spike([0,-7,40],[0,-18,40],5,accent);
   gaze(7,2,22,'#fff7a1',1.05);
   bone('crest',head,0,17,-4);fin([0,0,0],[0,34,-44],13,iron,light,[0,0,1])
  }
  return m
 }
 // The stone turtle has a low gait. The wolf and astral predator have
 // digitigrade hind legs, separate shoulders, tails and snapping lower jaws.
 const turtle=id===2,cat=id===7;
 oval([0,0,0],turtle?[47,28,57]:cat?[46,42,79]:[26,24,55],iron,10,6);
 if(turtle){
  oval([0,11,0],[54,30,64],mid,10,5);
  for(let j=0;j<9;j++){
   let a=j*TAU/9,x=Math.sin(a)*38,z=Math.cos(a)*45;
   rod([x,8,z],[x,25,z],24,21,iron,6);
   rod([x,23,z],[x,29+(j%3)*3,z],21,16,mid,6);
   if(j%2)leafRing([x,31,z],15,light,'#60833a')
  }
  rod([0,17,0],[0,43,0],34,25,accent,7);
  rod([0,43,0],[0,49,0],25,19,mid,7);gem([0,51,0],14,19,light)
 }else{
  oval([0,6,cat?42:29],cat?[52,48,41]:[34,36,31],mid,8,5);
  for(let s of [-1,1]){
   for(let j=0;j<6;j++){
    let p=[s*(cat?27:17),27-j*7,cat?45:29];
    fin(p,[s*((cat?75:44)-j*2),55-j*16,-14-j*3],cat?20:13,j%2?mid:iron,accent,[0,0,1])
   }
   if(cat){
    for(let j=0;j<4;j++)spike([s*26,26,28-j*24],[s*(48-j*5),65-j*7,-31-j*21],15,j%2?light:accent);
    fin([s*32,4,-23],[s*72,17,-93],16,mid,gold)
   }
  }
 }
 for(let s of [-1,1])for(let f of [-1,1]){
  let x=turtle?38:cat?31:17,z=turtle?34:cat?47:31;
  let leg=bone((f>0?'front':'hind')+s,root,x*s,0,z*f);
  let radius=turtle?15:cat?18:11,k=f>0?5:-10;
  bend([[0,0,0],[s*5,-h*.42,k],[s*6,-h+14,k]],[radius*1.28,radius*.9,radius*.66],[mid,iron]);
  if(cat)rod([s*6,-h+26,k],[s*6,-h+13,k],18,17,gold,7);
  oval([s*6,-h+10,k+7],[radius,11,radius*1.34],turtle?mid:cat?iron:accent,7,4);
  claw([s*6,-h+7,k+radius+2],cat?1.33:.82)
 }
 let tail=bone('tail',root,0,4,cat?-63:-43);
 if(turtle)spike([0,0,0],[0,-11,-44],14,mid);
 else{
  bend([[0,0,0],[0,11,-35],[0,31,-59]],[11,cat?13:19,13],[iron,mid]);
  bone('tassel',tail,0,31,-59);
  if(cat){
   for(let s of [-1,1]){
    bend([[0,0,0],[s*26,19,-26],[s*42,50,-35]],[10,7,3],[mid,gold]);
    gem([s*42,48,-36],12,24,light)
   }
  }else spike([0,0,0],[0,15,-39],16,accent)
 }
 let head=bone('head',root,0,turtle?4:cat?25:17,cat?74:52);
 oval([0,0,0],cat?[37,35,33]:[24,22,24],turtle?mid:iron,9,5);
 if(turtle){
  rod([0,7,8],[0,11,10],25,22,iron,7);
  gem([0,14,15],6,9,accent);
  gaze(8,3,21,light,1.3)
 }else{
  for(let s of [-1,1]){
   let x=cat?22:15;
   spike([s*x,10,1],[s*(x+10),cat?48:40,-9],12,mid,5);
   fin([s*x,14,12],[s*(x+10),cat?43:35,-4],6,light,accent,[0,0,1]);
   if(cat)horn(s,[s*22,24,-3],1);
   for(let j=0;j<3;j++)fin([s*x,7-j*6,10],[s*(x+18),9-j*13,1],8,accent,mid,[0,0,1])
  }
  gaze(cat?12:7,4,cat?29:21,cat?'#fff09d':light,cat?1.63:1.08);
  if(cat){
   gem([0,25,25],12,22,light);
   for(let s of [-1,1])spike([s*16,-12,34],[s*14,-43,41],6,ivory)
  }
 }
 let length=turtle?26:cat?42:39;
 rod([0,-5,9],[0,-7,length],cat?22:14,cat?17:10,turtle?accent:cat?mid:accent,8);
 if(!turtle)oval([0,-4,length],[9,6,5],night,6,3);
 bone('jaw',head,0,-13,7);rod([0,0,0],[0,-3,length-8],11,8,turtle?mid:iron,6);
 return m
}

;
'use strict';
const WorldGPU=(()=>{
 const vertex=`
 precision highp float;
 attribute vec3 pos, norm, pigment, joint;
 attribute float glow;
 uniform mat4 model, bones[21];
 uniform vec4 camera;
 uniform vec2 pitch;
 uniform float mode,skin,wind,time,flash;
 varying vec3 color,world;
 varying vec2 uv;
 void main(){
   mat4 transform=model;
   if(skin>0.5){
    mat4 a=bones[int(joint.x)], b=bones[int(joint.y)];
    transform=model*(a*(1.-joint.z)+b*joint.z);
   }
   vec3 v=(transform*vec4(pos,1.)).xyz;
   v.x+=wind*max(pos.y,0.)*sin(time*2.1+v.z*.036+v.x*.012)*.083;
   vec3 n=normalize(mat3(transform)*norm);
   vec3 sun=normalize(vec3(-.52,.83,.41));
   vec3 eye=normalize(vec3(.0,.82,.75));
   float light=max(dot(n,sun),0.);
   float edge=pow(1.-abs(dot(n,eye)),3.);
   float spec=pow(max(0.,dot(n,normalize(sun+eye))),22.);
   float ao=mix(.73,1.,smoothstep(0.,52.,v.y));
   color=(pigment*(vec3(.47,.51,.59)+light*vec3(.60,.55,.44)+glow*.54+flash)*ao
     +vec3(.09,.155,.21)*edge+vec3(.175,.153,.11)*spec);
   if(mode==1.){color=vec3(.83+light*.29);uv=v.xz/6000.;}
   else uv=pos.xz;
   world=v;
   vec2 q=v.xz-camera.xy;
   gl_Position=vec4(q.x*camera.z,(-q.y*pitch.x+v.y*pitch.y)*camera.w,-(q.y*pitch.y+v.y*pitch.x)/3200.,1.);
 }`;
 const fragment=`
 precision highp float;
 varying vec3 color,world;
 varying vec2 uv;
 uniform sampler2D groundTex;
 uniform vec4 aimRing;
 uniform float mode,time;
 void main(){
  if(mode==1.){
   vec2 p=uv;
   float f=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
   if(world.y< -11.9){
    p+=.00067*vec2(sin(uv.y*808.+time*1.85),cos(uv.x*708.+time));
   }
   vec3 tex=texture2D(groundTex,abs(1.-abs(1.-abs(p)))).rgb;
   vec3 land=tex*color*mix(.36,1.,smoothstep(-.03,.012,f));
   if(aimRing.w>0.){
    float d=length(world.xz-aimRing.xy)-aimRing.z;
    float rim=1.-smoothstep(.75,2.55,abs(d));
    float inset=1.-smoothstep(.4,1.65,abs(d+8.));
    float tint=smoothstep(-58.,0.,d)*(1.-smoothstep(-1.,1.,d));
    land=mix(land,vec3(.19,.84,1.),aimRing.w*tint*.31);
    land=mix(land,vec3(.62,1.,1.),aimRing.w*(rim+.36*inset));
   }
   gl_FragColor=vec4(land,1.);
   }else if(mode==4.){
   vec2 p=vec2(world.x+.37*world.z,world.z-.9*world.y);
   vec2 loc=.21+sin(p*.009)*.018;
   vec3 veins=texture2D(groundTex,loc).rgb;
   float value=dot(veins,vec3(.33,.55,.12));
   float sparkle=sin(p.x*.114+sin(p.y*.224))*sin(p.y*.182);
   float mult=.76+value*.77+.033*sparkle+.035*sin(world.y*.093);
   gl_FragColor=vec4(color*mult*(.77+.32*smoothstep(0.,210.,world.y)),1.);
  }else if(mode==2.){
   gl_FragColor=vec4(.015,.046,.1,(1.-smoothstep(.14,1.,length(uv)))*.55);
  }else gl_FragColor=vec4(color,1.);
 }`;
 let gl,canvas,prog,un={},assets,failed=false;
 const {pose,Mesh}=G3;
 function compile(type,source){
  let sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh
 }
 function pack(mesh){
  let buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.v),gl.STATIC_DRAW);
  mesh.count=mesh.v.length/13;mesh.buffer=buf;mesh.v=null;return mesh
 }
 function start(){
  canvas=el('world3');
  gl=canvas.getContext('webgl',{antialias:true,preserveDrawingBuffer:false,alpha:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL unavailable');
  prog=gl.createProgram();
  gl.attachShader(prog,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fragment));
  ['pos','norm','pigment','joint','glow'].forEach((k,i)=>gl.bindAttribLocation(prog,i,k));
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  for(let k of ['model','bones[0]','camera','pitch','mode','skin','wind','time','flash','groundTex','aimRing'])un[k]=gl.getUniformLocation(prog,k);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
  for(let i=0;i<5;i++)gl.enableVertexAttribArray(i);
  let tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  let limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let src=ground;
  if(src.width>limit){src=buffer(limit,limit);src.getContext('2d').drawImage(ground,0,0,limit,limit)}
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
  for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  let flat=new Mesh();flat.quad([-1,0,-1],[-1,0,1],[1,0,1],[1,0,-1],'#ffffff');
  assets={beasts:Array.from({length:8},(_,id)=>pack(beastMesh(id))),land:pack(valleyFloor()),sh:pack(flat),grass:bushes.map((p,i)=>pack(reeds(p,i))),rocks:terrain.map((p,i)=>pack(terrainGroup(p,i))),
    buildings:[0,1,2,3].map(i=>pack(monument(i%2,i>1))),gems:[0,1,2,3].map(i=>pack(coreGem(i%2,i>1))),
    minions:Array.from({length:10},(_,i)=>pack(soldier(i%2,i>>1))),heroes:[]};
  assets.foliage=Array.from({length:5},(_,i)=>pack(foliage(i)));
  canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();failed=true;gpu=false;tilt=1;canvas.hidden=true;ground=null;makeLand();
   if(['showcase','fieldbook','creature'].includes(panel))closePanel();
   suspend();toast('3D 渲染中断，已切换兼容画面')
  },{once:true})
 }
 function getHero(id){return assets.heroes[id]||(assets.heroes[id]=pack(heroMesh(id)))}
 function draw(mesh,matrix,bones=null,mode=0,wind=0,flash=0){
  gl.uniform1f(un.mode,mode);gl.uniform1f(un.wind,wind);
  gl.uniform1f(un.flash,flash);gl.uniform1f(un.skin,bones?1:0);gl.uniformMatrix4fv(un.model,false,matrix);
  if(bones)gl.uniformMatrix4fv(un['bones[0]'],false,bones);
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
  for(let i=0;i<5;i++)gl.vertexAttribPointer(i,i===4?1:3,gl.FLOAT,false,52,i*12);
  gl.drawArrays(gl.TRIANGLES,0,mesh.count)
 }
 function begin(w,h,x,z,s,t){
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);
  gl.clearColor(.026,.07,.13,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(un.pitch,.82,.76);gl.uniform4f(un.camera,x,z,2*s/w,2*s/h);gl.uniform1f(un.time,t)
 }
 function blob(x,y,z,size){
  let mat=pose(x+5,y+4,z+5,0,0,0,size);mat[10]*=.78;
  draw(assets.sh,mat,null,2)
 }
 function shadows(fn){
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  fn();gl.depthMask(true);gl.disable(gl.BLEND)
 }
 function actorMesh(u,t,dt){
  let x=u.x,z=u.y,e=elevation(x,z),a=u.face;
  if(u.bush>=0&&u.hero)e+=4;
  let flash=u.flash>0?u.flash*9:0;
  if(u.camp){
   let m=assets.beasts[u.camp.id],motion=poseCreature(m,u,t,dt);
   draw(m,pose(x,e,z,0,motion.yaw,0,u.boss?1.26:.96),motion.bones,0,0,flash)
  }else if(u.building){
   let i=u.team+(u.tier===3?2:0);
   draw(assets.buildings[i],pose(x,e,z),null,0,0,flash);
   draw(assets.gems[i],pose(x,e+(i>1?159:225)+6*Math.sin(t*2.4),z,0,t*(.6+u.chain*.42)),null,0,0,flash)
  }else if(u.hero){
   let m=getHero(u.id),rig=poseHero(m,u,t,dt);
   draw(m,pose(x,e+(u.stun?18:0),z,0,rig.yaw,0,1.04),rig.bones,0,0,flash)
  }else{
   let type=u.kind==='pet'?1:(u.type||0),m=assets.minions[type*2+u.team],motion=poseCreature(m,u,t,dt);
   draw(m,pose(x,e,z,0,motion.yaw,0,[.94,.96,1.03,1.25,1.08][type]),motion.bones,0,0,flash)
  }
 }
 function renderWorld(g,dt,units,inside,jitter){
  let t=g.time,scale=cam.z*canvas.width/StarScreen.width;
  let width=Math.round(StarScreen.width*Math.min(devicePixelRatio,[.86,1.25,1.7][cfg.quality]));
  scale=cam.z*width/StarScreen.width;
  begin(width,Math.round(StarScreen.height*width/StarScreen.width),cam.x-jitter.x,cam.y-jitter.y,scale,t);
  gl.uniform4f(un.aimRing,g.me.x,g.me.y,basicRadius(g.me),attackIndicator(g));
  draw(assets.land,pose(),null,1);
  for(let v of garden)if(inside(v,v.mesh>=3?440:126)&&(cfg.quality||v.mesh>1)){
   let s=v.scale;
   if(v.mesh>=3){
    let near=Math.hypot(g.me.x-v.x,g.me.y-v.y+s*170);
    s*=.32+.68*ease01((near-85)/202)
   }
   draw(assets.foliage[v.mesh],pose(v.x,elevation(v.x,v.y),v.y,0,v.yaw,0,s),null,4,v.mesh<2?.7:0)
  }
  let solid=units.filter(alive);
  shadows(()=>{
   for(let v of solid)blob(v.x,elevation(v.x,v.y),v.y,v.building?v.r*1.54:v.boss?147:v.hero||v.camp||v.type>=3?76:41)
  });
  for(let [i,p] of terrain.entries())if(inside(p,370))draw(assets.rocks[i],pose(p.x,elevation(p.x,p.y),p.y),null,4);
  for(let p of g.walls)if(inside(p))draw(assets.rocks[0],pose(p.x,0,p.y,0,0,0,.46));
  for(let [i,p] of bushes.entries())if(inside(p,p.len/2+p.radius+70))draw(assets.grass[i],pose(p.x,elevation(p.x,p.y),p.y),null,4,1);
  for(let v of solid)actorMesh(v,t,dt);
  canvas.hidden=false
 }
 function init(){
  if(failed||cfg.plain)return false;
  if(!assets)try{start()}catch(err){console.warn('3D initialization:',err);failed=true;canvas.hidden=true;ground=null;makeLand();toast('当前设备无法开启 3D，已用兼容画面');return false}
  return true
 }
 let dais;
 function preview(cv,u,t,dt,yaw){
  let w=cv.width,h=cv.height,scale=h/237;
  begin(w,h,0,u.creature==null?-208:-194,scale,t);
  gl.uniform2f(un.pitch,.42,.948);
  if(!dais){
   let disk=new Mesh();
   disk.rod([0,-18,0],[0,-5,0],105,102,'#163049',36);
   disk.rod([0,-5,0],[0,-3,0],102,103,'#d4ad69',36);
   disk.rod([0,-3,0],[0,0,0],101,99,'#304763',36);
   disk.rod([0,0,0],[0,1,0],82,82,'#1f354a',32);
   dais=pack(disk)
  }
  draw(dais,pose());
  shadows(()=>blob(0,0,0,76));
  if(u.creature!=null){
   let i=u.creature,model=i<10?assets.minions[i]:assets.beasts[i-10],motion=poseCreature(model,u,t,dt);
   let factor=[1.53,1.53,1.58,1.58,1.59,1.59,1.44,1.44,1.06,1.06,1.12,1.05,1.32,1.20,.79,1.03,.69,.73][i];
   draw(model,pose(0,0,0,0,yaw,0,factor),motion.bones)
  }else{
   let m=getHero(u.id),st=poseHero(m,u,t,dt);
   draw(m,pose(0,0,0,0,yaw),st.bones)
  }
  cv.getContext('2d').drawImage(canvas,0,0)
 }
 return {init,renderWorld,preview,available:()=>!failed&&!cfg.plain,hero:getHero,
  info:()=>({active:!!assets&&!failed,heroes:assets?.heroes.map(m=>[m.bones.length,m.count/3])})}
})();




;
'use strict';
// World art. All images are local. Source rectangles use integer pixels to avoid bleeding across tiles.
const sheets={};
function loadSheet(file){
 let img=new Image();img.src=file;return img
}
sheets.terrain=loadSheet(surfaceMaps[0]);
sheets.props=loadSheet(surfaceMaps[1]);
sheets.minion=loadSheet('assets/army.webp');
sheets.hero=loadSheet('assets/units.webp');
const textures=[],props=[],models=[],foots=[],strikes=[];
function buffer(w,h){
 let b=document.createElement('canvas');b.width=w;b.height=h;return b
}
// Sharpen alpha of antialiased sprite edges once, before drawing the first battle.
function tile(img,n,col,row,pad=2,mask=1,bounds=null){
 let w=img.naturalWidth/col,h=img.naturalHeight/row,x=Math.round(n%col*w),y=Math.round(Math.floor(n/col)*h);
 if(bounds)[x,y,w,h]=bounds;
 let b=buffer(Math.round(w)-pad*2,Math.round(h)-pad*2),c=b.getContext('2d');
 let draw=()=>c.drawImage(img,x+pad,y+pad,b.width,b.height,0,0,b.width,b.height);
 draw();
 if(mask>1){
  c.globalCompositeOperation='destination-in';
  for(let i=1;i<mask;i++)draw();
  c.globalCompositeOperation='source-over';
  c.drawImage(b,0,0);c.drawImage(b,0,0)
 }
 return b
}
function loadTiles(){
 if(textures.length)return;
 for(let i=0;i<4;i++){
  let bit=tile(sheets.terrain,i,2,2,3);
  if(i===3){textures.push(bit);continue}
  // Mirror the four corners of each material for seamless transitions.
  let size=[610,470,720][i],b=buffer(size*2,size*2),c=b.getContext('2d');
  c.translate(size,size);for(let x of [-1,1])for(let y of [-1,1]){c.save();c.scale(x,y);c.drawImage(bit,0,0,size,size);c.restore()}
  textures.push(b)
 }
 for(let i=0;i<12;i++)props.push(tile(sheets.props,i,4,3,2,2));
 const idleCells=[
 [0,0,324,322],[326,0,321,322],[648,0,322,322],[974,0,315,322],[1293,0,326,322],
 [0,324,321,319],[324,324,313,319],[638,322,325,321],[963,324,325,319],[1294,324,325,319],
 [0,644,320,327],[321,643,308,328],[631,644,317,327],[949,644,338,327],[1289,644,330,327]];
 for(let i=0;i<15;i++)models.push(tile(sheets.hero,i,5,3,1,9,idleCells[i]));
 if(sheets.minion)for(let i=0;i<16;i++){
  let x=[0,311,619,940,1254],y=[0,300,609,915,1254],j=i%4,k=i>>2;
  if(k===3)x=[0,304,610,914,1254];
  foots.push(tile(sheets.minion,i,4,4,2,3,[x[j],y[k],x[j+1]-x[j],y[k+1]-y[k]]))
 }
 const strikeCells=[
 [0,0,332,319],[330,0,312,319],[636,0,342,319],[978,0,319,319],[1298,0,322,319],
 [0,321,327,319],[326,320,308,320],[618,325,345,317],[954,324,333,318],[1288,309,332,328],
 [0,646,321,324],[301,644,324,326],[610,648,352,322],[930,646,359,324],[1282,643,338,327]];
 const trim={
  1:[[0,0],[1,0],[1,.61],[.92,1],[0,1]],
  2:[[.08,0],[1,0],[1,1],[0,1],[0,.59],[.08,.46]],
  6:[[.12,0],[1,0],[1,.48],[.9,1],[0,1],[0,.48],[.1,.44]],
  7:[[0,0],[1,0],[1,.46],[.87,1],[0,1],[0,.49],[.12,.29]],
  8:[[.09,0],[1,0],[1,1],[0,1],[0,.51],[.1,.37]],
  9:[[.16,.07],[.43,.07],[.43,0],[1,0],[1,1],[0,1],[0,.41]],
  10:[[0,0],[1,0],[1,.46],[.79,1],[0,1]],
  11:[[.12,0],[1,0],[1,.46],[.86,.59],[.86,1],[0,1],[0,.48],[.11,.32]],
  12:[[.14,0],[1,0],[1,.47],[.84,1],[0,1],[0,.44],[.14,.31]],
  13:[[.1,0],[1,0],[1,.45],[.87,1],[0,1],[0,.48],[.12,.34]],
  14:[[.11,0],[1,0],[1,1],[0,1],[0,.49],[.17,.34]]
 };
 for(let i=0;i<15;i++){
  let b=tile(sheets.strike,i,5,3,1,5,strikeCells[i]);
  if(trim[i]){
   let c=b.getContext('2d');c.globalCompositeOperation='destination-in';c.beginPath();
   for(let [x,y] of trim[i])c.lineTo(x*b.width,y*b.height);
   c.closePath();c.fill()
  }
  strikes.push(b)
 }
}
function brushMaterial(i){return ctx.createPattern(textures[i],'repeat')}
const mipCache=new WeakMap();
function imageAt(img,x,y,w,h=w,anchor=.5){
 if(ctx.canvas!==ground){
  let scale=cam.z*view.width/StarScreen.width;
  let target=Math.max(w,h)*scale;
  while(img.width>target*1.65&&img.width>60){
   let v=mipCache.get(img);
   if(!v){
    v=buffer(img.width>>1,img.height>>1);let c=v.getContext('2d');
    c.imageSmoothingQuality='medium';c.drawImage(img,0,0,v.width,v.height);mipCache.set(img,v)
   }
   img=v
  }
 }
 ctx.drawImage(img,x-w/2,y-h*anchor,w,h)
}
function shadow(x,y,r,h,alpha=.69){
 ctx.save();ctx.translate(x,y);ctx.scale(1,h/r);ctx.globalAlpha*=alpha;glow(0,0,r,'#071824');ctx.restore()
}
function plaza(p,r,team){
 let {x,y}=p;
 shadow(x+12,y+34,r*1.15,r*1.09);
 circle(x,y,r+12,'#394543','#c6ad76',7);
 ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.clip();
 imageAt(textures[3],x,y+r*.091,2.19*r,2.19*r);
 circle(x,y,r,team?'#67203938':'#03244d40');ctx.restore();
 circle(x,y,r,null,'#ffe2a393',6)
}
const garden=[];
function dress(id,x,y,w,h,ax=.5){
 if(!WorldGPU.available()){imageAt(props[id],x,y,w,h,ax);return}
 let tree=id===5||id===8,flower=id===9||id===11;
 if(flower&&bases.some(p=>Math.hypot(p.x-x,p.y-y)<785))return;
 let i=garden.length,scale=tree?w/510:flower?w/176:w/164;
 garden.push({x,y,scale,mesh:tree?(id===8?4:3):flower?i%2:2,yaw:i*2.41});
 shadow(x,y+6,w*(tree?.48:.56),h*(tree?.28:.38),tree?.72:.41)
}
function makeLand(){
 garden.length=0;
 loadTiles();
 let prev=ctx;ground=buffer(3600,3600);ctx=ground.getContext('2d');ctx.scale(.6,.6);
 let seed=128,random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
 ctx.fillStyle=brushMaterial(0);ctx.fillRect(0,0,6000,6000);
 ctx.fillStyle='#0037495e';ctx.fillRect(0,0,6000,6000);
 for(let i=0;i<360;i++)glow(random()*6000,random()*6000,random()*400+150,i%2?'#7fbe721f':'#092e4966');
 ctx.lineCap=ctx.lineJoin='round';
 const stone=brushMaterial(1),water=brushMaterial(2);
 for(let path of routes){
  let points=path.map(p=>[p.x,p.y]);
  for(let j=0;j<14;j++)line('#b39b5811',373-j*8,...points);
  line(stone,268,...points);line('#23405048',269,...points);
  for(let i=1;i<path.length;i++)for(let m of [-1,1]){
   let p=offset(path[i],angle(path[i-1],path[i])+PI*.5*m,133+random()*37);
   glow(p.x,p.y,76+random()*53,'#50773e91');
   for(let j=0;j<14;j++){
    let q=offset(p,random()*TAU,random()*52);
    glow(q.x,q.y,random()*27+10,'#54704167')
   }
   if(random()<.18)dress(11,p.x,p.y,90+random()*107,80+random()*55)
  }
 }
 for(let p of camps){
  shadow(p.x,p.y,280,250,.6);
  circle(p.x,p.y,174,stone,'#aaa376',4);circle(p.x,p.y,174,'#19413c74');
  for(let j=0;j<10;j++){
   let q=offset(p,TAU*j/10,187);
   glow(q.x,q.y,90,'#316142de');
   if(j%2===1)dress(11,q.x,q.y,135,83)
  }
 }
 let river=[];
 for(let x=-100;x<6220;x+=55)river.push([x,x+Math.sin(x/232)*87+Math.cos(x/110)*28]);
 for(let [w,c] of [[530,'#679b7868'],[485,'#44483783'],[471,'#97b8a1'],[459,water],[460,'#0d606d57']])line(c,w,...river);
 for(let [x,y] of river){
  for(let m of [-1,1]){
   let a=x+m*161,b=y-m*161;
   glow(a,b,94,'#4b8575ed');
   for(let j=0;j<11;j++){
    let q=offset(pt(a,b),random()*TAU,random()*38);
    glow(q.x,q.y,random()*28+10,'#417461a5')
   }
   if(random()<.35&&Math.abs(x-3000)>212)dress(4,a,b,113+random()*90,88+random()*46);
   if(random()<.4&&Math.abs(x-3000)>175){
    let size=54+random()*101;
    dress(random()<.28?9:11,a,b,size,size*.75)
   }
  }
 }
 for(let t of [0,1]){
  let p=bases[t],s=homes[t];
  plaza(p,790,t);plaza(s,334,t);
  glow(s.x,s.y,345,side[t]+'b5');
  for(let a of [-.25,.23,.72,1.31,1.78]){
   let v=offset(p,a+(t?PI:0),837);
   dress(11,v.x,v.y,210,145)
  }
 }
 for(let t=0;t<2;t++){
  let p=camps[12+t];plaza(p,230,t);
  for(let j of [-1,1])dress(4,p.x+j*201,p.y-j*220,186,144)
 }
 for(let i=0;i<18;i++)for(let j=0;j<4;j++){
  let p=[pt(i*350,24),pt(i*350,5990),pt(0,i*350),pt(5990,i*350)][j];
  if(bases.some(v=>dist(p,v)<815)||bushes.some(b=>segment(p,b.a,b.b)<b.radius+168))continue;
  dress(i%5===1?8:5,p.x,p.y,443,416)
 }
 for(let b of bushes)for(let p of b.clumps)shadow(p.x,p.y,b.radius*1.22,b.radius*1.1,.44);
 let sorted=terrain.slice().sort((a,b)=>a.y-b.y);
 for(let [i,p] of sorted.entries()){
  let id=[4,5,4,8,5,4,5,4,6,5][i%10];
  shadow(p.x+25,p.y+29,p.r*1.63,p.r*1.21,.9);
  if(!WorldGPU.available())imageAt(props[id],p.x,p.y+p.r*.7,p.r*2.44,p.r*(id===4?1.96:2.64),.97);
  if(i%2)dress(11,p.x+p.r*.72,p.y+p.r*.43,p.r*1.33,p.r)
 }
 // River crossing and isolated ruins.
 for(let p of [pt(3300,2960),pt(2700,3040),pt(2200,1800),pt(3800,4200)])dress(9,p.x,p.y,154,124);
 for(let t=0;t<2;t++){
  let s=homes[t];
  for(let [j,k] of [[-1,-1],[1,1]]){
   let p=pt(s.x+275*j,s.y+275*k);
   shadow(p.x,p.y,180,82);
   dress(8,p.x,p.y,333,333,.8)
  }
 }
 ctx.fillStyle='#021d3025';ctx.fillRect(0,0,6000,6000);
 miniLand=buffer(300,300);let m=miniLand.getContext('2d');m.drawImage(ground,0,0,300,300);
 m.lineCap='round';
 for(let b of bushes){
  m.beginPath();m.moveTo(b.a.x/20,b.a.y/20);m.lineTo(b.b.x/20,b.b.y/20);
  m.strokeStyle='#173e38';m.lineWidth=b.radius/10+2;m.stroke();
  m.strokeStyle='#71ae57';m.lineWidth=b.radius/10;m.stroke()
 }
 m.strokeStyle='#eedcae99';m.lineWidth=6;
 for(let p of roads){m.beginPath();for(let a of p)m.lineTo(a.x/20,a.y/20);m.stroke()}
 ctx=prev
}
function drawBrush(b,time){
 for(let p of b.clumps)for(let dir of [-1,1]){
  let x=p.x-b.x-dir*b.dy*b.radius*.32,y=p.y-b.y+dir*b.dx*b.radius*.32,w=b.radius*1.64;
  imageAt(props[7],b.x+x+Math.sin(time*2.2+b.y+x)*3,b.y+y,w,w*.88)
 }
}
function building(u,t){
 let base=u.tier===3,b=base?335:244,x=u.x,y=u.y,c=side[u.team];
 if(!alive(u)){imageAt(props[10],x,y,b,b*.73);return}
 shadow(x+18,y+14,b*.59,b*.32);
 imageAt(props[(base?2:0)+u.team],x,y,b,b,base?.75:.78);
 let coreY=y-b*.56;
 glow(x,coreY,b*(.28+.04*Math.sin(t*4)),c+'7c');
 if(u.flash)glow(x,coreY,b*.38,'#fff9d7bb');
 if(!vulnerable(game,u)){
  oval(x,y+2,b*.37,b*.19,'#b2eaff15',c+'88',3);
  for(let j=0;j<7;j++){
   let a=t*.64+j*TAU/7;
   gem(x+Math.cos(a)*b*.38,y+Math.sin(a)*b*.16-21,10,c)
  }
 }
 if(alive(u.target)){
  let a=angle(u,u.target),v=offset(pt(x,coreY),a,30);glow(v.x,v.y,43+8*u.chain,c+'bf');
  for(let j=0;j<4;j++){
   let z=t*(2+u.chain*.46)+j*PI*.5;
   circle(x+Math.cos(z)*45,coreY+Math.sin(z)*16,5,c)
  }
 }
}







;
'use strict';
sheets.strike=loadSheet('assets/attack.webp');
function modelSize(u){
 if(u.hero)return [154,160,158,176,156,168,153,160,169,156,178,160,161,154,166][u.id];
 if(u.camp)return u.boss?286:152;
 if(u.kind==='pet')return 87;
 return [79,82,112,129,186][u.type]||83
}
function figure(u,t){
 let self=u===game.me,active=u.wind>0||u.castTime>0||u.channel>0||u.action>0,hero=u.hero,
  f=Math.cos(u.face)<0?-1:1,s=modelSize(u),col=side[u.team],c=u.color||col,phase=t*11+u.uid,step=u.moving?Math.abs(Math.sin(phase)):0;
 let img=hero?(active&&strikes.length?strikes:models)[u.id]:foots[u.camp?8+u.camp.id:u.kind==='pet'?u.team*4+1:u.team*4+Math.min(3,u.type)];
 if(!img)return;
 ctx.save();ctx.translate(u.x,u.y);
 if(u.bush>=0||u.hide)ctx.globalAlpha=.64;
 shadow(4,s*.025,s*.65,s*.245,.8);
 shadow(-5,s*.027,s*.45,s*.18,.55);
 if(hero){
  let locked=u===game.me.lock;
  let mark=locked?'#ff7461':self?'#7ffff0':col;
  if(self||locked){
   oval(0,0,63,36,mark+'24',mark,3.8);
   oval(0,0,70,40,null,mark+'70',2);
   let a=u.face;ctx.save();ctx.scale(1,.72);ctx.rotate(a);
   poly('#ffedaf',87,0,65,10,71,0,65,-10);ctx.restore()
  }
  if(u.moving&&cfg.quality){
   for(let k=0;k<4;k++){
    let d=(t*1.65+k*.25)%1,v=offset(pt(0,0),u.face+PI+.29*Math.sin(t*4+k*4),d*126);
    ctx.save();ctx.globalAlpha=.68*(1-d);
    if(Math.abs(u.x-u.y)<310)oval(v.x,v.y,7+d*39,4+d*18,null,'#b8ffff',3);
    else glow(v.x,v.y-18*d,8+d*18,c);
    ctx.restore()
   }
  }
  if(u.recall){
   glow(0,-24,136,'#57adffbb');
   for(let j=0;j<3;j++)oval(0,-u.recall*(j*14),85+j*6,43+j*3,null,'#b8f8ffb9',4);
   for(let j=0;j<15;j++){let a=t*4+j*2;gem(73*Math.cos(a),-((j*32+t*150)%180),7,'#8affff')}
   txt(0,62,'回城 '+u.recall.toFixed(1))
  }
  if(u.red||u.blue)oval(0,0,56,32,null,u.red?'#f94a27':'#43b8ff',5)
 }
 let airborne=u.stun?Math.min(31,u.stun*168):0;
 let drift=active&&hero?offset(pt(0,0),u.face,u.channel?6:14):pt(0,0);
 ctx.save();ctx.translate(drift.x,drift.y-airborne-step*8+Math.sin(t*3+u.uid)*2.5);
 ctx.scale(f,1);
 if(u.stun)ctx.rotate(Math.cos(t*15)*.06);
 imageAt(img,0,0,s,s,hero?.84:.83);
 if(u.flash>.02){
  ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.82;imageAt(img,0,0,s,s,hero?.84:.83)
 }
 ctx.restore();
 if(active&&hero){let v=offset(pt(0,-68),u.face,64);glow(v.x,v.y,51,c+'de')}
 if(u.shield||u.protect){
  let a=u.shield?'#a8ecff':'#ffefb3';
  circle(0,-62,89,a+'1c',a+'bd',3);
  ctx.beginPath();ctx.arc(0,-62,84,3.55,4.61);ctx.strokeStyle='#ffffffcc';ctx.lineWidth=5;ctx.stroke()
 }
 if(u.stun){
  for(let i=0;i<3;i++){let a=t*5+i*TAU/3;gem(Math.cos(a)*40,-s*.89+Math.sin(a)*12,10,'#ffe482')}
 }
 if(u.burn)for(let i=0;i<9;i++){let y=(t*126+i*27)%72;glow(Math.sin(i*17)*30,-y,31-y*.3,'#ff6614aa')}
 ctx.restore()
}
function health(u){
 let size=modelSize(u),hero=u.hero,tower=u.building,
 self=hero&&u===game.me,w=hero?(self?166:134):tower?182:u.boss?204:79,y=u.y-(hero?size*.925+16:tower?u.tier===3?271:207:size*.9+4),x=u.x-w/2;
 if(gpu&&!u.camp)y=u.y-elevation(u.x,u.y)*.93-(u.hero?(self?240:222):u.building?u.tier===3?296:288:[129,118,109,171,184][u.type]||122);
 if(gpu&&u.camp)y=u.y-elevation(u.x,u.y)*.93-[181,198,104,142,177,180,282,242][u.camp.id];
 let color=u===game.me?'#85ed79':u.team===0?'#54caff':u.team===1?'#ff6351':'#ffc36c';
 if(!hero&&!tower&&!u.camp&&u.hp===u.max&&!u.target)return;
 let h=hero?12:9;
 ctx.fillStyle='#081221ef';ctx.fillRect(x-3,y-3,w+6,h+(hero?(self?24:19):6));
 ctx.fillStyle='#371d2b';ctx.fillRect(x,y,w,h);
 ctx.fillStyle=color;ctx.fillRect(x,y,w*ratio(u),h);
 ctx.fillStyle='#ffffff7a';ctx.fillRect(x,y,w*ratio(u),2.5);
 if(hero){
  for(let i=1;i<Math.min(12,Math.ceil(u.max/600));i++){ctx.fillStyle='#0006';ctx.fillRect(x+Math.max(600,u.max/12)*i*w/u.max,y,1.6,h)}
  ctx.fillStyle='#4294ef';ctx.fillRect(x,y+14,w*u.mp/u.mana,4);
  if(u.shield){ctx.fillStyle='#cfffff';ctx.fillRect(x,y,Math.min(1,u.shield/u.max)*w,5)}
  let progress=levelFill(u),thick=self?8:4;
  let flash=game.time-(u.levelAt??-10)<.8;
  ctx.fillStyle='#483323';ctx.fillRect(x,y+21,w,thick);
  ctx.fillStyle=flash?'#fff4bb':'#ffca52';ctx.fillRect(x,y+21,w*progress,thick);
  if(progress>.01){ctx.fillStyle='#fffbd1';ctx.fillRect(x+w*progress-2,y+21,2,thick)}
  let cx=x-(self?24:18),cy=y+12,r=self?22:18;
  circle(cx,cy,r,'#101d33','#493b30',4);
  ctx.beginPath();ctx.arc(cx,cy,r,-PI/2,TAU*progress-PI/2);
  ctx.strokeStyle='#ffda70';ctx.lineWidth=self?4:3;ctx.stroke();
  if(flash){let age=game.time-u.levelAt;ctx.save();ctx.globalAlpha=1-age/.8;circle(cx,cy,r+age*22,null,'#fff4ac',4);ctx.restore()}
  txt(cx,cy+8,u.lv,flash?'#ffdb5a':'white',self?25:22);
  txt(u.x,y-9,u.stun?'眩晕':u.root?'定身':u.slow?'减速':u.name,u.stun||u.root?'#ffe076':'#fff',22);
  if(u.stack>0)txt(x+w+12,y+11,u.id===14?Math.floor(u.stack/100):u.stack,'#ffe078',18)
 }else if(u.camp)txt(u.x,y-9,u.name,'#ffe7a1',21);
 else if(tower&&!vulnerable(game,u))txt(u.x,y-9,'保护中','#fff4c4',20)
}





;
'use strict';
const el=id=>document.getElementById(id);
let game=null,panel='',paused=true,remapping=-1,selection=1,mode=0,lane=1,spell=0,difficulty=1,teams;
const blank=()=>({nick:'星河旅人',keys:defaults.slice(),rangeMode:0,float:true,autoLearn:true,autoBuy:false,priority:0,quality:1,shake:true,volume:55,music:22,voice:48,opacity:92,size:100,shift:0,height:0,joyX:9,joyY:11,joySize:28,
 history:[],records:Array.from({length:15},()=>({games:0,wins:0,kills:0})),games:0,wins:0,top:0,mvp:0,points:0,last:1,builds:{}});
let cfg=blank(),stored=true;
try{Object.assign(cfg,JSON.parse(localStorage.getItem('astral-v1'))||{})}catch{stored=false}
function save(){try{localStorage.setItem('astral-v1',JSON.stringify(cfg))}catch{stored=false;toast('无法写入本地存档')}}
function tier(){return ['青铜','白银','黄金','铂金','钻石','星耀','星辰宗师','巅峰传奇'][Math.min(7,Math.floor(cfg.points/100))]}
function rating(u){return Math.max(1,4+u.kills*.67+u.assists*.49-u.deaths*.4+u.output/11000+u.taken/19000+u.heal/7200+u.demolish/8400+u.control/32)}
function mvp(){return game.heroes.slice().sort((a,b)=>rating(b)-rating(a))[0]}
function record(g){
 if(g.watch||g.train)return;
 let u=g.me,w=+(g.winner===0),best=mvp()===u,h=cfg.records[u.id];
 h.games++;h.wins+=w;h.kills+=u.kills;cfg.games++;cfg.wins+=w;cfg.mvp+=+best;cfg.top=Math.max(cfg.top,u.kills);
 cfg.points=Math.max(0,cfg.points+(w?21:-12)+Math.min(11,Math.floor(rating(u)/2)));
 cfg.history.unshift({win:w,id:u.id,best,date:new Date().toLocaleDateString(),kda:kda(u),score:g.score,time:clock(g.time),gold:u.earned,items:u.items.slice(),mode:g.mode});
 cfg.history.length=Math.min(50,cfg.history.length);save()
}
let ac,lastSfx=0,musicStep=0;
function unlockSound(){
 if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch{return}}
 if(ac.state==='suspended')ac.resume()
}
function tone(f,to,d,v,w='sine',lag=0){
 if(!ac||!v||ac.state!=='running')return;
 let o=ac.createOscillator(),a=ac.createGain(),t=ac.currentTime+lag;
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);
 a.gain.setValueAtTime(.0001,t);a.gain.exponentialRampToValueAtTime(v,t+.015);a.gain.exponentialRampToValueAtTime(.0001,t+d);
 o.type=w;o.connect(a);a.connect(ac.destination);o.start(t);o.stop(t+d+.01)
}
function sound(id){
 if(!ac)return;
 let v=cfg.volume*.00125;
 if(id==='hit'&&ac.currentTime-lastSfx<.085)return;
 if(id==='hit'||id==='crit'){lastSfx=ac.currentTime;tone(id==='crit'?410:178,45,.16,v,'triangle');return}
 if(['kill','tower','win','lose'].includes(id)){
  let seq=id==='lose'||id==='tower'?[392,294,196]:[440,554,659,880];
  seq.forEach((f,i)=>tone(f,f,.55,cfg.voice*.0012,'triangle',i*.115));return
 }
 let f=({buy:1180,level:880,ult:92,cast:390})[id]||600;
 tone(f,id==='ult'?590:f*.6,id==='ult'?.6:.19,v*.7,'triangle')
}
setInterval(()=>{
 if(!ac||!cfg.music||document.hidden||game&&paused)return;
 let f=[220,330,440,494,392,330,294,247,196,294,392,494,440,392,330,294][musicStep++%16]*(game?1.25:1);
 tone(f,f,1.8,cfg.music*.00062);if(musicStep%4===1)tone(f/2,f/2,3,cfg.music*.0009)
},620);
let toastTimer;
function toast(s){el('toast').textContent=s;el('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el('toast').hidden=true,1800)}
const paths={
 crest:'M1 12L10 15 7 7 17 14 20 2 23 14 33 7 30 15 39 12 28 24 23 25 20 37 17 25 12 24ZM11 16L20 24 29 16M20 11V18',
 guide:'M20 34Q12 28 4 30V7Q13 5 20 11Q27 5 36 7V30Q28 28 20 34V11M8 13L15 15M8 19L15 21M25 15L32 13M25 21L32 19',
 hero:'M20 3L34 10 31 29 23 36 24 23 30 16 20 20 10 16 16 23 17 36 9 29 6 10ZM20 3V14',
 gem:'M3 15L10 6H30L37 15 20 35ZM3 15H37M20 35L12 15 20 6 28 15Z',
 stats:'M10 5H30V14Q30 25 20 27Q10 25 10 14ZM10 9H3Q3 21 14 22M30 9H37Q37 21 26 22M20 27V34M12 35H28',
 gear:'M15 4H25L26 9 32 8 36 15 32 20 36 24 32 32 26 31 24 36H16L14 31 8 32 4 25 8 20 4 15 8 8 14 9ZM27 20A7 7 0 1 1 13 20A7 7 0 1 1 27 20',
 expand:'M5 15V5H15M25 5H35V15M35 25V35H25M15 35H5V25',
 back:'M22 6L7 20 22 34M8 20H35',close:'M8 8L32 32M32 8L8 32',pause:'M14 8V32M26 8V32',
 fight:'M4 5L12 7 32 28 28 32 6 12ZM23 35L35 23M31 31L36 36M24 13L30 7 36 5 34 12 27 18M15 25L4 36M6 23L17 34',
 eye:'M2 20Q20 -4 38 20Q20 44 2 20ZM27 20A7 7 0 1 1 13 20A7 7 0 1 1 27 20',
 target:'M34 20A14 14 0 1 1 6 20A14 14 0 1 1 34 20M26 20A6 6 0 1 1 14 20A6 6 0 1 1 26 20M20 20L36 4M29 11V5M29 11H36',
 flash:'M26 3L8 22H20L14 37 33 15H22Z',
 sound:'M5 15H12L22 6V34L12 25H5ZM27 13Q35 20 27 27M32 8Q43 20 32 32',
 mute:'M5 15H12L22 6V34L12 25H5ZM27 15L37 25M27 25L37 15',
 leaf:'M5 35Q7 13 35 4Q35 31 10 30L28 11M18 20L18 13M21 21H27',
 star:'M20 2L24 15 38 20 24 24 20 38 16 24 2 20 16 15ZM10 10L5 5M30 10L35 5M10 30L5 35M30 30L35 35',
 wave:'M6 28Q9 8 32 5Q21 12 18 24Q25 17 36 17Q25 23 21 34Q14 29 6 28Z',
 shield:'M20 4L35 10 32 25 20 36 8 25 5 10ZM20 9V29M11 14L20 19 29 14',
 moon:'M32 29A16 16 0 1 1 17 4Q12 27 32 29ZM28 7L30 13 36 15 30 17 28 23 26 17 20 15 26 13Z',
 arrow:'M4 36L28 12M19 11L36 4 29 21 27 13ZM4 27L14 26 13 36M10 20L20 20 20 30',
 home:'M4 19L20 4 36 19H31V34H24V24H16V34H9V19Z'
};
function svg(k){return '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'}
function icon(n,c,k){return '<span class="icon" style="--ic:'+c+'">'+svg(k||['star','wave','leaf','flash','shield','arrow','moon','gem','crest','target','eye','fight'][n%12])+'</span>'}
function face(id){return '<span class="face" style="background-position:'+id%5*25+'% '+Math.floor(id/5)*50+'%"></span>'}
function sprite(n,hue=0){
 return '<span class="icon arts" style="background-position:'+((n%8)*100/7)+'% '+(Math.floor(n/8)*100/3)+'%;filter:hue-rotate('+hue+'deg)"></span>'
}
function skillIcon(id,i,spell=0){
 if(i===3)return sprite([7,11,14,30,15,17,28,31][spell]);
 const ids=[[1,2,3],[4,5,6],[8,9,10],[11,12,13],[14,15,16],[17,18,19],[20,21,22],[23,24,25],[26,27,28],[10,29,8],[11,13,28],[30,4,16],[20,5,9],[21,22,31],[8,30,29]];
 return sprite(ids[id][i],[0,0,0,0,0,0,0,0,0,-18,133,72,198,79,184][id])
}
function kda(u){return [u.kills,u.deaths,u.assists].join('/')}



;
'use strict';
const btn=(label,click,cls='')=>`<button class="${cls}" onclick="${click}">${label}</button>`,
 options=(list,i)=>list.map((v,k)=>`<option value="${k}" ${i===k?'selected':''}>${v}</option>`).join(''),
 select=(list,i,fn)=>`<select onchange="${fn}">${options(list,i)}</select>`,
 row=s=>`<div class="row">${s}</div>`,bar=s=>`<div class="bar">${s}</div>`,
 esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function resetTouches(){
 input.reset(!!game);if(el('stick'))el('stick').style.transform='';if(el('cancel'))el('cancel').hidden=true
}
function lobby(){
 if(game)clearMatch();game=null;el('world3').hidden=true;paused=true;panel='';resetTouches();el('overlay').hidden=el('arena').hidden=el('hud').hidden=true;
 let m=el('menu');m.hidden=false;
 m.innerHTML=`<div class="stars">${Array.from({length:56},()=>`<i style="left:${Math.random()*100}%;top:${Math.random()*100}%;animation-delay:-${Math.random()*9}s"></i>`).join('')}</div>
 <div class="lobby">
 <div class="top bar">
 ${btn(face(cfg.last)+`<span><strong>${esc(cfg.nick)}</strong><small>Lv.${1+Math.floor(cfg.games/3)}　${tier()}　${cfg.points} 分</small></span>`,'profilePanel()','plain profile')}
 <div class="flex">
 <button class="flipWide" onclick="StarScreen.flip()">翻转画面</button>
 ${btn(svg(cfg.volume?'sound':'mute'),'toggleSound()','plain')}
 ${btn(svg('expand'),'fullscreen()','plain')}
 ${btn(svg('gear'),'settings()','plain')}
 </div></div>
 <div class="brand"><div class="mark">${svg('crest')}</div><h1>星陨峡谷</h1><div class="ornament"><div class="subtitle">荣耀对决</div></div>
 ${btn('开始对战','modesPage()','primary start')}
 <div class="modeHint">5V5　单机竞技</div>${resumeButton()}</div>
 <div class="dock">${[['hero','英雄','pick(true)'],['gem','装备','shop()'],['stats','战绩','historyPanel()'],['guide','教学','tutorial()']].map(([k,n,f])=>btn(svg(k)+n,f,'plain')).join('')}<span class="off" id="installDock"><span data-offline></span><button type="button" class="addApp" data-install>安装到桌面</button></span></div>
 </div>`
 window.StarApp?.paint()
}
function toggleSound(){if(cfg.volume||cfg.music||cfg.voice){cfg.vols=[cfg.volume,cfg.music,cfg.voice];cfg.volume=cfg.music=cfg.voice=0}else [cfg.volume,cfg.music,cfg.voice]=cfg.vols||[55,22,48];save();lobby()}
function fullscreen(){try{let p=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();p?.catch(()=>toast('浏览器未允许全屏'))}catch{toast('此浏览器未提供全屏功能')}}
function showPanel(name,title,body,w='92%'){
 panel=name;paused=true;resetTouches();let o=el('overlay');o.hidden=false;
 o.innerHTML=`<div class="panel col" style="width:${w}">${bar('<h2>'+title+'</h2>'+btn(svg('close'),'closePanel()','plain'))}<div class="scroll">${body}</div></div>`
}
function closePanel(){
 if(game?.winner>=0){lobby();return}
 panel='';remapping=-1;el('overlay').hidden=true;el('overlay').innerHTML='';
 if(game){protectPage();paused=false;game.priority=cfg.priority;game.autoLearn=cfg.autoLearn;if(cfg.autoLearn)autoLearn(game.me);game.me.auto=game.watch||cfg.autoBuy;resetTouches();resize();layoutPads()}
}
function suspend(){
 if(!game||paused||game.winner>=0)return;
 checkpoint();showPanel('pause','对局暂停',`<div class="col">${btn('继续游戏','closePanel()','primary')+btn('翻转画面','StarScreen.flip()','flipWide')+btn('保存并回大厅','parkMatch()')+btn('操作与画质','settings()')+btn('操作教学','tutorial()')+btn('重新开局','confirmExit(true)')+btn('返回大厅','confirmExit(false)')}</div>`,'42%')
}
function confirmExit(restart){
 showPanel('confirm','放弃当前对局？','<p>本局进度将丢失，不计入战绩。</p><br>'+row(btn('继续游戏','closePanel()')+btn('确定',restart?'launch()':'lobby()','primary')),'45%')
}
function modesPage(){
 el('menu').innerHTML=`<div class="page col">${bar(btn(svg('back')+' 大厅','lobby()','plain')+'<h2>选择模式</h2>'+btn('操作教学','tutorial()','plain'))}
 <div class="grow flex">${modes.map((m,i)=>btn(svg(['fight','flash','target','eye'][i])+`<h2>${m}</h2><small>${['三路对决，摧毁敌方水晶','快速升级，兵线加速','自由练习技能和装备','十名英雄全自动交战'][i]}</small>`,'mode='+i+';pick(false)','choice')).join('')}</div></div>`
}
let filter='全部',book=false,showModels=false;
function rollTeams(){teams=[lineup(selection,lane),lineup(-1,-1)]}
function pickerCard(v){
 return (showModels?'<canvas id="fig'+v.id+'" width="294" height="294" style="width:100%;background:radial-gradient('+v.color+'4d,#0a1a2e)"></canvas>':face(v.id))+'<strong>'+v.name+'</strong>'
}
function pick(catalog){
 book=catalog;filter='全部';selection=cfg.last;lane=heroes[selection].lane;spell=lane===3?1:0;rollTeams();picker()
}
function selectHero(id){selection=id;lane=heroes[id].lane;spell=lane===3?1:0;rollTeams();picker()}
async function picker(){
 let h=heroes[selection],list=['全部','战士','坦克','刺客','法师','射手','辅助'];
 el('menu').innerHTML=`<div class="page col">
 ${bar(btn(svg('back')+(book?'大厅':'模式'),book?'lobby()':'modesPage()','plain')+'<h2>'+(book?'英雄图鉴':modes[mode])+'</h2>'+ (row(btn(showModels?'查看头像':'局内造型','showModels=!showModels;picker()')+(book?btn('兵怪图鉴','fieldBook()'):'难度 '+select(levels,difficulty,'difficulty=+this.value')))))}
 <div class="flex grow">
 <div class="col grow">
 ${row(list.map((v,i)=>btn(v,'filter=this.textContent;picker()',filter===v?'selected':'')).join(''))}
 <div class="grid scroll grow">${heroes.filter(v=>filter==='全部'||v.role===filter).map(v=>btn(pickerCard(v),'selectHero('+v.id+')','card '+(v===h?'selected':''))).join('')}</div>
 ${book||mode===2?'':bar(teams.map((l,t)=>'<small class="'+(t?'red':'cyan')+'">'+l.map(i=>heroes[i].name).join('　')+'</small>').join(''))}
 </div>
 <div class="detail scroll">
 <div class="flex">${face(h.id)}<div class="grow"><h2>${h.full}</h2><p>${h.role}　推荐${lanes[h.lane]}</p></div>${btn('3D 展示','showcase(selection)','selected')}</div>
 ${h.skills.map((s,i)=>`<div class="skill flex">${i?skillIcon(h.id,i-1):icon(h.id*3+i,h.color)}<div><b>${s.name}</b>　<small>${i?s.cd+' 秒　'+s.cost+' 法力':'被动'}</small><p>${s.desc}</p></div></div>`).join('')}
 <div class="rule">${bar('推荐出装'+row(recommend({id:h.id,lane}).map(itemIcon).join('')))}</div>
 <p>${spellNames[spell]}　${spellInfo[spell]}</p>
 </div></div>
 ${book?bar('熟练度 '+cfg.records[selection].games+' 场　胜利 '+cfg.records[selection].wins+' 场'+btn('前往训练营','mode=2;book=false;picker()','primary')):
 bar(row('分路 '+select(lanes,lane,'lane=+this.value;rollTeams();picker()')+'　召唤师技能 '+select(spellNames,spell,'spell=+this.value;picker()')+(mode===2?'':btn('换一组阵容','rollTeams();picker()')))+btn(mode===3?'开始观战':'进入峡谷','newMatch()','primary'))}</div>`
 if(showModels){
  await Promise.all(Object.values(sheets).map(img=>img.decode()));loadTiles();
  if(!ground)makeLand();
  let ready=WorldGPU.init();
  models.forEach((b,i)=>{let cv=el('fig'+i);if(cv){
    if(ready)WorldGPU.preview(cv,mannequin(i),0,0,[2,9,14].includes(i)?-.36:.32);
    else cv.getContext('2d').drawImage(b,16,2,260,260)
  }})
 }
}
function rememberBuild(){
 let u=game.me;if(u.items.length===6&&u.items.every(i=>i<36)){
  cfg.builds[u.id]=u.items.slice();save();toast('已保存 '+u.name+' 的六件推荐装备')
 }else if(cfg.builds[u.id]){delete cfg.builds[u.id];save();toast('已恢复默认出装')}
 else toast('集齐六件成装后可保存')
}
function purchase(cat,i){if(buy(game,game.me,i))shop(cat,i);else toast('检查金币、背包空间或重复装备')}
function profilePanel(){
 let x=cfg;
 showPanel('profile','旅人资料',`<div class="col">
 ${row(face(cfg.last)+'<input id="nick" maxlength="10" value="'+esc(cfg.nick)+'">'+btn('保存昵称',"cfg.nick=el('nick').value.trim()||'星河旅人';save();closePanel();lobby()"))}
 <p>${tier()}　${x.points} 分　${x.games} 场　胜率 ${Math.round(x.wins*100/(x.games||1))}%　最高击杀 ${x.top}　MVP ${x.mvp}</p>
 ${x.records.map((v,i)=>bar(heroes[i].full+'<span>'+v.games+' 场　胜率 '+Math.round(v.wins*100/(v.games||1))+'%　'+v.kills+' 击杀</span>')).join('')}</div>`,'60%')
}
function historyPanel(){
 showPanel('history','最近战绩',cfg.history.map(v=>`<div class="rule bar"><b class="${v.win?'cyan':'red'}">${v.win?'胜利':'失败'}</b>${face(v.id)}${heroes[v.id].name} ${v.best?'MVP':''}　${v.kda}　${v.score.join(' ∶ ')}　${v.gold} 金　${row(v.items.map(itemIcon).join(''))}<small>${v.time}　${v.date}</small></div>`).join('')||'<p>完成标准或快速对战后，这里会保留最近 50 场记录。</p>')
}
function tutorial(){
 showPanel('help','操作教学',[
 '胜利条件　沿任一路依次拆掉外塔、内塔和高地塔，再摧毁敌方水晶。等己方小兵进入射程后再推塔，塔下攻击敌人会吸引火力。',
 '拖动视野　拖动战场或小地图，松手后视角停在原处。左手可继续移动，点右上方的「回镜」或按空格恢复跟随。','移动与攻击　左下推摇杆，右下长按普攻。补兵与推塔只选择对应目标。点按附近敌人头像锁敌，再点取消。近战可追击，摇杆随时接管。',
 '释放技能　轻点自动瞄准，按住拖动预览射程，松手释放。拖入右上红圈可取消。4 级解锁大招。回城需静止 3 秒，泉水可恢复状态。',
 '普攻范围　浅青色圆圈表示普攻距离，敌人身体边缘进入圈内就能攻击。射程提升时圆圈也会扩大。可在操作与画质里改为仅攻击时显示或关闭。',
 '经验　头顶金条随时间持续增加，清兵、打野、参与击杀可加速。满条升级，最高 15 级。阵亡时仍获得基础经验与金币。',
 '追赶　落后时通过清兵和打野获得额外金币或经验。击败连杀或高经济对手有额外赏金。连续阵亡的英雄被击败时，击败者获得的收益会递减。',
 '经济与视野　点击金币打开商店，可随时合成、预购和出售。草丛隐藏位置，主动攻击短暂暴露。拖动小地图查看，长按并松手发送信号。',
 '野区　惩戒适合打野。赤焰兽给灼烧，灵泉兽加快回蓝和冷却。标准局苍龙与星兽在 2 分、5 分出现，12 分进化。',
 '电脑　WASD 或方向键移动，右键寻路或取消技能，左键或 J 普攻。Q E R 技能，F 召唤师技能，B 回城，Tab 战绩，P 商店，G 信号，Esc 暂停，空格回镜，1～6 快购，滚轮缩放。',
 '训练营　点左侧训练工具添加目标、升级和重置技能。观战时拖动地图外的场地自由移动镜头，点跟随按钮切换英雄。'
 ].map(t=>'<p class="rule">'+t+'</p>').join(''))
}
function settings(){
 let keys=['上','下','左','右','普攻','一技能','二技能','大招','召唤师','回城','回镜','战绩','商店','信号','暂停'];
 let rows=[['quality','画质',['低','中','高']],['rangeMode','普攻范围',['常显','攻击时','关闭']],['priority','攻击优先',['最低血量英雄','最近目标','最低生命比例']],['float','摇杆跟随触点'],['autoLearn','自动加点'],['autoBuy','自动购买'],['shake','受击震屏']];
 let ranges=[['volume','音效'],['music','配乐'],['voice','播报提示音'],['size','右键区大小',80,110],['opacity','按键透明度',35,100],['shift','右键区左移',0,10],['height','右键区上移',0,8],['joyX','摇杆左间距',1,20],['joyY','摇杆底间距',1,22],['joySize','摇杆大小',21,35]];
 let body=`<div class="flex" style="align-items:start"><div class="grow">${rows.map(([k,v,l])=>bar(v+select(l||['关','开'],+cfg[k],`cfg.${k}=${l?'+':'!!+'}this.value;save()`))).join('<br>')}</div><div class="grow">${ranges.map(([k,v,a,b])=>bar(v+`<input type="range" min="${a||0}" max="${b||100}" value="${cfg[k]}" oninput="cfg.${k}=+this.value;save();layoutPads()">`)).join('')}</div></div><br>
 ${row(keys.map((k,i)=>btn(k+' '+(remapping===i?'按新键':cfg.keys[i]===' '?'空格':esc(cfg.keys[i])),'remapping='+i+';settings()')).join(''))}<br>
 ${bar(btn('恢复操作默认值','restoreSettings()')+btn('完成','closePanel();if(!game)lobby()','primary'))}`;
 showPanel('settings','操作与画质',body,'79%')
}
function restoreSettings(){let b=blank();for(let k of ['keys','float','autoLearn','autoBuy','priority','rangeMode','shake','size','opacity','shift','height','joySize','joyX','joyY'])cfg[k]=b[k];save();remapping=-1;settings();layoutPads()}
function changeKey(k){
 if(cfg.keys.includes(k)||k.startsWith('Arrow')||/^[1-6]$/.test(k))toast('此键已分配');
 else{cfg.keys[remapping]=k;save()}
 remapping=-1;settings()
}









;
'use strict';
const tierName=['','小件','中件','大件'];
function itemIcon(i){
 let row=i>>3;
 return `<span class="icon equipIcon" style="background-position:${i%8*100/7}% ${[0,20,39.9,59.7,78.7,100][row]}%"></span>`
}
function shop(cat=0,id=-1){
 let u=game?.me,guide=!game||game.watch;
 let subset=items.filter(v=>cat===7?recommend(u).includes(v.id):v.cat===cat);
 if(cat===6)subset.sort((a,b)=>a.tier-b.tier);
 let v=items[id]||subset[0],i=v.id,cost=guide?v.cost:quote(u,i).price;
 function route(k){
  let a=items[k],n=guide?0:u.items.filter(j=>j===k).length;
  return btn(itemIcon(k)+'<span>'+a.name+'<br><b>'+a.cost+' 金</b>'+(n?' <small>有 '+n+'</small>':'')+'</span>','shop('+cat+','+k+')',k===i?'selected':'')
 }
 function branches(ids){
  return [...new Set(ids)].map(k=>route(k)+(ids.filter(j=>j===k).length>1?' ×2':'')).join(' ') 
 }
 let next=items.filter(it=>it.parts.includes(i));
 let tree=v.tier===3?`<div class="chain">${branches(items[v.parts[0]].parts)}<b>→</b>${route(v.parts[0])}${v.parts.length>1?' + '+route(v.parts[1]):''}</div>`:
 (v.parts.length?row('需要 '+branches(v.parts)):'')+row('可合成 '+next.map(it=>route(it.id)).join(''));
 let display=Object.entries(v.stats).map(([k,value])=>`<div><strong>+${value<1?Math.round(value*100)+'%':value}</strong> ${attrs[k]}</div>`).join('');
 let body=`<div class="col store">${row((guide?categories:categories.concat('推荐')).map((v,j)=>btn(v,'shop('+j+')',cat===j?'selected':'')).join(''))}
 <div class="shelf">
 <div class="itemGrid scroll">${subset.map(it=>btn(itemIcon(it.id)+it.name+'<b>'+it.cost+'</b>','shop('+cat+','+it.id+')',it===v?'selected':'')).join('')}</div>
 <div class="specs col">
 <div class="flex">${itemIcon(i)}<div class="grow"><h3>${v.name}</h3><small>${tierName[v.tier]}　售价 ${Math.floor(v.cost*.6)} 金　${['物理输出','法术输出','前排','全英雄','打野','游走','基础材料'][v.cat]}</small></div><b>${cost} 金</b></div>
 <div class="numbers">${display}</div>
 <div class="scroll grow">
 <p>${v.desc?'<b>唯一被动</b>　'+v.desc:'仅提升基础属性，可叠加。'}</p>
 <div class="recipe"><small>${v.tier===3?'合成所需　点击图标查看组件':'升级路径'}${cost<v.cost?'　已抵扣 '+(v.cost-cost)+' 金':''}</small>${tree}</div>
 </div>
 ${guide?'':row(btn('购买　'+cost,'purchase('+cat+','+i+')','primary')+btn(u.pre===i?'取消预购':'预购','game.me.pre='+(u.pre===i?-1:i)+';shop('+cat+','+i+')')+(u.gold<cost?'<small>还差 '+(cost-u.gold)+' 金</small>':''))}
 </div></div>
 ${guide?'':row('点按出售 '+u.items.map((j,n)=>btn(itemIcon(j)+Math.floor(items[j].cost*.6),'sell(game.me,'+n+');shop('+cat+','+i+')','sell')).join('')+btn('保存出装','rememberBuild()')+btn(cfg.autoBuy?'自动购买已开':'自动购买已关','cfg.autoBuy=!cfg.autoBuy;save();shop('+cat+','+i+')'))}</div>`;
 showPanel('shop',guide?'装备图鉴':'随身商店　'+u.gold+' 金币',body,'98%')
}

;
'use strict';
function pad(id,type,x,y,size,iconHtml,label){
 return `<div id="${id}" class="pad" data-touch="${type}" data-x="${x}" data-y="${y}" style="--x:${x};--y:${y};--size:${size}">${iconHtml}<label>${label}</label><span class="cool"></span><em></em></div>`
}
function buildHud(){
 let g=game,u=g.me;
 el('hud').innerHTML=`<canvas id="map" width="300" height="300" data-touch="map"></canvas>
 <div id="squad" class="flex passthrough"></div>
 <button id="score" onclick="statsPanel()"></button>
 <div id="rightTop" class="flex"><span id="kda"></span>${btn(svg('pause'),'suspend()')}</div>
 <button id="recenter" hidden aria-label="回到英雄并跟随" onpointerup="if(event.pointerType!=='mouse')centerCamera()" onclick="centerCamera()"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" opacity=".55"/><path fill="currentColor" d="M21 12 6 5l3 7-3 7Z"/></svg>回镜</button>
 <div id="shopBar" class="col"><button id="money" onclick="shop()"></button><div id="quick"></div></div>
 <div id="notice" class="passthrough"></div><div id="dead" class="passthrough"></div>
 <div id="tools" class="col">${g.train?btn('训练工具','training()'):g.watch?btn('切换跟随','followNext()')+btn('倍速 ×1','cycleSpeed(this)'):''}</div>
 <div id="buff" class="passthrough"></div>
 <div class="row" id="status" onclick="shop()"></div>
 ${g.watch?'':`<div id="joy" data-touch="joy"><div id="stick"></div></div>
 <div id="locks" class="row"></div>
 ${pad('atk','attack',8,9,21,sprite(0),'普攻')}
 ${pad('farm','farm',26,1,10,'','补兵')}
 ${pad('push','tower',.5,26,10,'','推塔')}
 ${[[35,12,14],[27,29,14],[10,36,15],[53,5,12]].map(([x,y,r],i)=>pad('s'+i,'cast'+i,x,y,r,skillIcon(u.id,i,u.spell),i===3?spellNames[u.spell]:['一技能','二技能','大招'][i])).join('')}
 <button class="pad" id="back" style="--size:11;--x:67;--y:5" data-x="67" data-y="5" onclick="recall(game,game.me)">回城</button>
 <button id="activeItem" style="right:calc(31 * var(--gw));bottom:calc(21 * var(--gh))" onclick="active(game,game.me)" hidden></button>
 <div id="cancel" hidden>取消</div>`}`;
 layoutPads()
}
function layoutPads(){
 if(!game||game.watch||!el('joy'))return;
 let j=el('joy');Object.assign(j.style,{left:'calc(var(--left) + '+cfg.joyX+' * var(--gh))',bottom:'calc('+cfg.joyY+' * var(--gh))',width:'calc('+cfg.joySize+' * var(--gh))',opacity:cfg.opacity/100});
 for(let p of document.querySelectorAll('.pad')){
  p.style.setProperty('--b','calc(var(--u) * '+cfg.size/100+')');
  p.style.setProperty('--x',+p.dataset.x+cfg.shift);p.style.setProperty('--y',+p.dataset.y+cfg.height);p.style.opacity=cfg.opacity/100
 }
}
function write(id,s){let node=el(id);if(node&&node._v!==s){node.innerHTML=s;node._v=s}}
function hud(g){
 let u=g.me,diff=g.heroes.reduce((n,v)=>n+(v.team?-v.earned:v.earned),0);
 write('score',`<span class="cyan">${g.score[0]}</span> ${clock(g.time)} <span class="red">${g.score[1]}</span> <small>${diff>=0?'+':''}${diff} 金</small>`);
 write('money','金币 '+u.gold);
 write('kda',kda(u));
 write('notice',g.notes.find(x=>x.end>g.time)?.text||'');
 write('dead',alive(u)?'':(u.reviving?'原地复活':'等待复活')+'　'+Math.ceil(u.respawn-g.time));
 write('squad',g.heroes.filter(v=>v.team===u.team&&v!==u).slice(0,4).map(v=>`<div>${face(v.id).replace('</span>',(alive(v)?'':Math.ceil(v.respawn-g.time))+'</span>')}<div style="height:.16rem;width:${ratio(v)*100}%;background:#70eea5"></div></div>`).join(''));
 let xp=u.lv===15?'满级':Math.floor(u.xp)+' / '+need(u);
 write('status',`<span>Lv.${u.lv} <small style="color:#ffe7a1">${xp}</small><div style="height:.2rem;background:#f4da84;width:${Math.floor(levelFill(u)*100)}%"></div></span>`+u.items.map(itemIcon).join(''));
 let extra=Math.round((u.goldAid||0)*100),boost=Math.round((u.xpAid||0)*45);
 let recovery=extra||boost?'　追赶'+(extra?' 金+'+extra+'%':'')+(boost?' 经验+'+boost+'%':''):'';
 write('buff',u.name+recovery+'　'+[['red','赤焰'],['blue','灵泉'],['empower','苍龙'],['hide','隐身'],['immune','免控'],['boost','疾步'],['reviveCD','复生冷却']].filter(([k])=>u[k]).map(([k,n])=>n+Math.ceil(u[k])).join(' '));
 if(g.watch)return;
 let n=nextItem(u);write('quick',n!=null&&quote(u,n).ok?btn(itemIcon(n)+items[n].name,'purchaseQuick('+n+')','can'):'');
 el('activeItem').hidden=!has(u,'active')&&!has(u,'rush');
 write('activeItem',u.activeCD?Math.ceil(u.activeCD):'主动装备');
 let targets=g.heroes.filter(v=>v.team===1&&visible(g,0,v)&&dist(v,u)<950);
 write('locks',targets.slice(0,5).map(v=>btn(face(v.id),'lockTarget('+v.uid+')',v===u.lock?'selected':'plain')).join(''));
 for(let i=0;i<4;i++){
  let node=el('s'+i),s=spec(u,i),cd=u.cd[i],free=u.recast&&i===0,mask=node.querySelector('.cool');
  mask.textContent=!alive(u)?'':i<3&&!u.rank[i]?(i===2?'4级':'未学'):u.stun?'受控':free?'再突':cd?cd.toFixed(1):u.mp<s.cost?'缺蓝':'';
  mask.style.background=cd&&!free?'conic-gradient(#041326cf '+cd/s.cd*360+'deg,transparent 0)':mask.textContent?'#0623458c':'';
  node.querySelector('em').textContent=i<3?u.rank[i]:'';
  let up=i<3&&u.points>0&&u.rank[i]<[6,6,3][i]&&(i<2||u.lv>=4+u.rank[2]*4);
  let plus=node.querySelector('button');
  if(!up)plus?.remove();else if(!plus)node.insertAdjacentHTML('beforeend',btn('+','learn(game.me,'+i+')','plus'))
 }
}
function lockTarget(id){let u=game.me;u.lock=u.lock?.uid===id?null:game.heroes.find(v=>v.uid===id);toast(u.lock?'锁定 '+u.lock.name:'解除锁定')}
function quickBuy(n){purchaseQuick(recommend(game.me)[n])}
function purchaseQuick(n){toast(buy(game,game.me,n)?'获得 '+items[n].name:'金币不足或背包受限')}
function followNext(){game.me=game.heroes[(game.heroes.indexOf(game.me)+1)%game.heroes.length];input.look=null;toast('跟随 '+game.me.name)}
function cycleSpeed(b){game.speed=game.speed===4?1:game.speed*2;b.textContent='倍速 ×'+game.speed}
function signalMenu(p){
 if(game.watch)return;
 game.pingPoint=p;
 showPanel('signal','发送战术信号',row(['集合','撤退','进攻','支援','保护','争夺野怪','守塔'].map((n,i)=>btn(n,'sendSignal('+i+',this.textContent)')).join('')),'45%')
}
function sendSignal(i,name){game.signal={...game.pingPoint,i,end:game.time+8};game.note('我方信号　'+name);closePanel()}
function training(){
 let g=game;
 showPanel('train','单人训练营',`<div class="col">${row(['无限法力 '+(g.infinite?'开':'关'),'无冷却 '+(g.noCD?'开':'关'),'金币 +3000','升一级','满级','重置技能','敌方英雄','训练靶标','敌方小兵','敌方防御塔','组合练习','返回泉水'].map((s,i)=>btn(s,'train('+i+')')).join(''))}
 ${row('时间倍率 '+[.5,1,2,4].map(k=>btn('×'+k,'game.speed='+k+';closePanel()',g.speed===k?'selected':'')).join(''))}
 <p>组合练习会把你送到河道，身边分别放置英雄、小兵和塔。单独添加目标时会出现在你面前。</p></div>`,'67%')
}
function train(i){
 let g=game,u=g.me;
 if(i===0)g.infinite=!g.infinite;
 if(i===1){g.noCD=!g.noCD;u.cd.fill(0)}
 if(i===2)gain(g,u,3000,0);
 if(i===3)gain(g,u,0,need(u)-u.xp);
 if(i===4)gain(g,u,0,20000);
 if(i===5){u.cd.fill(0);u.mp=u.mana;u.hp=u.max;u.activeCD=0}
 if(i===11)Object.assign(u,homes[0]);
 if(i===10){
  for(let v of g.units)if(v.practice)v.hp=0;
  g.units=g.units.filter(v=>!v.practice);g.heroes=g.heroes.filter(v=>!v.practice);g.buildings=g.buildings.filter(v=>!v.practice);
  refreshWalls(g);Object.assign(u,g.nav.land(pt(3000,3000)));u.face=-.75;u.hp=u.max;u.mp=u.mana;u.respawn=0
 }
 let pos=(k,r=105)=>g.nav.land(offset(u,u.face+k,i===10?(r===65?258:r===32?211:161):245),r);
 if([6,7,10].includes(i)){
  let v=addHero(g,3,1,0,pos(-1,32),0);v.practice=i===10;v.dummy=i!==6;if(v.dummy){v.max=v.hp=30000;v.name='靶标'}
 }
 if(i===8||i===10){let v=botUnit(g,1,pos(0,23),1,0);v.practice=i===10;v.idx=closestIndex(v,routes[1])}
 if(i===9||i===10){structure(g,1,pos(1,65),-2,0).practice=i===10;refreshWalls(g)}
 g.space.fill(g.units);updateVision(g);
 if(i<6)training();else closePanel()
}
function statsPanel(end=false){
 let g=game,leader=mvp(),heroes=g.heroes;
 let title=(end?(g.watch?(g.winner?'红方':'蓝方')+'获胜':g.winner?'惜败':'胜利'):'对局战绩')+'　'+g.score.join(' ∶ ')+'　'+clock(g.time);
 let head=end?['英雄','击杀/阵亡/助攻','经济','输出 / 占比','承伤','治疗','拆塔','参团','评分','装备']:['英雄','分路','等级','击杀/阵亡/助攻','经济','装备','技能','复活'];
 let rows=heroes.map(v=>{
  let name=face(v.id)+(v===g.me?'<b>'+v.name+'</b>':v.name)+(v===leader?' <b>MVP</b>':'');
  let equip=v.items.map(itemIcon).join(''),sum=heroes.reduce((s,x)=>s+(x.team===v.team?x.output:0),0);
  let cells=end?[name,kda(v),v.earned,Math.round(v.output)+' / '+Math.round(v.output*100/(sum||1))+'%',Math.round(v.taken),Math.round(v.heal),Math.round(v.demolish),Math.round((v.kills+v.assists)*100/(g.score[v.team]||1))+'%',rating(v).toFixed(1),equip]:[name,lanes[v.lane],v.lv,kda(v),v.earned,equip,spellNames[v.spell],alive(v)?'—':Math.ceil(v.respawn-g.time)];
  return `<tr class="${v.team?'foe':''}">${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`
 }).join('');
 let aid=g.me.recovered||0;
 if(aid&&!g.watch)title+='　追赶额外 +'+aid+' 金';
 showPanel('stats',title,`<table><thead><tr>${head.map(v=>'<th>'+v+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table>`+(end?row(btn('再来一局','launch()','primary')+btn('返回大厅','lobby()')):''))
}




;
'use strict';
// Persist entity references by id. Timers use the match clock and do not run in the background.
const SAVE_MATCH='astral-current-v2';
let savedMatch=null,writeFailed=false,nextSave=0;
try{savedMatch=JSON.parse(localStorage.getItem(SAVE_MATCH));if(savedMatch?.version!==2)savedMatch=null}catch{}
function clearMatch(){
 savedMatch=null;try{localStorage.removeItem(SAVE_MATCH)}catch{}
}
function snapshot(g){
 let fields=['mode','difficulty','time','frame','seq','wave','nextWave','score','siege','walls','signal','speed','infinite','noCD'];
 let units=g.units.map(u=>{
  let s={};
  for(let [k,v] of Object.entries(u)){
   if(['swing','perks','path','dest','goal','target','lock','camp','think','wind','channel','repath'].includes(k)||typeof v==='function')continue;
   s[k]=v?.uid?{ref:v.uid}:v
  }
  if(u.camp)s.campIndex=g.camps.indexOf(u.camp);
  return s
 });
 return {version:2,setup:{mode,selection,spell,lane,difficulty,teams},state:Object.fromEntries(fields.map(k=>[k,g[k]])),me:g.me.uid,units,camps:g.camps.map(c=>Number.isFinite(c.at)?c.at:null)}
}
function restoreMatch(data){
 let opt=data.setup;
 let g=new Match({...opt,id:opt.selection,priority:cfg.priority,autoLearn:cfg.autoLearn,autoBuy:cfg.autoBuy,seed:data.state.frame});
 Object.assign(g,data.state);
 g.units=data.units.map(o=>({...o,path:null,target:null,wind:0,channel:0,repath:0,think:0,swing:null,lock:null}));
 let byId=new Map(g.units.map(u=>[u.uid,u]));
 for(let u of g.units){
  for(let k in u)if(u[k]?.ref)u[k]=byId.get(u[k].ref)||null;
  if(u.campIndex!=null){u.camp=g.camps[u.campIndex];u.camp.unit=u}
  if(u.hero)stats(u);
  if(!u.burner)u.burn=0
 }
 g.heroes=g.units.filter(u=>u.hero);g.buildings=g.units.filter(u=>u.building);g.me=byId.get(data.me);
 if(!g.me||!g.buildings.length)throw Error('存档不完整');
 g.camps.forEach((c,i)=>{c.at=data.camps[i]??(c.unit?Infinity:g.time+1)});
 refreshWalls(g);g.space.fill(g.units);updateVision(g);return g
}
function checkpoint(){
 if(!game||game.winner>=0)return;
 try{
  let data=snapshot(game);localStorage.setItem(SAVE_MATCH,JSON.stringify(data));savedMatch=data;nextSave=game.time+5;writeFailed=false;return true
 }catch{
  nextSave=game.time+15;
  if(!writeFailed)toast('浏览器无法保存对局，请勿关闭页面');
  writeFailed=true
 }
}
function parkMatch(){
 if(!checkpoint()){toast('无法保存，请保留当前页面');return}
 game=null;lobby();toast('已保存，点「继续上局」即可恢复')
}
function recover(){
 if(!savedMatch)return;
 try{
  let g=restoreMatch(savedMatch);
  ({mode,selection,lane,spell,difficulty,teams}=savedMatch.setup);
  launch(g)
 }catch{toast('无法读取上次对局，可重新开始')}
}
function resumeButton(){
 if(!savedMatch)return '';
 return btn('继续上局　'+heroes[savedMatch.setup.selection].name+'　'+clock(savedMatch.state.time),'recover()','resume')
}
function newMatch(){
 if(!savedMatch||game){launch();return}
 showPanel('replace','开始新对局？','<p>新对局会覆盖上次未完成的进度。</p><br>'+row(btn('取消','closePanel()')+btn('继续上局','recover()')+btn('重新开始','launch()','primary')),'58%')
}
function protectPage(){
 try{if(!history.state?.astralMatch)history.pushState({astralMatch:true},'','')}catch{}
}
window.addEventListener('popstate',()=>{
 if(!game||game.winner>=0)return;
 checkpoint();if(!paused)suspend();else if(panel!=='pause')confirmExit(false)
});
window.addEventListener('beforeunload',e=>{
 if(!game||game.winner>=0)return;
 checkpoint();e.preventDefault();e.returnValue=true
});
window.addEventListener('pagehide',()=>{checkpoint();suspend()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()})

;
'use strict';
function mannequin(id){return {id,uid:id,x:0,y:0,face:PI/2,moving:false,as:1.1,action:0,castTime:0,skillPose:0}}
let demoAction=1,demoHero,poseTime=0;
function demoMotion(i){
 demoAction=i;poseTime=0;
 document.querySelectorAll('#motions button').forEach((b,k)=>b.classList.toggle('selected',i===k));
 if(demoHero){demoHero.action=demoHero.castTime=0;poseCache.delete(demoHero)}
}
async function showcase(id){
 await Promise.all(Object.values(sheets).map(im=>im.decode()));
 if(!ground)makeLand();
 if(!WorldGPU.init()){toast('当前设备无法预览 3D 模型');return}
 demoHero=mannequin(id);
 let h=heroes[id];
 showPanel('showcase',h.full+'　3D 展示',`<div class="flex">
 <canvas id="modelCanvas" width="768" height="618" style="width:53%;max-height:calc(66 * var(--gh));object-fit:contain;touch-action:none;cursor:grab"></canvas>
 <div class="col grow"><p>左右拖动角色可旋转视角</p>
 <div id="motions" class="row">${['待机','行走','普攻',...h.skills.slice(1).map(s=>s.name)].map((s,i)=>btn(s,'demoMotion('+i+')')).join('')}</div>
 <div class="rule"></div>
 ${row(btn('上一位','showcase('+(id+14)%15+')')+btn('下一位','showcase('+(id+1)%15+')'))}
 ${btn('选择'+h.name,'closePanel();selectHero('+id+')','primary')}
 </div></div>`,'84%');
 demoMotion(demoAction);
 let cv=el('modelCanvas'),yaw=[2,9,14].includes(id)?-.38:.34,start=0,prev=performance.now();
 cv.onpointerdown=e=>{start=StarScreen.point(e.clientX,e.clientY).x;cv.setPointerCapture(e.pointerId)};
 cv.onpointermove=e=>{if(cv.hasPointerCapture(e.pointerId)){yaw+=(StarScreen.point(e.clientX,e.clientY).x-start)*.016;start=StarScreen.point(e.clientX,e.clientY).x}};
 function frameDemo(now){
  if(cv!==el('modelCanvas')||panel!=='showcase')return;
  let dt=Math.min(.06,Math.max(0,(now-prev)/1000));prev=now;poseTime+=dt;
  demoHero.moving=demoAction===1;demoHero.x+=demoHero.moving?dt*226:0;
  demoHero.action=demoAction===2&&poseTime%1.07<.28?.28-poseTime%1.07:0;
  demoHero.skillPose=demoAction-3;
  let phase=poseTime%(demoHero.id===1&&demoHero.skillPose===2?2.34:1.46);
  demoHero.castTime=demoAction>=3&&phase<.38?.38-phase:0;
  WorldGPU.preview(cv,demoHero,now/1000,dt,yaw);requestAnimationFrame(frameDemo)
 }
 requestAnimationFrame(frameDemo)
}


;
'use strict';
function creatureName(i){return i<10?(i%2?'红方':'蓝方')+' · '+troopNames[i>>1]:mobNames[i-10]}
function fieldActor(i){return {creature:i,face:PI/2,uid:i,x:0,y:0,moving:false,action:0}}
async function fieldBook(wild=false){
 await Promise.all(Object.values(sheets).map(im=>im.decode()));
 if(!ground)makeLand();
 if(!WorldGPU.init()){toast('当前设备无法预览 3D 模型');return}
 let order=wild?[10,11,12,13,14,15,16,17]:[0,2,4,6,8,1,3,5,7,9];
 let tabs=row(btn('兵线单位','fieldBook(false)',wild?'':'selected')+btn('野区生物','fieldBook(true)',wild?'selected':'')+'<small>点击模型查看动作</small>');
 let content=order.map(i=>btn('<canvas id="unit'+i+'" width="360" height="294" style="height:calc(25 * var(--gh));width:100%;object-fit:contain"></canvas><b>'+creatureName(i)+'</b>','inspectCreature('+i+')','specimen')).join('');
 showPanel('fieldbook','兵怪图鉴',tabs+'<div class="species" style="--cols:'+(wild?4:5)+'">'+content+'</div>','92%');
 for(let i of order)WorldGPU.preview(el('unit'+i),fieldActor(i),0,.016,i%2?-.42:.42)
}
function inspectCreature(i){
 let wild=i>=10;
 showPanel('creature',creatureName(i),`<div class="flex">
 <canvas id="unitViewer" width="740" height="560" style="width:56%;max-height:calc(65 * var(--gh));object-fit:contain;touch-action:none;cursor:grab"></canvas>
 <div class="col grow"><p>左右拖动旋转视角</p>
 <div class="row" id="behavior">${['待机','移动','攻击'].map((v,j)=>btn(v,'setBehavior('+j+')',j?'':'selected')).join('')}</div>
 ${row(btn('上一位','inspectCreature('+(wild?10+(i-10+7)%8:(i+8)%10)+')')+btn('下一位','inspectCreature('+(wild?10+(i-10+1)%8:(i+2)%10)+')'))}
 ${wild?'':btn('切换阵营','inspectCreature('+(i^1)+')')}
 ${btn('返回图鉴','fieldBook('+wild+')','primary')}
 </div></div>`,'84%');
 let cv=el('unitViewer'),yaw=.41,x=0,prev=performance.now(),u=fieldActor(i),t=0;
 cv.onpointerdown=e=>{x=StarScreen.point(e.clientX,e.clientY).x;cv.setPointerCapture(e.pointerId)};
 cv.onpointermove=e=>{if(cv.hasPointerCapture(e.pointerId)){yaw+=(StarScreen.point(e.clientX,e.clientY).x-x)*.017;x=StarScreen.point(e.clientX,e.clientY).x}};
 function animate(now){
  if(cv!==el('unitViewer')||panel!=='creature')return;
  let dt=clamp((now-prev)/1000,0,.075);prev=now;t+=dt;
  let state=+(cv.dataset.motion||0);u.moving=state===1;if(u.moving)u.x+=dt*150;
  u.action=state===2?Math.max(0,.26-t%1.14):0;
  WorldGPU.preview(cv,u,t,dt,yaw);requestAnimationFrame(animate)
 }
 requestAnimationFrame(animate)
}
function setBehavior(j){
 el('unitViewer').dataset.motion=j;
 document.querySelectorAll('#behavior button').forEach((b,k)=>b.classList.toggle('selected',j===k))
}

;
'use strict';
const faces=new Image();
const faceSample=document.createElement('span');
faceSample.className='face';
document.body.append(faceSample);
faces.src=getComputedStyle(faceSample).backgroundImage.slice(5,-2);
faceSample.remove();
let last=0,acc=0,drawn=0,frameStart=0;
function playing(){return game&&!paused&&game.winner<0}
async function launch(restored=null){
 if(Object.values(sheets).some(img=>!img.complete||!img.naturalWidth)){
  toast('正在载入峡谷…');
  try{await Promise.all(Object.values(sheets).map(img=>img.decode()))}
  catch{toast('无法读取美术资源，请使用完整离线版');return}
 }
 input.look=null;resetTouches();el('overlay').hidden=true;el('menu').hidden=true;el('menu').innerHTML='';panel='';
 cfg.last=selection;save();
 game=restored||new Match({id:selection,mode,lane,spell,difficulty,teams,seed:Date.now(),priority:cfg.priority,autoLearn:cfg.autoLearn,autoBuy:cfg.autoBuy});
 game.sound=sound;paused=false;
 el('hud').hidden=el('arena').hidden=false;
 buildHud();initView();
 if(game.train&&!restored)train(10);
 protectPage();checkpoint();
 game.note(restored?'已恢复对局':game.train?'训练营 · 试试左侧训练工具':game.watch?'观战中 · 拖动战场移动视角':'全军出击');
 hud(game);render(game,1);last=performance.now();acc=0;drawn=0;frameStart=last
}
function finish(g){
 clearMatch();record(g);paused=true;resetTouches();sound(g.winner?'lose':'win');
 el('hud').insertAdjacentHTML('beforeend','<div id="finish">'+(g.watch?(g.winner?'红方获胜':'蓝方获胜'):g.winner?'惜败':'胜利')+'</div>');
 setTimeout(()=>{if(g===game)statsPanel(true)},1450)
}
function frame(now){
 let delta=clamp((now-last)/1000,0,.125);last=now;
 if(playing()){
  acc+=delta*game.speed;
  while(acc>=STEP&&game.winner<0){game.tick();acc-=STEP}
  if(game.time>=nextSave)checkpoint();render(game,delta);if(drawn++%4===0)hud(game);
  if(game.winner>=0)finish(game)
 }
 requestAnimationFrame(frame)
}
document.addEventListener('click',e=>{if(e.target.closest('button'))sound('click')});
bindInput();lobby();requestAnimationFrame(frame)




