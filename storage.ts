import {clear,taxonomy,validate,type Entry,type Filter} from './core';
import {DEFAULT_GROUP,normalizeGroups,type RefDoc} from './references';
export interface LicenseState {key:string;activationId?:string;validatedAt?:string;expiresAt?:string;grantedAt?:string}
// Passage paraphrase controls (pipeline.ts). Device-local writing
// preferences like panel placement: they live in the data file, are
// read leniently so data written before they existed loads with the
// defaults, and never travel in exports. doNotChange is one word or
// phrase per line, exactly as the writer typed it in the panel.
export interface ParaphrasePrefs {doNotChange:string;minimalChange:boolean;preserveVoice:boolean;concise:boolean;tone:'neutral'|'formal'|'natural'|'simpler';professorMode:boolean}
export const DEFAULT_PARAPHRASE_PREFS:ParaphrasePrefs={doNotChange:'',minimalChange:false,preserveVoice:true,concise:false,tone:'neutral',professorMode:true};
function readParaphrasePrefs(value:unknown):ParaphrasePrefs{
 const out={...DEFAULT_PARAPHRASE_PREFS};
 if(!value||typeof value!=='object')return out;
 const p=value as Record<string,unknown>;
 if(typeof p.doNotChange==='string')out.doNotChange=p.doNotChange;
 if(typeof p.minimalChange==='boolean')out.minimalChange=p.minimalChange;
 if(typeof p.preserveVoice==='boolean')out.preserveVoice=p.preserveVoice;
 if(typeof p.concise==='boolean')out.concise=p.concise;
 if(p.tone==='formal'||p.tone==='natural'||p.tone==='simpler'||p.tone==='neutral')out.tone=p.tone;
 if(typeof p.professorMode==='boolean')out.professorMode=p.professorMode;
 return out;
}
export interface State {schemaVersion:1;personal:Entry[];favorites:string[];preferences:Filter;license:LicenseState|null;legacy?:boolean;vestedIds?:string[];vestedAt?:string;references:RefDoc[];refGroups:string[];panelPlacement:'side'|'bottom';paraphrasePrefs:ParaphrasePrefs}
export const initial=():State=>({schemaVersion:1,personal:[],favorites:[],preferences:clear(),license:null,references:[],refGroups:[DEFAULT_GROUP],panelPlacement:'side',paraphrasePrefs:{...DEFAULT_PARAPHRASE_PREFS}});
function readReferences(value:unknown):RefDoc[]{
 if(!Array.isArray(value))return[];
 const out:RefDoc[]=[];
 for(const v of value){
  if(!v||typeof v!=='object')continue;
  const d=v as Record<string,unknown>;
  if(typeof d.id!=='string'||!d.id.startsWith('ref:')||typeof d.title!=='string'||typeof d.fileName!=='string'||typeof d.text!=='string'||!d.text)continue;
  const doc:RefDoc={id:d.id,title:d.title,fileName:d.fileName,group:typeof d.group==='string'&&d.group?d.group:DEFAULT_GROUP,text:d.text};
  if(d.truncated===true)doc.truncated=true;
  out.push(doc);
 }
 return out;
}
// A stored object from the 1.0 line: schema 1 data written before licensing
// existed, so it carries neither a license field nor a legacy marker. Such an
// install already holds the full library and is grandfathered (see README).
export function isLegacyData(value:unknown):boolean{
 if(!value||typeof value!=='object')return false;
 const s=value as Record<string,unknown>;
 return Number(s.schemaVersion)===1&&!('license' in s)&&!('legacy' in s);
}
function readLicense(value:unknown):LicenseState|null{
 if(!value||typeof value!=='object')return null;
 const l=value as Record<string,unknown>;
 if(typeof l.key!=='string'||!l.key.trim())return null;
 const out:LicenseState={key:l.key};
 if(typeof l.activationId==='string')out.activationId=l.activationId;
 if(typeof l.validatedAt==='string')out.validatedAt=l.validatedAt;
 if(typeof l.expiresAt==='string')out.expiresAt=l.expiresAt;
 if(typeof l.grantedAt==='string')out.grantedAt=l.grantedAt;
 return out;
}
export const limit=2*1024*1024;
export function read(value:unknown):State {
 if(!value||typeof value!=='object')throw Error('Expected a library object.');
 const s={...value} as State;
 if(Number(s.schemaVersion)===0&&'schemaVersion' in s){s.schemaVersion=1;s.preferences=clear()}
 if(s.schemaVersion!==1||!Array.isArray(s.personal)||!Array.isArray(s.favorites)||!s.favorites.every(id=>typeof id==='string'&&/^(bundled|personal):[\w-]+$/.test(id)))throw Error('Unsupported version or invalid library.');
 validate(s.personal,'personal');const p=s.preferences;
 if(!p||typeof p.query!=='string'||typeof p.favorites!=='boolean'||!['',...taxonomy.sections].includes(p.section)||!['',...taxonomy.purposes].includes(p.purpose))throw Error('Invalid preferences.');
 const raw=value as Record<string,unknown>;
 const references=readReferences(raw.references);
 const groupNames=Array.isArray(raw.refGroups)?(raw.refGroups as unknown[]).filter((g):g is string=>typeof g==='string'&&!!g):[];
 const out:State={schemaVersion:1,personal:s.personal,favorites:[...new Set(s.favorites)],preferences:{query:p.query,section:p.section,purpose:p.purpose,favorites:p.favorites},license:readLicense(s.license),references,refGroups:normalizeGroups(groupNames,references),panelPlacement:raw.panelPlacement==='bottom'?'bottom':'side',paraphrasePrefs:readParaphrasePrefs(raw.paraphrasePrefs)};
 if(s.legacy===true)out.legacy=true;
 if(Array.isArray(s.vestedIds)&&s.vestedIds.every(id=>typeof id==='string'))out.vestedIds=[...new Set(s.vestedIds)];
 if(typeof s.vestedAt==='string')out.vestedAt=s.vestedAt;
 return out;
}
// Exports carry personal templates only. A license key is a credential and
// legacy and vested status belong to one install, so none of them is ever
// written into an export. Reference documents stay out too: they are the
// writer's own source materials, kept in this device's data file, not part
// of the template exchange format. Panel placement and the paraphrase
// controls are device-local preferences and stay out for the same reason.
export function exportData(s:State){const{license,legacy,vestedIds,vestedAt,references,refGroups,panelPlacement,paraphrasePrefs,...rest}=s;return JSON.stringify({...rest,exportVersion:1,bundledVersion:1},null,2)}
interface ExportEnvelope {exportVersion?:unknown;bundledVersion?:unknown}
export function planImport(raw:string,state:State,bundled:Entry[]){
 if(new TextEncoder().encode(raw).length>limit)throw Error('Maximum size is 2 MiB.');
 const input=JSON.parse(raw) as ExportEnvelope;if(input.exportVersion!==1||!Number.isInteger(input.bundledVersion)||(input.bundledVersion as number)<1)throw Error('Unknown export version.');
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
