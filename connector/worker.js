'use strict';
const HOME='https://myupes-beta.upes.ac.in',LOGIN=HOME+'/oneportal/app/auth/login';
const github=url=>/^https:\/\/[\w-]+\.github\.io\//i.test(url||'');
const bad=message=>{throw Error(message);};
const fallback='The portal changed. Check the last student and scan again.';
const script=async(tabId,extra,fields)=>chrome.scripting.executeScript({target:{tabId,...extra},...fields});
chrome.action.onClicked.addListener(async tab=>{
  if(github(tab.url)){
    try{
      const result=await script(tab.id,{},{files:['pair.js']});
      if(result[0]?.result===true)return;
    }catch{}
  }
  await chrome.tabs.create({url:chrome.runtime.getURL('index.html')});
});
function classify(url){
  const u=new URL(url);
  if(u.origin!==HOME||/(^|\/)(auth|login|sign-?in|authorize|sso|oauth2?|mfa|otp)(\/|$|\?)/i.test(u.pathname+'/'+u.hash))return 0;
  const p=u.pathname.replace(/\/+$/,'');
  if(p==='/examination/exam-admin/marks-entry'||p.startsWith('/oneportal/app/')&&p.endsWith('/marks-entry'))return 2;
  return p==='/oneportal/app'||p.startsWith('/oneportal/app/')?1:0;
}
async function portal(open=false){
  const tabs=await chrome.tabs.query({url:HOME+'/*'});
  let choices=tabs.filter(t=>t.url&&classify(t.url)===2);
  if(!choices.length)choices=tabs.filter(t=>t.url&&classify(t.url)===1);
  if(open&&!choices.length)choices=tabs.filter(t=>t.url===LOGIN);
  if(choices.length>1)bad('Keep one UPES marks-entry tab open and retry.');
  if(open){
    if(!choices.length)await chrome.tabs.create({url:LOGIN});
    else{
      await chrome.tabs.update(choices[0].id,{active:true});
      await chrome.windows.update(choices[0].windowId,{focused:true});
    }
    return {ok:true};
  }
  if(!choices.length)bad('Sign in to OnePortal, open Examination → Marks entry and choose a course first.');
  return choices[0].id;
}
// Map cross-origin frame positions without reading content in any sibling frame.
function visibleFrames(){
  if(location.protocol!=='https:'||!/(^|\.)upes\.ac\.in$/i.test(location.hostname)||location.port||
     /\/(auth|login|sign-?in|sso|oauth2?|mfa|otp|authenticate|authorize)(\/|$|\?)/i.test(location.pathname+'/'+location.hash))return null;
  const position=(p,w)=>{for(let n=0;n<p.frames.length;n++)if(p.frames[n]===w)return n;return -1;};
  const path=[];
  try{
    for(let w=window;w!==w.top;w=w.parent){
      if(path.length>=5)return null;
      const i=position(w.parent,w);if(i<0)return null;path.unshift(i);
    }
  }catch{return null;}
  const children=[];
  for(const f of document.querySelectorAll('iframe')){
    const b=f.getBoundingClientRect();
    if(!f.isConnected||f.hidden||!f.getClientRects().length||f.closest('[hidden],[inert],[aria-hidden="true"]')||b.width<12||b.height<12)continue;
    let shown=true;
    for(let e=f;e;e=e.parentElement){
      const css=getComputedStyle(e);
      if(css.visibility!=='visible'||css.display==='none'||css.opacity==='0')shown=false;
    }
    if(shown)children.push(position(window,f.contentWindow));
  }
  return {path,children};
}
async function frames(tabId){
  const data=(await script(tabId,{allFrames:true},{func:visibleFrames})).filter(x=>x.result&&x.documentId);
  const map=new Map(data.map(x=>[x.result.path.join('.'),x]));
  const root=map.get('');
  if(!root||data.length>25||data.length!==map.size)bad('Check the UPES page and its embedded frames.');
  return data.filter(x=>x.result.path.every((v,i,path)=>map.get(path.slice(0,i).join('.'))?.result.children.includes(v)))
    .map(x=>({doc:x.documentId,root:root.documentId,path:x.result.path.join('.'),tabId}));
}
async function probe(tabId,layout){
  const docs=await frames(tabId);
  if(!docs.length)bad(fallback);
  const results=await script(tabId,{documentIds:docs.map(d=>d.doc)},{files:[layout?'report.js':'inspect.js']});
  if(results.length!==docs.length)bad(fallback);
  if(layout)return {report:'Marks Entry 1.3 / Layout only\n'+results.map(x=>'\n'+(x.frameId?'Frame '+x.frameId:'Main page')+'\n'+
    (x.result?.report||'Skipped a sign-in or unrelated page.')).join('\n')};
  const found=results.filter(x=>x.result?.rows?.length);
  if(found.length!==1)bad(found.length?'Multiple rosters detected. Leave a single roster visible.':'No visible roster. Open Marks entry, close menus and check Layout report.');
  const match=found[0],target=docs.find(d=>d.doc===match.documentId);
  return {...match.result,target,key:match.result.key};
}
async function invoke(tabId,ref,method,args){
  const docs=await frames(tabId);
  const doc=docs.find(d=>d.doc===ref.target.doc&&d.root===ref.target.root&&d.path===ref.target.path);
  if(!doc||tabId!==ref.target.tabId)bad(fallback);
  const out=await script(tabId,{documentIds:[doc.doc]},{
    func:async (key,method,args)=>{
      if(!key||globalThis.marksScanKey!==key||typeof globalThis.upesMarks!=='function')return {error:'Scan the roster again.'};
      return await globalThis.upesMarks(method,args);
    },args:[ref.key,method,args]});
  if(!out[0]?.result?.ok)bad(out[0]?.result?.error||fallback);
  return out[0].result;
}
async function handle(r,sender){
  if(sender.id!==chrome.runtime.id||sender.frameId!==0||(!github(sender.url)&&sender.url!==chrome.runtime.getURL('index.html')))bad('Unpaired page.');
  if(r.op==='open')return portal(true);
  const tabId=await portal();
  if(r.op==='layout')return probe(tabId,true);
  if(r.op==='scan'||r.op==='sync'){
    if(!['mid','end','ia'].includes(r.kind))bad('Select an assessment.');
    let page=await probe(tabId,false);
    if(page.exam!==r.kind){
      const old=page;
      await invoke(tabId,old,'switch',[r.kind]);
      page=await probe(tabId,false);
      if(page.exam!==r.kind||page.course!==old.course||page.target.doc!==old.target.doc)bad('Inspect the new assessment, then scan again.');
    }
    return r.op==='sync'?{ok:true,exam:page.exam}:page;
  }
  if(r.op==='begin'){
    if(!Array.isArray(r.items)||!r.items.length||r.items.length>2000||!Number.isFinite(r.maximum)||r.maximum<=0)bad('Check the proposed changes.');
    return invoke(tabId,r,'begin',[r.items,r.maximum]);
  }
  if(r.op==='one'&&Number.isSafeInteger(r.index))return invoke(tabId,r,'one',[r.index]);
  if(r.op==='finish')return invoke(tabId,r,'finish',[]);
  bad('Unknown action.');
}
chrome.runtime.onMessage.addListener((request,sender,respond)=>{
  handle(request,sender).then(value=>respond({value})).catch(e=>respond({error:e.message||fallback}));
  return true;
});
