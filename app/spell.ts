import nspell from 'nspell';

// Offline English spell checking. The Hunspell dictionary is copied to /dict at build time and
// loaded once in the background; after that every check is a synchronous lookup (well under a millisecond).

type Speller={correct:(w:string)=>boolean;suggest:(w:string)=>string[];add:(w:string)=>unknown;remove:(w:string)=>unknown};
export type Miss={start:number;end:number;word:string};

// Words a person adds are theirs alone: kept per account (or 'guest' when signed out), never shared with others.
let owner='guest',applied:string[]=[];
const personalKey=(o:string)=>'fiverrtask-spell-words:'+o;
let speller:Speller|null=null,loading:Promise<Speller|null>|null=null;
const known=new Map<string,boolean>();

export function personalWords(o=owner):string[]{try{const v=JSON.parse(localStorage.getItem(personalKey(o))||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}catch{return []}}
// Swap the previous person's words out of the speller and this person's in.
function applyPersonal(){
 if(!speller)return;
 for(const w of applied)speller.remove(w);
 applied=personalWords().filter(w=>!speller!.correct(w));for(const w of applied)speller.add(w);
 known.clear();
}
// Cloud sync hooks (see spell-sync.ts): told about each word added here, and merges words from elsewhere.
let onAdd:((word:string)=>void)|null=null;
export function setAddListener(fn:((word:string)=>void)|null){onAdd=fn}
// Adds `words` to o's list and returns the words this browser had that `words` lacks.
export function mergePersonal(o:string,words:string[]):string[]{
 const local=personalWords(o),union=[...new Set([...local,...words])].slice(-2000);
 if(union.length!==local.length)try{localStorage.setItem(personalKey(o),JSON.stringify(union))}catch{}
 if(o===owner)applyPersonal();
 const remote=new Set(words);return local.filter(w=>!remote.has(w));
}
export function setSpellOwner(o:string){if(o===owner)return;owner=o;applyPersonal()}

export function loadSpeller(){
 loading??=Promise.all(['/dict/en.aff','/dict/en.dic'].map(u=>fetch(u).then(r=>{if(!r.ok)throw Error(u);return r.text()})))
  .then(([aff,dic])=>{speller=nspell(aff,dic) as Speller;applied=[];applyPersonal();try{localStorage.removeItem('fiverrtask-spell-words')}catch{}return speller})
  .catch(()=>{loading=null;return null});
 return loading;
}
export const spellReady=()=>!!speller;

export function addWord(word:string){
 const list=personalWords();if(!list.includes(word)){list.push(word);try{localStorage.setItem(personalKey(owner),JSON.stringify(list.slice(-2000)))}catch{}}
 if(speller&&!speller.correct(word)){speller.add(word);applied.push(word)}onAdd?.(word);known.set(word,true);known.set(word.toLowerCase(),true);
}

function isCorrect(word:string){
 const hit=known.get(word);if(hit!==undefined)return hit;
 const ok=!!speller&&(speller.correct(word)||speller.correct(word.toLowerCase()));
 known.set(word,ok);return ok;
}

// Web addresses, emails and @handles are never spell-checked.
const SKIP=/(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|[@#]\w+/gi;
const WORD=/[A-Za-z][A-Za-z']*[A-Za-z]|[A-Za-z]/g;

// Misspelled words in `text`. `skip` holds lower-case words to leave alone (the rewriter's keywords, ignored words).
// The word the caret is still typing (caret at its end, nothing after it yet) is left alone until it's finished.
export function findMisses(text:string,skip:Set<string>,caret=-1):Miss[]{
 if(!speller||!text)return [];
 const blocked:[number,number][]=[];for(const m of text.matchAll(SKIP))blocked.push([m.index!,m.index!+m[0].length]);
 const out:Miss[]=[];
 for(const m of text.matchAll(WORD)){
  let word=m[0],start=m.index!;
  // trim quote marks used as quotes, not apostrophes
  while(word.endsWith("'")){word=word.slice(0,-1)}
  const end=start+word.length;
  if(word.length<2)continue;
  if(/\d/.test(text[start-1]||'')||/\d/.test(text[end]||''))continue;          // 2pm, 5th, v2
  if(word===word.toUpperCase())continue;                                       // acronyms: PDF, SEO
  if(/[a-z][A-Z]/.test(word))continue;                                         // brand casing: iPhone, WordPress
  if(skip.has(word.toLowerCase()))continue;
  if(blocked.some(([a,b])=>start<b&&end>a))continue;
  if(caret===end&&!/\S/.test(text[end]||''))continue;                          // still being typed
  if(!isCorrect(word)&&!isCorrect(word.replace(/'s$/,'')))out.push({start,end,word});
 }
 return out;
}

export function suggestions(word:string):string[]{
 if(!speller)return [];
 const cap=/^[A-Z]/.test(word),list=speller.suggest(word).slice(0,4);
 return cap?list.map(s=>s[0].toUpperCase()+s.slice(1)):list;
}
