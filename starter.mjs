// Generates starter.json: the free starter set for the paid release.
// Rule (deterministic and reviewable): within each section, rank entries by
// breadth of coverage: number of purposes, then number of aliases, then
// having an illustrative example, then title, then ID. Take the top 10.
// Transitions are picked round-robin across the relationship groups in
// taxonomy order, best-ranked entry first in each group, until 10 are picked,
// so the starter set spans every kind of transition instead of one group.
// Run with: node starter.mjs  (rewrites starter.json from library.json)
import fs from 'node:fs';
const {entries}=JSON.parse(fs.readFileSync('library.json'));
const taxonomy=JSON.parse(fs.readFileSync('taxonomy.json'));
const rank=(a,b)=>(b.purposes.length-a.purposes.length)||(b.aliases.length-a.aliases.length)||(Number(!!b.example)-Number(!!a.example))||a.title.localeCompare(b.title,'en')||a.id.localeCompare(b.id,'en');
const picked=new Set();
for(const section of taxonomy.sections){
 const inSection=entries.filter(e=>e.section===section);
 if(section!=='Transitions'){for(const e of [...inSection].sort(rank).slice(0,10))picked.add(e.id);continue}
 const byGroup=taxonomy.groups.map(g=>inSection.filter(e=>e.group===g).sort(rank));
 let taken=0;
 while(taken<10&&byGroup.some(list=>list.length)){
  for(const list of byGroup){if(taken>=10)break;const next=list.shift();if(next){picked.add(next.id);taken++}}
 }
}
const ids=entries.filter(e=>picked.has(e.id)).map(e=>e.id);
if(ids.length!==60)throw Error('Starter set must contain exactly 60 entries, got '+ids.length);
fs.writeFileSync('starter.json',JSON.stringify({version:1,ids},null,2)+'\n');
console.log('starter.json written:',ids.length,'entries');
for(const section of taxonomy.sections)console.log(section+':',entries.filter(e=>e.section===section&&picked.has(e.id)).length);
console.log('Transitions groups covered:',new Set(entries.filter(e=>picked.has(e.id)&&e.section==='Transitions').map(e=>e.group)).size,'of',taxonomy.groups.length);
