import data from './paraphrases.json';
import {validText} from './core';
// The paraphrase library (shipped in 1.6.0): common academic phrases, each
// with several written rewordings, grouped by what the phrase does in an
// essay. Every line was written for this library; the category names follow
// the functional structure any phrasebank uses. Matching is deliberately
// exact-minded: a selection is offered rewordings only when it is, or
// plainly contains, a phrase the library holds. Anything else is a miss and
// the panel says so, rather than pretending coverage it does not have.
export interface ParaphraseEntry {id:string;base:string;category:string;keys:string[];rewordings:string[]}
export const paraphraseCategories:string[]=data.categories;
export const paraphraseEntries:ParaphraseEntry[]=data.entries;
// The free slice: the first entries of the library are open to every
// install, like the starter entries of the main library, so the feature
// can be felt before any subscription decision. The rest follows the word
// bank's rule (see paraphraseLocked in licensing.ts).
export const FREE_PARAPHRASES=20;
export function validateParaphrases(entries:ParaphraseEntry[]){
 const seen=new Set<string>();
 for(const e of entries){
  if(!e||!validText(e.id)||!/^paraphrase:[a-z0-9-]+$/.test(e.id)||seen.has(e.id))throw Error('Invalid paraphrase id: '+e?.id);
  seen.add(e.id);
  if(!validText(e.base)||!paraphraseCategories.includes(e.category))throw Error('Invalid paraphrase entry: '+e.id);
  if(!Array.isArray(e.keys)||!e.keys.length||!e.keys.every(validText))throw Error('Invalid match keys: '+e.id);
  if(!Array.isArray(e.rewordings)||e.rewordings.length<3||!e.rewordings.every(validText))throw Error('Invalid rewordings: '+e.id);
  if(new Set(e.rewordings.map(r=>r.toLowerCase())).size!==e.rewordings.length)throw Error('Duplicate rewording: '+e.id);
 }
 const bases=new Set<string>();
 for(const e of entries){
  const b=normalizePhrase(e.base);
  if(bases.has(b))throw Error('Duplicate paraphrase base: '+e.base);
  bases.add(b);
 }
}
// Normalisation for matching: case, punctuation, curly quotes and extra
// whitespace never decide whether a phrase is recognised, and a trailing
// full stop is optional in the note.
export function normalizePhrase(s:string):string{
 return s.toLowerCase()
  .replace(/[‘’]/g,"'")
  .replace(/[“”]/g,'"')
  .replace(/\s+/g,' ')
  .trim()
  .replace(/[.!?]+$/,'')
  .trim();
}
export interface ParaphraseMatch {entry:ParaphraseEntry;kind:'exact'|'variant'|'contained';matched:string}
// Exact base first, then a listed variant, then a selection that contains
// a library phrase whole (the writer selected a longer stretch of text
// with the phrase inside it). Contained matching requires the full phrase,
// never a fragment, so a partial overlap cannot produce a false hit. The
// matched candidate travels with the result so the picker can replace
// just the phrase inside a longer selection, leaving the rest untouched.
export function matchParaphrase(entries:ParaphraseEntry[],selection:string):ParaphraseMatch|null{
 const n=normalizePhrase(selection);
 if(!n)return null;
 for(const e of entries)if(normalizePhrase(e.base)===n)return{entry:e,kind:'exact',matched:e.base};
 for(const e of entries)for(const k of e.keys)if(normalizePhrase(k)===n)return{entry:e,kind:'variant',matched:k};
 let best:ParaphraseMatch|null=null,bestLen=0;
 for(const e of entries){
  for(const cand of [e.base,...e.keys]){
   const c=normalizePhrase(cand);
   if(c.length>bestLen&&n.includes(c)){best={entry:e,kind:'contained',matched:cand};bestLen=c.length}
  }
 }
 return best;
}
// Finds a matched candidate inside the raw selection text, tolerating
// case, curly quotes and irregular whitespace, and reports the span in
// the original string. Quote folding is one character for one character,
// so offsets in the folded copy are offsets in the original.
export function locatePhrase(selection:string,candidate:string):{at:number;length:number}|null{
 const fold=(s:string)=>s.replace(/[‘’]/g,"'").replace(/[“”]/g,'"');
 const words=normalizePhrase(candidate).split(' ').filter(Boolean);
 if(!words.length)return null;
 const esc=(w:string)=>w.split('').map(ch=>('.*+?^${}()|[]\\'.includes(ch)?'\\'+ch:ch)).join('');
 const pattern=words.map(esc).join('\\s+');
 const folded=fold(selection);
 const m=new RegExp(pattern,'i').exec(folded);
 if(!m)return null;
 // The normalised candidate carries no final punctuation, so a sentence
 // mark sitting immediately after the phrase in the note is folded into
 // the span; the rewording brings its own, and the sentence keeps
 // exactly one.
 let length=m[0].length;
 const next=folded[m.index+length];
 if(next&&'.!?'.includes(next))length++;
 return {at:m.index,length};
}
// The first placeholder in an inserted rewording, so the picker can select
// it for filling in, the way template insertion selects the first slot.
export function firstPlaceholder(text:string):{at:number;token:string}|null{
 const m=/\[[^[\]\n]+\]/.exec(text);
 return m?{at:m.index,token:m[0]}:null;
}
// Whether one entry is locked for an install: entries inside the free
// slice are open to everyone; beyond it, the entry follows the library
// lock (paraphraseLocked in licensing.ts), passed in as a plain boolean so
// this module stays free of licensing imports.
export function paraphraseEntryLocked(e:ParaphraseEntry,entries:ParaphraseEntry[],libraryLocked:boolean):boolean{
 return entries.indexOf(e)>=FREE_PARAPHRASES&&libraryLocked;
}
