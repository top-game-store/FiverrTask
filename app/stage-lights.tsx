'use client';
import {useEffect,useRef,useState} from 'react';

// Two ceiling spotlights in the top corners. Each throws a warm beam across the page at 45°:
// the left one down-right, the right one down-left. Click a lamp to switch it.
type Side='left'|'right';
type Lights={left:boolean;right:boolean};
const KEY='fiverrtask-lights';
const HALF_ANGLE=13*Math.PI/180;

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

function Fixture({side,on,onToggle}:{side:Side;on:boolean;onToggle:()=>void}){
 const id=`lamp-${side}`;
 return <button type="button" className={`lamp lamp-${side}`} data-on={on} aria-pressed={on} aria-label={`${side==='left'?'Left':'Right'} light ${on?'on':'off'}`} title={`${side==='left'?'Left':'Right'} light: click to switch ${on?'off':'on'}`} onClick={onToggle}>
  <svg viewBox="0 0 90 90" width="90" height="90" aria-hidden="true">
   <defs>
    <linearGradient id={`${id}-metal`} x1="0" y1="-10" x2="0" y2="10" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#5b5d63"/><stop offset=".35" stopColor="#2b2d32"/><stop offset=".7" stopColor="#17181c"/><stop offset="1" stopColor="#3a3c42"/></linearGradient>
    <linearGradient id={`${id}-plate`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a4c52"/><stop offset="1" stopColor="#1c1d21"/></linearGradient>
    <radialGradient id={`${id}-lens`} cx=".5" cy=".5" r=".6"><stop offset="0" stopColor="#fff8e8"/><stop offset=".45" stopColor="#ffd9a0"/><stop offset="1" stopColor="#c98a3c"/></radialGradient>
    <radialGradient id={`${id}-glass`} cx=".4" cy=".4" r=".7"><stop offset="0" stopColor="#6b6f78"/><stop offset="1" stopColor="#202227"/></radialGradient>
    <filter id={`${id}-bloom`} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3.2"/></filter>
   </defs>
   <rect x="13" y="0" width="28" height="6" rx="2" fill={`url(#${id}-plate)`}/>
   <rect x="25" y="5" width="4" height="12" rx="1.5" fill="#2a2c31"/>
   <g transform="translate(27 20) rotate(45)">
    <path d="M-4 -7 L6 -7 L6 7 L-4 7 Z" fill="#232428"/>
    <rect x="4" y="-9.5" width="27" height="19" rx="4" fill={`url(#${id}-metal)`}/>
    <rect x="9" y="-9.5" width="1.4" height="19" fill="#0e0f12" opacity=".7"/>
    <rect x="13" y="-9.5" width="1.4" height="19" fill="#0e0f12" opacity=".7"/>
    <path d="M30 -10 L37 -12.5 L37 12.5 L30 10 Z" fill="#1d1e22"/>
    <ellipse className="lamp-lens-off" cx="37.5" cy="0" rx="3.2" ry="12" fill={`url(#${id}-glass)`}/>
    <ellipse className="lamp-lens-bloom" cx="39" cy="0" rx="7" ry="15" fill="#ffd39a" filter={`url(#${id}-bloom)`}/>
    <ellipse className="lamp-lens-on" cx="37.5" cy="0" rx="3.2" ry="12" fill={`url(#${id}-lens)`}/>
    <circle cx="0" cy="0" r="5" fill="#3b3d43" stroke="#16171a" strokeWidth="1"/>
    <circle cx="0" cy="0" r="1.6" fill="#8a8d94"/>
   </g>
  </svg>
 </button>
}

export default function StageLights(){
 const [lights,setLights]=useState<Lights>({left:false,right:false}),[ready,setReady]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),root=useRef<HTMLDivElement>(null),state=useRef(lights),lens=useRef({left:{x:60,y:47},right:{x:0,y:47}});state.current=lights;
 // Beams start at the real lens centre, so they stay attached when the lamp is resized.
 useEffect(()=>{const measure=()=>{const el=root.current;if(!el)return;for(const side of ['left','right'] as Side[]){const lensEl=el.querySelector('.lamp-'+side+' .lamp-lens-off');if(!lensEl)continue;const b=lensEl.getBoundingClientRect(),p={x:b.left+b.width/2,y:b.top+b.height/2};lens.current[side]=p;el.style.setProperty('--'+side+'-x',p.x+'px');el.style.setProperty('--'+side+'-y',p.y+'px')}};measure();addEventListener('resize',measure);return()=>removeEventListener('resize',measure)},[]);
 // ?lights=on|left|right|off previews a setting without saving it.
 useEffect(()=>{const q=new URLSearchParams(location.search).get('lights');if(q&&['on','left','right','off'].includes(q)){setLights({left:q==='on'||q==='left',right:q==='on'||q==='right'});return}try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(v&&typeof v.left==='boolean'&&typeof v.right==='boolean')setLights(v)}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready)try{localStorage.setItem(KEY,JSON.stringify(lights))}catch{}},[lights,ready]);

 // Dust drifting through the beams, brightest on the beam's axis and near the lamp.
 const anyOn=lights.left||lights.right;
 useEffect(()=>{
  const el=canvas.current;if(!el||!anyOn)return;
  const ctx=el.getContext('2d');if(!ctx)return;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w=0,h=0,dpr=1,frame=0,last=performance.now();
  const resize=()=>{dpr=Math.min(2,devicePixelRatio||1);w=innerWidth;h=innerHeight;el.width=w*dpr;el.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)};resize();addEventListener('resize',resize);
  const origin=(side:Side)=>({x:lens.current[side].x,y:lens.current[side].y,dx:side==='left'?Math.SQRT1_2:-Math.SQRT1_2,dy:Math.SQRT1_2});
  const reach=()=>Math.hypot(w,h)*.85;
  type Mote={side:Side;x:number;y:number;vx:number;vy:number;r:number;phase:number};
  const spawn=(side:Side,anywhere=true):Mote=>{const o=origin(side),d=(anywhere?Math.random():.05+Math.random()*.2)*reach(),a=(Math.random()*2-1)*HALF_ANGLE*1.1,c=Math.cos(a),s=Math.sin(a),dx=o.dx*c-o.dy*s,dy=o.dx*s+o.dy*c;return {side,x:o.x+dx*d,y:o.y+dy*d,vx:(Math.random()-.5)*6,vy:(Math.random()-.3)*5,r:.5+Math.random()*1.5,phase:Math.random()*Math.PI*2}};
  const motes:Mote[]=[];for(const side of ['left','right'] as Side[])for(let i=0;i<90;i++)motes.push(spawn(side));
  const brightness=(m:Mote)=>{const o=origin(m.side),px=m.x-o.x,py=m.y-o.y,d=Math.hypot(px,py);if(d<20)return 0;const cos=(px*o.dx+py*o.dy)/d,ang=Math.acos(Math.min(1,cos));if(ang>HALF_ANGLE*1.15)return -1;const edge=Math.max(0,1-Math.pow(ang/(HALF_ANGLE*1.15),2.4)),fall=Math.max(0,1-d/reach());return edge*fall*fall};
  const draw=(now:number)=>{
   const dt=Math.min(.05,(now-last)/1000);last=now;ctx.clearRect(0,0,w,h);
   for(let i=0;i<motes.length;i++){const m=motes[i];if(!state.current[m.side])continue;
    if(!still){m.phase+=dt*.8;m.x+=(m.vx+Math.sin(m.phase)*3)*dt;m.y+=(m.vy+Math.cos(m.phase*.7)*2.5)*dt}
    const b=brightness(m);if(b<0||m.x<-10||m.y<-10||m.x>w+10||m.y>h+10){motes[i]=spawn(m.side,false);continue}
    const twinkle=.55+.45*Math.sin(m.phase*2.3+m.r*3),alpha=b*twinkle*.85;if(alpha<.02)continue;
    const g=ctx.createRadialGradient(m.x,m.y,0,m.x,m.y,m.r*2.4);g.addColorStop(0,`rgba(255,236,205,${alpha})`);g.addColorStop(1,'rgba(255,220,170,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(m.x,m.y,m.r*2.4,0,Math.PI*2);ctx.fill()}
   if(!still&&!document.hidden)frame=requestAnimationFrame(draw);
  };
  const wake=()=>{if(!document.hidden&&!still){cancelAnimationFrame(frame);last=performance.now();frame=requestAnimationFrame(draw)}};
  document.addEventListener('visibilitychange',wake);frame=requestAnimationFrame(draw);
  return()=>{cancelAnimationFrame(frame);removeEventListener('resize',resize);document.removeEventListener('visibilitychange',wake)};
 },[anyOn]);

 const toggle=(side:Side)=>{clickSound(!lights[side]);setLights(l=>({...l,[side]:!l[side]}))};
 return <div ref={root} className="stage-lights" data-left={lights.left} data-right={lights.right} data-any={anyOn}>
  <div className="stage-room-dim" aria-hidden="true"/>
  {(['left','right'] as Side[]).map(side=><div key={side} className={`stage-lit stage-lit-${side}`} data-on={lights[side]} aria-hidden="true"><i className="lit-cone"/><i className="beam-pool"/></div>)}
  {(['left','right'] as Side[]).map(side=><div key={side} className={`stage-beam stage-beam-${side}`} data-on={lights[side]} aria-hidden="true"><i className="beam-haze"/><i className="beam-core"/><i className="beam-spill"/></div>)}
  <canvas ref={canvas} className="stage-dust" aria-hidden="true"/>
  <Fixture side="left" on={lights.left} onToggle={()=>toggle('left')}/>
  <Fixture side="right" on={lights.right} onToggle={()=>toggle('right')}/>
 </div>
}
