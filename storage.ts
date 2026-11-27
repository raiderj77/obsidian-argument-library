import {clear,taxonomy,validate,type Entry,type Filter} from './core';
export interface State {schemaVersion:1;personal:Entry[];favorites:string[];preferences:Filter}
export const initial=():State=>({schemaVersion:1,personal:[],favorites:[],preferences:clear()});
export const limit=2*1024*1024;
export function read(value:unknown):State {
 if(!value||typeof value!=='object')throw Error('Expected a library object.');
 const s={...value} as State;
 if(Number(s.schemaVersion)===0&&'schemaVersion' in s){s.schemaVersion=1;s.preferences=clear()}
 if(s.schemaVersion!==1||!Array.isArray(s.personal)||!Array.isArray(s.favorites)||!s.favorites.every(id=>typeof id==='string'&&/^(bundled|personal):[\w-]+$/.test(id)))throw Error('Unsupported version or invalid library.');
 validate(s.personal,'personal');const p=s.preferences;
 if(!p||typeof p.query!=='string'||typeof p.favorites!=='boolean'||!['',...taxonomy.sections].includes(p.section)||!['',...taxonomy.purposes].includes(p.purpose))throw Error('Invalid preferences.');
 return {schemaVersion:1,personal:s.personal,favorites:[...new Set(s.favorites)],preferences:{query:p.query,section:p.section,purpose:p.purpose,favorites:p.favorites}};
}
export function exportData(s:State){return JSON.stringify({...s,exportVersion:1,bundledVersion:1},null,2)}
export function planImport(raw:string,state:State,bundled:Entry[]){
 if(new TextEncoder().encode(raw).length>limit)throw Error('Maximum size is 2 MiB.');
 const input=JSON.parse(raw);if(input.exportVersion!==1||!Number.isInteger(input.bundledVersion)||input.bundledVersion<1)throw Error('Unknown export version.');
 const s=read(input),ids=new Set(state.personal.map(e=>e.id)),adds=s.personal.filter(e=>!ids.has(e.id)),conflicts=s.personal.filter(e=>ids.has(e.id));
 const known=new Set([...bundled,...state.personal,...adds].map(e=>e.id)),unknown=s.favorites.filter(id=>!known.has(id));
 return {adds,conflicts,unknown,merge(replace:boolean):State{const items=new Map(state.personal.map(e=>[e.id,e]));for(const e of [...adds,...(replace?conflicts:[])])items.set(e.id,e);return {...state,personal:[...items.values()],favorites:[...new Set([...state.favorites,...s.favorites.filter(id=>known.has(id))])],preferences:s.preferences}}};
}
export class Store{
 value=initial();error='';locked=false;raw:unknown;pending=false;version=0;private queue=Promise.resolve();
 constructor(private save:(s:State)=>Promise<void>,private signal:()=>void){}
 load(raw:unknown){if(raw==null)return;try{this.value=read(raw)}catch(e){this.locked=true;this.raw=raw;this.error=String(e)}}
 update(next:State){if(this.locked)throw Error('Stored data needs recovery.');this.value=next;return this.flush()}
 flush(){if(this.locked)return Promise.resolve(false);const rev=++this.version,snapshot=structuredClone(this.value);this.pending=true;this.signal();
 const work=this.queue.then(async()=>{try{await this.save(snapshot);if(rev===this.version){this.pending=false;this.error=''}return true}catch(e){if(rev===this.version)this.error=String(e);return false}finally{this.signal()}});
 this.queue=work.then(()=>{});return work}
}
