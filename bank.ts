import data from './bank.json';
import {validText} from './core';
// The word bank: our own headwords with hand-picked alternatives, grouped
// by shade of meaning, in two registers (Academic and Professional). It is
// vocabulary only: no sentence templates ship in it. The bank is bundled
// data like the library entries, and licensing.ts holds its lock rule.
export interface BankEntry {headword:string;alternatives:string[];note?:string;register:string;group:string}
export const bankRegisters:string[]=data.registers;
export const bankEntries:BankEntry[]=data.entries;
export function validateBank(entries:BankEntry[]){
 const seen=new Set<string>();
 for(const e of entries){
  if(!e||!validText(e.headword)||!bankRegisters.includes(e.register)||!validText(e.group))throw Error('Invalid bank entry: '+e?.headword);
  const key=e.register+'\n'+e.group+'\n'+e.headword.toLowerCase();
  if(seen.has(key))throw Error('Duplicate bank headword: '+e.headword);
  seen.add(key);
  if(!Array.isArray(e.alternatives)||!e.alternatives.length||!e.alternatives.every(validText))throw Error('Invalid alternatives: '+e.headword);
  if(new Set(e.alternatives.map(a=>a.toLowerCase())).size!==e.alternatives.length)throw Error('Duplicate alternative: '+e.headword);
  if(e.note!==undefined&&!validText(e.note))throw Error('Invalid note: '+e.headword);
 }
}
// Lookup by headword or by alternative: an exact headword wins, then a
// headword prefix, then a headword containing the query, then alternatives.
// An empty query returns nothing; the picker only shows the bank while the
// writer is searching, the same as reference passages.
export function searchBank(entries:BankEntry[],query:string):BankEntry[]{
 const q=query.trim().toLowerCase();
 if(!q)return [];
 const words=q.split(/\s+/);
 return entries.flatMap(e=>{
  const head=e.headword.toLowerCase(),alts=e.alternatives.map(a=>a.toLowerCase());
  let score=-1;
  if(head===q)score=6;
  else if(head.startsWith(q))score=4;
  else if(head.includes(q))score=3;
  else if(alts.some(a=>a===q))score=2;
  else if(alts.some(a=>a.includes(q)))score=1;
  else if(words.every(w=>head.includes(w)||alts.some(a=>a.includes(w))))score=0;
  return score<0?[]:[{e,score}];
 }).sort((a,b)=>b.score-a.score||bankRegisters.indexOf(a.e.register)-bankRegisters.indexOf(b.e.register)||a.e.headword.localeCompare(b.e.headword,'en')).slice(0,20).map(r=>r.e);
}
// The Synonyms lead action's data path: every bank entry that belongs to
// one selected word. An exact headword match returns all of that
// headword's entries (a headword can live in both registers and in
// several meaning groups, and all of them are offered). When the selected
// word is itself an alternative, the entries holding it as an alternative
// are returned instead, so the writer still lands on the full set for the
// underlying headword group. Matching is exact and case-insensitive on
// purpose: a dropdown of synonyms must never guess at near words.
export function bankForWord(entries:BankEntry[],word:string):BankEntry[]{
 const q=word.trim().toLowerCase();
 if(!q)return [];
 const order=(a:BankEntry,b:BankEntry)=>bankRegisters.indexOf(a.register)-bankRegisters.indexOf(b.register)||a.group.localeCompare(b.group,'en')||a.headword.localeCompare(b.headword,'en');
 const byHead=entries.filter(e=>e.headword.toLowerCase()===q);
 if(byHead.length)return byHead.sort(order);
 return entries.filter(e=>e.alternatives.some(a=>a.toLowerCase()===q)).sort(order);
}
