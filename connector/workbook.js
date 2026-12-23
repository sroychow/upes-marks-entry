/* Read-only XLSX support. Local ZIP/XML parsing, no external resources or formula engine. */
'use strict';
const MarksBook=(()=>{
  const names={mid:'Mid Semester',end:'End Semester',ia:'Internal Assessment'};
  const clean=x=>String(x??'').normalize('NFC').replace(/\s+/g,' ').trim();
  const key=x=>clean(x).toLowerCase().replace(/[^a-z0-9]/g,'');
  function exam(title){
    const choices=[/mid[\W_]*sem/i.test(title)&&'mid',/end[\W_]*sem/i.test(title)&&'end',
      (/(^|[\W_])ia([\W_]|$)|internal[\W_]*assess/i.test(title)||/^IA[A-Z]/.test(title))&&'ia'].filter(Boolean);
    return choices.length===1?choices[0]:'';
  }
  const number=x=>/^\d+(?:\.\d+)?$/.test(String(x))&&String(x).length<=32&&String(x).replace(/[.]/g,'').replace(/^0+/,'').length<=15?Number(x):NaN;
  const digits=n=>String(n).replace(/\.0+$/,'').replace(/(\.\d*?)0+$/,'$1');
  function fail(msg){throw Error(msg);}
  const crcTable=Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);return i;});
  function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
  function archive(buffer){
    const view=new DataView(buffer),len=view.byteLength, entries=new Map(),utf=new TextDecoder('utf-8',{fatal:true});
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
    let end=len-22;
    while(end>=Math.max(0,len-65557)&&u32(end)!==0x06054b50)end--;
    if(end<Math.max(0,len-65557)||u16(end+4)||u16(end+6)||end+22+u16(end+20)!==len)fail('Select a valid, unencrypted .xlsx file.');
    let pos=u32(end+16),count=u16(end+10),total=0;
    if(count>5000)fail('Workbook contains too many parts.');
    for(let i=0;i<count;i++){
      if(u32(pos)!==0x02014b50||u16(pos+8)&1)fail('Corrupt or encrypted workbook.');
      const n=u16(pos+28),size=u32(pos+24),offset=u32(pos+42),method=u16(pos+10),packed=u32(pos+20);
      const path=utf.decode(new Uint8Array(buffer,pos+46,n));
      if(entries.has(path)||path.split('/').includes('..')||u32(offset)!==0x04034b50)fail('Invalid workbook paths.');
      if((total+=size)>100*1024*1024)fail('Expanded workbook exceeds 100 MB.');
      const start=offset+30+u16(offset+26)+u16(offset+28);
      if(start+packed>len)fail('Incomplete workbook.');
      entries.set(path,{start,packed,size,method,checksum:u32(pos+16)});
      pos+=46+n+u16(pos+30)+u16(pos+32);
    }
    return async function xml(path,optional=false){
      const part=entries.get(path);
      if(!part){if(optional)return null;fail('A required workbook part is missing. Save again as .xlsx.');}
      const {start,packed,size,method,checksum}=part;
      let data=new Uint8Array(buffer,start,packed);
      if(method===8){
        let decoder;
        try{decoder=new DecompressionStream('deflate-raw');}catch{fail('Use a recent version of Chrome, Edge or Firefox for Excel files.');}
        const stream=new Blob([data]).stream().pipeThrough(decoder).getReader();
        data=new Uint8Array(size);let written=0;
        for(;;){
          const {done,value}=await stream.read();if(done)break;
          if(written+value.length>size){await stream.cancel();fail('Invalid worksheet size.');}
          data.set(value,written);written+=value.length;
        }
        if(written!==size)fail('Truncated worksheet.');
      }else if(method!==0)fail('Unsupported workbook compression.');
      if(size!==data.length||crc(data)!==checksum)fail('Workbook integrity check failed.');
      const text=utf.decode(data);
      if(/<!DOCTYPE|<!ENTITY/i.test(text))fail('Unsupported XML definitions.');
      const doc=new DOMParser().parseFromString(text,'application/xml');
      if(doc.getElementsByTagNameNS('*','parsererror').length)fail('Invalid spreadsheet XML.');
      return doc;
    };
  }
  const els=(root,name)=>root?Array.from(root.getElementsByTagNameNS('*',name)):[];
  const first=(root,name)=>els(root,name)[0];
  const attr=(e,k)=>e?.getAttribute(k)??'';
  const col=s=>[...s.toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
  function letter(i){return (i>=26?letter(Math.floor(i/26)-1):'')+String.fromCharCode(i%26+65);}
  const sumRx=/^\s*=?\s*SUM\s*\(\s*\$?([a-z]+)\$?(\d+)\s*:\s*\$?([a-z]+)\$?(\d+)\s*\)\s*$/i;
  function source(title,index,cells,ci,cn,ct,ca){
    const value=k=>clean(cells[k]?.v);
    const sid=value(ci),name=value(cn),att=value(ca).toUpperCase(),t=cells[ct];
    if((!sid&&!name)||['total','average','grandtotal','studentid','sapid'].includes(key(sid))||
      (!sid&&['total','average','grandtotal'].includes(key(name))))return;
    let total=value(ct);
    const make=(reason,attendance='Review',mark='',blocked=false)=>({sheet:title,row:index,sid,name,total,mark,attendance,reason,blocked});
    const hold=reason=>make(reason,'Review','',true);
    if(!/^\d{5,15}$/.test(sid)||!name)return hold('Check SAP ID and name');
    if(cells[ci].f||cells[cn].f)return hold('Formula in identity');
    if(att&&!['P','PRESENT','A','ABSENT'].includes(att))return hold('Unknown attendance');
    const m=t?.f?.match(sumRx);
    let parts=cells.slice(0,ct).filter((c,i)=>c&&![ci,cn,ca].includes(i));
    if(m){
      const left=col(m[1]),right=col(m[3]);
      if(+m[2]!==index||+m[4]!==index||left<0||right>=ct||left>right||[ci,cn,ca].some(j=>j>=left&&j<=right))return hold('Check SUM range');
      parts=cells.slice(left,right+1).filter(Boolean);
      if(parts.some(c=>c.error||c.f&&!c.v))return hold('Recalculate inputs');
      const calc=parts.reduce((v,c)=>v+(c.num?Number(c.v):0),0);
      if(!Number.isFinite(calc)||(total&&(!Number.isFinite(number(total))||Math.abs(number(total)-calc)>1e-9)))return hold('Total differs from SUM');
      if(!total)total=String(Number(calc.toPrecision(15)));
    }else if(t?.f){
      if(!total)return hold('Recalculate and save');
      if(number(total)===0&&!att)return make('Confirm formula zero','Review','0');
    }
    const nums=parts.some(c=>c.num||Number.isFinite(number(c.v)));
    if(att==='A'||att==='ABSENT'||total.toUpperCase()==='A'){
      if(att==='P'||att==='PRESENT'||(Number.isFinite(number(total))&&number(total)!==0)||nums)
        return hold('Conflict • sum '+Number(parts.reduce((v,c)=>v+(c.num?Number(c.v):0),0).toPrecision(15)));
      return make('Explicit absence','Absent');
    }
    if(!total)return hold('No Total');
    const n=number(total);
    if(!Number.isFinite(n)||t?.error||t?.date)return hold('Invalid Total');
    const mark=digits(total);
    if(att==='P'||att==='PRESENT')return make('Attendance column','Present',mark);
    if(!n&&!parts.some(c=>clean(c.v))&&(m||ct>2+(ca>=0&&ca<ct?1:0)))return make('Blank questions','Review',mark);
    if(!n&&m&&!nums)return make('Check question entries','Review',mark);
    return make(t?.f&&!m?'Saved formula value':'Entered marks','Present',mark);
  }
  function parseSheet(doc,strings,styles,title,kind){
    const head=[],records=[],shared=new Map();let ci,cn,ct,ca=-1,partial=false,later=false,seen=0,last=0;
    const rows=els(first(doc,'sheetData'),'row');
    const ids=['sapid','studentsapid','studentid','sap','sapnumber','sapno','studentidsapid','sapidstudentid'];
    const ns=['name','studentname','nameofstudent','fullname','studentsname','nameofthestudent'];
    for(const row of rows){
      const index=+attr(row,'r')||last+1;
      if(index<=last||index>20000)fail('Check worksheet row numbering or size.');
      last=index;
      const cells=[];
      for(const cell of els(row,'c')){
        const ref=attr(cell,'r').match(/^([A-Z]+)(\d+)$/i);
        const j=ref?col(ref[1]):cells.length;
        if(j>=300||++seen>750000||cells[j]||ref&&+ref[2]!==index)fail('Invalid cell reference or sheet too large.');
        const type=attr(cell,'t'),f=first(cell,'f'),style=styles[+attr(cell,'s')];
        let v=first(cell,'v')?.textContent??'';
        const num=(!type||type==='n')&&v!=='';
        if(type==='s'){if(!/^\d+$/.test(v)||+v>=strings.length)fail('Missing shared text.');v=strings[+v];}
        else if(type==='inlineStr')v=els(cell,'t').map(t=>t.textContent).join('');
        else if(num&&style?.pad&&/^\d+$/.test(v))v=v.padStart(style.pad,'0');
        let formula=f?(f.textContent||'#shared'):'';
        if(attr(f,'t')==='shared'){
          const id=attr(f,'si');
          if(f.textContent)shared.set(id,{j,index,formula,ref:attr(f,'ref')});
          else{
            const master=shared.get(id),range=master?.ref.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
            if(!range||j!==master.j||col(range[1])!==j||col(range[3])!==j||index<+range[2]||index>+range[4]){
              if(master&&sumRx.test(master.formula))fail('Check shared SUM range.');
            }else if(sumRx.test(master.formula)){
              formula=master.formula.replace(/([A-Z]+)(\$?)(\d+)/ig,(_,column,absolute,r)=>column+absolute+(absolute?Number(r):Number(r)+index-master.index));
            }
          }
        }
        cells[j]={v,num,error:type==='e'||type==='b',date:style?.date||type==='d',f:formula};
      }
      if(ci===undefined){
        if(index>40)break;
        const labels=cells.map(c=>key(c?.v));head.push(labels);
        const find=list=>labels.map((k,i)=>list.includes(k)?i:-1).filter(i=>i>=0);
        const i=find(ids),n=find(ns);
        if(i.length!==1||n.length!==1)continue;
        const totals=new Set();head.forEach(r=>r.forEach((k,j)=>{if(k==='total')totals.add(j);}));
        if(totals.size!==1)fail('Expected one Total heading.');
        ci=i[0];cn=n[0];ct=[...totals][0];ca=find(['attendance','presentabsent','eligibility'])[0]??-1;
        if([ci,cn,ca].includes(ct))fail('Check the Total column.');
        later=kind==='ia'&&head.some(r=>r.slice(ct+1).some(k=>/^(viva|assignment|cct)/.test(k)));
        continue;
      }
      const r=source(title,index,cells,ci,cn,ct,ca);
      if(r){
        if(kind==='ia'&&(r.reason==='No Total'||later&&sumRx.test(cells[ct]?.f||'')))partial=true;
        records.push(r);
      }
    }
    if(!records.length)fail('Check the SAP ID, Name and Total headings and student rows.');
    return {title,kind,rows:records,column:letter(ct),partial,selected:true};
  }
  async function load(file){
    if(!/\.xlsx$/i.test(file.name)||file.size>25*1024*1024)fail('Choose a saved .xlsx under 25 MB.');
    const xml=archive(await file.arrayBuffer());
    const wb=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels');
    const strings=els(await xml('xl/sharedStrings.xml',true),'si').map(s=>els(s,'t').map(t=>t.textContent).join(''));
    const stylesXml=await xml('xl/styles.xml',true),formats=new Map(els(stylesXml,'numFmt').map(f=>[attr(f,'numFmtId'),attr(f,'formatCode')]));
    const styles=els(first(stylesXml,'cellXfs'),'xf').map(x=>{
      const id=attr(x,'numFmtId'),fmt=formats.get(id)||'';
      return {pad:/^0{2,32}$/.test(fmt)?fmt.length:0,date:+id>=14&&+id<=22||+id>=45&&+id<=47||/[ydhs]/i.test(fmt.replace(/"[^"]*"/g,''))};
    });
    const sheets=[],paths=new Set();
    for(const sheet of els(wb,'sheet')){
      const title=attr(sheet,'name'),kind=exam(title);
      if(!kind||!['','visible'].includes(attr(sheet,'state')))continue;
      const rid=attr(sheet,'r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
      const rel=els(rels,'Relationship').find(e=>attr(e,'Id')===rid);
      const target=attr(rel,'Target'),path=target.startsWith('/')?target.slice(1):'xl/'+target;
      if(!/^xl\/worksheets\/[^/]+\.xml$/i.test(path)||attr(rel,'TargetMode')==='External'||paths.has(path))fail('Unsupported worksheet reference.');
      paths.add(path);
      try{sheets.push(parseSheet(await xml(path),strings,styles,title,kind));}
      catch(e){sheets.push({kind,title,rows:[],error:e.message,selected:false});}
    }
    if(!sheets.length)fail('No visible IA, Mid-Sem or End-Sem worksheets were found.');
    return sheets;
  }
  function counts(rows){
    const map=new Map();for(const r of rows)map.set(r.sid,(map.get(r.sid)||0)+1);return map;
  }
  function status(s,p,max){
    if(!s)return 'No Excel match';
    if(clean(s.name).toLowerCase()!==clean(p.name).toLowerCase())return 'Name mismatch';
    if(s.blocked)return s.reason;
    if(s.attendance==='Review')return 'Confirm attendance';
    if(s.attendance==='Present'&&!(number(s.mark)<=max))return 'Check mark range';
    if(p.issue)return p.issue;
    if(!['Select','Present','Absent'].includes(p.attendance))return 'Protected eligibility';
    if(!['Select',s.attendance].includes(p.attendance))return 'Attendance conflict';
    if(s.attendance==='Absent'){
      if(p.value&&!(p.attendance==='Absent'&&number(p.value)===0))return 'Existing mark';
      if(p.attendance==='Absent')return 'Already matches';
    }else if(p.value)return p.attendance==='Present'&&number(p.value)===number(s.mark)?'Already matches':'Existing mark';
    if(p.attendance==='Select'&&!p.canChoose)return 'Set attendance manually';
    if(p.attendance==='Present'&&!p.canType)return 'Locked marks field';
    if(p.max&&number(p.max)!==max)return 'Maximum differs';
    return 'Ready';
  }
  function reconcile(src,people,max){
    const ids=counts(src),seen=counts(people),map=new Map(src.map(s=>[s.sid,s]));
    const matches=people.map(p=>{
      const s=map.get(p.sid);
      return {s,p,status:seen.get(p.sid)>1?'Duplicate portal ID':ids.get(p.sid)>1?'Duplicate Excel ID':status(s,p,max)};
    });
    for(const s of src)if(!seen.has(s.sid)||ids.get(s.sid)>1)matches.push({s,status:ids.get(s.sid)>1?'Duplicate Excel ID':'Off this page'});
    return matches;
  }
  return {load,source,exam,names,number,counts,reconcile};
})();
if(typeof module!=='undefined')module.exports=MarksBook;
