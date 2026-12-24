'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {BookPlus,EyeOff} from 'lucide-react';
import {syncSpelling} from './spell-sync';
import {addWord,findMisses,loadSpeller,setSpellOwner,spellReady,suggestions,type Miss} from './spell';

// A textarea that underlines misspelled words, Grammarly-style, with suggestions on click.
// The underlines are drawn on a mirror layer behind the (transparent) textarea, laid out exactly like it.
type Props={value:string;onChange:(text:string)=>void;onKeyDown?:React.KeyboardEventHandler<HTMLTextAreaElement>;skip:string[];enabled:boolean;owner:string;cloud?:boolean}&Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>,'value'|'onChange'|'onKeyDown'>;

// Layout properties copied from the textarea so the mirror's text wraps at the same places.
const MIRROR=['boxSizing','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','wordSpacing','textIndent','textTransform','whiteSpace','overflowWrap','wordBreak','tabSize'] as const;

export default function SpellField({value,onChange,onKeyDown,skip,enabled,owner,cloud=false,...rest}:Props){
 const area=useRef<HTMLTextAreaElement>(null),mirror=useRef<HTMLDivElement>(null),pop=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(spellReady()),[caret,setCaret]=useState(-1),[ignored,setIgnored]=useState<string[]>([]),[version,setVersion]=useState(0);
 const [open,setOpen]=useState<null|{miss:Miss;list:string[];x:number;y:number}>(null);

 useEffect(()=>{if(enabled&&!ready)loadSpeller().then(s=>{if(s)setReady(true)})},[enabled,ready]);
 // Each account has its own added words; switching account swaps them.
 useEffect(()=>{setSpellOwner(owner);setVersion(v=>v+1)},[owner,ready]);
 // Signed in (and verified): the added words are also kept in Firebase and follow the person between devices.
 useEffect(()=>{if(!cloud||owner==='guest')return;try{return syncSpelling(owner,()=>setVersion(v=>v+1))}catch{}},[cloud,owner]);
 const skipSet=useMemo(()=>new Set([...skip,...ignored].map(w=>w.toLowerCase())),[skip,ignored]);
 const misses=useMemo(()=>enabled&&ready?findMisses(value,skipSet,caret):[],[enabled,ready,value,skipSet,caret,version]);

 // Keep the mirror's box, font and scroll in step with the textarea.
 useLayoutEffect(()=>{
  const a=area.current,m=mirror.current;if(!a||!m)return;
  const sync=()=>{const cs=getComputedStyle(a);for(const k of MIRROR)(m.style as unknown as Record<string,string>)[k]=cs[k] as string;
   m.style.width=a.offsetWidth+'px';m.style.height=a.offsetHeight+'px';m.style.top=a.offsetTop+'px';m.style.left=a.offsetLeft+'px';m.scrollTop=a.scrollTop};
  sync();const ro=new ResizeObserver(sync);ro.observe(a);return()=>ro.disconnect();
 },[enabled]);
 useLayoutEffect(()=>{if(mirror.current&&area.current)mirror.current.scrollTop=area.current.scrollTop},[value,misses]);

 // Close the suggestions on Escape or a press elsewhere; they also go stale if the text changes under them.
 useEffect(()=>{if(!open)return;
  const away=(e:PointerEvent)=>{if(!pop.current?.contains(e.target as Node)&&e.target!==area.current)setOpen(null)};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(null)};
  addEventListener('pointerdown',away,true);addEventListener('keydown',key);
  return()=>{removeEventListener('pointerdown',away,true);removeEventListener('keydown',key)}},[open]);
 useEffect(()=>{if(open&&value.slice(open.miss.start,open.miss.end)!==open.miss.word)setOpen(null)},[value,open]);

 const track=()=>{const a=area.current;if(a)setCaret(a.selectionStart===a.selectionEnd?a.selectionStart:-1)};
 // A click (or caret move) inside an underlined word opens its suggestions under the word.
 const hover=useRef({timer:0,close:0,over:-1});
 const openAt=(i:number)=>{
  clearTimeout(hover.current.close); // a pending hover-close must not shut the menu just opened
  const mark=mirror.current?.querySelector<HTMLElement>(`mark[data-i="${i}"]`);if(!mark||!misses[i])return;
  if(open&&open.miss.start===misses[i].start)return;
  const r=mark.getBoundingClientRect();
  setOpen({miss:misses[i],list:suggestions(misses[i].word),x:Math.min(r.left,innerWidth-250),y:r.bottom+6});
 };
 const inspect=()=>{
  const a=area.current;if(!a||a.selectionStart!==a.selectionEnd){setOpen(null);return}
  const at=a.selectionStart,i=misses.findIndex(m=>at>=m.start&&at<=m.end);
  if(i<0){setOpen(null);return}
  openAt(i);
 };
 // Hovering an underlined word shows its suggestions after a moment; they stay while the pointer is on the word or the menu.
 const keepOpen=()=>{clearTimeout(hover.current.close)};
 const closeSoon=()=>{clearTimeout(hover.current.close);hover.current.close=window.setTimeout(()=>setOpen(null),260)};
 useEffect(()=>()=>{clearTimeout(hover.current.timer);clearTimeout(hover.current.close)},[]);
 const onMove=(e:React.MouseEvent<HTMLTextAreaElement>)=>{
  const marks=mirror.current?.querySelectorAll<HTMLElement>('mark');let found=-1;
  marks?.forEach(m=>{for(const r of m.getClientRects())if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top-2&&e.clientY<=r.bottom+3)found=Number(m.dataset.i)});
  e.currentTarget.style.cursor=found>=0?'pointer':'';
  const h=hover.current;if(found===h.over)return;h.over=found;clearTimeout(h.timer);
  if(found>=0){keepOpen();h.timer=window.setTimeout(()=>openAt(found),140)}else if(open)closeSoon();
 };
 const replace=(m:Miss,word:string)=>{
  onChange(value.slice(0,m.start)+word+value.slice(m.end));setOpen(null);
  requestAnimationFrame(()=>{const a=area.current;if(!a)return;a.focus();a.setSelectionRange(m.start+word.length,m.start+word.length);track()});
 };

 // Mirror content: plain text with the misspelled words wrapped in <mark>. A trailing newline needs a character after it to show.
 const pieces:React.ReactNode[]=[];let pos=0;
 misses.forEach((m,i)=>{pieces.push(value.slice(pos,m.start),<mark key={m.start+m.word} data-i={i} data-open={open?.miss.start===m.start||undefined}>{value.slice(m.start,m.end)}</mark>);pos=m.end});
 pieces.push(value.slice(pos),'\u200b');

 return <div className="spell-field">
  {enabled&&<div ref={mirror} className="spell-mirror" aria-hidden="true">{pieces}</div>}
  <textarea ref={area} {...rest} spellCheck={!enabled} value={value}
   onChange={e=>{onChange(e.target.value);setCaret(e.target.selectionStart)}}
   onKeyDown={onKeyDown} onKeyUp={e=>{track();if(e.key.startsWith('Arrow'))inspect()}} onClick={()=>{track();requestAnimationFrame(inspect)}}
   onBlur={()=>setCaret(-1)} onMouseMove={onMove} onMouseLeave={e=>{hover.current.over=-1;clearTimeout(hover.current.timer);e.currentTarget.style.cursor='';if(open)closeSoon()}} onScroll={e=>{if(mirror.current)mirror.current.scrollTop=e.currentTarget.scrollTop;setOpen(null)}}/>
  {/* in a portal: a transformed ancestor would otherwise shift a fixed-position popup */}
  {open&&createPortal(<div ref={pop} className="spell-pop" role="menu" onMouseEnter={keepOpen} onMouseLeave={closeSoon} style={{left:open.x,top:open.y}}>
   {open.list.length?<div className="spell-choices">{open.list.map(s=><button key={s} role="menuitem" onClick={()=>replace(open.miss,s)}>{s}</button>)}</div>:<p>No suggestions</p>}
   <div className="spell-more">
    <button role="menuitem" onClick={()=>{addWord(open.miss.word);setVersion(v=>v+1);setOpen(null)}}><BookPlus size={14}/>Add to dictionary</button>
    <button role="menuitem" onClick={()=>{setIgnored(l=>[...l,open.miss.word]);setOpen(null)}}><EyeOff size={14}/>Ignore</button>
   </div>
  </div>,document.body)}
 </div>;
}
