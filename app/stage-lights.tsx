'use client';
import {useEffect,useRef,useState} from 'react';

// Two hanging bulbs in the top corners, each with a pull cord. Pull a cord down to switch its bulb.
// The page is seen through a "light map": black where no light reaches, soft warm light around a lit bulb.
// Dark theme only; both bulbs start on.
type Side='left'|'right';
type Lights={left:boolean;right:boolean};
const KEY='fiverrtask-lights-v2';

// Cord geometry, in the fixture's own px (x measured inward from the screen edge).
const ANCHOR={x:56,y:0},CORD=150,SEGMENTS=16,PULL_MAX=34,PULL_TRIGGER=22,PULL_RESET=8;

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

type Point={x:number;y:number;px:number;py:number};
// A hanging cord simulated with Verlet points: gravity, air drag and fixed-length links.
// The switch lets the cord slide out up to PULL_MAX px; a spring pulls it back, which gives the bounce.
function useCord(onPull:()=>void){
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

function Bulb({side,on,onToggle}:{side:Side;on:boolean;onToggle:()=>void}){
 const id=`bulb-${side}`,name=side==='left'?'Left':'Right';
 const cord=useCord(onToggle);
 return <svg ref={cord.svg} data-side={side} className={`bulb bulb-${side}`} data-on={on} viewBox="0 0 120 360" width="120" height="360" aria-hidden="false">
  <defs>
   <linearGradient id={`${id}-socket`} x1="0" x2="1"><stop offset="0" stopColor="#0d0e10"/><stop offset=".35" stopColor="#3a3c41"/><stop offset=".55" stopColor="#1a1b1e"/><stop offset="1" stopColor="#09090b"/></linearGradient>
   <radialGradient id={`${id}-glass-off`} cx=".38" cy=".35" r=".75"><stop offset="0" stopColor="#ffffff" stopOpacity=".34"/><stop offset=".55" stopColor="#d9dde3" stopOpacity=".12"/><stop offset="1" stopColor="#ffffff" stopOpacity=".2"/></radialGradient>
   <radialGradient id={`${id}-glass-on`} cx=".5" cy=".42" r=".65"><stop offset="0" stopColor="#fffdf7"/><stop offset=".5" stopColor="#fff1d9"/><stop offset="1" stopColor="#f6d6a6"/></radialGradient>
   <radialGradient id={`${id}-halo`}><stop offset="0" stopColor="#ffe9c7" stopOpacity=".38"/><stop offset="1" stopColor="#ffe9c7" stopOpacity="0"/></radialGradient>
   <linearGradient id={`${id}-knob`} x1="0" x2="1"><stop offset="0" stopColor="#7a5518"/><stop offset=".32" stopColor="#f2cd78"/><stop offset=".55" stopColor="#c9952e"/><stop offset="1" stopColor="#6e4c15"/></linearGradient>
  </defs>
  {/* bulb on its flex, hung close to the screen edge */}
  <g transform="translate(-10 0)">
  <line x1="34" y1="0" x2="34" y2="58" stroke="#141518" strokeWidth="3.6" strokeLinecap="round"/>
  <line x1="33.2" y1="0" x2="33.2" y2="58" stroke="#4a4c52" strokeWidth=".8" opacity=".7"/>
  <circle className="bulb-halo" cx="34" cy="104" r="46" fill={`url(#${id}-halo)`}/>
  <rect x="25" y="56" width="18" height="15" rx="2" fill={`url(#${id}-socket)`}/>
  <path d="M25 70 L43 70 L50 84 L18 84 Z" fill={`url(#${id}-socket)`}/>
  <path className="bulb-glass" d="M21 84 L47 84 C47 90 56 96 56 110 C56 124 46 134 34 134 C22 134 12 124 12 110 C12 96 21 90 21 84 Z" fill={`url(#${id}-glass-off)`} stroke="rgba(255,255,255,.28)" strokeWidth=".8"/>
  <path className="bulb-glass-lit" d="M21 84 L47 84 C47 90 56 96 56 110 C56 124 46 134 34 134 C22 134 12 124 12 110 C12 96 21 90 21 84 Z" fill={`url(#${id}-glass-on)`}/>
  <path className="bulb-filament" d="M31 86 L29 104 M37 86 L39 104 M29 104 C31 108 33 100 34 105 C35 100 37 108 39 104" fill="none" strokeWidth=".9" strokeLinecap="round"/>
  <path d="M18 100 C18 92 24 88 26 88" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.4" strokeLinecap="round"/>
  </g>
  {/* pull cord */}
  <g className="cord">
   <path ref={cord.path} fill="none" stroke="#b98a2e" strokeWidth="3.2" strokeLinecap="round"/>
   <path ref={cord.twist} fill="none" stroke="#6b4a14" strokeWidth="3.2" strokeDasharray="1.3 2.1" opacity=".65"/>
   <path ref={cord.shine} fill="none" stroke="#ffe7a8" strokeWidth=".8" strokeDasharray="2.1 1.3" opacity=".55"/>
   <path ref={cord.hit} className="cord-hit" fill="none" stroke="transparent" strokeWidth="22" {...cord.handlers}/>
   <g ref={cord.knob}>
    <g className="cord-knob" role="button" tabIndex={0} aria-pressed={on} aria-label={`${name} light ${on?'on':'off'}. Pull the cord to switch it ${on?'off':'on'}.`} {...cord.handlers} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();cord.tug()}}}>
     <circle r="20" cy="12" fill="transparent"/>
     <path d="M-4.5 0 L4.5 0 L8 20 Q8 23 5 23 L-5 23 Q-8 23 -8 20 Z" fill={`url(#${id}-knob)`}/>
     <rect x="-4.5" y="-1.5" width="9" height="2.5" rx="1" fill="#5d4112"/>
    </g>
   </g>
  </g>
 </svg>
}

export default function StageLights(){
 const [lights,setLights]=useState<Lights>({left:true,right:true}),[ready,setReady]=useState(false),[saving,setSaving]=useState(true);
 const root=useRef<HTMLDivElement>(null),current=useRef(lights);current.current=lights;

 // ?lights=on|left|right|off previews a setting without saving it.
 useEffect(()=>{const q=new URLSearchParams(location.search).get('lights');if(q&&['on','left','right','off'].includes(q)){setSaving(false);setLights({left:q==='on'||q==='left',right:q==='on'||q==='right'})}else try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&typeof v.left==='boolean'&&typeof v.right==='boolean')setLights(v)}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready&&saving)try{localStorage.setItem(KEY,JSON.stringify(lights))}catch{}},[lights,ready,saving]);

 // Light starts at the real glass centre, so it stays attached when the fixture is scaled.
 useEffect(()=>{const measure=()=>{const el=root.current;if(!el)return;for(const side of ['left','right'] as Side[]){const glass=el.querySelector('.bulb-'+side+' .bulb-glass');if(!glass)continue;const b=glass.getBoundingClientRect();if(!b.width)continue;el.style.setProperty('--'+side+'-x',b.left+b.width/2+'px');el.style.setProperty('--'+side+'-y',b.top+b.height/2+'px')}};measure();addEventListener('resize',measure);const t=setTimeout(measure,300);return()=>{removeEventListener('resize',measure);clearTimeout(t)}},[]);

 const toggle=(side:Side)=>{const next=!current.current[side];clickSound(next);setLights(l=>({...l,[side]:next}))};
 const sides=['left','right'] as Side[],anyOn=lights.left||lights.right;
 return <div ref={root} className="stage-lights" data-ready={ready} data-any={anyOn}>
  <div className="light-floor" aria-hidden="true"/>
  <div className="light-map" aria-hidden="true">{sides.map(side=><i key={side} className={`light-glow light-glow-${side}`} data-on={lights[side]}/>)}</div>
  <p className="lights-hint" aria-hidden={anyOn}>It&apos;s dark in here. Pull a cord at the top to switch on the light.</p>
  {sides.map(side=><Bulb key={side} side={side} on={lights[side]} onToggle={()=>toggle(side)}/>)}
 </div>
}
