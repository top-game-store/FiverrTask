export type Project = {id:number;ownerId?:string;client:string;profile:string;sheetUrl?:string;orderId?:string;orderKey?:string;price:number;totalAmount?:number;combined?:boolean;collaborators?:string[];shares?:number[];date:string;time:string;status:'pending'|'completed';extensions:number;createdAt?:number;completedAt?:number};
export const cents=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
export function collaboratorNames(value:string,self=''){const names=value.split(',').map(n=>n.trim()).filter(Boolean);const seen=new Set<string>(self?[self.trim().toLowerCase()]:[]);return names.filter(n=>{const key=n.toLowerCase();if(seen.has(key))return false;seen.add(key);return true})}
// Custom shares are what each member receives after the fee; the owner keeps whatever is left.
export function customShares(p:Pick<Project,'combined'|'collaborators'|'shares'>,members:string[]){return p.combined&&Array.isArray(p.shares)&&p.shares.length===members.length&&p.shares.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)?p.shares.map(cents):null}
export function projectFinance(p:Pick<Project,'price'|'totalAmount'|'combined'|'collaborators'|'shares'>){const total=p.totalAmount??p.price;const members=p.combined&&Array.isArray(p.collaborators)?p.collaborators.filter(n=>typeof n==='string'&&n.trim()):[];const net=cents(total*.8),people=members.length+1;const custom=customShares(p,members);const equal=cents(net/people);const memberShares=custom??members.map(()=>equal);const share=custom?cents(net-memberShares.reduce((a,b)=>a+b,0)):equal;return {total,fee:cents(total*.2),net,people,members,share,memberShares,custom:!!custom}}
export function localDate(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
export function day(n:number){const d=new Date();d.setDate(d.getDate()+n);return localDate(d)}
export function deadline(p:Pick<Project,'date'|'time'>){return new Date(`${p.date}T${p.time||'23:59:59'}`).getTime()}
export function timeParts(ms:number){let seconds=Math.floor(Math.abs(ms)/1000);const days=Math.floor(seconds/86400);seconds%=86400;const hours=Math.floor(seconds/3600);seconds%=3600;return {days,hours,minutes:Math.floor(seconds/60),seconds:seconds%60,overdue:ms<0}}
export function urgency(p:Project,now:number){if(p.status==='completed')return 'done';const ms=deadline(p)-now;return ms<0?'overdue':ms<86400000?'critical':ms<3*86400000?'soon':'normal'}
export function extendProject(p:Project,mode:string,days:number,date:string,time:string){let nextDate=date;if(mode==='days'){if(!Number.isInteger(days)||days<1||days>3650)throw Error('Enter between 1 and 3650 days.');const d=new Date(`${p.date}T12:00:00`);d.setDate(d.getDate()+days);nextDate=localDate(d);time=p.time}const next={...p,date:nextDate,time,extensions:p.extensions+1};if(!Number.isFinite(deadline(next))||deadline(next)<=deadline(p))throw Error('Choose a deadline later than the current one.');return next}
export function rescheduleProject(p:Project,date:string,now=Date.now()){if(p.status!=='pending')throw Error('Only active projects can be rescheduled.');if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Choose a valid date.');const check=new Date(date+'T12:00:00');if(!Number.isFinite(check.getTime())||localDate(check)!==date)throw Error('Choose a valid date.');const next={...p,date};if(deadline(next)<=now)throw Error('That deadline is already in the past. Choose a future day.');return {...next,extensions:p.extensions+(date!==p.date&&deadline(next)>deadline(p)?1:0)}}


export type MonthKey={year:number;month:number};
export type MonthSummary={start:number;end:number;added:Project[];completed:Project[];open:Project[];projects:Project[];addedValue:number;completedValue:number;openValue:number;totalValue:number};

const sum=(list:Project[])=>Math.round(list.reduce((s,p)=>s+projectFinance(p).share,0)*100)/100;
// When the project was added: createdAt, else the id (Date.now() at creation), else its deadline.
export function addedAt(p:Project){return p.createdAt??(p.id>1e12?p.id:deadline(p))}
// When the project was finished: completedAt, else its deadline for legacy records.
export function finishedAt(p:Project){return p.status==='completed'?p.completedAt??deadline(p):Infinity}
export function monthKey(time:number):MonthKey{const d=new Date(time);return {year:d.getFullYear(),month:d.getMonth()}}
export function shiftMonth(m:MonthKey,by:number):MonthKey{const d=new Date(m.year,m.month+by,1);return {year:d.getFullYear(),month:d.getMonth()}}
export function sameMonth(a:MonthKey,b:MonthKey){return a.year===b.year&&a.month===b.month}
export function monthLabel(m:MonthKey){return new Date(m.year,m.month,1).toLocaleDateString('en-US',{month:'long',year:'numeric'})}

// Figures for one calendar month: work completed inside it, work still open when it ended, and their total.
// For the current month, "open" is measured at `now`, so it matches today's in-progress list.
export function monthSummary(projects:Project[],m:MonthKey,now=Date.now()):MonthSummary{
  const start=new Date(m.year,m.month,1).getTime(),end=new Date(m.year,m.month+1,1).getTime();
  const at=Math.min(end,now);
  const added=projects.filter(p=>addedAt(p)>=start&&addedAt(p)<end);
  const completed=projects.filter(p=>{const t=finishedAt(p);return t>=start&&t<end});
  const open=projects.filter(p=>addedAt(p)<at&&finishedAt(p)>=at);
  const completedValue=sum(completed),openValue=sum(open);
  return {start,end,added,completed,open,projects:[...open,...completed],addedValue:sum(added),completedValue,openValue,totalValue:Math.round((completedValue+openValue)*100)/100};
}

// Every month from the first project up to the current one, newest first.
export function projectMonths(projects:Project[],now=Date.now()):MonthKey[]{
  const current=monthKey(now);let first=current;
  for(const p of projects){const k=monthKey(Math.min(addedAt(p),finishedAt(p)));if(k.year<first.year||k.year===first.year&&k.month<first.month)first=k}
  const list:MonthKey[]=[];for(let m=current;;m=shiftMonth(m,-1)){list.push(m);if(sameMonth(m,first)||list.length>240)break}
  return list;
}
