'use client';
import {useState} from 'react';
import {validateOrderId} from '../lib/order-ids';
import {ArrowRight,UsersRound,FileSpreadsheet,Plus,X,CheckCheck} from 'lucide-react';
import {normalizeSheetUrl,safeSheetUrl} from '../lib/links';
import {SmoothCollapse} from './motion';
import {Project,day,cents,projectFinance,deadline,localDate} from '../lib/projects';
export const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
export const dateLabel=(p:Project)=>new Date(p.date+'T'+(p.time||'23:59:59')).toLocaleString('en-US',{month:'short',day:'numeric',...(p.time?{hour:'numeric',minute:'2-digit'}:{})});
const timeInput=(ms:number)=>{const d=new Date(ms);return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};
const dateTime=(date:string,time:string)=>new Date(`${date}T${time||'12:00'}`).getTime();
type Member={name:string;value:string};

export function ProjectForm({ownerId,ownerName,projects,onSave,busy,initial}:{ownerId:string;ownerName:string;projects:Project[];onSave:(p:Project)=>Promise<void>;busy:boolean;initial?:Project}){
 const start=initial?projectFinance(initial):null;
 const [amount,setAmount]=useState(start?String(start.total):''),[combined,setCombined]=useState(!!start?.members.length),[custom,setCustom]=useState(!!start?.custom),[error,setError]=useState('');
 const [members,setMembers]=useState<Member[]>(start?.members.length?start.members.map((name,i)=>({name,value:start.custom?String(start.memberShares[i]):''})):[{name:'',value:''}]);
 const total=Number(amount),valid=amount!==''&&Number.isFinite(total)&&total>=0,net=valid?cents(total*.8):0;
 const filled=combined?members.filter(m=>m.name.trim()):[];
 const equal=cents(net/(filled.length+1));
 const memberValues=filled.map(m=>custom?cents(Number(m.value)||0):equal);
 const mine=custom?cents(net-memberValues.reduce((a,b)=>a+b,0)):equal;
 const update=(i:number,patch:Partial<Member>)=>setMembers(list=>list.map((m,j)=>j===i?{...m,...patch}:m));
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setError('');
  const data=new FormData(e.currentTarget),client=String(data.get('client')).trim(),profile=String(data.get('profile')).trim();
  if(!client||!profile||!valid){setError('Enter a client, profile and total amount.');return}
  const names=filled.map(m=>m.name.trim()),seen=new Set([ownerName.trim().toLowerCase()]);
  if(combined&&!names.length){setError('Add at least one other member.');return}
  for(const n of names){const k=n.toLowerCase();if(seen.has(k)){setError(`"${n}" is listed twice or is your own name.`);return}seen.add(k)}
  if(names.length>20||names.some(n=>n.length>60)){setError('Use up to 20 members, with names under 60 characters.');return}
  if(custom&&filled.some(m=>m.value.trim()===''||!Number.isFinite(Number(m.value))||Number(m.value)<0)){setError('Enter a value for every member.');return}
  if(mine<0){setError(`Member values are ${money(-mine)} more than the ${money(net)} left after the fee.`);return}
  let sheetUrl='',orderId=initial?.orderId||'';
  try{if(!orderId)orderId=validateOrderId(String(data.get('orderId')||''),projects,initial?.id);sheetUrl=normalizeSheetUrl(String(data.get('sheetUrl')||''))}catch(e){setError((e as Error).message);return}
  const now=Date.now(),base:Project=initial??{id:now,ownerId,client,profile,price:0,date:'',time:'',status:'pending',extensions:0,createdAt:now};
  const p:Project={...base,ownerId,client,profile,sheetUrl,orderId,orderKey:orderId,totalAmount:total,price:mine,combined:names.length>0,collaborators:names,shares:custom&&names.length?memberValues:undefined,date:String(data.get('date')),time:String(data.get('time')||'')};
  if(!Number.isFinite(deadline(p))){setError('Choose a valid deadline.');return}
  if(initial?.status==='completed'){const at=dateTime(String(data.get('deliveryDate')),String(data.get('deliveryTime')||''));if(!Number.isFinite(at)){setError('Choose a valid delivery date.');return}p.completedAt=at}
  try{await onSave(p)}catch(e){setError(e instanceof Error?e.message:'Unable to save project.')}
 }
 return <form onSubmit={submit} className="project-form">
  <div className="form-grid"><label>Client name<input autoFocus name="client" required maxLength={80} autoComplete="off" defaultValue={initial?.client}/></label><label>Profile name<input name="profile" required maxLength={60} placeholder="e.g. Fiverr profile" autoComplete="off" defaultValue={initial?.profile}/></label></div>
  <div className="form-grid"><label>Total project amount (USD)<input name="totalAmount" type="number" required min="0" max="1000000000" step="0.01" value={amount} placeholder="0.00" onChange={e=>setAmount(e.target.value)}/></label><label>After 20% fee (USD)<input aria-label="Value after 20 percent fee" readOnly value={valid?money(net):''} placeholder="$0.00"/></label></div>
  <label>Combine project<select aria-label="Combine project" value={combined?'yes':'no'} onChange={e=>setCombined(e.target.value==='yes')}><option value="no">No</option><option value="yes">Yes</option></select></label>
  <SmoothCollapse open={combined}><div className="combine-fields">
   <div className="segmented split-mode" aria-label="How to split"><button type="button" aria-pressed={!custom} className={!custom?'selected':''} onClick={()=>setCustom(false)}>Split equally</button><button type="button" aria-pressed={custom} className={custom?'selected':''} onClick={()=>setCustom(true)}>Use custom value</button></div>
   <div className="member-rows"><span className="member-rows-label">Working with</span>{members.map((m,i)=><div className={'member-row'+(custom?' with-value':'')} key={i}>
    <input aria-label={`Member ${i+1} name`} value={m.name} maxLength={60} placeholder="Member name" onChange={e=>update(i,{name:e.target.value})}/>
    {custom&&<input aria-label={`Member ${i+1} value`} type="number" min="0" step="0.01" value={m.value} placeholder="0.00" onChange={e=>update(i,{value:e.target.value})}/>}
    {members.length>1&&<button type="button" className="icon-button member-remove" aria-label={`Remove member ${i+1}`} onClick={()=>setMembers(list=>list.filter((_,j)=>j!==i))}><X size={15}/></button>}
    {i===members.length-1&&members.length<20&&<button type="button" className="icon-button member-add" aria-label="Add another member" title="Add member" onClick={()=>setMembers(list=>[...list,{name:'',value:''}])}><Plus size={16}/></button>}
   </div>)}<small>{custom?'Values are after the fee. Whatever is left goes to you.':'Everyone gets an equal share after the fee.'}</small></div>
   <div className="split-preview"><div className="split-preview-head"><UsersRound size={16}/>{filled.length+1} people</div>
    <div className={'split-line mine'+(mine<0?' negative':'')}><span>{ownerName||'You'}<small>You</small></span><strong>{money(mine)}</strong></div>
    {filled.map((m,i)=><div className="split-line" key={i}><span>{m.name.trim()}</span><strong>{money(memberValues[i])}</strong></div>)}
   </div>
  </div></SmoothCollapse>
  <label>Order ID {initial?.orderId?<span>Can't be changed</span>:<span>Required</span>}<input name="orderId" required={!initial?.orderId} disabled={!!initial?.orderId} maxLength={81} placeholder="e.g. FO123456789" autoComplete="off" defaultValue={initial?.orderId}/></label>
  <label>Sheet link <span>Optional</span><input name="sheetUrl" type="url" maxLength={2048} placeholder="https://docs.google.com/spreadsheets/..." autoComplete="off" defaultValue={initial?.sheetUrl}/></label>
  <div className="form-grid"><label>Deadline date<input name="date" type="date" required defaultValue={initial?.date??day(3)}/></label><label>Time <span>Optional</span><input name="time" type="time" defaultValue={initial?.time}/></label></div>
  {initial?.status==='completed'&&<div className="form-grid"><label>Delivery date<input name="deliveryDate" type="date" required defaultValue={localDate(new Date(initial.completedAt??deadline(initial)))}/></label><label>Delivery time<input name="deliveryTime" type="time" defaultValue={timeInput(initial.completedAt??deadline(initial))}/></label></div>}
  <small className="form-note">No time selected: deadline ends at 11:59 PM.</small>
  {error&&<p className="form-error" role="alert">{error}</p>}
  <button className="primary full" disabled={busy} type="submit">{busy?'Saving...':initial?'Save changes':'Add project'}<ArrowRight size={16}/></button>
 </form>
}

export function CompleteForm({project,onSave,busy}:{project:Project;onSave:(completedAt:number)=>Promise<void>;busy:boolean}){
 const now=Date.now(),[date,setDate]=useState(localDate(new Date(now))),[time,setTime]=useState(timeInput(now)),[error,setError]=useState('');
 async function submit(e:React.FormEvent){e.preventDefault();setError('');const at=dateTime(date,time);if(!Number.isFinite(at)){setError('Choose a valid delivery date.');return}try{await onSave(at)}catch(e){setError(e instanceof Error?e.message:'Unable to complete the project.')}}
 return <form onSubmit={submit} className="complete-form"><div className="completion-value"><span>Project value</span><strong>{money(projectFinance(project).share)}</strong></div><div className="form-grid"><label>Delivery date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label><label>Time <span>Optional</span><input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label></div><small className="form-note">Counts toward the month of this delivery date.</small>{error&&<p className="form-error" role="alert">{error}</p>}<button className="primary full" disabled={busy} type="submit"><CheckCheck size={18}/>{busy?'Saving...':'Mark completed'}</button></form>
}

export function FinanceDetails({project,ownerName}:{project:Project;ownerName:string}){const f=projectFinance(project);return <div className="finance-details"><h2>{project.client}</h2><p>{project.profile}</p>{project.orderId&&<p className="order-id">Order #{project.orderId}</p>}{safeSheetUrl(project.sheetUrl)&&<a className="details-sheet" href={safeSheetUrl(project.sheetUrl)} target="_blank" rel="noopener noreferrer"><FileSpreadsheet size={16}/>Open sheet</a>}<dl><div><dt>Total amount</dt><dd>{money(f.total)}</dd></div><div><dt>Platform fee (20%)</dt><dd>-{money(f.fee)}</dd></div><div><dt>After fee</dt><dd>{money(f.net)}</dd></div><div><dt>Split between</dt><dd>{f.people} {f.people===1?'person':'people'}{f.members.length>0&&` · ${f.custom?'custom':'equal'}`}</dd></div><div className="finance-total"><dt>Your share</dt><dd>{money(f.share)}</dd></div></dl>{f.members.length>0&&<div className="finance-members"><h3>Working together</h3>{[ownerName||'Project owner',...f.members].map((name,i)=><div key={i}><span>{name}{i===0&&<small>Owner</small>}</span><strong>{money(i===0?f.share:f.memberShares[i-1])}</strong></div>)}</div>}</div>}
