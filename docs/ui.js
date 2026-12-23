'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const node=(tag,str,cls='')=>{const e=document.createElement(tag);e.textContent=str;e.className=cls;return e;};
  const {names,reconcile,number,counts}=MarksBook;
  const local=location.protocol==='chrome-extension:'&&!!globalThis.chrome?.runtime?.id;
  const login='https://myupes-beta.upes.ac.in/oneportal/app/auth/login';
  let connected=local,sheets=[],practice=false,samples={},kind='',filename='',step=0,maxima={},busy=false;
  let snapshot=null,results=[],cancel=false,sequence=0,loading=false;
  const pending=new Map();
  const current=()=>sheets.filter(x=>x.kind===kind);
  const rows=()=>current().filter(s=>s.selected).flatMap(s=>s.rows);
  const maximum=()=>number(maxima[kind]);
  const ready=()=>results.filter(r=>r.status==='Ready');
  const invalid=()=>kind==='ia'&&current().some(x=>x.partial||x.error);
  function notice(text='',warn=false){
    $('note').hidden=!text;$('note').textContent=text;$('note').className=warn?'warn':'';
  }
  function status(){
    const badge=$('connection');
    badge.textContent=practice?'Practice only':connected?'Connector ready':'Workbook only';
    badge.className='chip '+(practice?'demo':connected?'yes':'');
    $('guideInstall').hidden=local;
    $('setup').hidden=connected;$('startLogin').hidden=!connected;
    if(connected){
      $('setupTitle').textContent='Open your course';
      $('setupText').textContent='You can now work with a UPES tab in this browser. Log in manually and select a course before scanning.';
    }
  }
  window.addEventListener('message',e=>{
    if(local||e.source!==window||e.origin!==location.origin||e.data?.source!=='marks-extension-v13')return;
    if(e.data.connected){
      connected=true;status();notice('Connector ready. Open UPES and choose your course before scanning.');
      if(!busy&&sheets.length)render();
      return;
    }
    const p=pending.get(e.data.id);if(!p)return;
    pending.delete(e.data.id);clearTimeout(p.timeout);
    if(e.data.error)p.reject(Error(e.data.error));else p.resolve(e.data.value);
  });
  async function call(request){
    if(local){
      const resp=await chrome.runtime.sendMessage(request);
      if(!resp||resp.error)throw Error(resp?.error||'Reconnect the browser extension.');
      return resp.value;
    }
    if(!connected){$('guide').showModal();throw Error('Connect the browser extension first.');}
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{pending.delete(id);reject(Error('The browser took too long. Inspect UPES before scanning again.'));},120000);
      pending.set(id,{resolve,reject,timeout});
      window.postMessage({source:'marks-page-v13',id,request},location.origin);
    });
  }
  async function task(fn){
    if(busy)return;
    busy=true;$('work').inert=true;$('welcome').inert=true;$('home').disabled=true;
    try{await fn();}catch(e){notice(e.message||'Could not complete this operation.',true);}
    finally{busy=false;$('work').inert=false;$('welcome').inert=false;$('home').disabled=step===0;}
  }
  const forget=()=>{snapshot=null;results=[];};
  function jump(n){
    step=n;if(step!==2)forget();
    $('search').value='';
    $('filter').replaceChildren(...(step===1?['All students','Needs review','Present','Absent']:['All students','Ready','Held','Matching','Off this page']).map(t=>new Option(t,t)));
    $('filter').selectedIndex=0;render();
    document.querySelector('.scroll').scrollTop=0;
  }
  function init(book,file,demo=false){
    forget();sheets=book;practice=demo;filename=file;maxima={mid:'100',end:'100',ia:'100'};
    kind=Object.keys(names).find(k=>sheets.some(s=>s.kind===k));
    if(!demo)samples={};
    notice();jump(0);
  }
  function load(file){
    if(!file||busy)return;
    task(async()=>{
      notice('Reading your workbook locally…');
      const parsed=await MarksBook.load(file);init(parsed,file.name);
    });
  }
  function demo(){
    const students=['Asha Das','Kiran Rai','Sara Paul','Neel Roy','Meera Dev','Arun Lal','Farah Rao','Nikhil Sen'];
    samples={};
    const book=Object.keys(names).map((k,n)=>{
      const title=['Mid-Sem','End-Sem','IA'][n]+'-Demo';
      const src=students.map((name,i)=>{
        const total=i===3?'a':String(i===0||i===7?0:46+i*6+n*3);
        return {name,sid:String(800000001+i),sheet:title,row:i+3,total,mark:i===3?'':total,attendance:i===3?'Absent':i===7?'Review':'Present',
          reason:i===3?'Explicit absence':i===7?'Blank questions':'Entered marks'};
      });
      samples[k]={course:'DEMO1001 — Practice class',exam:k,rows:src.map((s,i)=>({sid:s.sid,name:i===5?'Amar Lal':s.name,attendance:i===4?'Present':'Select',
        value:i===4?s.mark:'',canType:true,canChoose:true,max:'100',issue:''}))};
      return {title,kind:k,rows:src,column:'F',selected:true};
    });
    init(book,'Fictional students · No portal edits',true);
  }
  function change(k){
    if(k===kind||busy)return;
    notice();kind=k;jump(0);
    if(!practice&&connected)task(async()=>{
      notice('Selecting '+names[k]+' in UPES…');
      await call({op:'sync',kind:k});
      notice('UPES now shows '+names[k]+'. Review attendance and scan to check the roster.');
    });
  }
  function render(){
    status();
    $('home').disabled=busy||step===0;
    for(let n=0;n<3;n++)$('nav'+n).className=step===n?'active':'';
    $('welcome').hidden=!!sheets.length;$('work').hidden=!sheets.length;
    if(!sheets.length)return;
    $('mode').textContent=practice?'Practice class':step===0?'Excel workbook':names[kind]+'  /  '+maxima[kind];
    $('title').textContent=['Choose an assessment','Attendance and totals','Portal review'][step];
    $('filename').textContent=filename+(step===2?'  ·  '+(snapshot.course||'Check the course in UPES'):'');
    $('assess').replaceChildren();
    for(const k of Object.keys(names)){
      if(!sheets.some(s=>s.kind===k))continue;
      const b=node('button',names[k],k===kind?'picked':'');b.setAttribute('aria-pressed',k===kind?'true':'false');b.onclick=()=>change(k);
      $('assess').append(b);
    }
    $('max').value=maxima[kind];$('max').disabled=step!==0;
    $('hint').className='tip'+(invalid()?' warn':'');
    $('hint').textContent=invalid()?'IA is on hold. Complete missing or partial final totals and reopen the workbook.':
      practice?'Practice uses a simulated roster. Changing the assessment keeps your practice entries.':
      step===0?(connected?'Save any pending UPES draft before switching. Selecting another assessment here also changes the open portal. ':'Select the tabs for your course. ')+
      'Enter the portal maximum. Total is used without scaling.':
      step===1?'Confirm blank attempts as Present or Absent. Leave uncertain rows on Review. Scan portal selects the matching assessment for the open course.':
      'Check the course and section. Filters only change the display. UPES may save changes immediately. Save and Send for Approval remain manual.';
    for(const [id,show] of Object.entries({filterWrap:step>0,back:step>0,csv:step>0,layout:step===1&&!practice,open:step===1&&!practice,review:step===0,
        scan:step>0,trial:step===2,fill:step===2,replace:step===0}))$(id).hidden=!show;
    $('back').textContent=step===1?'← Change assessment':'← Attendance';
    $('scan').textContent=step===2?'Rescan':practice?'Match practice roster →':'Scan portal →';
    $('scan').className=step===1?'primary':'';
    $('open').textContent=connected?'Show UPES':'Open UPES';
    draw();
  }
  function draw(){
    const head=node('tr','');
    const labels=[
      ['Use','Worksheet','Total column','Students','Needs review','Status'],
      ['SAP ID','Student name','Total','Attendance','Worksheet · row','Check'],
      ['SAP ID','Student name','Portal now','Proposed','Worksheet · row','Result']
    ][step];
    for(const title of labels)head.append(node('th',title));
    $('thead').replaceChildren(head);const body=$('body');body.replaceChildren();
    const add=(...values)=>{const tr=node('tr','');for(const v of values){
      const td=node('td','');if(v instanceof Node)td.append(v);else td.textContent=v??'';tr.append(td);
    }body.append(tr);};
    const src=rows(),dups=counts(src);
    const filter=$('filter').value,query=$('search').value.toLowerCase().trim();
    const include=(s,state)=>(''+s.sid+' '+s.name).toLowerCase().includes(query)&&(!filter||filter==='All students'||filter===state);
    if(step===0){
      for(const sheet of current()){
        const check=node('input','');check.type='checkbox';check.checked=sheet.selected;check.disabled=!!sheet.error;
        check.setAttribute('aria-label','Use '+sheet.title);
        check.onchange=()=>{sheet.selected=check.checked;draw();};
        const problem=sheet.error||(sheet.partial?'Incomplete IA':'');
        add(check,sheet.title,sheet.column||'—',sheet.rows.length,sheet.rows.filter(r=>r.attendance==='Review').length,
          node('span',problem||'Read successfully',problem?'pill warn':'pill good'));
      }
      $('stats').textContent=current().filter(x=>x.selected).length+' tabs selected   ·   '+src.length+' student rows';
      $('review').disabled=invalid()||!src.length||!(maximum()>0);
      return;
    }
    if(step===1){
      let held=0;
      for(const s of src){
        const reason=dups.get(s.sid)>1?'Duplicate Excel ID':s.blocked?s.reason:s.attendance==='Present'&&!(number(s.mark)<=maximum())?'Check mark range':'';
        const review=!!reason||s.attendance==='Review';if(review)held++;
        if(!include(s,review?'Needs review':s.attendance))continue;
        const select=node('select','');select.setAttribute('aria-label','Attendance for '+s.sid);
        for(const label of ['Review','Present','Absent'])if(label!=='Present'||s.mark!=='')select.append(new Option(label,label));
        select.value=s.attendance;select.onchange=()=>{s.attendance=select.value;draw();};
        add(s.sid,s.name,s.total||'—',reason?'Held':select,s.sheet+' · '+s.row,node('span',reason||s.reason,review?'pill warn':''));
      }
      $('stats').textContent=src.length+' students   ·   '+held+' need review';
    }else{
      const num=ready().length,matching=results.filter(r=>r.status==='Already matches').length,off=results.filter(r=>r.status==='Off this page').length;
      $('stats').textContent=num+' ready   ·   '+matching+' matching   ·   '+(results.length-num-matching-off)+' held   ·   '+off+' off page';
      $('fill').textContent='Fill all '+num+' ready rows';
      $('fill').disabled=$('trial').disabled=!snapshot?.canFill||!num;
      for(const {s,p,status} of results){
        const state=status==='Ready'?'Ready':status==='Already matches'?'Matching':status==='Off this page'?status:'Held';
        if(!include(p||s,state))continue;
        add((p||s).sid,status==='Name mismatch'?p.name+' ≠ '+s.name:(p||s).name,
          p?p.attendance+(p.value?' · '+p.value:''):'—',s?s.attendance+(s.attendance==='Present'?' · '+s.mark:''):'—',
          s?s.sheet+' · '+s.row:'—',node('span',status,'pill '+(state==='Held'?'warn':'good')));
      }
    }
    if(!body.children.length)add('No students match this filter.');
  }
  function scan(){
    if(busy)return;
    task(async()=>{
      if(step===2)jump(1);
      notice('Checking '+names[kind]+' and matching student records…');
      const page=practice?samples[kind]:await call({op:'scan',kind});
      if(page.exam!==kind)throw Error('Assessment mismatch. Check the roster and scan again.');
      snapshot={...page,canFill:true};results=reconcile(rows(),page.rows,maximum());jump(2);notice();
    });
  }
  async function fill(first){
    if(busy||step!==2||!snapshot?.canFill||snapshot.exam!==kind)return;
    const batch=first?ready().slice(0,1):ready();
    if(!batch.length)return;
    const items=batch.map(({s,p})=>({sid:p.sid,name:p.name,attendance:s.attendance,value:s.attendance==='Present'?s.mark:''}));
    const ref={target:snapshot.target,key:snapshot.key},course=snapshot.course||'Check the course in UPES';
    const absent=items.filter(i=>i.attendance==='Absent').length;
    if((practice||local)&&!confirm('Confirm '+(practice?'practice':'UPES')+' entries\n\n'+names[kind]+' / '+maximum()+'\n'+course+'\n'+
      (items.length-absent)+' Present, '+absent+' Absent\nFirst SAP ID '+items[0].sid+'   '+items[0].attendance+' '+items[0].value+
      (kind==='ia'?'\nConfirm that Total includes all IA components.':'')+'\n\n'+(practice?'Update the simulated roster?':'These edits may save immediately. Continue?')))return;
    await task(async()=>{
      let done=0,started=false;cancel=false;
      try{
        if(!practice){
          const ok=await call({op:'begin',...ref,maximum:maximum(),items,course});
          if(ok.cancelled)return;
          if(!ok.ok)throw Error('Recheck the proposed entries.');
        }
        snapshot.canFill=false;$('progress').hidden=false;$('stop').disabled=false;
        $('meter').max=items.length;$('meter').value=0;
        for(let i=0;i<batch.length&&!cancel;i++){
          started=true;$('count').textContent='Checking '+(i+1)+' of '+batch.length+' · '+items[i].sid;
          if(practice)await new Promise(resolve=>setTimeout(resolve,items[i].attendance==='Present'?500:150));
          else if(!(await call({op:'one',...ref,index:i})).ok)throw Error('Entry interrupted.');
          Object.assign(batch[i].p,{attendance:items[i].attendance,value:items[i].value});
          batch[i].status='Verified in field';$('meter').value=++done;started=false;
        }
        if(!practice&&done===batch.length&&!(await call({op:'finish',...ref})).ok)throw Error('Check the batch in UPES.');
        notice(done+' of '+batch.length+' rows checked. '+(done<batch.length?'Stopped. ':'')+(practice?'Rescan to see the practice results.':'Verify the draft in UPES, then rescan before continuing.'));
      }catch(e){
        snapshot.canFill=false;
        if(started)batch[done].status='Check partial edit';
        for(const r of batch.slice(0,done))r.status='Verify in UPES';
        notice(done+' of '+batch.length+' rows checked. '+e.message+' Inspect the last student and rescan.',true);
      }finally{
        $('progress').hidden=true;
        if(!snapshot.canFill){for(const r of ready())r.status='Rescan to fill';$('filter').selectedIndex=0;draw();}
      }
    });
  }
  function save(){
    const grid=[['Assessment','Course','SAP ID','Workbook name','Portal name','Tab','Row','Total','Attendance','Proposed mark','Portal status','Portal mark','Check']];
    for(const {s,p,status} of step===2?results:rows().map(s=>({s,status:s.reason})))grid.push([names[kind],snapshot?.course,s?.sid||p?.sid,s?.name,p?.name,s?.sheet,s?.row,s?.total,s?.attendance,s?.attendance==='Present'?s.mark:'',p?.attendance,p?.value,status]);
    const safe=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const blob=new Blob(['\uFEFF'+grid.map(r=>r.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const link=node('a','');link.download='Private-review-'+kind+'.csv';link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function openPortal(){
    if(connected)task(()=>call({op:'open'}));
    else window.open(login,'_blank','noopener,noreferrer');
  }
  function goHome(){if(!busy&&step){notice();jump(0);}}
  $('choose').onclick=$('replace').onclick=()=>{$('file').value='';$('file').click();};
  $('file').onchange=()=>load($('file').files[0]);
  for(const event of ['dragenter','dragover','dragleave','drop'])$('drop').addEventListener(event,e=>{
    e.preventDefault();$('drop').classList.toggle('hover',event==='dragenter'||event==='dragover');
    if(event==='drop')load(e.dataTransfer.files[0]);
  });
  $('practice').onclick=demo;
  $('help').onclick=$('setup').onclick=()=>$('guide').showModal();
  $('close').onclick=()=>$('guide').close();
  $('home').onclick=goHome;
  window.addEventListener('keydown',e=>{if(e.altKey&&e.key==='Home'&&!document.querySelector('dialog[open]')){e.preventDefault();goHome();}});
  $('max').oninput=()=>{maxima[kind]=$('max').value.trim();draw();};
  $('review').onclick=()=>{if(!invalid()&&rows().length&&maximum()>0){notice();jump(1);}};
  $('back').onclick=()=>{notice();jump(step-1);};
  $('scan').onclick=scan;$('trial').onclick=()=>fill(true);$('fill').onclick=()=>fill(false);
  $('stop').onclick=()=>{cancel=true;$('stop').disabled=true;};
  $('open').onclick=$('startLogin').onclick=openPortal;
  $('filter').onchange=$('search').oninput=draw;$('csv').onclick=save;
  $('layout').onclick=()=>task(async()=>{
    const result=await call({op:'layout'});$('layoutText').value=result.report;$('report').showModal();$('copy').textContent='Copy report';
  });
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText($('layoutText').value);$('copy').textContent='Copied';}
    catch{$('layoutText').select();$('copy').textContent='Press Ctrl+C or ⌘C';}
  };
  $('closeReport').onclick=()=>$('report').close();
  render();
})();
