// Structural counts and a whitelisted outline only. Do not include HTML,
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
