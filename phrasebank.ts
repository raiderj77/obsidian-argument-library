import data from './phrasebank.json';
import {validText,type Entry} from './core';
// The academic phrasebank (ported from the Reword plugin, 2026-12-02):
// 860 sentence templates organized the way a research paper is, in 18
// rhetorical sections from Introduction to Acknowledgements, each entry
// filed under the kind of statement it makes. The first 120 entries are
// the original bundled templates under their original IDs
// (bundled:thesis:01 and its kin), so nothing that referenced them
// breaks; the other 740 (bank:...) were authored for Reword's
// phrasebank expansion and are shared here on the owner's word.
//
// The set lives in its own file and module, the way introductions.json
// does, because library.json, starter.json, additions.json and
// taxonomy.json are pinned: the main library's sections, purposes and
// gating counts do not move. The phrasebank carries its own taxonomy
// (the slug sections and purposes below, mirroring Reword's
// TEMPLATE_SECTIONS and TEMPLATE_PURPOSES) and its own lock rule.
//
// Gating: the phrasebank is subscription content, under the word
// bank's rule rather than the entry rule. It was never part of the
// starter set or of the library a Legacy install already held, so
// neither opens it; a license opens it, and vesting covers it through
// its own marker, snapshotted alongside the bank and paraphrase
// markers in maybeVest for installs that earn vesting while running
// this version or later. An install that vested earlier holds no
// marker, so for it the phrasebank stays subscription content, exactly
// like the word bank does for pre-1.4.0 vesting.
export interface PhrasebankSection {id:string;name:string}
export interface PhrasebankPurpose {id:string;name:string}
export const PHRASEBANK_SECTIONS:PhrasebankSection[]=[
 {id:'introduction',name:'Introduction'},
 {id:'problem-solution',name:'Problem, solution and difficulties'},
 {id:'literature-review',name:'Literature review'},
 {id:'previous-evidence',name:'Previous evidence and findings'},
 {id:'research-gap',name:'Research gap'},
 {id:'your-work',name:'Your work'},
 {id:'section-scope',name:'Section introduction and scope'},
 {id:'methods',name:'Materials and methods'},
 {id:'measurements',name:'Measurements and calculations'},
 {id:'technical-statements',name:'Technical statements'},
 {id:'data-collection',name:'Data collection and processing'},
 {id:'data-analysis',name:'Data analysis and presentation'},
 {id:'statistics',name:'Statistics'},
 {id:'errors-discrepancies',name:'Errors and discrepancies'},
 {id:'results',name:'Results'},
 {id:'discussion',name:'Discussion and conclusions'},
 {id:'acknowledgements',name:'Acknowledgements'},
 {id:'transitions',name:'Transitions'},
];
export const PHRASEBANK_PURPOSES:PhrasebankPurpose[]=[
 {id:'position',name:'Position'},
 {id:'background',name:'Background'},
 {id:'opening',name:'Opening'},
 {id:'synthesis',name:'Synthesis'},
 {id:'key-work',name:'Key work'},
 {id:'disagreement',name:'Disagreement'},
 {id:'agreement',name:'Agreement'},
 {id:'significance',name:'Significance'},
 {id:'limitations',name:'Limitations'},
 {id:'interpretation',name:'Interpretation'},
 {id:'conclusion',name:'Conclusion'},
 {id:'connecting',name:'Connecting'},
 {id:'importance',name:'Importance'},
 {id:'aim',name:'Aim'},
 {id:'definition',name:'Definition'},
 {id:'outline',name:'Outline'},
 {id:'overview',name:'Overview'},
 {id:'findings',name:'Findings'},
 {id:'support',name:'Support'},
 {id:'contradiction',name:'Contradiction'},
 {id:'trends',name:'Trends'},
 {id:'problem',name:'Problem'},
 {id:'difficulty',name:'Difficulty'},
 {id:'solution',name:'Solution'},
 {id:'evaluation',name:'Evaluation'},
 {id:'gap',name:'Gap'},
 {id:'limitation-of-prior',name:'Limitation of prior'},
 {id:'unanswered',name:'Unanswered'},
 {id:'justification',name:'Justification'},
 {id:'contribution',name:'Contribution'},
 {id:'approach',name:'Approach'},
 {id:'novelty',name:'Novelty'},
 {id:'scope',name:'Scope'},
 {id:'roadmap',name:'Roadmap'},
 {id:'design',name:'Design'},
 {id:'participants',name:'Participants'},
 {id:'ethics',name:'Ethics'},
 {id:'procedure',name:'Procedure'},
 {id:'materials',name:'Materials'},
 {id:'measures',name:'Measures'},
 {id:'calculation',name:'Calculation'},
 {id:'instruments',name:'Instruments'},
 {id:'variables',name:'Variables'},
 {id:'description',name:'Description'},
 {id:'classification',name:'Classification'},
 {id:'process',name:'Process'},
 {id:'collection',name:'Collection'},
 {id:'sampling',name:'Sampling'},
 {id:'timing',name:'Timing'},
 {id:'recording',name:'Recording'},
 {id:'analysis',name:'Analysis'},
 {id:'comparison',name:'Comparison'},
 {id:'presentation',name:'Presentation'},
 {id:'software',name:'Software'},
 {id:'reporting',name:'Reporting'},
 {id:'correlation',name:'Correlation'},
 {id:'effect',name:'Effect'},
 {id:'error',name:'Error'},
 {id:'handling',name:'Handling'},
 {id:'discrepancy',name:'Discrepancy'},
 {id:'anomaly',name:'Anomaly'},
 {id:'concession',name:'Concession'},
 {id:'addition',name:'Addition'},
 {id:'contrast',name:'Contrast'},
 {id:'cause-effect',name:'Cause effect'},
 {id:'presenting',name:'Presenting'},
 {id:'key-finding',name:'Key finding'},
 {id:'surprise',name:'Surprise'},
 {id:'implications',name:'Implications'},
 {id:'future-work',name:'Future work'},
 {id:'thanks',name:'Thanks'},
 {id:'funding',name:'Funding'},
];
export const phrasebankEntries:Entry[]=data.entries;
export const PHRASEBANK_VEST_ID='phrasebank:library';
// The phrasebank's lock, mirroring bankLocked and paraphraseLocked in
// licensing.ts: open with a license, or with a vesting snapshot that
// names the phrasebank marker. Legacy status does not open it, the
// same as the word bank and the paraphrase library. Defined here, with
// a structural access shape, so licensing.ts stays untouched and this
// module stays free of licensing imports, the way paraphrases.ts takes
// its library lock as a plain value.
export function phrasebankLocked(a:{license?:unknown;vested?:ReadonlySet<string>}):boolean{
 return !a.license&&!a.vested?.has(PHRASEBANK_VEST_ID);
}
// The bracketed tokens standing in a body, in first-appearance order.
function bodyTokens(body:string):string[]{
 return [...new Set(body.match(/\[[^\[\]\n]+\]/g)??[])];
}
export function validatePhrasebank(entries:Entry[]){
 const seen=new Set<string>();
 for(const e of entries){
  if(!e||!validText(e.id)||!/^(bundled|bank):[a-z0-9-]+(:[a-z0-9-]+)*$/.test(e.id)||seen.has(e.id)||e.origin!=='bundled')throw Error('Invalid phrasebank id or duplicate: '+e?.id);
  seen.add(e.id);
  if(![e.title,e.body,e.guidance].every(validText))throw Error('Invalid phrasebank metadata: '+e.id);
  if(!PHRASEBANK_SECTIONS.some(s=>s.id===e.section))throw Error('Unknown phrasebank section: '+e.id);
  if(!Array.isArray(e.purposes)||!e.purposes.length||!e.purposes.every(p=>PHRASEBANK_PURPOSES.some(x=>x.id===p)))throw Error('Invalid phrasebank purposes: '+e.id);
  if(!Array.isArray(e.aliases)||!e.aliases.every(a=>typeof a==='string'))throw Error('Invalid phrasebank aliases: '+e.id);
  if(!Array.isArray(e.placeholders)||!e.placeholders.every(p=>p&&/^\[[^\[\]\n]+\]$/.test(p.token)&&validText(p.label)&&(p.help===undefined||validText(p.help))))throw Error('Invalid phrasebank placeholder: '+e.id);
  if(JSON.stringify(e.placeholders.map(p=>p.token))!==JSON.stringify(bodyTokens(e.body)))throw Error('Phrasebank placeholders must cover the body tokens in order: '+e.id);
 }
}
// The phrasebank entries under one section and purpose filter, in
// library order; an empty filter value matches everything. This is
// the retrieval the Paraphrasing ideas routes and the Phrasebank
// browser both run on, mirroring Reword's filterTemplates.
export function filterPhrasebank(entries:Entry[],section:string,purpose:string):Entry[]{
 return entries.filter(e=>(!section||e.section===section)&&(!purpose||e.purposes.includes(purpose)));
}
export const phrasebankSectionName=(id:string)=>PHRASEBANK_SECTIONS.find(s=>s.id===id)?.name??id;
export const phrasebankPurposeName=(id:string)=>PHRASEBANK_PURPOSES.find(p=>p.id===id)?.name??id;
