'use client';
import {useEffect,useRef} from 'react';

// Tiny moths that turn up around the lit bulbs, and fireflies that drift over the page in the dark.
// Two canvases: `glow` sits inside the light map, so a firefly's light uncovers the page beneath it;
// `bodies` sits on top and draws the insects themselves.

type Moth={bulb:number;angle:number;spin:number;radius:number;target:number;size:number;age:number;life:number;flap:number;x:number;y:number;leaving:number;dir:number};
// depth: 1 is near the screen (bigger, brighter), smaller values are further away.
type Fly={x:number;y:number;vx:number;vy:number;tx:number;ty:number;depth:number;wait:number;phase:number;pattern:number[][];glow:number;bob:number};

const MAX_MOTHS=5,FLY_DENSITY=1/45000;
const rand=(a:number,b:number)=>a+Math.random()*(b-a);
// Firefly flashes, as [time, brightness] keyframes in seconds: most give one quick flash,
// some a double flash, a few glow slowly. Between flashes they are dark.
const PATTERNS=[
 [[0,0],[.12,1],[.26,1],[.62,0]],
 [[0,0],[.1,1],[.2,.9],[.38,0],[.55,0],[.65,1],[.75,.9],[1.05,0]],
 [[0,0],[.5,.85],[1.1,1],[2,0]],
];
function pick(){const p=Math.random();return PATTERNS[p<.55?0:p<.85?1:2]}
function sample(k:number[][],t:number){for(let i=1;i<k.length;i++)if(t<=k[i][0]){const [t0,v0]=k[i-1],[t1,v1]=k[i],u=(t-t0)/(t1-t0);return v0+(v1-v0)*u*u*(3-2*u)}return 0}

export default function NightLife({on,glow}:{on:boolean;glow:React.RefObject<HTMLCanvasElement|null>}){
 const bodies=useRef<HTMLCanvasElement>(null),lit=useRef(on);lit.current=on;
 useEffect(()=>{
  const g=glow.current,b=bodies.current;if(!g||!b)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const gc=g.getContext('2d'),bc=b.getContext('2d');if(!gc||!bc)return;
  let w=0,h=0,dpr=1,frame=0,timer=0,last=performance.now(),dark=0,offFor=0;
  const moths:Moth[]=[],flies:Fly[]=[];let bulbs:{x:number;y:number}[]=[],seen=0,nextMoth=rand(.5,2);
  const newFly=():Fly=>{const x=rand(0,w),y=rand(0,h);return {x,y,vx:0,vy:0,tx:x,ty:y,depth:rand(.45,1),wait:rand(0,2.5),phase:-1,pattern:pick(),glow:0,bob:rand(0,9)}};
  const size=()=>{dpr=Math.min(2,devicePixelRatio||1);w=innerWidth;h=innerHeight;
   for(const c of [g,b]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
   const want=Math.max(16,Math.min(36,Math.round(w*h*FLY_DENSITY)));while(flies.length<want)flies.push(newFly());flies.length=want};
  const findBulbs=()=>{bulbs=[...document.querySelectorAll('.bulb-glass')].map(e=>e.getBoundingClientRect()).filter(r=>r.width).map(r=>({x:r.left+r.width/2,y:r.top+r.height/2}))};
  size();findBulbs();addEventListener('resize',size);

  const step=(dt:number,now:number)=>{
   // `dark` eases between 0 (lights on) and 1 (lights off) so insects don't pop in or out.
   dark+=((lit.current?0:1)-dark)*Math.min(1,dt*(lit.current?4:1.2));
   if((seen+=dt)>1){seen=0;findBulbs()}
   // Moths: now and then one arrives, circles a bulb erratically, darts off and comes back, then leaves.
   if(lit.current&&bulbs.length&&(nextMoth-=dt)<=0&&moths.length<MAX_MOTHS){
    nextMoth=rand(1.2,4.5);const bulb=Math.floor(Math.random()*bulbs.length),from=rand(-.6,.6)+(Math.random()<.5?0:Math.PI);
    moths.push({bulb,angle:from,spin:rand(4,8)*(Math.random()<.5?-1:1),radius:rand(140,240),target:rand(7,22),size:rand(1.1,1.9),age:0,life:rand(5,13),flap:rand(0,9),x:0,y:0,leaving:0,dir:from})}
   for(let i=moths.length-1;i>=0;i--){const m=moths[i],c=bulbs[m.bulb]||bulbs[0];if(!c){moths.splice(i,1);continue}
    m.age+=dt;m.flap+=dt*rand(38,52);
    if(!lit.current||m.age>m.life)m.leaving+=dt;
    if(m.leaving){m.radius+=dt*rand(140,220)}else{
     if(Math.random()<dt*.5)m.target=Math.random()<.25?rand(30,70):rand(6,22); // a sudden dart out, or back in close
     if(Math.random()<dt*.7)m.spin*=-rand(.7,1.2);
     m.radius+=(m.target-m.radius)*Math.min(1,dt*rand(2,5))}
    m.angle+=m.spin*dt*(1+rand(-.6,.6))*Math.min(1,18/Math.max(m.radius,8));
    const jx=rand(-1.4,1.4),jy=rand(-1.4,1.4);
    m.x=c.x+Math.cos(m.angle)*m.radius+jx;m.y=c.y+Math.sin(m.angle)*m.radius*.75+jy;
    if(m.leaving>1.6||m.x<-20||m.y<-20||m.x>w+20||m.y>h+20)moths.splice(i,1)}
   // Fireflies: soon after the lights go out the first one or two appear, then more join every second or so.
   offFor=lit.current?0:offFor+dt;
   const awake=offFor<1.5?0:Math.min(flies.length,2+Math.floor((offFor-1.5)/1.1));
   flies.forEach((f,i)=>{if(i>=awake&&f.phase<0)f.wait=Math.max(f.wait,rand(.1,.9))});
   for(const f of flies){
    // Slow, drifting flight towards a loose goal that keeps changing; they hover and bob, and rise a little while lit.
    if(Math.hypot(f.tx-f.x,f.ty-f.y)<20||Math.random()<dt*.15){f.tx=f.x+rand(-160,160);f.ty=f.y+rand(-90,90)}
    const sp=(9+12*f.depth),ax=(f.tx-f.x),ay=(f.ty-f.y),d=Math.hypot(ax,ay)||1;
    f.vx+=(ax/d*sp-f.vx)*dt*.8;f.vy+=(ay/d*sp*.7-f.vy)*dt*.8;
    f.bob+=dt*rand(1.6,2.4);
    f.x+=f.vx*dt;f.y+=(f.vy+Math.sin(f.bob)*6-f.glow*10)*dt;
    const pad=40;if(f.x<-pad){f.x=w+pad;f.tx=f.x}if(f.x>w+pad){f.x=-pad;f.tx=f.x}if(f.y<-pad){f.y=h+pad;f.ty=f.y}if(f.y>h+pad){f.y=-pad;f.ty=f.y}
    const end=f.pattern[f.pattern.length-1][0];
    if(f.phase<0){if((f.wait-=dt)<=0){f.phase=0;if(Math.random()<.25)f.pattern=pick()}}
    else{f.phase+=dt;if(f.phase>end){f.phase=-1;f.wait=rand(1,3.2)}}
    f.glow=f.phase<0?0:sample(f.pattern,f.phase)}
  };

  const draw=()=>{
   gc.setTransform(dpr,0,0,dpr,0,0);bc.setTransform(dpr,0,0,dpr,0,0);gc.clearRect(0,0,w,h);bc.clearRect(0,0,w,h);
   if(dark>.01)for(const f of flies){const a=f.glow*dark*(.45+.55*f.depth);if(a<.01)continue;const z=f.depth;
    // The light it throws on the page (inside the light map: this is how much of the page shows).
    const r=(50+60*z)*(.7+.3*f.glow),lg=gc.createRadialGradient(f.x,f.y,0,f.x,f.y,r);
    lg.addColorStop(0,`rgba(255,226,170,${.9*a})`);lg.addColorStop(.15,`rgba(247,204,140,${.55*a})`);lg.addColorStop(.5,`rgba(241,194,123,${.17*a})`);lg.addColorStop(1,'rgba(241,194,123,0)');
    gc.fillStyle=lg;gc.beginPath();gc.arc(f.x,f.y,r,0,Math.PI*2);gc.fill();
    // The insect: a soft bloom, the glowing tail (a small oval along its flight), and its dark head in front.
    const hr=7*z,bg=bc.createRadialGradient(f.x,f.y,0,f.x,f.y,hr);
    bg.addColorStop(0,`rgba(250,214,150,${.45*a})`);bg.addColorStop(1,'rgba(241,194,123,0)');
    bc.fillStyle=bg;bc.beginPath();bc.arc(f.x,f.y,hr,0,Math.PI*2);bc.fill();
    const ang=Math.atan2(f.vy,f.vx);bc.save();bc.translate(f.x,f.y);bc.rotate(ang);
    bc.fillStyle=`rgba(255,247,222,${a})`;bc.beginPath();bc.ellipse(0,0,1.5*z+.3,.85*z+.25,0,0,Math.PI*2);bc.fill();
    bc.fillStyle=`rgba(36,26,16,${Math.min(1,a*1.4)})`;bc.beginPath();bc.ellipse(1.9*z+.4,0,1.1*z+.2,.75*z+.2,0,0,Math.PI*2);bc.fill();
    bc.restore()}
   for(const m of moths){const fade=Math.min(1,m.age/.25)*(m.leaving?Math.max(0,1-m.leaving/1.6):1)*(1-dark);if(fade<.02)continue;
    const flap=Math.abs(Math.sin(m.flap)),s=m.size;
    // Its shadow on the page, thrown away from the bulb: further from the bulb means bigger and softer.
    const L=bulbs[m.bulb]||bulbs[0];if(L){const dx=m.x-L.x,dy=m.y-L.y,dist=Math.hypot(dx,dy),sx=m.x+dx*.9,sy=m.y+dy*.9+4,sr=s*(2.2+dist/26);
     const sg=bc.createRadialGradient(sx,sy,0,sx,sy,sr);sg.addColorStop(0,`rgba(14,10,6,${.42*fade})`);sg.addColorStop(.55,`rgba(14,10,6,${.2*fade})`);sg.addColorStop(1,"rgba(14,10,6,0)");
     bc.save();bc.translate(sx,sy);bc.rotate(Math.atan2(dy,dx));bc.scale(1,.55+.45*flap);bc.translate(-sx,-sy);bc.fillStyle=sg;bc.beginPath();bc.arc(sx,sy,sr,0,Math.PI*2);bc.fill();bc.restore()}
    bc.save();bc.translate(m.x,m.y);bc.rotate(m.angle+Math.PI/2*(m.spin>0?1:-1));
    // Lit by the bulb: bright near it, dimmer as it strays.
    const lit=Math.max(.35,Math.min(1,1.25-m.radius/90));
    bc.fillStyle=`rgba(255,238,206,${.9*fade*lit})`;
    bc.beginPath();bc.ellipse(0,0,s*.55,s*1.25,0,0,Math.PI*2);bc.fill();
    bc.fillStyle=`rgba(255,244,222,${.42*fade*lit})`;
    bc.beginPath();bc.ellipse(-s*.9,0,s*(.35+1.05*flap),s*.8,.3,0,Math.PI*2);bc.ellipse(s*.9,0,s*(.35+1.05*flap),s*.8,-.3,0,Math.PI*2);bc.fill();
    bc.restore()}
  };

  const loop=(now:number)=>{
   const dt=Math.min(.05,(now-last)/1000);last=now;
   // Hidden (light theme, small screen) or in a background tab: check again later instead of animating.
   if(document.hidden||b.getClientRects().length===0){timer=window.setTimeout(()=>{last=performance.now();frame=requestAnimationFrame(loop)},600);return}
   step(dt,now);draw();frame=requestAnimationFrame(loop)};
  frame=requestAnimationFrame(loop);
  return()=>{cancelAnimationFrame(frame);clearTimeout(timer);removeEventListener('resize',size)};
 },[glow]);
 return <canvas ref={bodies} className="night-life" aria-hidden="true"/>;
}
