// Installed only by the user's toolbar click, scoped to this top-level document.
(()=>{
  if(window.top!==window||!/^https:\/\/[\w-]+\.github\.io\//i.test(location.href)||
     document.querySelector('meta[name="upes-marks"]')?.content!=='1.3.0')return false;
  const base=location.href.split('#')[0];
  const post=payload=>window.postMessage({source:'marks-extension-v13',...payload},location.origin);
  if(globalThis.marksPaired){post({connected:true});return true;}
  if(!confirm('Connect this page to your UPES marks tab?\n\n'+base+
    '\n\nOnly continue if you trust this specific GitHub Pages site with student IDs, names and marks. It will be able to read the roster and switch the assessment. You will confirm each fill. Reload to disconnect.'))return true;
  globalThis.marksPaired=true;
  let busy=false,preview=null;
  window.addEventListener('message',async e=>{
    if(e.source!==window||e.origin!==location.origin||base!==location.href.split('#')[0]||
      e.data?.source!=='marks-page-v13'||!Number.isSafeInteger(e.data.id))return;
    const {id,request}=e.data;
    if(busy)return post({id,error:'A UPES operation is in progress.'});
    busy=true;
    try{
      if(!['scan','sync','layout','begin','one','finish','open'].includes(request?.op))throw Error('Unsupported request.');
      if(['scan','sync','layout'].includes(request.op))preview=null;
      if(request.op==='begin'){
        if(!preview||preview.key!==request.key||!Array.isArray(request.items)||!request.items.length)throw Error('Scan the roster again.');
        const {items,maximum}=request;
        const n=items.filter(r=>r.attendance==='Absent').length;
        const exam=({mid:'Mid Semester',end:'End Semester',ia:'Internal Assessment'})[preview.exam];
        const first=items[0],course=preview.course||'Check the course in UPES';
        if(course!==request.course||JSON.stringify(preview.target)!==JSON.stringify(request.target))throw Error('Check the course and scan again.');
        if(!confirm('Confirm UPES entries\n\n'+exam+' / '+maximum+'\n' +course+'\n'+
          (items.length-n)+' Present, '+n+' Absent\nFirst SAP ID '+first.sid+'   '+first.attendance+' '+first.value+
          (exam==='Internal Assessment'?'\nConfirm that Total contains all IA components.':'')+
          '\n\nReal edits may save immediately. Continue?')){post({id,value:{cancelled:true}});return;}
        preview=null;
      }
      const result=await chrome.runtime.sendMessage(request);
      if(result?.error)throw Error(result.error);
      if(request.op==='scan')preview=result.value;
      post({id,value:result.value});
    }catch(error){post({id,error:error.message||'The extension disconnected. Connect it again.'});}
    finally{busy=false;}
  });
  post({connected:true});
  return true;
})()
