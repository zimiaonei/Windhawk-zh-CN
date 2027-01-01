  // Offline machine translations. Only strings visible in the mod UI are eligible.
  const supported = document.body.dataset.zhMt==='1';
  const command='windhawkLocalTranslate';
  const autoButton=document.createElement('button');
  autoButton.type='button';
  autoButton.setAttribute('data-zh-auto','');
  const machine=new Map(), metadataRefs=new Map(), machinePairs=new Set(), optionsText=new Set();
  const waiting=new Map(), interests=new WeakMap(), queuedHosts=new WeakSet();
  const memoryKey='wh-zh-mt:enabled:1';
  let enabled=true,send=null,seq=-7000,current=null,alarm=null,scheduled=false,broken=false;
  try {enabled=localStorage.getItem(memoryKey)!=='off';} catch{}
  // Share the normal one-time acquisition with Windhawk. The API stays in this closure.
  if(supported && typeof window.acquireVsCodeApi==='function'){
    const acquire=window.acquireVsCodeApi;
    window.acquireVsCodeApi=function(...args){
      const api=acquire.apply(this,args);
      window.acquireVsCodeApi=acquire;
      send=msg=>api.postMessage(msg);
      return api;
    };
  }
  const metaSelector=[
    '[class*="ModCard__ModCardTitle-"]','[class*="ModCard__ModCardWrapperInner-"] .ant-card-meta-description',
    '[class*="ModDetailsHeader__CardTitleFirstLine-"] > div:first-child','[class*="ModDetailsHeader__CardTitleDescription-"]',
    '[class*="ModsBrowserLocal__ModNameLink-"]','td:has([class*="ModsBrowserLocal__ModNameLink-"]) + td > span.ant-typography'
  ].join(',');
  const scopeSelector=[
    '[class*="ModDetailsSettings__SettingsListItemMeta-"] :is(.ant-list-item-meta-title,.ant-list-item-meta-description)',
    '[class*="ModDetails__ModDetailsCard-"] [class*="ReactMarkdownCustom__ReactMarkdownStyleWrapper-"]',
    '[class*="ModDetailsSettings__SettingSelect-"] .ant-select-selection-item'
  ].join(',');
  function eligible(s) {
    if(!s || s.length>24000 || !/[A-Za-z]{2}/.test(s) || /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(s))return false;
    if(/^(?:https?:\/\/|www\.|mailto:|[A-Z]:\\|[\\\/]|--|[^\s]+@|v?\d+(?:\.\d+)+\b|\.{1,2}\/)/i.test(s))return false;
    if(/^(?:Windhawk|Windows(?: \d+)?|GitHub|Microsoft|[A-Z\d_.-]+|[\w.-]+\.(?:exe|dll|json|reg|cmd|ini|cpp|com|org|net|md)|[a-zA-Z0-9]+(?:[._/][a-zA-Z0-9]+)+)$/i.test(s) && (!s.includes(' ') && (/^[A-Z\d._-]+$/.test(s)||/[.\/_]/.test(s)||/^(Windhawk|Windows|GitHub|Microsoft)$/i.test(s))))return false;
    if(/^(?:[a-zA-Z]+(?:\+[a-zA-Z0-9]+)+|0x[\da-f]+|#?[\da-f]{6,8})$/i.test(s) || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))return false;
    return true;
  }
  function inScope(el,key) {
    if(el.matches('[data-zh-check-text]'))return true;
    if (metadataRefs.has(key) && el.closest(metaSelector)) return true;
    if(el.closest(scopeSelector))return true;
    if(!optionsText.has(key) || !el.closest('.ant-select-item-option-content'))return false;
    const menu = el.closest('.ant-select-dropdown');
    const id=menu?.querySelector('[role="listbox"][id]')?.id;
    return !!id && Array.from(document.querySelectorAll('[class*="ModDetailsSettings__SettingSelect-"] input[aria-controls]')).some(input=>input.getAttribute('aria-controls')===id);
  }
  const chunksOf=new Map();
  function splitMt(s){
    if(chunksOf.has(s))return chunksOf.get(s);
    const parts=[];
    let left=s;
    while(left.length>600){
      const part=left.slice(0,600);
      const last=Math.max(part.lastIndexOf('. '),part.lastIndexOf('! '),part.lastIndexOf('? '),part.lastIndexOf('\n'));
      const p=last>=150?last+1:part.lastIndexOf(' ');
      if(p<1)return [];
      parts.push(left.slice(0,p));left=left.slice(p);
    }
    parts.push(left);
    if(chunksOf.size>3500)chunksOf.clear();
    chunksOf.set(s,parts);
    return parts;
  }
  function mtValue(key){
    let changed=false,result='';
    for(const p of splitMt(key)){
      const part=p.trim();
      const found=machine.get(part);
      if(found){result+=p.replace(part,()=>found);changed=true;}
      else result+=p;
    }
    return changed?result:'';
  }
  function indexTranslation(key){
    const items=metadataRefs.get(key);
    if(!items)return;
    const t=mtValue(key);
    for(const [md,prop] of items) {
      const old=md[prop];
      if (old!==key && !(machinePairs.has(old)&&pairs.get(old)?.[1]===key))continue;
      if(!t||!enabled||!active){md[prop]=key;continue;}
      const pair=tag(key,t);
      machinePairs.add(pair);
      md[prop]=pair;
    }
  }
  function registerMetadata(md,prop){
    const key=md[prop];
    if(!supported||typeof key!=='string'||pairs.has(key)||!eligible(key))return;
    if(!metadataRefs.has(key))metadataRefs.set(key,[]);
    const list=metadataRefs.get(key);
    if(!list.some(v=>v[0]===md&&v[1]===prop)){
      if(list.length>=12)list.shift();
      list.push([md,prop]);
    }
    if(mtValue(key))indexTranslation(key);
  }
  function status(){
    const label=!supported?'机翻未加载':!enabled?'自动翻译 · 关':broken?'重试翻译':current?'翻译中…':'自动翻译 · 开';
    if(autoButton.textContent!==label)autoButton.textContent=label;
    autoButton.setAttribute('aria-pressed',String(enabled && supported && !broken));
    autoButton.style.color=enabled && supported && !broken?'#56bcf9':'inherit';
    autoButton.style.borderColor=enabled && supported && !broken?'#237aad':'#555';
    autoButton.title=!supported?'保存编辑内容后关闭并重新打开 Windhawk 管理窗口，以加载本地翻译。':broken?'翻译引擎暂不可用，已保留原文。点击重试。':'本机英译中，自动补译未收录的插件、设置和说明。点击开关机翻，保留人工译文。悬停可看原文。';
  }
  function schedule(){
    if(scheduled||current||broken||!enabled||!active||!supported||!waiting.size)return;
    scheduled=true;setTimeout(()=>{scheduled=false;pump();},28);
  }
  function enqueue(node,key) {
    if(!enabled||!active||broken||node.isConnected===false)return;
    for(const part of splitMt(key)){
      const s=part.trim();
      if(!s||machine.has(s)||!eligible(s))continue;
      let bucket=waiting.get(s);
      if(!bucket){bucket=new Map();waiting.set(s,bucket);}
      bucket.set(node,key);
    }
    schedule();
  }
  const onScreen=new WeakSet();
  const watch=typeof IntersectionObserver!=='function'?null:new IntersectionObserver(entries=>{
    for(const entry of entries){
      const host=entry.target;
      if(!entry.isIntersecting){onScreen.delete(host);continue;}
      onScreen.add(host);
      for(const [node,key] of interests.get(host)||[]){
        if(node.isConnected && node.parentElement===host && node.data.trim()===key)enqueue(node,key);
      }
    }
  },{rootMargin:'350px 0px'});
  function requestText(node,key) {
    const el=node.parentElement;
    if(!watch||onScreen.has(el)){enqueue(node,key);return;}
    if(!interests.has(el))interests.set(el,new Map());
    interests.get(el).set(node,key);
    if(!queuedHosts.has(el)){queuedHosts.add(el);watch.observe(el);}
  }
  function failMt(){
    clearTimeout(alarm);current=null;broken=true;waiting.clear();status();
  }
  function pump(){
    if(!enabled||!active||broken||current||!supported)return;
    const texts=[];
    for(const [s,nodes] of waiting){
      for(const [node,key] of nodes) {
        if(!node.isConnected || (!onScreen.has(node.parentElement) && watch) || (node.data.trim()!==key && records.get(node)?.raw?.trim()!==key))nodes.delete(node);
      }
      if(!nodes.size||machine.has(s)){waiting.delete(s);continue;}
      texts.push(s);if(texts.length===6)break;
    }
    if(!texts.length){status();return;}
    if(!send){failMt();return;}
    const messageId=--seq;
    current={messageId,texts};status();
    alarm=setTimeout(failMt,50000);
    try{send({type:'messageWithReply',command,messageId,data:{texts}});}catch{failMt();}
  }
  function receiveMt(msg){
    if(msg.type!=='reply'||!current||msg.messageId!==current.messageId)return;
    clearTimeout(alarm);
    const out=msg.data?.translations;
    if(!Array.isArray(out)||out.length!==current.texts.length){failMt();return;}
    const redraw=new Set(), keys=new Set();
    current.texts.forEach((s,i)=>{
      const value=out[i];
      machine.set(s,typeof value==='string' && value.length<2048 && /[\u3400-\u9fff]/.test(value)?value:'');
      for(const [node,k] of waiting.get(s)||[]){redraw.add(node);keys.add(k);}
      waiting.delete(s);
    });
    current=null;
    for(const key of keys)indexTranslation(key);
    if(enabled&&active)for(const n of redraw)if(n.isConnected)translateNode(n);
    while(machine.size>6000)machine.delete(machine.keys().next().value);
    status();schedule();
  }
  autoButton.addEventListener('click',()=>{
    document.querySelector('[data-zh-check]')?.remove();
    if(!supported)return;
    if(broken){broken=false;enabled=true;}else enabled=!enabled;
    try{localStorage.setItem(memoryKey,enabled?'on':'off');}catch{}
    if(!enabled){waiting.clear();clearTimeout(alarm);current=null;}
    for(const key of metadataRefs.keys())indexTranslation(key);
    status();refresh();
  });
