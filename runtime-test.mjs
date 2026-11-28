import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
const phase=process.argv[2]||'seed';
const endpoint='http://127.0.0.1:19321';
const pages=await(await fetch(endpoint+'/json/list')).json();
const page=pages.find(p=>p.url==='app://obsidian.md/index.html');
if(!page)throw Error('Vault window is unavailable');
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();const remote=[];
ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id){pending.get(msg.id)?.(msg);pending.delete(msg.id)}if(msg.method==='Network.requestWillBeSent'&&msg.params.request.url.includes('example.invalid'))remote.push(msg.params.request.url)};
const send=(method,params={})=>new Promise((r,j)=>{const key=++id;pending.set(key,msg=>msg.error?j(Error(msg.error.message)):r(msg.result));ws.send(JSON.stringify({id:key,method,params}))});
const evaluate=async(expression)=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);return r.result.value};
const vault=resolve('.runtime/vault');assert.equal(await evaluate('app.vault.adapter.getBasePath()'),vault);
const check=async phase=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),must=(c,msg)=>{if(!c)throw Error(msg)};
 const trust=[...document.querySelectorAll('button')].find(b=>b.textContent==='Trust author and enable plugins');if(trust){trust.click();await wait(1700)}
 await app.setting.close();window.focus();await wait(300);
 const id='argument-library',w=app.workspace; if(!app.plugins.plugins[id])await app.plugins.enablePluginAndSave(id);
 const p=app.plugins.plugins[id];must(p?.manifest.version==='1.1.0','plugin load/version');
 if(phase==='check'){const saved=p.entries().find(e=>e.title==='Air persistence fixture');must(saved&&p.favorites().includes(saved.id),'restart persistence');return {restart:true,id:saved.id}}
 const first=w.getLeaf(false),other=w.getLeaf('split');await other.openFile(app.vault.getAbstractFileByPath('Second.md'));
 const open=async(leaf,path,source)=>{await leaf.setViewState({type:'markdown',state:{file:path,mode:'source',source},active:true});w.setActiveLeaf(leaf,{focus:true});leaf.view.editor.focus();await wait(180);return leaf.view.editor};
 const button=(root,name)=>[...root.querySelectorAll('button')].find(b=>b.textContent===name);
 const picker=async(surface,query)=>{app.commands.executeCommandById(id+':'+surface);await wait(200);const root=[...document.querySelectorAll(surface==='quick'?'.modal .argument-library':'.workspace-leaf-content[data-type="argument-library-browser"] .argument-library')].at(-1);must(root,'picker visible');button(root,'Clear filters').click();const search=root.querySelector('input');search.focus();search.value=query;search.dispatchEvent(new Event('input'));await wait(150);return root};
 for(const source of [true,false])for(const surface of ['quick','open']){
 const ed=await open(first,'First.md',source);ed.setValue('α chosen β');ed.setSelection({line:0,ch:2},{line:0,ch:8});
 const before=other.view.editor.getValue(),root=await picker(surface,'Reading an observation'),body=root.querySelector('pre').textContent;
 must(ed.getValue()==='α chosen β','preview changed note');const replace=surface==='quick';const insert=button(root,replace?'Replace selection':'Insert after selection');must(insert&&!insert.disabled,'range target '+root.innerText.slice(-200));insert.click();await wait(100);
 must(ed.getValue()===(replace?'α ':'α chosen')+body+' β','wrong body');must(ed.getSelection()===body.match(/\[[^\]]+\]/)[0],'placeholder');must(other.view.editor.getValue()===before,'other note');ed.undo();must(ed.getValue()==='α chosen β','undo');ed.redo();must(ed.getValue().includes(body),'redo')}
 const ed=await open(first,'First.md',false);await open(other,'First.md',true);w.setActiveLeaf(first,{focus:true});ed.focus();ed.setValue('123');ed.setCursor({line:0,ch:1});let root=await picker('quick','Above all');button(root,'Insert').click();await wait(120);must(ed.getValue()==='1Above all, 23'&&ed.hasFocus(),'same-file pane');must(ed.getCursor().ch===12,'caret');
 const close=async()=>{[...p.dialogs].at(-1)?.close();await wait(200)};
 ed.setSelections([{anchor:{line:0,ch:0}},{anchor:{line:0,ch:2}}]);root=await picker('quick','Above all');must(button(root,'Insert').disabled,'multi-cursor');await close();
 ed.setCursor({line:0,ch:0});root=await picker('quick','Above all');ed.replaceRange('x',{line:0,ch:0});await wait(500);must(button(root,'Insert').disabled,'stale');await close();
 ed.focus();root=await picker('quick','Above all');const file=first.view.file;await app.fileManager.renameFile(file,'Renamed.md');await wait(500);must(button(root,'Insert').disabled,'rename');await close();await app.fileManager.renameFile(file,'First.md');
 await open(other,'Second.md',true);root=await picker('quick','Above all');other.detach();await wait(500);must(button(root,'Insert').disabled,'closed');await close();
 await first.setViewState({type:'markdown',state:{file:'First.md',mode:'preview'},active:true});root=await picker('quick','Above all');must(button(root,'Insert').disabled,'reading');await close();
 await open(first,'First.md',false);root=await picker('open','Explain the link');button(root,'Customize').click();await wait(150);
 const modal=[...document.querySelectorAll('.modal .argument-library')].at(-1),name=modal.querySelector('label input'),body=modal.querySelector('textarea');name.value='Air persistence fixture';name.dispatchEvent(new Event('input'));body.value='<img src="https://example.invalid/probe">';body.dispatchEvent(new Event('input'));const fields=modal.querySelectorAll('textarea');fields[fields.length-1].value='';fields[fields.length-1].dispatchEvent(new Event('input'));button(modal,'Save').click();await wait(350);
 root=await picker('open','Air persistence fixture');must(!root.querySelector('pre img')&&root.querySelector('pre').textContent===body.value,'inert preview');button(root,'Favorite').click();await wait(300);must(p.favorites().includes(p.entries().find(e=>e.title==='Air persistence fixture').id),'favorite');
 const pane=root.closest('.workspace-split.mod-right-split');must(pane,'sidebar');pane.style.setProperty('width','320px','important');root.style.zoom='2';await wait(230);
 for(const item of [root.querySelector('input'),root.querySelector('select'),root.querySelector('pre'),button(root,'Insert')]){item.scrollIntoView({block:'nearest'});const rect=item.getBoundingClientRect(),bounds=root.getBoundingClientRect();must(rect.width>0&&rect.left>=bounds.left-2&&rect.right<=bounds.right+2,'zoom clipping '+item.tagName)}
 root.querySelector('input').focus();return {installed:p.manifest.version,entries:p.bundled.length,sourceAndLivePreview:true,selectionActions:true,undoRedo:true,sameFilePane:true,staleClosedRenamedReadingMultiRejected:true,personalSaved:true,zoom:root.style.zoom,sidebarWidth:pane.getBoundingClientRect().width,overflow:root.scrollWidth-root.clientWidth};
};
try{
await send('Network.enable');await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
const result=await evaluate('('+check.toString()+')('+JSON.stringify(phase)+')');
if(phase==='seed'){const ax=await send('Accessibility.getFullAXTree');const names=ax.nodes.map(n=>n.name?.value);for(const name of ['Search templates','section','purpose','Favorites only','Clear filters'])assert.ok(names.includes(name),'AX '+name);result.accessibleNames=true}
assert.deepEqual(remote,[]);console.log(result);await writeFile('.runtime/'+phase+'-results.json',JSON.stringify(result,null,2));
}finally{ws.close()}
