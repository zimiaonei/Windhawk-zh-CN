'use strict';
// Only runs within Windhawk's management extension. No shell, HTTP or listening port.
const fs = require('fs');
const path = require('path');
const {spawn} = require('child_process');
const root=__dirname;
const python=path.join(root,'python','python.exe');
const runner=path.join(root,'worker.py');
let child=null, busy=null, idle=null, timer=null, textBuffer='';
const pending=[];
const memory=new Map();
const MAX_CACHE=2048;
function valid(batch) {
  return Array.isArray(batch) && batch.length>=1 && batch.length<=8 &&
    batch.every(x=>typeof x==='string'&&x.trim().length>0&&x.length<=640&&!/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(x));
}
function stop() {
  clearTimeout(idle); clearTimeout(timer);
  const old=child;
  child=null; textBuffer='';
  if (old) {try{old.stdin.end(); old.kill();}catch{}}
}
function fail() {
  stop();
  const job=busy;
  busy=null;
  if(job)job.reject(new Error('本地翻译暂时不可用'));
  while(pending.length)pending.shift().reject(new Error('本地翻译暂时不可用'));
}
function close(){fail();memory.clear();}
function start(){
  if(!fs.existsSync(python) || !fs.existsSync(runner))throw new Error('本地翻译文件不完整');
  const sys=process.env.SystemRoot || 'C:\\Windows';
  const env={SystemRoot:sys, WINDIR:sys, PATH:path.join(sys,'System32')+';'+sys, TEMP:process.env.TEMP, TMP:process.env.TMP, LOCALAPPDATA:process.env.LOCALAPPDATA, OMP_NUM_THREADS:'3', OPENBLAS_NUM_THREADS:'1', MKL_NUM_THREADS:'1'};
  const p=spawn(python,['-I','-S','-B','-X','utf8','-u',runner],{stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true,cwd:root,env});
  child=p;
  const abort=()=>{if(p===child)fail();};
  p.on('error',abort); p.on('exit',abort);p.stdin.on('error',abort);p.stdout.on('error',abort);
  p.stdout.setEncoding('utf8');
  p.stdout.on('data',s=>{
    if(child!==p)return;
    textBuffer+=s;
    if(textBuffer.length>131072 || !busy){fail();return;}
    if(!textBuffer.includes('\n'))return;
    try {
      const a=JSON.parse(textBuffer.trim());
      textBuffer='';
      const job=busy;
      if(!Array.isArray(a)||a.length!==job.needed.length||!a.every(x=>typeof x==='string'&&x.length<=2048))throw new Error();
      clearTimeout(timer);
      const translated=new Map();
      for(let i=0;i<a.length;++i){
        translated.set(job.needed[i],a[i]);
        if(a[i]) memory.set(job.needed[i],a[i]);
      }
      const results=job.texts.map(x=>translated.get(x) || memory.get(x) || '');
      while(memory.size>MAX_CACHE)memory.delete(memory.keys().next().value);
      busy=null;
      job.resolve(results);
      next();
    }catch{fail();}
  });
}
function next(){
  if(busy)return;
  clearTimeout(idle);
  while(pending.length){
    busy=pending.shift();
    busy.needed=[...new Set(busy.texts.filter(s=>!memory.has(s)))];
    if(!busy.needed.length){busy.resolve(busy.texts.map(s=>memory.get(s)));busy=null;continue;}
    try{
      if(!child)start();
      timer=setTimeout(fail,45000);timer.unref();
      child.stdin.write(JSON.stringify(busy.needed)+'\n','utf8');
    }catch{ fail(); }
    return;
  }
  if(child) {idle=setTimeout(stop,90000);idle.unref();}
}
function translate(texts) {
  if(!valid(texts)||pending.length>=6)return Promise.reject(new Error('无效的翻译请求'));
  return new Promise((resolve,reject)=>{pending.push({texts:[...texts],resolve,reject});next();});
}
async function handle(view,msg) {
  if (msg?.type!=='messageWithReply'||msg.command!=='windhawkLocalTranslate'||!Number.isSafeInteger(msg.messageId))return;
  let data;
  try{data={translations:await translate(msg.data?.texts)};}
  catch{data={translations:[],unavailable:true};}
  try{await view.postMessage({type:'reply',command:'windhawkLocalTranslate',messageId:msg.messageId,data});}catch{}
}
process.once('exit',stop);
module.exports={handle,translate,close};
