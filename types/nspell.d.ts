declare module 'nspell'{
 const nspell:(aff:string|Uint8Array,dic?:string|Uint8Array)=>{correct(w:string):boolean;suggest(w:string):string[];add(w:string):unknown;remove(w:string):unknown};
 export default nspell;
}
