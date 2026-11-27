import taxonomy from './taxonomy.json';
export {taxonomy};
export interface Entry {id:string;title:string;section:string;purposes:string[];aliases:string[];body:string;placeholders:{token:string;label:string;help?:string}[];guidance:string;origin:string;sourceId?:string;group?:string;example?:string}
export interface Filter {query:string;section:string;purpose:string;favorites:boolean}
export const clear=():Filter=>({query:'',section:'',purpose:'',favorites:false});
const alias:Record<string,string[]>=taxonomy.aliases;
export function results(entries:Entry[], f:Filter, favorites:string[]){
 const q=f.query.trim().toLowerCase(), words=q.split(/\s+/);
 return entries.flatMap(e=>{
 if(f.section&&e.section!==f.section||f.purpose&&!e.purposes.includes(f.purpose)||f.favorites&&!favorites.includes(e.id))return [];
 const title=e.title.toLowerCase(), purposes=e.purposes.flatMap(p=>[p,...alias[p]||[]]).map(p=>p.toLowerCase());
 const hay=[title,...purposes,...e.aliases,e.section,e.group||'',e.guidance,e.body].join(' ').toLowerCase();
 if(!words.every(w=>hay.includes(w)))return [];
 return [{e,score:!q?0:title===q?6:e.aliases.some(a=>a.toLowerCase()===q)?5:purposes.includes(q)?4:title.includes(q)?3:purposes.some(p=>p.includes(q))?2:0}];
 }).sort((a,b)=>b.score-a.score||a.e.title.localeCompare(b.e.title,'en')||a.e.id.localeCompare(b.e.id,'en')).map(r=>r.e);
}
export function tokens(e:Pick<Entry,'body'|'placeholders'>){
 const allowed=new Set(e.placeholders.map(p=>p.token));
 const pattern=/^(?: {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[\t ]*$|(?![\s\S]))|^(?: {4}|\t).*|(`+)(?!`)[\s\S]*?(?<!`)\2(?!`)|\\\[[^\]\n]*\]|!?\[\[[\s\S]*?\]\]|!?\[(?:[^\[\]\n]|\[[^\]\n]*\])*\](?:\((?:[^()\n]|\([^()]*\))*\)|\[[^\]\n]*\])|^\[[^\]\n]+\]:.*|\[[^\[\]\n]+\]/gm;
 const refs=new Set([...e.body.matchAll(/^ {0,3}\[([^\]\n]+)\]:/gm)].map(m=>m[1].toLowerCase()));
 return [...e.body.matchAll(pattern)].filter(m=>allowed.has(m[0])&&!refs.has(m[0].slice(1,-1).toLowerCase())).map(m=>({at:m.index!,token:m[0]}));
}
export const validText=(s:unknown):s is string=>typeof s==='string'&&!!s.trim();
export function validate(entries:Entry[], origin:string){
 const seen=new Set<string>();
 for(const e of entries){
 if(!e||!validText(e.id)||!new RegExp('^'+origin+':[a-zA-Z0-9_-]+$').test(e.id)||seen.has(e.id)||e.origin!==origin)throw Error('Invalid origin or duplicate ID: '+e?.id);
 seen.add(e.id);
 if(![e.title,e.body,e.guidance].every(validText)||!taxonomy.sections.includes(e.section)||!Array.isArray(e.purposes)||!e.purposes.length||!e.purposes.every(p=>taxonomy.purposes.includes(p))||!Array.isArray(e.aliases)||!e.aliases.every(validText)||!Array.isArray(e.placeholders)||e.sourceId!==undefined&&(!validText(e.sourceId)||! /^(personal|bundled):[\w-]+$/.test(e.sourceId))||e.group!==undefined&&!taxonomy.groups.includes(e.group))throw Error('Invalid metadata: '+e.id);
 if(!e.placeholders.every(p=>p&&/^\[[^\[\]\n]+\]$/.test(p.token)&&validText(p.label)&&(p.help===undefined||validText(p.help))))throw Error('Invalid placeholder: '+e.id);
 if(JSON.stringify([...new Set(tokens(e).map(p=>p.token))])!==JSON.stringify(e.placeholders.map(p=>p.token)))throw Error('Placeholders must occur in declared order: '+e.id);
 }
}
