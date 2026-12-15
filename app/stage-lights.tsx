'use client';
import {useEffect,useRef,useState} from 'react';
import NightLife from './night-life';

// Four small hanging bulbs on the left, switched together by one pull cord.
// The page is seen through a "light map": black where no light reaches, soft warm light around a lit bulb.
// Dark theme only; the lights start on.
const KEY='fiverrtask-lights-v3';

// Cord geometry, in the fixture's own px (x measured inward from the screen edge).
const ANCHOR={x:10,y:0},CORD=245,SEGMENTS=16,PULL_MAX=34,PULL_TRIGGER=22,PULL_RESET=8;

let audio:AudioContext|null=null;
function clickSound(on:boolean){
 try{
  audio??=new (window.AudioContext||(window as unknown as {webkitAudioContext:typeof AudioContext}).webkitAudioContext)();
  const ctx=audio,t=ctx.currentTime,len=Math.floor(ctx.sampleRate*.03),buf=ctx.createBuffer(1,len,ctx.sampleRate),data=buf.getChannelData(0);
  for(let i=0;i<len;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/len,6);
  const noise=ctx.createBufferSource();noise.buffer=buf;
  const band=ctx.createBiquadFilter();band.type='bandpass';band.frequency.value=on?2600:2100;band.Q.value=1.4;
  const gain=ctx.createGain();gain.gain.value=.22;
  const thump=ctx.createOscillator(),tg=ctx.createGain();thump.frequency.setValueAtTime(on?170:140,t);thump.frequency.exponentialRampToValueAtTime(60,t+.05);tg.gain.setValueAtTime(.12,t);tg.gain.exponentialRampToValueAtTime(.001,t+.06);
  noise.connect(band).connect(gain).connect(ctx.destination);thump.connect(tg).connect(ctx.destination);
  noise.start(t);thump.start(t);thump.stop(t+.07);
 }catch{}
}

// The buzz and crackle of a bulb flickering: a mains hum that cuts out with each dip, and small sparks.
function flickerSound(){
 try{
  if(!audio||audio.state!=='running')return; // only after the visitor has pulled the cord once, as browsers require
  const ctx=audio,t=ctx.currentTime;
  const hum=ctx.createOscillator();hum.type='sawtooth';hum.frequency.value=100;
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;
  const hg=ctx.createGain();hg.gain.setValueAtTime(0,t);
  // follows the light: dips at about 60ms, 200ms and 330ms of the 550ms flicker
  for(const [at,v] of [[0,.05],[.05,.05],[.06,0],[.12,.06],[.19,.06],[.2,0],[.26,.05],[.32,.05],[.33,0],[.4,.04],[.55,0]] as const)hg.gain.linearRampToValueAtTime(v,t+at);
  hum.connect(lp).connect(hg).connect(ctx.destination);hum.start(t);hum.stop(t+.6);
  for(const at of [.06,.2,.33]){
   const len=Math.floor(ctx.sampleRate*.012),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
   for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3);
   const n=ctx.createBufferSource();n.buffer=buf;const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=3000;
   const g=ctx.createGain();g.gain.value=.18;n.connect(hp).connect(g).connect(ctx.destination);n.start(t+at);
  }
 }catch{}
}

type Point={x:number;y:number;px:number;py:number};
// A hanging cord simulated with Verlet points: gravity, air drag and fixed-length links.
// The switch lets the cord slide out up to PULL_MAX px; a spring pulls it back, which gives the bounce.
function useCord(onPull:()=>void,shadows:React.RefObject<SVGGElement|null>){
 const svg=useRef<SVGSVGElement>(null),path=useRef<SVGPathElement>(null),twist=useRef<SVGPathElement>(null),shine=useRef<SVGPathElement>(null),hit=useRef<SVGPathElement>(null),knob=useRef<SVGGElement>(null);
 const sim=useRef({pts:[] as Point[],ext:0,extV:0,drag:null as null|{x:number;y:number},fired:false,calm:0,frame:0,running:false});
 const pullRef=useRef(onPull);pullRef.current=onPull;
 useEffect(()=>{
  const s=sim.current;
  s.pts=Array.from({length:SEGMENTS+1},(_,i)=>{const y=ANCHOR.y+CORD*i/SEGMENTS;return {x:ANCHOR.x,y,px:ANCHOR.x,py:y}});
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw=()=>{
   const p=s.pts;let d=`M${p[0].x.toFixed(2)} ${p[0].y.toFixed(2)}`;
   for(let i=1;i<p.length-1;i++){const mx=(p[i].x+p[i+1].x)/2,my=(p[i].y+p[i+1].y)/2;d+=` Q${p[i].x.toFixed(2)} ${p[i].y.toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`}
   const end=p[p.length-1],prev=p[p.length-2];d+=` L${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
   for(const el of [path.current,twist.current,shine.current,hit.current])el?.setAttribute('d',d);
   const angle=Math.atan2(end.x-prev.x,end.y-prev.y)*-180/Math.PI;
   knob.current?.setAttribute('transform',`translate(${end.x.toFixed(2)} ${end.y.toFixed(2)}) rotate(${angle.toFixed(2)})`);
   // Each bulb throws its own shadow of the cord: every point is pushed away from that bulb.
   const layer=shadows.current;if(!layer)return;
   const rad=angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
   const knobPts=KNOB_SHAPE.map(([x,y])=>({x:end.x+x*cos-y*sin,y:end.y+x*sin+y*cos}));
   LIGHTS.forEach((l,i)=>{
    const cast=(q:{x:number;y:number})=>({x:q.x+(q.x-l.x)*THROW,y:q.y+(q.y-l.y)*THROW});
    const c=p.map(cast);let sd=`M${c[0].x.toFixed(1)} ${c[0].y.toFixed(1)}`;
    for(let j=1;j<c.length-1;j++){const mx=(c[j].x+c[j+1].x)/2,my=(c[j].y+c[j+1].y)/2;sd+=` Q${c[j].x.toFixed(1)} ${c[j].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`}
    sd+=` L${c[c.length-1].x.toFixed(1)} ${c[c.length-1].y.toFixed(1)}`;
    const g=layer.children[i];if(!g)return;
    g.children[0]?.setAttribute('d',sd);
    g.children[1]?.setAttribute('points',knobPts.map(cast).map(q=>`${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' '));
   });
  };
  const step=(dt:number)=>{
   const p=s.pts,last=p.length-1;
   if(s.drag){const dx=s.drag.x-ANCHOR.x,dy=Math.max(10,s.drag.y-ANCHOR.y),dist=Math.hypot(dx,dy),max=CORD+PULL_MAX,k=dist>max?max/dist:1;
    s.ext=Math.max(0,Math.min(PULL_MAX,dist*k-CORD));s.extV=0;
    if(!s.fired&&s.ext>=PULL_TRIGGER){s.fired=true;pullRef.current()}
   }else{s.extV+=(-900*s.ext-14*s.extV)*dt;s.ext+=s.extV*dt;if(s.ext<0){s.ext=0;s.extV=0}}
   if(s.fired&&s.ext<PULL_RESET&&!s.drag)s.fired=false;
   for(let i=1;i<=last;i++){const q=p[i],vx=(q.x-q.px)*.992,vy=(q.y-q.py)*.992;q.px=q.x;q.py=q.y;q.x+=vx;q.y+=vy+1700*dt*dt}
   if(s.drag){const dx=s.drag.x-ANCHOR.x,dy=Math.max(10,s.drag.y-ANCHOR.y),dist=Math.hypot(dx,dy),max=CORD+PULL_MAX,k=dist>max?max/dist:1;p[last].x=ANCHOR.x+dx*k;p[last].y=ANCHOR.y+dy*k}
   const seg=(CORD+s.ext)/SEGMENTS;
   for(let it=0;it<24;it++){
    p[0].x=ANCHOR.x;p[0].y=ANCHOR.y;
    for(let i=0;i<last;i++){const a=p[i],b=p[i+1],dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy)||.001,diff=(dist-seg)/dist;
     const wa=i===0?0:1,wb=i+1===last?(s.drag?0:.3):1,sum=wa+wb;if(!sum)continue;
     a.x+=dx*diff*wa/sum;a.y+=dy*diff*wa/sum;b.x-=dx*diff*wb/sum;b.y-=dy*diff*wb/sum}
   }
  };
  let last=0;
  const loop=(now:number)=>{
   const elapsed=Math.min(.05,(now-last)/1000||1/60);last=now;
   const n=Math.max(1,Math.round(elapsed/(1/120)));for(let i=0;i<n;i++)step(elapsed/n);
   draw();
   const motion=s.pts.reduce((m,q)=>m+Math.abs(q.x-q.px)+Math.abs(q.y-q.py),0)+Math.abs(s.extV)*.01;
   s.calm=!s.drag&&motion<.05&&s.ext<.05?s.calm+1:0;
   if(s.calm>40||still&&!s.drag){s.running=false;if(still){s.ext=0;s.pts.forEach((q,i)=>{q.x=q.px=ANCHOR.x;q.y=q.py=ANCHOR.y+CORD*i/SEGMENTS});draw()}return}
   s.frame=requestAnimationFrame(loop);
  };
  (s as typeof s&{wake:()=>void}).wake=()=>{if(s.running)return;s.running=true;s.calm=0;last=performance.now();s.frame=requestAnimationFrame(loop)};
  draw();
  return()=>cancelAnimationFrame(s.frame);
 },[]);
 const wake=()=>(sim.current as unknown as {wake?:()=>void}).wake?.();
 // Pointer position in the cord's own coordinates (the right fixture is mirrored, and may be scaled down).
 const local=(e:{clientX:number;clientY:number})=>{const el=svg.current;if(!el)return {x:0,y:0};const r=el.getBoundingClientRect(),scale=r.height/360,mirrored=el.dataset.side==='right';return {x:(mirrored?r.right-e.clientX:e.clientX-r.left)/scale,y:(e.clientY-r.top)/scale}};
 const onPointerDown=(e:React.PointerEvent)=>{e.preventDefault();(e.currentTarget as Element).setPointerCapture(e.pointerId);sim.current.drag=local(e);wake()};
 const onPointerMove=(e:React.PointerEvent)=>{if(sim.current.drag){sim.current.drag=local(e);wake()}};
 const onPointerUp=()=>{if(!sim.current.drag)return;sim.current.drag=null;wake()};
 // Keyboard: a quick tug that switches the light and sets the cord bouncing.
 const tug=()=>{const s=sim.current;s.extV=520;s.fired=true;pullRef.current();const p=s.pts;p[p.length-1].px-=6;wake()};
 return {svg,path,twist,shine,hit,knob,handlers:{onPointerDown,onPointerMove,onPointerUp,onPointerCancel:onPointerUp},tug};
}

// Four small bulbs on their own flexes, at different heights, so they don't touch.
const BULBS=[{x:24,drop:40},{x:36,drop:120},{x:48,drop:75},{x:60,drop:160}];
const BULB_SCALE=.45;
// Glass centre of each bulb (the drawing's glass is centred at 34,110 and hangs from 34,58).
const LIGHTS=BULBS.map(b=>({x:b.x,y:b.drop+(110-58)*BULB_SCALE}));
// How far a shadow is thrown past the cord, relative to the cord's distance from the bulb.
// The cord hangs a little nearer the wall than the bulbs, so its shadow lands just beyond it.
const THROW=.55;
const KNOB_SHAPE=[[-4.5,0],[4.5,0],[8,20],[5,23],[-5,23],[-8,20]];

function Cluster({on,cord}:{on:boolean;cord:ReturnType<typeof useCord>}){
 const id='bulbs';
 return <svg ref={cord.svg} data-side="left" className="bulb bulb-left" data-on={on} viewBox="0 0 120 360" width="120" height="360">
  <defs>
   <linearGradient id={`${id}-socket`} x1="0" x2="1"><stop offset="0" stopColor="#0d0e10"/><stop offset=".35" stopColor="#3a3c41"/><stop offset=".55" stopColor="#1a1b1e"/><stop offset="1" stopColor="#09090b"/></linearGradient>
   <radialGradient id={`${id}-glass-off`} cx=".38" cy=".35" r=".75"><stop offset="0" stopColor="#ffffff" stopOpacity=".34"/><stop offset=".55" stopColor="#d9dde3" stopOpacity=".12"/><stop offset="1" stopColor="#ffffff" stopOpacity=".2"/></radialGradient>
   <radialGradient id={`${id}-glass-on`} cx=".5" cy=".42" r=".65"><stop offset="0" stopColor="#fffdf7"/><stop offset=".5" stopColor="#fff1d9"/><stop offset="1" stopColor="#f6d6a6"/></radialGradient>
   <radialGradient id={`${id}-halo`}><stop offset="0" stopColor="#ffe9c7" stopOpacity=".32"/><stop offset="1" stopColor="#ffe9c7" stopOpacity="0"/></radialGradient>
   <linearGradient id={`${id}-knob`} x1="0" x2="1"><stop offset="0" stopColor="#7a5518"/><stop offset=".32" stopColor="#f2cd78"/><stop offset=".55" stopColor="#c9952e"/><stop offset="1" stopColor="#6e4c15"/></linearGradient>
  </defs>
  {BULBS.map((b,i)=><g key={i}>
   <line x1={b.x} y1="0" x2={b.x} y2={b.drop} stroke="#141518" strokeWidth="1.8" strokeLinecap="round"/>
   {/* the full-size bulb drawing, scaled down and hung from the end of its flex */}
   <g transform={`translate(${b.x} ${b.drop}) scale(${BULB_SCALE}) translate(-34 -58)`}>
    <circle className="bulb-halo" cx="34" cy="104" r="40" fill={`url(#${id}-halo)`}/>
    <rect x="25" y="56" width="18" height="15" rx="2" fill={`url(#${id}-socket)`}/>
    <path d="M25 70 L43 70 L50 84 L18 84 Z" fill={`url(#${id}-socket)`}/>
    <path className="bulb-glass" d="M21 84 L47 84 C47 90 56 96 56 110 C56 124 46 134 34 134 C22 134 12 124 12 110 C12 96 21 90 21 84 Z" fill={`url(#${id}-glass-off)`} stroke="rgba(255,255,255,.3)" strokeWidth="1.2"/>
    <path className="bulb-glass-lit" d="M21 84 L47 84 C47 90 56 96 56 110 C56 124 46 134 34 134 C22 134 12 124 12 110 C12 96 21 90 21 84 Z" fill={`url(#${id}-glass-on)`}/>
    <path className="bulb-filament" d="M31 86 L29 104 M37 86 L39 104 M29 104 C31 108 33 100 34 105 C35 100 37 108 39 104" fill="none" strokeWidth="1.4" strokeLinecap="round"/>
    <path d="M18 100 C18 92 24 88 26 88" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="2" strokeLinecap="round"/>
   </g>
  </g>)}
  {/* one pull cord for all four */}
  <g className="cord">
   <path ref={cord.path} fill="none" stroke="#b98a2e" strokeWidth="3.2" strokeLinecap="round"/>
   <path ref={cord.twist} fill="none" stroke="#6b4a14" strokeWidth="3.2" strokeDasharray="1.3 2.1" opacity=".65"/>
   <path ref={cord.shine} fill="none" stroke="#ffe7a8" strokeWidth=".8" strokeDasharray="2.1 1.3" opacity=".55"/>
   <path ref={cord.hit} className="cord-hit" fill="none" stroke="transparent" strokeWidth="22" {...cord.handlers}/>
   <g ref={cord.knob}>
    <g className="cord-knob" role="button" tabIndex={0} aria-pressed={on} aria-label={`Lights ${on?'on':'off'}. Pull the cord to switch them ${on?'off':'on'}.`} {...cord.handlers} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();cord.tug()}}}>
     <circle r="20" cy="12" fill="transparent"/>
     <path d="M-4.5 0 L4.5 0 L8 20 Q8 23 5 23 L-5 23 Q-8 23 -8 20 Z" fill={`url(#${id}-knob)`}/>
     <rect x="-4.5" y="-1.5" width="9" height="2.5" rx="1" fill="#5d4112"/>
    </g>
   </g>
  </g>
 </svg>
}

export default function StageLights(){
 const [on,setOn]=useState(true),[ready,setReady]=useState(false),[saving,setSaving]=useState(true);
 const root=useRef<HTMLDivElement>(null),current=useRef(on),shadows=useRef<SVGGElement>(null),fireflyLight=useRef<HTMLCanvasElement>(null);current.current=on;

 // ?lights=on|off previews a setting without saving it.
 useEffect(()=>{const q=new URLSearchParams(location.search).get('lights');if(q==='on'||q==='off'){setSaving(false);setOn(q==='on')}else try{const v=localStorage.getItem(KEY);if(v==='on'||v==='off')setOn(v==='on')}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready&&saving)try{localStorage.setItem(KEY,on?'on':'off')}catch{}},[on,ready,saving]);

 // The fixture hangs in the middle of the empty gutter left of the page (the cluster is about 70px wide),
 // and the light spreads from the middle of the cluster. Both are re-measured as the page loads and resizes.
 useEffect(()=>{
  const measure=()=>{const el=root.current;if(!el)return;
   const page=document.querySelector('.topbar')?.getBoundingClientRect(),gutter=page?page.left:0;
   el.style.setProperty('--fixture-left',Math.max(8,Math.round(gutter/2-35))+'px');
   const glass=[...el.querySelectorAll('.bulb-glass')].map(g=>g.getBoundingClientRect()).filter(r=>r.width);if(!glass.length)return;
   el.style.setProperty('--light-x',glass.reduce((t,r)=>t+r.left+r.width/2,0)/glass.length+'px');
   el.style.setProperty('--light-y',glass.reduce((t,r)=>t+r.top+r.height/2,0)/glass.length+'px')};
  measure();addEventListener('resize',measure);const timers=[300,1500,4000].map(ms=>setTimeout(measure,ms));
  return()=>{removeEventListener('resize',measure);timers.forEach(clearTimeout)}},[]);

// In the dark nothing on the page can be clicked or reached with the keyboard, so nothing is pressed by mistake.
 // Only the pull cord stays live. Whatever is added to the page meanwhile (a dialog, a toast) is shut off too.
 useEffect(()=>{
  const el=root.current;if(!el||on)return;
  const release=()=>document.querySelectorAll("[data-dark-inert]").forEach(c=>{c.removeAttribute("inert");c.removeAttribute("data-dark-inert")});
  // Only while the bulbs are actually showing (dark theme, desktop); otherwise the page must work as normal.
  const shut=()=>{if(!el.querySelector(".bulb")?.getClientRects().length){release();return}
   for(const c of document.body.children)if(!c.contains(el)&&!c.hasAttribute("inert")){c.setAttribute("inert","");c.setAttribute("data-dark-inert","")}};
  shut();(document.activeElement as HTMLElement|null)?.blur?.();
  const watch=new MutationObserver(shut);watch.observe(document.body,{childList:true});watch.observe(document.documentElement,{attributes:true});addEventListener("resize",shut);
  return()=>{watch.disconnect();removeEventListener("resize",shut);release()};
 },[on]);

// Left on for a minute or two, the bulbs give a short flicker (with its buzz), then carry on.
 const [flicker,setFlicker]=useState(false);
 useEffect(()=>{
  // Browsers only allow sound after the visitor has interacted, so the audio is started on their first press anywhere.
  const unlock=()=>{try{audio??=new AudioContext();audio.resume()}catch{}};
  addEventListener("pointerdown",unlock,{once:true});addEventListener("keydown",unlock,{once:true});
  if(!on||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  let stop=0,next=0;
  const plan=()=>{next=window.setTimeout(()=>{
   if(!document.hidden&&root.current?.querySelector('.bulb')?.getClientRects().length){setFlicker(true);flickerSound();stop=window.setTimeout(()=>setFlicker(false),600)}
   plan()},60000+Math.random()*60000)};
  plan();
  return()=>{clearTimeout(next);clearTimeout(stop);setFlicker(false);removeEventListener("pointerdown",unlock);removeEventListener("keydown",unlock)};
 },[on]);

 const toggle=()=>{const next=!current.current;clickSound(next);setOn(next)};
 const cord=useCord(toggle,shadows);
 return <div ref={root} className="stage-lights" data-ready={ready} data-any={on} data-flicker={flicker}>
  <div className="light-floor" aria-hidden="true"/>
  <div className="light-map" aria-hidden="true"><i className="light-glow" data-on={on}/>
   <canvas ref={fireflyLight} className="firefly-light"/>
   {/* cord shadows on the page: they take light away, so they sit inside the light map */}
   <svg className="cord-shadows"><defs><filter id="cord-shadow-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter></defs><g ref={shadows} filter="url(#cord-shadow-soft)">{LIGHTS.map((_,i)=><g key={i}><path/><polygon/></g>)}</g></svg>
  </div>
  <div className="light-wash" data-on={on} aria-hidden="true"/>
  <Cluster on={on} cord={cord}/>
  <NightLife on={on} glow={fireflyLight}/>
 </div>
}
