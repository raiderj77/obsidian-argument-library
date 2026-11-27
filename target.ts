import {App,MarkdownView} from 'obsidian';
import {tokens,type Entry} from './core';
export function capture(view:MarkdownView|null){
 if(!view?.file||view.getMode()!=='source')return null;
 const editor=view.editor;
 return {view,file:view.file,path:view.file.path,editor,value:editor.getValue(),selections:JSON.stringify(editor.listSelections()),from:editor.getCursor('from'),to:editor.getCursor('to')};
}
export type Target=ReturnType<typeof capture>;
export function problem(app:App,t:Target){
 if(!t)return 'Place the cursor in an editable Markdown note.';
 if(!app.workspace.getLeavesOfType('markdown').some(l=>l.view===t.view)||t.view.file!==t.file||t.file.path!==t.path||t.view.getMode()!=='source'||t.view.editor!==t.editor)return 'The target changed. Place the cursor again.';
 if(t.editor.listSelections().length!==1)return 'Choose one insertion point.';
 if(t.editor.getValue()!==t.value||JSON.stringify(t.editor.listSelections())!==t.selections)return 'The text or selection changed. Place the cursor again.';
 return '';
}
export function insert(app:App,t:Target,e:Entry,replace:boolean){
 const reason=problem(app,t);if(reason||!t)throw Error(reason);
 const ed=t.editor,start=replace?t.from:t.to,offset=ed.posToOffset(start);
 ed.transaction({changes:[{from:start,to:t.to,text:e.body}]},'argument-library');
 const first=tokens(e)[0],at=offset+(first?.at??e.body.length);
 app.workspace.setActiveLeaf(t.view.leaf,{focus:true});
 ed.focus();ed.setSelection(ed.offsetToPos(at),ed.offsetToPos(at+(first?.token.length??0)));
}
