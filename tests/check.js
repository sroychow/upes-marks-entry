// Offline integration test using local pages, fake Chrome APIs and a synthetic roster.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const book=require('../docs/workbook.js');
const fixture=require('./fixture.js');
const {root,people,E,Input,Select,address}=fixture();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const cn='connector/',source='https://test.github.io/marks/';
let ack=true,granted=0,tools={},count=1,presentTime,markTime;
const ctx=(document,url,top)=>{
  const w={frames:[]};w.parent=w.top=top||w;
  if(top)top.frames.push(w);
  return vm.createContext({crypto,window:w,location:new URL(url),document,setTimeout,Event,
    HTMLInputElement:Input,HTMLSelectElement:Select,MouseEvent:Event,PointerEvent:Event,
    getComputedStyle:()=>({visibility:'visible',opacity:'1',display:'block'})});
};
const body=new E('body');body.body=body;
const parent=ctx(body,'https://myupes-beta.upes.ac.in/oneportal/app/dashboard');
const child=ctx(root,'https://academic.upes.ac.in/exam/roster',parent.window);
const iframe=body.add(new E('iframe'));iframe.contentWindow=child.window;
const docs=[parent,child];
const sender={id:'tool',frameId:0,url:source};
const runtime={id:'tool',onMessage:{addListener:f=>tools.message=f},getURL:file=>'chrome-extension://tool/'+file,
 sendMessage:req=>new Promise(resolve=>tools.message(req,sender,resolve))};
const chrome={
  action:{onClicked:{addListener:f=>tools.click=f}},runtime,
  tabs:{query:async()=>Array.from({length:count},(_,i)=>({id:i+1,url:parent.location.href})),create:async({url})=>tools.opened=url},
  scripting:{executeScript:async({target,func,files,args})=>{
    const worlds=target.tabId===77?[paired]:docs;
    const out=[];
    for(let i=0;i<worlds.length;i++){
      const doc='document'+i;
      if(target.documentIds&&!target.documentIds.includes(doc))continue;
      const code=func?'('+String(func)+')(...'+JSON.stringify(args||[])+')':read(cn+files[0]);
      out.push({documentId:doc,frameId:i,result:await vm.runInContext(code,worlds[i])});
    }
    return out;
  }}
};
const page={handlers:[],postMessage(payload){
  if(payload.source==='marks-extension-v13')tools.last=payload;
},addEventListener(event,fn){if(event==='message')this.handlers.push(fn)}};
page.top=page;
const paired=vm.createContext({chrome,document:{querySelector:()=>({content:'1.3.0'})},window:page,
 location:new URL(source),confirm:()=>{granted++;return ack;}});
const worker=vm.createContext({chrome,URL});
vm.runInContext(read(cn+'worker.js'),worker);
let seq=0;
async function rpc(request){
  const id=++seq;
  await page.handlers[0]({source:page,origin:new URL(source).origin,data:{source:'marks-page-v13',id,request}});
  assert.equal(tools.last.id,id);
  return tools.last;
}
class Elem{
  constructor(tag){this.tagName=tag;this.children=[];this.value='';this.classList={toggle(){}};this.hidden=false;}
  setAttribute(){}
  addEventListener(){}
  replaceChildren(...x){this.children=x;}
  append(...x){this.children.push(...x);}
  get selectedIndex(){return this._idx;}
  set selectedIndex(i){this._idx=i;this.value=this.children[i]?.value||'';}
}
async function ui(){
  const html=read('docs/index.html');
  const dom=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Elem('div')]));
  const document={getElementById:id=>{assert.ok(dom[id],id);return dom[id];},querySelector:()=>new Elem('div'),createElement:t=>new Elem(t)};
  const app=vm.createContext({document,window:{addEventListener(){}},Node:Elem,Option:class extends Elem{constructor(t,v){super('option');this.value=v;}},
    location:new URL(source),MarksBook:book,setTimeout,clearTimeout,confirm:()=>true});
  vm.runInContext(read('docs/ui.js'),app);
  dom.practice.onclick();assert.ok(!dom.work.hidden);
  dom.review.onclick();assert.equal(dom.body.children.length,8);
  dom.scan.onclick();await delay(10);assert.ok(!dom.fill.disabled);
  assert.equal(dom.fill.textContent,'Fill all 5 ready rows');
  await dom.trial.onclick();assert.ok(dom.fill.disabled);
  dom.scan.onclick();await delay(10);assert.equal(dom.fill.textContent,'Fill all 4 ready rows');
  dom.home.onclick();dom.assess.children[1].onclick();dom.review.onclick();dom.scan.onclick();await delay(10);
  assert.equal(dom.fill.textContent,'Fill all 5 ready rows');
  assert.ok(dom.mode.textContent.includes('Practice'));console.log('Practice, first-row fill, rescan and Home passed.');
}
async function test(){
  assert.equal(book.exam('Mid-sem-Geology'),'mid');assert.equal(book.exam('IA-Physics'),'ia');assert.equal(book.exam('End-Sem-Physics'),'end');
  const row=(x,total='0')=>book.source('Mid-Sem',3,[{v:'800000001'},{v:'Test Student 1'},{v:x,num:x!==''},{v:total,f:'SUM(C3:C3)'}],0,1,3,-1);
  assert.equal(row('').attendance,'Review');assert.equal(row('0').attendance,'Present');
  assert.ok(row('4').blocked);
  await ui();
  await tools.click({id:77,url:'https://example.org'});assert.equal(tools.opened,'chrome-extension://tool/index.html');
  await tools.click({id:77,url:source});assert.ok(tools.last.connected);assert.equal(granted,1);
  const report=(await rpc({op:'layout'})).value.report;
  assert.ok(report.includes('Student rows recognised 4'));assert.ok(!report.includes('8000000'));
  assert.ok((await rpc({op:'sync',kind:'end'})).value.ok);
  assert.ok((await rpc({op:'sync',kind:'ia'})).value.ok);
  const preview=(await rpc({op:'scan',kind:'mid'})).value;
  assert.equal(preview.exam,'mid');assert.equal(preview.rows.length,4);
  const ref={target:preview.target,key:preview.key};
  const items=preview.rows.slice(1,3).map((s,i)=>({sid:s.sid,name:s.name,attendance:i?'Absent':'Present',value:i?'':'68'}));
  const begin={op:'begin',...ref,items,maximum:100,course:preview.course};
  ack=false;assert.ok((await rpc(begin)).value.cancelled);assert.equal(people[1].picker.value,'Select');
  ack=true;assert.ok((await rpc(begin)).value.ok);assert.equal(granted,3);
  const old=people[1].picker.change;
  people[1].picker.change=()=>{presentTime=Date.now();old();};
  people[1].input.change=()=>markTime=Date.now();
  for(let index=0;index<2;index++)assert.ok((await rpc({op:'one',...ref,index})).value.ok);
  assert.ok((await rpc({op:'finish',...ref})).value.ok);
  assert.ok(markTime-presentTime>=500);assert.equal(people[1].input.value,'68');assert.equal(people[2].input.value,'');assert.equal(people[2].picker.value,'Absent');
  assert.ok((await rpc({op:'one',...ref,index:2})).error);
  iframe.hidden=true;assert.ok((await rpc({op:'scan',kind:'mid'})).error);iframe.hidden=false;
  count=2;assert.ok((await rpc({op:'scan',kind:'mid'})).error);
  count=1;sender.url='https://example.org';assert.ok((await rpc({op:'scan',kind:'mid'})).error);
  console.log('Pairing, embedded roster, selection, confirmation, 500 ms wait, attendance, marks and stale target checks passed.');
}
test().catch(e=>{console.error(e);console.error(tools.last?.error);process.exit(1);});
