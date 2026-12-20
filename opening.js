const root=document.body,tiles=document.querySelector('#tiles');
const stamps=Array.from(tiles.querySelectorAll('.tile'),(tile,i)=>{
 const box=document.createElement('div');box.className='impress';
 const w=parseFloat(tile.style.width)-36,h=parseFloat(tile.style.height)-36;
 Object.assign(box.style,{left:18-w*81/285+'px',top:18-h*81/338+'px',width:w*448/285+'px',height:h*500/338+'px'});
 const canvas=document.createElement('canvas');canvas.width=448;canvas.height=500;
 box.append(canvas);tile.append(box);
 return canvas.getContext('2d');
});
let x=1.05,y=-1.35,tx=x,ty=y,ax=x,ay=y,bx=x,by=y,prev=0,raf=0;
function paint(){window.renderRelief?.(x,y)}
// Exact integration of three cascaded low-pass filters. Position, velocity
// and acceleration remain continuous when the pointer changes direction.
function tick(t){
 const dt=prev?Math.min(.064,(t-prev)*.001):.008;prev=t;
 const u=5.6*dt,d=Math.exp(-u),q=.5*u*u;
 x=tx+d*(x-tx+u*(bx-tx)+q*(ax-tx));
 y=ty+d*(y-ty+u*(by-ty)+q*(ay-ty));
 bx=tx+d*(bx-tx+u*(ax-tx));by=ty+d*(by-ty+u*(ay-ty));
 ax=tx+d*(ax-tx);ay=ty+d*(ay-ty);
 if(Math.max(Math.abs(x-tx),Math.abs(y-ty),Math.abs(ax-tx),Math.abs(ay-ty),Math.abs(bx-tx),Math.abs(by-ty))<.001){
  x=bx=ax=tx;y=by=ay=ty;prev=raf=0
 }else raf=requestAnimationFrame(tick);
 paint()
}
function setLight(a,b){tx=a;ty=b;if(!raf)raf=requestAnimationFrame(tick)}
function track(e){
 if(!root.classList.contains("home"))return;
 const rects=Array.from(tiles.querySelectorAll('.tile'),el=>el.getBoundingClientRect());
 const left=Math.min(...rects.map(r=>r.left)),right=Math.max(...rects.map(r=>r.right));
 const top=Math.min(...rects.map(r=>r.top)),bottom=Math.max(...rects.map(r=>r.bottom));
 const rect={left,top,width:right-left,height:bottom-top};
 const unit=rect.height/1100;if(!unit)return;
 const dx=(e.clientX-left-rect.width/2)/(820*unit),dy=(e.clientY-top-rect.height/2)/(820*unit);
 const falloff=1/Math.sqrt(1+.32*(dx*dx+dy*dy));
 setLight(dx*falloff,dy*falloff)
}
window.copyStamp=function(out){
 const c=out.getContext('2d');
 c.clearRect(0,0,out.width,out.height);
 stamps.forEach((s,i)=>c.drawImage(s.canvas,58,60,331,380,i*280+4,1,265,299));
};
function updateMarks(){
 document.querySelectorAll('.footmark canvas').forEach(window.copyStamp);
 if(!tiles.classList.contains('rendered'))tiles.classList.add('rendered');
}
const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)'),touch=matchMedia('(pointer:coarse)');
function autoLight(){return touch.matches||root.classList.contains('is-m')}
let orbit=0,last=0,phase=0;
function drift(t){
 if(window.visualViewport&&visualViewport.scale>1.01){last=0;orbit=requestAnimationFrame(drift);return}   // pinched in: hold the light still (each frame re-renders the logo and copies it four times)
 if(!last||t-last>=32){
  phase+=last?Math.min(64,t-last)*.00026:0;last=t;
  x=ax=bx=tx=.68+.37*Math.cos(phase)+.54*Math.sin(phase);
  y=ay=by=ty=-.94-.41*Math.cos(phase)+.32*Math.sin(phase);
  paint()
 }
 orbit=requestAnimationFrame(drift)
}
function syncLight(){
 cancelAnimationFrame(orbit);cancelAnimationFrame(raf);raf=prev=last=0;
 if(document.hidden)return;
 if(reduceMotion.matches){x=ax=bx=tx=1.05;y=ay=by=ty=-1.35;paint()}
 else if(autoLight()&&root.classList.contains('home'))orbit=requestAnimationFrame(drift);
 else if(!root.classList.contains('home')||!autoLight())setLight(1.05,-1.35);
}
window.addEventListener('pointermove',e=>{if(!autoLight()&&!reduceMotion.matches&&e.pointerType!=='touch')track(e)},{passive:true});
document.documentElement.onpointerleave=()=>{if(!autoLight()&&!reduceMotion.matches)setLight(1.05,-1.35)};
new MutationObserver(syncLight).observe(root,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',syncLight);
[touch,reduceMotion].forEach(m=>m.addEventListener('change',syncLight));
syncLight();

// Use one original Photoshop export. Anchor the swing where the branch
// crosses the right edge. CSS handles live motion preference changes.
(()=>{
 const field=document.createElement('div'),branch=new Image();
 field.id='canopy';field.setAttribute('aria-hidden','true');
 branch.alt='';branch.draggable=false;branch.src='JCVD-shadow.png';
 const ready=branch.decode().catch(()=>{});
 (async()=>{
  await ready;
  if(!branch.naturalWidth)return;
  field.append(branch);root.append(field);
  requestAnimationFrame(()=>requestAnimationFrame(()=>field.classList.add('lit')));
 })();
})();

// Wind: the shadow sways in gusts of random strength on an endless loop,
// one every 3-5 s; the first comes 1.5 s after the logo has come in. A damped
// spring (the branch) is pushed by the wind; leaning and easing back gently.
(()=>{
 const rm=matchMedia('(prefers-reduced-motion:reduce)');
 let img=null,started=false,raf=0,prev=0,t=0,a=0,v=0,nextGust=0,gusts=[];
 const W=2*Math.PI*.26,K=W*W,C=2*.38*W;          // branch: slow (~0.22 Hz) and well damped, so it leans and eases back
 const ph=[0,1,2,3,4,5].map(()=>Math.random()*6.28);
 const rnd=(a,b)=>a+Math.random()*(b-a);
 function newGust(){
  const r=Math.random(),s=.12+.88*r*r;           // mostly soft, now and then strong
  gusts.push({s,t0:t,up:rnd(1.6,2.6),hold:rnd(.3,1)*s,down:rnd(2.6,4),dir:Math.random()<.85?1:-1});
  nextGust=t+rnd(3,5);
 }
 function env(g){
  const x=t-g.t0;
  if(x<g.up){const u=x/g.up;return u*u*(3-2*u)}
  if(x<g.up+g.hold)return 1;
  const d=(x-g.up-g.hold)/g.down;return d>=1?-1:Math.pow(1-d,1.6);
 }
 function step(ts){
  const dt=prev?Math.min(.05,(ts-prev)/1000):.016;prev=ts;t+=dt;
  if(t>=nextGust)newGust();
  let push=0,gust=0;
  gusts=gusts.filter(g=>{const e=env(g);if(e<0)return false;push+=g.dir*e*g.s;gust+=e*g.s;return true});
  const turb=.6*Math.sin(t*2*Math.PI*.23+ph[0])+.4*Math.sin(t*2*Math.PI*.41+ph[1]);
  const breeze=.06*Math.sin(t*2*Math.PI*.11+ph[3]);           // barely-there idle drift
  const F=K*(push*1.9*(1+.3*turb)+breeze);
  v+=(F-K*a-C*v)*dt;a+=v*dt;
    img.style.transform=`rotate(${a.toFixed(4)}deg) skewX(${(a*.2).toFixed(4)}deg)`;
  raf=requestAnimationFrame(step);
 }
 function run(){
  const on=started&&img&&!rm.matches&&!document.hidden&&root.classList.contains('home');
  if(on&&!raf){prev=0;raf=requestAnimationFrame(step)}
  if(!on&&raf){cancelAnimationFrame(raf);raf=0}
 }
 function start(){if(started)return;started=true;nextGust=t;run()}
 // logo comes in 0.35 s after "lgo" and takes 1.65 s; first gust 1.5 s after that
 const introPath=root.classList.contains('intro');
 if(introPath){
  const o=new MutationObserver(()=>{if(root.classList.contains('lgo')){o.disconnect();setTimeout(start,3500)}});
  o.observe(root,{attributes:true,attributeFilter:['class']});
 }
 const wait=setInterval(()=>{
  const c=document.querySelector('#canopy.lit img');if(!c)return;clearInterval(wait);
  img=c;if(!introPath)setTimeout(start,1500);
  run();
 },100);
 new MutationObserver(run).observe(root,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',run);rm.addEventListener('change',run);
})();
