import {arrayUnion,doc,onSnapshot,serverTimestamp,setDoc} from 'firebase/firestore';
import {services} from '../lib/firebase';
import {mergePersonal,setAddListener} from './spell';

// Keeps a signed-in person's added spelling words in Firestore (users/{uid}/settings/spelling),
// so they follow them to every device. Words only ever get added, so a union is always safe:
// remote words are merged into this browser's list, and words this browser had first are uploaded once.
export function syncSpelling(uid:string,changed:()=>void){
 const ref=doc(services().db,'users',uid,'settings','spelling');
 const push=(words:string[])=>{if(words.length)setDoc(ref,{words:arrayUnion(...words),updatedAt:serverTimestamp()},{merge:true}).catch(()=>{})};
 setAddListener(word=>push([word]));
 let first=true;
 const stop=onSnapshot(ref,snap=>{
  const raw=snap.data()?.words,remote=Array.isArray(raw)?raw.filter((w:unknown):w is string=>typeof w==='string'):[];
  const localOnly=mergePersonal(uid,remote);
  if(first){first=false;push(localOnly)}
  changed();
 },()=>{});
 return()=>{stop();setAddListener(null)};
}
