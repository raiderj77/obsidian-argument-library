import {build,context} from 'esbuild';
import {builtinModules} from 'node:module';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {deflateRawSync} from 'node:zlib';
// The release ZIP is written in pure Node. Shelling out to a system `zip`
// binary fails in clean environments (it cost a directory review failure
// on a sibling plugin), so packaging must not depend on one existing.
const crcTable=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c}return t})();
const crc32=buf=>{let c=0xffffffff;for(const b of buf)c=crcTable[(c^b)&0xff]^(c>>>8);return (c^0xffffffff)>>>0};
async function zip(entries,out){
 const chunks=[],central=[];let offset=0;
 for(const {path,name} of entries){
  const data=await readFile(path);
  const packed=deflateRawSync(data,{level:9});
  const crc=crc32(data);
  const nameBuf=Buffer.from(name);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(8,8);
  local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(data.length,22);
  local.writeUInt16LE(nameBuf.length,26);
  chunks.push(local,nameBuf,packed);
  const cen=Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50,0);cen.writeUInt16LE(20,4);cen.writeUInt16LE(20,6);cen.writeUInt16LE(0x0800,8);cen.writeUInt16LE(8,10);
  cen.writeUInt32LE(crc,16);cen.writeUInt32LE(packed.length,20);cen.writeUInt32LE(data.length,24);
  cen.writeUInt16LE(nameBuf.length,28);cen.writeUInt32LE(offset,42);
  central.push(cen,nameBuf);
  offset+=local.length+nameBuf.length+packed.length;
 }
 const centralSize=central.reduce((n,c)=>n+c.length,0);
 const end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
 end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);
 await writeFile(out,Buffer.concat([...chunks,...central,end]));
}
const options={entryPoints:['main.ts'],outfile:'main.js',bundle:true,format:'cjs',platform:'browser',target:'es2022',external:['obsidian','electron','@codemirror/*','@lezer/*',...builtinModules]};
if(process.argv.includes('--watch')){const ctx=await context(options);await ctx.watch()}else{
 await build(options);
 const dir='release/argument-library';
 await mkdir(dir,{recursive:true});
 for(const name of ['main.js','manifest.json','styles.css']) await copyFile(name,dir+'/'+name);
 await zip(['main.js','manifest.json','styles.css'].map(name=>({path:dir+'/'+name,name})),'release/argument-library.zip');
}
