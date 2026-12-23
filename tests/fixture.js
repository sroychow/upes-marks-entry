#!/usr/bin/env node
// Test-only, local DOM fixtures and private-pipe protocol. No browser or website access.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const path=require('node:path');
const address='https://myupes-beta.upes.ac.in/examination/exam-admin/marks-entry';
const origin=new URL(address);
let currentCourse, heading, people, logs, root;
let location=origin;
let useDiv=false;
function matches(el,sel){
  if(sel==='*')return true;
  if(sel.includes(','))return sel.split(',').some(s=>matches(el,s.trim()));
  if(sel===':disabled')return el.disabled;
  if(sel.startsWith('.'))return false;
  const test=sel.match(/^([\w\-]+)?(?:\[([\w\-]+)(?:="([^"]+)")?\])?$/);
  if(!test)return false;
  return (!test[1]||el.tagName===test[1].toUpperCase()) && (!test[2]||(test[3]?el.getAttribute(test[2])===test[3]:el.hasAttribute(test[2])));
}
class E{
  constructor(tag,s='',attrs={}){
    Object.assign(this,{tagName:tag.toUpperCase(),children:[],attrs,own:s,parentElement:null,disabled:false,readOnly:false,isConnected:true,hidden:false});
  }
  add(e){this.children.push(e);e.parentElement=this;return e;}
  get innerText(){return [this.own,...this.children.filter(x=>!x.hidden).map(e=>e.innerText)].filter(Boolean).join('\n');}
  get textContent(){return [this.own,...this.children.map(e=>e.textContent)].join('');}
  get childElementCount(){return this.children.length;}
  hasAttribute(k){return Object.hasOwn(this.attrs,k);}
  getAttribute(k){return this.attrs[k]||null;}
  contains(o){return this===o || this.children.some(c=>c.contains(o));}
  closest(sel){for(let n=this;n;n=n.parentElement){if(n.matches(sel))return n;}return null;}
  matches(sel){return matches(this,sel);}
  getBoundingClientRect(){return {width:850,height:520};}
  getClientRects(){return this.hidden||!this.isConnected?[]:[1];}
  querySelectorAll(sel){return this.children.flatMap(e=>[...(e.matches(sel)?[e]:[]),...e.querySelectorAll(sel)]);}
  querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
  click(){assert(this.handler,'Unexpected click on '+this.tagName);this.handler();}
  dispatchEvent(ev){logs.push([this.tagName,ev.type]);if(this.change && ev.type==='change')this.change();}
  focus(){}
  blur(){}
  scrollIntoView(){}
}
class Input extends E{
  constructor(v=''){super('input','',{type:'number'});this.type='number';this._value=v;this.max='100';this.maxLength=-1;}
  set value(x){this._value=x;}
  get value(){return this._value;}
  get validity(){return {valid:Number(this._value)<=Number(this.max)};}
  cloneNode(){return new Input(this._value);}
}
class Select extends E{
  constructor(v){super('select');this.options=['Select','Present','Absent'].map(text=>({text,value:text}));this._value=v;}
  get selectedOptions(){return this.options.filter(o=>o.value===this.value);}
  set value(v){this._value=v;}
  get value(){return this._value;}
}
function mock(variant='native'){
  logs=[];location=origin;
  useDiv=variant==='div';
  root=new E('body');root.body=root;
  currentCourse=root.add(new E('h2','ABC1001_2 – Practice Course'));
  root.add(new E('p','Draft'));root.add(new E('button','Send for Approval'));root.add(new E('button','Mark Present'));
  const table=root.add(new E(useDiv?'div':'table'));
  heading=table.add(new E(useDiv?'div':'tr'));
  for(const h of ['Student','Eligibility','Mid Semester','Status'])heading.add(new E(useDiv?'div':'th',h));
  people=[];
  for (let i=0;i<4;i++){
    const row=table.add(new E(useDiv?'div':'tr')),td=useDiv?'div':'td',student=row.add(new E(td));
    student.add(new E('strong','80000000'+(i+1)));student.add(new E('span','Test Student '+(i+1)));
    const col=row.add(new E(td)),v=i===0?'Present':'Select';
    const picker=col.add(variant==='native'?new Select(v):new E('button',v,{type:'button'}));
    const mark=row.add(new E(td));
    const input=mark.add(new Input());input.disabled=i!==0;
    if(i>0)input.hidden=true;
    mark.add(new E('span','Max 100 (50%)'));
    const status=row.add(new E(td,'Draft'));
    picker.change=()=>{input.hidden=input.disabled=picker.value!=='Present';};
    picker.handler=()=>{
      let list=root.add(new E('ul','',{role:'listbox'}));
      for (const option of ['Present','Absent']){
        const chosen=list.add(new E('li','',{role:'option'}));chosen.add(new E('span',option));
        chosen.handler=()=>{
          picker.own=option;input.hidden=input.disabled=option!=='Present';root.children.pop();
        };
      }
    };
    people.push({student,row,input,picker,status});
  }
}
function selector(type='native',duplicate=false){
  const labels=['Internal Assessment','Mid Semester','End-Semester'];
  const control=root.add(type==='native'?new Select(labels[1]):new E('button',labels[1],{type:'button'}));
  if(duplicate)labels.push(labels[2]);
  if(type==='native'){
    control.options=labels.map(text=>({text,value:text}));
    control.change=()=>{setTimeout(()=>heading.children[2].own=control.value,260);};
  }else{
    control.handler=()=>{
      const menu=root.add(new E('ul','',{role:'listbox'}));
      for(const label of labels){
        const opt=menu.add(new E('li','',{role:'option'}));opt.add(new E('span',label));
        opt.handler=()=>{control.own=heading.children[2].own=label;root.children.pop();};
      }
    };
  }
  return control;
}

module.exports=function(){
  mock('native');selector('button');
  return {root,people,E,Input,Select,heading,address};
};
