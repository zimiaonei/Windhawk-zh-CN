'use strict';
// Runs as a function body in the official 2.0 UI extension port.
const dict = /*DATA*/null;
/*PANEL*/
const port = windhawkExtension;
const session = Date.now().toString(36)+'-';
let seq=0, closed=false, timer, progressTimer, statusTimer, statusKey='', busy=false, generation=0;
const calls = new Map();
port.addEventListener('message', event=>{
  const text=event.data, sep=text.indexOf(':'), id=text.slice(0,sep);
  const pending=calls.get(id);
  if(!pending)return;
  calls.delete(id);
  clearTimeout(pending.timeout);
  try {pending.resolve(JSON.parse(text.slice(sep+1)));}
  catch {pending.reject(Error('本地翻译器返回格式异常。'));}
});
function call(req) {
  return new Promise((resolve,reject)=>{
    const id=session+(++seq), data=id+':'+JSON.stringify(req);
    if(closed || data.length>2097152) return reject(Error(closed?'翻译已停用。':'请将词典拆分成较小的文件后再导入。'));
    const timeout=setTimeout(()=>{calls.delete(id);reject(Error('本地翻译器响应超时。'));},65000);
    calls.set(id,{resolve,reject,timeout});
    try {port.postMessage(data);}
    catch(e){calls.delete(id);clearTimeout(timeout);reject(e);}
  });
}
const key='windhawk.zh.display.v2';
let prefs={mode:'zh',size:100};
try {
  const p=JSON.parse(localStorage.getItem(key));
  if(p && ['raw','both','zh'].includes(p.mode) && [90,100,110,120].includes(p.size))prefs=p;
}catch{}
let corrections=new Map();
const normalize=s=>s.replace(/\s+/g,' ').trim();
const english=s=>/[a-z]{2}/i.test(s)&&!/\p{Script=Han}/u.test(s);
const fixed=new Map(), names=new Map(), themes=new Map(Object.entries(dict.styler));
for(const [en,zh] of Object.entries({...dict.common,...dict.ui})) fixed.set(normalize(en),zh);
for(const [en,zh] of Object.entries(dict.readmes)) {
  const clean=s=>normalize(s.replace(/^#{1,6} +/,'').replace(/\*\*/g,''));
  if(!/[\x60\[\]]/.test(en))fixed.set(clean(en),clean(zh));
}
for(const [a,b,c,d] of Object.values(dict.mods)) {
  if(a)names.set(normalize(a),c);
  if(b)names.set(normalize(b),d);
}
const queue=new Set(), machine=new Map();
let currentBatch=new Set();
function requestTranslation(text){
  if(!machine.has(text)&&!currentBatch.has(text)&&prefs.mode!=='raw')queue.add(text);
  return machine.get(text)||'';
}
function automatic(source){
  if(source.length<=640)return requestTranslation(source);
  const parts=[];
  let rest=source;
  while(rest.length>640){
    const cut=Math.max(rest.lastIndexOf('. ',639),rest.lastIndexOf('! ',639),rest.lastIndexOf('? ',639));
    const i=cut>=160?cut+1:rest.lastIndexOf(' ',640);
    if(i<1)return '';
    parts.push(rest.slice(0,i));
    rest=rest.slice(i).trimStart();
  }
  parts.push(rest);
  const translated=parts.map(requestTranslation);
  if(!parts.every(p=>machine.has(p))||!translated.some(Boolean))return '';
  return translated.map((s,i)=>s||parts[i]).join(' ');
}
async function drain(){
  if(busy||closed||!queue.size||prefs.mode==='raw')return;
  busy=true;
  const epoch=generation, texts=Array.from(queue).slice(0,6);
  currentBatch=new Set(texts);
  try{
    const result=await call({op:'translate',texts});
    if(result.ok && epoch===generation)texts.forEach((s,i)=>machine.set(s,result.translations[i]||''));
    else if(epoch===generation)texts.forEach(s=>machine.set(s,''));
  }catch{if(epoch===generation)texts.forEach(s=>machine.set(s,''));}
  finally{busy=false;currentBatch.clear();schedule();}
}
async function changed(){
  const data=await call({op:'export'});
  if(!data.ok)throw Error('本地词典读取失败。');
  corrections=new Map(data.entries);
  generation++;
  machine.clear();
  schedule();
}
async function preload(action){
  clearTimeout(progressTimer);
  const data=await call({op:'preload',action});
  if(closed)return data;
  if(!data.ok)throw Error('预翻译组件暂不可用。');
  panel.progress(data);
  if(['running','paused'].includes(data.state)){
    clearTimeout(progressTimer);
    progressTimer=setTimeout(()=>preload('status').catch(()=>{}),1400);
  }
  return data;
}
function findMods(q){
  const terms=q.toLowerCase().split(/\s+/), hits=[];
  for(const [id,[name,description,zh,summary]] of Object.entries(dict.mods)){
    const label=corrections.get(normalize(name))||zh;
    const title=[label,name,id].join(' ').toLowerCase();
    const all=[title,summary,description].join(' ').toLowerCase();
    if(!terms.every(t=>all.includes(t)))continue;
    const score=label===q?0:title.startsWith(terms[0])?1:terms.every(t=>title.includes(t))?2:3;
    hits.push([id,label,name,summary,score]);
  }
  return hits.sort((a,b)=>a[4]-b[4]).slice(0,50);
}
const panel=createZhPanel({call,changed,findMods,prefs:()=>prefs,preload,setPrefs(p){
  try {localStorage.setItem(key,JSON.stringify(p));}catch{}
  prefs=p;
  schedule();
}});
const excluded='input,textarea,select,option,pre,code,kbd,samp,script,style,svg,[contenteditable]:not([contenteditable=false]),.monaco-editor,.cm-editor,[aria-hidden=true],[data-zh-panel],[data-testid="mod-setting-summary"],[data-testid="mod-setting-array-item-summary"],[data-testid="mod-setting-font-family"],[data-testid="mod-setting-hotkey-editor"]';
const records=new Map(), scales=new Map(), optionLists=new Map();
function getLabels(id){
  if(!id||!/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(id))return null;
  if(!optionLists.has(id)){
    optionLists.set(id,new Set());
    call({op:'options',mod:id}).then(result=>{
      if(!closed&&result.ok&&Array.isArray(result.labels)){
        optionLists.set(id,new Set(result.labels.map(normalize)));
        schedule();
      }
    }).catch(()=>{});
  }
  return optionLists.get(id);
}
function reset(node,r) {
  if(node.data===r.last && r.raw!==r.last)node.data=r.raw;
}
function resize(el,keep){
  if(!el||prefs.size===100||prefs.mode==='raw')return;
  keep.add(el);
  if(!scales.has(el))scales.set(el,el.style.zoom);
  const z=String(prefs.size/100);
  if(el.style.zoom!==z)el.style.zoom=z;
}
function scan(){
  timer=0;
  if(closed)return;
  const header=document.querySelector('[data-testid="app-header"]');
  const nav=header?.querySelector('[data-testid="nav-home"]')?.closest('.ant-badge')?.parentElement || header?.lastElementChild;
  if(nav && nav!==panel.button.parentElement)nav.append(panel.button);
  const keep=new Set(), zoomed=new Set();
  const stats={button:Number(panel.button.getBoundingClientRect().width>0),cards:0,titles:0,summaries:0,settings:0,readme:0,translated:0,machine:0,pending:0,windowWidth:innerWidth,overflow:Number(document.documentElement.scrollWidth>innerWidth+1)};
  queue.clear();
  function visit(node,kind,id,knownOnly=false) {
    if(keep.has(node)||!node.parentElement||node.parentElement.closest(excluded))return;
    let rec=records.get(node);
    const raw=rec && rec.last===node.data?rec.raw:node.data;
    const source=normalize(raw);
    if(!source||source.length>2048)return;
    const row=Object.hasOwn(dict.mods,id)?dict.mods[id]:null;
    let local=kind==='titles'&&row&&source===normalize(row[0])?row[2]:
      kind==='summaries'&&row&&source===normalize(row[1])?row[3]:'';
    if(!local&&Object.hasOwn(dict.stylers,id))local=themes.get(source);
    if(!local)local=fixed.get(source)||names.get(source);
    if(!local && (knownOnly || !english(source) || /(?:https?:|www\.|[\\{}]|^[@#]|^[\w.-]+\.(exe|dll|ini|json|xml)$|::|=>|[A-Z]:\/)/i.test(source)))return;
    if(!rec||rec.raw!==raw||rec.id!==id)rec={raw,id,source,last:raw,cn:''};
    keep.add(node);
    records.set(node,rec);
    const manual=corrections.get(source);
    const cn=manual||local||automatic(source);
    rec.cn=cn||'';
    const display=cn&&cn!==source&&prefs.mode!=='raw'?(prefs.mode==='both'?cn+' · '+source:cn):'';
    rec.last=display?raw.slice(0,raw.length-raw.trimStart().length)+display+raw.slice(raw.trimEnd().length):raw;
    if(rec.last!==node.data)node.data=rec.last;
    if(display){
      stats.translated++;
      if(kind)stats[kind]++;
      if(!local&&!manual)stats.machine++;
    }
  }
  function part(el,kind,id,knownOnly=false,direct=false) {
    if(!el||el.closest(excluded))return;
    const before=keep.size;
    if(direct){
      for(const child of el.childNodes)if(child.nodeType===3)visit(child,kind,id,knownOnly);
    }else{
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      while(walker.nextNode())visit(walker.currentNode,kind,id,knownOnly);
    }
    if(keep.size>before)resize(el,zoomed);
  }
  for(const card of document.querySelectorAll('[data-testid="mod-card"][data-mod-id]')){
    stats.cards++;
    const id=card.dataset.modId;
    part(card.querySelector('[data-testid="mod-card-title"] > .ant-typography, [data-testid="mod-card-title"] > [class*="ModCardTitle-"]'),'titles',id);
    part(card.querySelector('.ant-card-meta-description'),'summaries',id);
  }
  for(const row of document.querySelectorAll('[data-testid="installed-mods-table"] tr[data-row-key]')){
    const cell=row.querySelector('[data-testid="mod-row-select"]')?.closest('td');
    if(!cell)continue;
    stats.cards++;
    part(cell.querySelector('a'),'titles',row.dataset.rowKey);
    part(cell.nextElementSibling?.querySelector('.ant-typography'),'summaries',row.dataset.rowKey);
  }
  for(const details of document.querySelectorAll('[data-testid="mod-details"]')){
    const id=details.dataset.modId;
    part(details.querySelector('[class*="CardTitleFirstLine-"] > div:first-child, .ant-card-head .ant-card-meta-title > div > div:first-child > div:first-child'),'titles',id);
    part(details.querySelector('[class*="CardTitleDescription-"], .ant-card-head .ant-card-meta-title > div > span.ant-typography'),'summaries',id);
    const markdown=details.querySelector('[role="tab"][aria-selected="true"] :is([data-testid="mod-details-tab-details"],[data-testid="mod-details-tab-changelog"])');
    if(markdown)for(const doc of details.querySelectorAll('[class*="ReactMarkdownStyleWrapper-"], .ant-card-body > div[dir=ltr]'))part(doc,'readme',id);
  }
  for(const setting of document.querySelectorAll('[data-testid="mod-setting"][data-setting-key]')){
    const id=setting.closest('[data-mod-id]')?.dataset.modId;
    const meta=setting.querySelector(':scope > .windhawk-row-meta');
    const label=meta?.querySelector('.windhawk-row-meta-title');
    part(label,'settings',id,false,true);
    part(label?.querySelector('[class*="SettingTitleText-"], :scope > span:first-child > span:first-of-type'),'settings',id);
    part(meta?.querySelector('.windhawk-row-meta-description'),'settings',id);
    // Only translate recognized preset labels. Never treat an unknown device or stored value as prose.
    for(const select of setting.querySelectorAll('.ant-select')){
      if(select.closest('[data-testid="mod-setting"]')!==setting||select.closest(excluded))continue;
      const labels=getLabels(id);
      function option(el) {
        if(!el)return;
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode()){
          const node=walker.currentNode, r=records.get(node);
          const source=normalize(r?.last===node.data?r.raw:node.data);
          if(labels?.has(source)||(Object.hasOwn(dict.stylers,id)&&themes.has(source)))visit(node,'settings',id);
        }
      }
      option(select.querySelector('.ant-select-content-value,.ant-select-selection-item'));
      const list=select.querySelector('[aria-controls]')?.getAttribute('aria-controls');
      const menu=list && document.getElementById(list)?.closest('.ant-select-dropdown');
      if(menu)for(const el of menu.querySelectorAll('.ant-select-item-option-content'))option(el);
    }
  }
  for(const tooltip of document.querySelectorAll('[data-testid="mod-setting-description-text"]'))part(tooltip,'settings','');
  for(const el of document.querySelectorAll('.windhawk-row-meta-title,.windhawk-row-meta-description')){
    if(!el.closest('[data-testid="mod-setting"]'))part(el,'','',true,true);
  }
  for(const [node,rec] of records)if(!keep.has(node)){reset(node,rec);records.delete(node);}
  for(const [el,z] of scales)if(!zoomed.has(el)){el.style.zoom=z;scales.delete(el);}
  stats.pending=queue.size+currentBatch.size;
  const signature=JSON.stringify(stats);
  if(signature!==statusKey){
    statusKey=signature;
    clearTimeout(statusTimer);
    statusTimer=setTimeout(()=>call({op:'health',...stats}).catch(()=>{}),750);
  }
  drain();
}
function schedule(){
  if(!timer&&!closed)timer=setTimeout(scan,65);
}
function edit(e) {
  if(!e.ctrlKey||e.button!==0||e.target.closest(excluded))return;
  const caret=document.caretRangeFromPoint?.(e.clientX,e.clientY)?.startContainer;
  let rec=caret&&e.target.contains(caret)?records.get(caret):null;
  if(!rec){
    const walk=document.createTreeWalker(e.target,NodeFilter.SHOW_TEXT);
    while(!rec && walk.nextNode())rec=records.get(walk.currentNode);
  }
  if(!rec)return;
  e.preventDefault();
  e.stopImmediatePropagation();
  panel.edit(rec.source,rec.cn);
}
const observer=new MutationObserver(entries=>{
  if(entries.some(e=>!panel.button.contains(e.target)&&
    !(e.target.nodeType===1?e.target:e.target.parentElement)?.closest('[data-zh-panel]')&&
    (e.type!=='characterData'||records.get(e.target)?.last!==e.target.data)))schedule();
});
observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-mod-id','data-setting-key','aria-selected']});
document.addEventListener('click',edit,true);
port.addEventListener('close',()=>{
  closed=true;
  observer.disconnect();
  document.removeEventListener('click',edit,true);
  clearTimeout(timer);clearTimeout(progressTimer);clearTimeout(statusTimer);
  for(const {timeout,reject} of calls.values()){clearTimeout(timeout);reject(Error('已停用。'));}
  calls.clear();
  panel.dispose();
  for(const [node,r] of records)reset(node,r);
  for(const [el,z] of scales)el.style.zoom=z;
  records.clear();scales.clear();
});
schedule();
changed().then(()=>preload('status')).catch(()=>{});
