(()=>{
  const frameOptions={child:window!==window.top,diagnostic:true};
  if(!frameOptions.child&&location.pathname.startsWith('/oneportal/app/')&&!location.pathname.replace(/\/+$/,'').endsWith('/marks-entry'))
    return {report:'OnePortal container. Checking embedded frames only.'};
  const probe=// Runs only inside the UPES marks-entry tab, in an isolated world.
// Uses the visible controls only. Never invokes Save, Upload, bulk marking or approval.
(() => {
  'use strict';
  const embedded=typeof frameOptions!=='undefined' && frameOptions.child;
  const diagnostic=typeof frameOptions!=='undefined' && frameOptions.diagnostic;
  const allowed=()=>{
    if(!embedded){
      const path=location.pathname.replace(/\/+$/,'');
      return location.origin==='https://myupes-beta.upes.ac.in' &&
        (path==='/examination/exam-admin/marks-entry'||(path.startsWith('/oneportal/app/')&&path.endsWith('/marks-entry')&&!/\/(auth|login|sso)\//i.test(path)));
    }
    // The browser controller verifies the owning tab, frame lineage, visibility
    // and document version before dispatching any operation in an embedded page.
    if(window===window.top)return false;
    const origin=location.protocol==='https:'?location.origin:globalThis.origin;
    return /^https:\/\/(?:[a-z0-9-]+\.)*upes\.ac\.in$/i.test(origin) &&
      (location.protocol==='https:'||location.href==='about:blank'||location.href==='about:srcdoc') &&
      !/\/(?:auth|oauth2?|login|sso|sign-?in|authenticate|authorize)(?:\/|$)/i.test(location.pathname);
  };
  const all=(root,sel)=>Array.from(root.querySelectorAll(sel));
  const rendered=e=>!!e && e.isConnected && e.getClientRects().length>0 &&
    getComputedStyle(e).visibility==='visible' && !e.closest('[inert],[aria-hidden="true"]');
  if(!allowed() || !document.body || all(document,'input[type="password"],input[autocomplete="one-time-code"]').some(rendered)){
    return diagnostic?{blocked:true}:{error:'Open the signed-in UPES marks-entry roster first.'};
  }
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  const txt=e=>clean(e && e.innerText);
  const locked=e=>!e || e.disabled || e.readOnly || e.matches(':disabled') ||
    !!e.closest('[aria-disabled="true"],[aria-readonly="true"]');
  const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
  const stop=(m='The page changed. Review any partially edited row and scan again.')=>{throw Error(m);};
  const student=/^(\d{5,15})\s*([^\d].*)?$/;
  const rowSelector='tr,mat-row,[role="row"],.ag-row,.table-row';
  const cellSelector='td,mat-cell,[role="cell"],[role="gridcell"]';
  const controls='select,button,[role="button"],[role="combobox"],[aria-haspopup],mat-select,ng-select,.ant-select,.MuiSelect-select,.dropdown-toggle';
  const eligible=/^(select(?: eligibility)?|present|absent|ufm|debarred|withheld|not eligible)$/i;
  const mode=e=>clean(e.tagName==='SELECT' ? (e.selectedOptions[0]||{}).text : txt(e));
  const status=e=>{
    const t=mode(e).toLowerCase();
    return t.startsWith('select')?'Select':t==='present'?'Present':t==='absent'?'Absent':t;
  };
  const supportsInput=e=>rendered(e)&&['text','tel','number'].includes(e.type)&&
    !e.closest('[role="combobox"],ng-select,.ant-select')&&!e.matches('[autocomplete="username"],[autocomplete="one-time-code"]');
  const exam=s=>{
    s=clean(s).toLowerCase().replace(/[^a-z0-9]+/g,'');
    if(/^(midsem|midterm)/.test(s))return 'mid';
    if(/^(endsem|endterm)/.test(s))return 'end';
    if(/^(internalassess|internalmarks|ia$)/.test(s))return 'ia';
    return '';
  };
  function page(){
    if(!allowed())stop('Return to the UPES marks-entry page and scan again.');
    const lines=document.body.innerText.split(/[\n\t]/).map(clean).filter(Boolean);
    const headings=all(document,'th,mat-header-cell,[role="columnheader"]').filter(rendered).map(txt);
    const native=all(document,'select').filter(rendered);
    const selected=native.map(mode);
    // Some engines include every native option in body.innerText. Prioritise
    // the actual marks column together with the currently selected option.
    const hasNative=native.some(e=>Array.from(e.options).filter(o=>exam(o.text)).length>1);
    const labels=hasNative&&headings.some(exam)?[]:lines.filter(x=>x.length<52);
    const kinds=new Set([...headings,...labels,...selected].map(exam).filter(Boolean));
    if(kinds.size!==1)stop('Select one assessment, close any open menus and display the Marks entry table.');
    const course=lines.find(x=>/^[A-Z]{2,10}[- ]?\d{2,8}(?:[_-][A-Z0-9]+)?\s*[–—\-:]/i.test(x)) || '';
    const heading=lines.concat(headings).map(s=>s.toLowerCase()).join(' ');
    if(!/\bstudent\b/.test(heading)||!heading.includes('eligibility')||!heading.includes('status'))
      stop('Expected Student, Eligibility and Status headings. Open the Marks entry tab.');
    if(/\b(approved|finalized|finalised)\b/i.test(lines.slice(0,5).join(' ')))stop('This assessment appears to be final.');
    return {course:course.slice(0,150),exam:[...kinds][0],url:location.href};
  }
  function picker(row) {
    const candidates=all(row,controls).filter(e=>rendered(e)&&eligible.test(mode(e))&&
      !(e.tagName==='BUTTON' && e.type==='submit' && e.form));
    if(candidates.length)return candidates.find(e=>e.tagName==='SELECT')||candidates[candidates.length-1];
    // A custom pill may have no button role. Restrict the fallback to an exact eligibility label.
    const plain=all(row,'span,div,td').filter(e=>rendered(e)&&eligible.test(txt(e))&&!e.closest('button,a,select'));
    return plain.length?plain[plain.length-1]:null;
  }
  function identity(row){
    const cells=all(row,cellSelector).filter(rendered);
    for(const c of cells){
      const m=txt(c).match(student);
      if(m && m[2] && m[2].trim() && !eligible.test(m[2].trim()))return [m[1],clean(m[2])];
    }
    const leaves=all(row,'span,strong,b,p,div,td,small,label,a').filter(e=>rendered(e)&&/^\d{5,15}$/.test(txt(e)));
    if(!leaves.length)return null;
    const sid=txt(leaves[0]);
    let box=leaves[leaves.length-1];
    while(box && box!==row){
      const name=clean(txt(box).slice(sid.length));
      if(txt(box).startsWith(sid) && name && !/\b(Select|Present|Absent|Draft|UFM|Debarred)\b/i.test(name)) return [sid,name];
      box=box.parentElement;
    }
    const c=cells.findIndex(e=>txt(e)===sid);
    if(c>=0 && cells[c+1] && !eligible.test(txt(cells[c+1])))return [sid,txt(cells[c+1])];
    return null;
  }
  function candidates(){
    const rows=all(document,rowSelector).filter(e=>rendered(e)&&/\d{5,15}/.test(txt(e)));
    if(rows.length)return rows.filter(r=>!rows.some(other=>other!==r && r.contains(other)));
    const seen=new Set();
    for(const e of all(document,'span,b,strong,p,div,small,label,a')){
      if(e.childElementCount>1 || !/^\d{5,15}$/.test(clean(e.textContent)) || !rendered(e))continue;
      let r=e.parentElement;
      for(let n=0;r && r!==document.body && n<9;n++,r=r.parentElement){
        if((txt(r).match(/\d{5,15}/g)||[]).length!==1)break;
        if(picker(r) && (/\bDraft\b/i.test(txt(r))||all(r,'input').some(supportsInput))){seen.add(r);break;}
      }
    }
    return Array.from(seen);
  }
  function parse(row){
    const id=identity(row);
    if(!id)return null;
    const [sid,name]=id;
    const control=picker(row);
    const attendance=control?status(control):'Unknown';
    const inputs=all(row,'input').filter(supportsInput);
    const input=inputs.length===1?inputs[0]:null;
    const rowText=txt(row);
    const max=rowText.match(/\bmax(?:imum)?\s*[:.]?\s*([\d.]+)/i);
    let issue='';
    if(inputs.length>1)issue='Multiple marks fields';
    else if(!/\bdraft\b/i.test(rowText))issue='Not a draft row';
    else if(/\b(ufm|debarred|withheld|approved|locked|rejected|ineligible)\b/i.test(rowText))issue='Protected row';
    else if(!control)issue='Check eligibility';
    const cells=all(row,cellSelector).filter(rendered);
    const eligCell=cells.findIndex(c=>c===control || c.contains(control));
    const next=eligCell>=0 ? cells[eligCell+1] : null;
    let value=input?input.value:'';
    if(!input && next){
      const old=txt(next).match(/^([0-9]+(?:\.[0-9]+)?)\s*(?:max|$)/i);
      if(old)value=old[1];
    }
    return {row,control,input,data:{sid,name,attendance,value,canChoose:!!control&&!locked(control),
      canType:!!input&&!locked(input),max:input&&input.max||max&&max[1]||'',issue}};
  }
  function read(){
    const head=page(), entries=candidates().map(parse).filter(Boolean);
    if(!entries.length)stop('No student rows recognised. Make the roster visible and scan again. Use the page layout report if needed.');
    if(entries.length>2000)stop('Choose a smaller portal page size.');
    return {head,entries,rows:entries.map(e=>e.data)};
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  let snap,run=null;
  const markEqual=(a,b)=>/^\d+(?:\.\d+)?$/.test(a) && Number(a)===Number(b);
  const key=r=>[r.sid,r.name];
  function checkPage(){
    if(!same(snap.head,page()))stop('The course or assessment changed. Check the page and scan again.');
  }
  function lookup(item){
    checkPage();
    const found=candidates().filter(r=>txt(r).includes(item.sid)).map(parse).filter(r=>r && r.data.sid===item.sid);
    if(found.length!==1 || found[0].data.name!==item.name || found[0].data.issue)stop();
    return found[0];
  }
  function allowedField(input,v) {
    if(!input || locked(input) || input.value!=='')stop('The mark field is locked or already contains a value.');
    const clone=input.cloneNode(false);
    clone.value=v;
    if(clone.value!==v || !clone.validity.valid || (clone.maxLength>=0 && v.length>clone.maxLength))
      stop('The portal field rejects this mark. Check the range, increments and format.');
  }
  function begin(items,maximum) {
    run=null;
    const now=read();
    if(!same(now.head,snap.head)||!same(now.rows,snap.rows))stop('The preview is out of date. Scan again before filling.');
    const used=new Set();
    if(!items.length)stop();
    for (const item of items) {
      const matches=now.entries.filter(e=>e.data.sid===item.sid);
      if(matches.length!==1 || used.has(item.sid))stop();
      const {data:r,input}=matches[0];
      if(item.name!==r.name || r.issue || r.value!=='' || !['Select',item.attendance].includes(r.attendance) ||
        (r.attendance==='Select'&&!r.canChoose) || (r.max && Number(r.max)!==Number(maximum)))stop();
      if(item.attendance==='Present'){
        if(!/^\d+(?:\.\d+)?$/.test(item.value) || Number(item.value)>Number(maximum))stop();
        if(r.attendance==='Present')allowedField(input,item.value);
      }else if(item.attendance!=='Absent' || item.value!=='' || r.attendance!=='Select')stop();
      used.add(item.sid);
    }
    run={items,cursor:0,maximum};
    return {ok:true};
  }
  function emit(el,name){el.dispatchEvent(new Event(name,{bubbles:true,composed:true}));}
  function click(el){
    if(!el || locked(el)||!rendered(el) || el.closest('a,button[type="submit"],button[type="reset"]'))stop('Cannot safely select this eligibility control. Set it manually and rescan.');
    el.scrollIntoView({block:'nearest'});
    el.click();
  }
  // Only change the assessment dropdown. A course must already be open.
  const examLabel=s=>{
    const x=clean(s).toLowerCase().replace(/\s*\((?:max\s*)?\d+(?:\s*%)?\)$/i,'').replace(/[\s_–—-]/g,'');
    return /^(?:mid(?:sem(?:ester)?|term)(?:exam(?:ination)?|marks)?)$/.test(x)?'mid':
      /^(?:end(?:sem(?:ester)?|term)(?:exam(?:ination)?|marks)?)$/.test(x)?'end':
      /^(?:ia|internalassessment|internalmarks)$/.test(x)?'ia':'';
  };
  const outsideTable=e=>!e.closest('a,table,th,td,mat-table,mat-row,[role="row"],[role="grid"],[role="columnheader"],[role="option"],[role="tab"],[role="menuitem"]') &&
     !(e.closest('button')?.form && e.closest('button').type==='submit');
  function examControls(current) {
    const matches=e=>rendered(e)&&outsideTable(e)&&examLabel(mode(e))===current&&!locked(e);
    const known=all(document,controls+',.select-trigger,.dropdown-trigger,[aria-expanded],[data-toggle="dropdown"],[data-bs-toggle="dropdown"]').filter(matches);
    const nodes=known.length?known:all(document,'div,span').filter(e=>matches(e) &&
      (getComputedStyle(e).cursor==='pointer'||e.querySelector('svg,.caret')) && !e.closest('button,select'));
    return nodes.filter(e=>!nodes.some(f=>e!==f && f.contains(e)));
  }
  async function switchExam(target){
    run=null;
    if(!['mid','end','ia'].includes(target)||!snap)stop();
    checkPage();
    const old=snap.head;
    if(old.exam===target)return {ok:true,changed:false};
    const caution='Save any pending draft, select the assessment manually in UPES and scan again.';
    if(/\b(?:unsaved changes|save changes before|saving[.… ]*(?:$|\n))/im.test(document.body.innerText) ||
       all(document,'[aria-modal="true"],[aria-busy="true"],[role="dialog"],[role="listbox"],[role="menu"]').some(rendered))
      stop('The portal has a pending change, menu or dialog. '+caution);
    const cs=examControls(old.exam);
    if(cs.length!==1)stop('Cannot identify a unique assessment selector. '+caution);
    const c=cs[0];
    if(c.tagName==='SELECT'){
      const opts=Array.from(c.options).filter(o=>examLabel(o.text)===target);
      if(opts.length!==1 || opts[0].disabled || opts[0].parentElement?.disabled ||
          Array.from(c.options).filter(o=>o.value===opts[0].value).length!==1)stop(caution);
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(c,opts[0].value);
      emit(c,'input');emit(c,'change');c.blur();
    }else{
      const options=()=>{
        const list=all(document,'[role="option"],[role="menuitem"],[role="menuitemradio"],mat-option,.ng-option,.ant-select-item-option,.dropdown-item,li,button,div,span')
          .filter(e=>rendered(e)&&examLabel(txt(e))===target&&!e.closest('a,select,table,[role="row"],[role="tab"],[role="columnheader"]'));
        return list.filter(e=>!list.some(n=>e!==n&&e.contains(n)));
      };
      const existing=new Set(options());
      click(c);
      let choices=[];
      for(let n=0;n<22&&!choices.length;n++){
        await wait(75);
        if(!allowed() || location.href!==old.url)stop(caution);
        choices=options().filter(e=>!existing.has(e));
        if(n===5 && !choices.length && rendered(c) && c.getAttribute('aria-expanded')!=='true' &&
           !document.querySelector('[role="listbox"],[role="menu"]')){
          for(const evt of ['pointerdown','mousedown','pointerup','mouseup']){
            const Type=evt.startsWith('pointer')?PointerEvent:MouseEvent;
            c.dispatchEvent(new Type(evt,{bubbles:true,cancelable:true,button:0,pointerType:'mouse'}));
          }
        }
      }
      if(choices.length!==1)stop('No unique assessment option appeared. '+caution);
      const option=choices[0].closest('[role="option"],[role="menuitem"],[role="menuitemradio"],mat-option,.ng-option,.ant-select-item-option,.dropdown-item,li,button')||choices[0];
      if(examLabel(txt(option))!==target || (option.closest('button')?.form && option.closest('button').type==='submit') ||
         old.course&&!document.body.innerText.split(/[\n\t]/).map(clean).includes(old.course))stop(caution);
      click(option);
    }
    // A new menu caption alone is insufficient. Wait for the roster to settle.
    snap=null;
    let previous='',stable=0;
    for(let n=0;n<32;n++){
      await wait(200);
      if(!allowed())stop(caution);
      if(all(document,'[aria-busy="true"],[role="progressbar"],.loading,.spinner').some(rendered)){stable=0;continue;}
      let next;
      try {next=read();}catch{stable=0;continue;}
      if(next.head.course!==old.course)stop('The course changed. Check the course in UPES before scanning.');
      if(next.head.exam!==target){stable=0;continue;}
      const state=JSON.stringify(next.rows);
      stable=previous===state?stable+1:0;
      previous=state;
      if(stable>=2){return {ok:true,changed:true};}
    }
    stop('The new assessment could not be verified. '+caution);
  }
  function choices(label){
    const selectors='[role="option"],[role="menuitem"],[role="menuitemradio"],mat-option,.ng-option,.ant-select-item-option,.dropdown-item,li,button,div,span';
    return all(document,selectors).filter(e=>e.childElementCount<=4 && clean(e.textContent)===label &&
      rendered(e) && txt(e)===label && !e.closest('a,select') && !e.closest('button[type="submit"]'));
  }
  async function selectStatus(control,item){
    const label=item.attendance;
    if(!control || locked(control) || status(control)!=='Select')stop();
    if(control.tagName==='SELECT'){
      const opts=Array.from(control.options).filter(o=>clean(o.text)===label && !o.disabled);
      if(opts.length!==1)stop('No unique eligibility option found. Set it manually and scan again.');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(control,opts[0].value);
      emit(control,'input');emit(control,'change');control.blur();
    }else{
      const before=new Set(choices(label));
      click(control);
      let options=[];
      for(let i=0;i<18;i++){
        await wait(65);
        if(!allowed())stop();
        const added=choices(label).filter(e=>!before.has(e) && !control.contains(e) &&
          (!e.closest(rowSelector)||e.closest(rowSelector)===control.closest(rowSelector)));
        options=added.filter(e=>!added.some(o=>o!==e && e.contains(o)));
        if(options.length)break;
        if(i===5 && rendered(control) && control.getAttribute('aria-expanded')!=='true' && !document.querySelector('[role="listbox"],[role="menu"]')){
          for(const evt of ['pointerdown','mousedown','pointerup','mouseup']){
            const Type=evt.startsWith('pointer')?PointerEvent:MouseEvent;
            control.dispatchEvent(new Type(evt,{bubbles:true,cancelable:true,button:0,pointerType:'mouse'}));
          }
        }
      }
      if(options.length!==1)stop('Could not identify a single '+label+' option. Close the menu, set eligibility manually and scan again.');
      const chosen=options[0].closest('[role="option"],[role="menuitem"],[role="menuitemradio"],mat-option,.ng-option,.ant-select-item-option,.dropdown-item,li,button')||options[0];
      if(txt(chosen)!==label || chosen.closest('button')?.form && chosen.closest('button').type==='submit')stop();
      if(!allowed())stop();
      click(chosen);
    }
    // A framework may replace the input after it first paints the Present flag.
    // Wait a full half-second from the observed flag, then reacquire the row.
    for(let k=0,elapsed=0;k<35&&elapsed<5000;k++,elapsed+=120){
      await wait(120);
      // During a portal refresh the previous row can briefly disappear.
      // Only wait through that gap while the course and assessment still match.
      checkPage();
      if(!candidates().some(row=>txt(row).includes(item.sid)))continue;
      const now=lookup(item);
      if(now.data.attendance===label){
        if(label==='Absent')return;
        await wait(500);elapsed+=500;
        checkPage();
        if(!candidates().some(row=>txt(row).includes(item.sid)))continue;
        const settled=lookup(item);
        if(settled.data.attendance!==label)stop('Present changed during the wait. Inspect the student and rescan.');
        if(settled.data.canType)return;
      }else if(now.data.attendance!=='Select')stop('Unexpected attendance. Check the student and rescan.');
    }
    stop('Eligibility may have changed, but the portal did not show the expected state. Inspect this student and rescan.');
  }
  function valid(entry,item){
    const {input,data}=entry;
    if(data.attendance!==item.attendance || data.issue || data.name!==item.name)return false;
    if(item.attendance==='Absent')return data.value==='' || markEqual(data.value,'0');
    return !!input && markEqual(data.value,item.value) && input.validity.valid && input.getAttribute('aria-invalid')!=='true';
  }
  async function one(i){
    if(!run || i!==run.cursor || i>=run.items.length)stop();
    const item=run.items[i], prior=snap.rows.find(p=>p.sid===item.sid);
    let e=lookup(item);
    if(!same(prior,e.data))stop();
    if(e.data.attendance==='Select')await selectStatus(e.control,item);
    e=lookup(item);
    if(e.data.attendance!==item.attendance)stop();
    if(item.attendance==='Present'){
      const input=e.input;
      if(e.data.max && Number(e.data.max)!==Number(run.maximum))stop('Maximum mark changed. Review eligibility and rescan.');
      allowedField(input,item.value);
      input.focus({preventScroll:true});
      if(lookup(item).input!==input || input.value!=='')stop();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,item.value);
      emit(input,'input');
      if(input.isConnected) {emit(input,'change');input.blur();}
    }
    await wait(300);
    if(!valid(lookup(item),item))stop('The portal did not retain the expected attendance or mark. Inspect the last row and rescan.');
    run.cursor++;
    return {ok:true};
  }
  async function finish(){
    if(!run || run.cursor!==run.items.length)stop();
    await wait(350);
    const after=read();
    if(!same(snap.head,after.head)||!same(snap.rows.map(key),after.rows.map(key)))stop();
    for(const item of run.items){
      const e=after.entries.find(e=>e.data.sid===item.sid);
      if(!e || !valid(e,item))stop('A value changed after entry. Verify the portal and rescan.');
    }
    run=null;
    return {ok:true};
  }
  if(diagnostic){
    // No actions or student data leave this branch.
    const stats={recognised:0,editable:0,pickers:0,reason:''};
    try{
      const found=read();
      stats.recognised=found.rows.length;
      stats.editable=found.rows.filter(r=>r.canType&&!r.issue).length;
      stats.pickers=found.rows.filter(r=>r.canChoose&&!r.issue).length;
      if(!stats.pickers&&!stats.editable)stats.reason='No usable controls in the recognised rows.';
    }catch(e){
      const msg=String(e.message||'');
      stats.reason=msg.startsWith('Select one assessment')?'No single assessment detected.':
        msg.startsWith('Expected Student')?'Missing marks-entry headings.':
        msg.startsWith('This assessment')?'Assessment appears final.':
        msg.startsWith('No student rows')?'Headings found, student rows not recognised.':'Could not read this layout.';
    }
    return stats;
  }
  globalThis.upesMarks=async (method,args)=>{
    try{
      if(method==='switch')return await switchExam(...args);
      if(method==='begin')return begin(...args);
      if(method==='one')return await one(...args);
      if(method==='finish')return await finish();
      stop();
    }catch(e){run=null;return {error:e.message||'Page changed. Inspect the last row.'};}
  };
  try{
    snap=read();
    return {course:snap.head.course,exam:snap.head.exam,rows:snap.rows};
  }catch(e){return {error:e.message||'Unsupported roster.'};}
})()
;return (// Structural counts and a whitelisted outline only. Do not include HTML,
// addresses, class names, credentials, student text, field contents or IDs.
(()=>{
  'use strict';
  if(probe.blocked)return {report:'Skipped a sign-in or unverified document.',recognised:0};
  const out=[];
  const tagSet=new Set('table thead tbody tr th td span div input select option button mat-select mat-cell mat-row mat-table p label b strong a ng-select small section article li ul'.split(' '));
  const roles=new Set('grid table row rowgroup columnheader cell gridcell option combobox listbox button checkbox menu menuitem'.split(' '));
  const types=new Set('text tel number checkbox radio search'.split(' '));
  const visible=e=>e.getClientRects().length && getComputedStyle(e).visibility==='visible' && !e.closest('[aria-hidden="true"],[inert]');
  const all=(root,s)=>Array.from(root.querySelectorAll(s)).filter(visible);
  const count=s=>all(document,s).length;
  const rows=all(document,'tr,mat-row,[role="row"],.table-row,.ag-row');
  const inputs=all(document,'input');
  const fields=inputs.filter(e=>['text','tel','number'].includes(e.type));
  const content=document.body?.innerText||'';
  const markers=['Student','Eligibility','Status','Draft'].map(k=>k+' '+(new RegExp('\\b'+k+'\\b','i').test(content)?'yes':'no'));
  out.push('Tables '+count('table,mat-table,[role="table"],[role="grid"]')+'   Rows '+rows.length+'   Frames '+count('iframe'));
  out.push('Number fields '+fields.filter(e=>e.type==='number').length+'   Text / phone fields '+fields.filter(e=>e.type!=='number').length+'   Checkboxes '+count('input[type="checkbox"],[role="checkbox"]'));
  out.push('Selects '+count('select,mat-select,ng-select')+'   Buttons '+count('button,[role="button"]')+'   Comboboxes '+count('[role="combobox"]'));
  out.push(markers.join('   '));
  out.push('Student rows recognised '+probe.recognised+'   Editable marks '+probe.editable+'   Eligibility controls '+probe.pickers);
  if(probe.reason)out.push('Check • '+probe.reason);
  const sample=[];
  const seen=new Set();
  const idLabel=/^\d{5,15}$/;
  const plain=all(document,'span,strong,b,p,div,td,small,label,a').filter(e=>e.childElementCount===0 && idLabel.test((e.innerText||'').trim()));
  out.push('ID-shaped labels '+plain.length+'   Open shadow roots '+Array.from(document.querySelectorAll('*')).filter(e=>e.shadowRoot).length);
  for (const row of rows.filter(r=>/\d{5,15}/.test(r.innerText)).slice(0,15))sample.push(row);
  if(!sample.length){
    for(const e of plain.slice(0,12)){
      let node=e.parentElement;
      for(let i=0;node && node!==document.body && i<9;i++,node=node.parentElement){
        if((node.innerText.match(/\d{5,15}/g)||[]).length!==1)break;
        if(/\bDraft\b/i.test(node.innerText) && /\b(Select|Present|Absent|UFM|Debarred)\b/i.test(node.innerText)){sample.push(node);break;}
      }
    }
  }
  if(!sample.length && fields.length && /\beligibility\b/i.test(content)){
    const box=fields[0].parentElement?.parentElement?.parentElement;
    if(box && box!==document.body)sample.push(box);
  }
  function describe(e,d){
    if(d>8 || out.length>110)return;
    const tag=e.tagName.toLowerCase(),role=e.getAttribute('role');
    const attrs=[roles.has(role)?role:'',tag==='input' && types.has(e.type)?e.type:'',e.disabled?'disabled':'',e.readOnly?'readonly':'',e.hasAttribute('aria-haspopup')?'popup':''].filter(Boolean);
    out.push('  '.repeat(d)+(tagSet.has(tag)?tag:'element')+(attrs.length?' '+attrs.join(' '):''));
    for(const child of e.children)if(visible(child))describe(child,d+1);
  }
  for(const row of sample){
    const kind=all(row,'input').filter(e=>['number','tel','text'].includes(e.type)).length;
    if(seen.has(kind))continue;
    seen.add(kind);out.push('Row structure');describe(row,0);
    if(seen.size===2)break;
  }
  return {report:out.join('\n'),recognised:probe.recognised};
})()
);})()