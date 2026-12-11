export type RewritePart={text:string;original?:string};
const escapeRegex=(k:string)=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function cleanKeywords(keywords:string[]){return [...new Set(keywords.map(k=>k.trim()).filter(Boolean))].sort((a,b)=>b.length-a.length)}
export function keywordPattern(keywords:string[]){return new RegExp(cleanKeywords(keywords).map(escapeRegex).join('|')||'(?!)','gi')}
// Hyphenate a matched keyword, plus every other keyword nested inside it (email + mail -> e-m-ail).
function hyphenate(match:string,keywords:string[],random:boolean){
  const lower=match.toLowerCase(),cuts=new Set<number>();
  for(const k of keywords){
    const key=k.toLowerCase();if(key==='@'||key.length<2)continue;
    for(let at=lower.indexOf(key);at!==-1;at=lower.indexOf(key,at+1)){
      const pos=random?Math.floor(Math.random()*(key.length-1))+1:1;cuts.add(at+pos);
    }
  }
  if(!cuts.size)cuts.add(1);
  let out='',last=0;
  for(const cut of [...cuts].sort((a,b)=>a-b)){if(cut<=0||cut>=match.length)continue;out+=match.slice(last,cut)+'-';last=cut}
  return out+match.slice(last);
}
export function rewriteMessage(text:string,keywords:string[],random=false,preserveUrls=true,skip:string[]=[]){const found:string[]=[],parts:RewritePart[]=[];const list=cleanKeywords(keywords);const pattern=keywordPattern(list);const output=text.split(/(https?:\/\/[^\s]+)/gi).map(part=>{if(preserveUrls&&/^https?:\/\//i.test(part)){parts.push({text:part});return part}let cursor=0;const rewritten=part.replace(pattern,(match,offset:number)=>{if(offset>cursor)parts.push({text:part.slice(cursor,offset)});if(skip.includes(match.toLowerCase())){parts.push({text:match});cursor=offset+match.length;return match}found.push(match.toLowerCase());const replacement=match==='@'?'AT':hyphenate(match,list.filter(k=>!skip.includes(k.toLowerCase())||k.toLowerCase()===match.toLowerCase()),random);parts.push({text:replacement,original:match});cursor=offset+match.length;return replacement});if(cursor<part.length)parts.push({text:part.slice(cursor)});return rewritten}).join('');return {text:output,found:[...new Set(found)],count:found.length,parts}}
export function contactWarnings(text:string){return [...(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(text)?['Email address detected']:[]),...(/(?:\+?\d[\d ()-]{5,}\d)/.test(text)?['Possible phone number detected']:[])]}
