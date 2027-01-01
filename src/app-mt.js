// Windhawk 1.7.3 · 离线简体中文补充包。只处理管理界面的展示文本。
(() => {
  'use strict';
  if (document.body?.dataset.content !== 'panel') return;
  const dict = /*DATA*/null;
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
  const pairs = new Map();
  const settings = dict.common;
  const records = new WeakMap();
  const attrs = new WeakMap();
  const skip = 'input,textarea,script,style,pre,code,kbd,samp,svg,.monaco-editor,.monaco-diff-editor,[contenteditable="true"],[data-zh-switch],[data-zh-auto]';
  const sep = '  ·  ';
  let active = false, both = false;
  /*AUTO*/
  function tag(raw, cn) {
    if (!raw || !cn || raw===cn) return raw;
    const combined = raw+sep+cn;
    pairs.set(combined,[cn,raw]);
    return combined;
  }
  // Windhawk 自身按名称和简介筛选。在这两个显示字段中保留原文和译文，仍可用英文查找。
  function metadata(id, md) {
    if (!md) return;
    if (own(dict.mods,id)) {
      const [name,summary,zh,brief] = dict.mods[id];
      if (md.name === name) md.name = tag(md.name,zh);
      if (md.description === summary) md.description = tag(md.description,brief);
    }
    registerMetadata(md,'name'); registerMetadata(md,'description');
  }
  function labels(items, styling) {
    if (!Array.isArray(items)) return;
    function lookup(text) {
      if (typeof text!=='string') return text;
      const key = text.replace(/\r\n/g,'\n');
      if (styling && own(dict.styler,key)) return dict.styler[key];
      return own(settings,key) ? settings[key] : text;
    }
    for (const itm of items) {
      if (Array.isArray(itm)) { labels(itm,styling); continue; }
      if (!itm || typeof itm!=='object' || typeof itm.key!=='string') continue;
      for(const prop of ['name','description']) if(typeof itm[prop]==='string') itm[prop]=lookup(itm[prop]);
      if (Array.isArray(itm.options)) for (const opt of itm.options) {
        if (opt && typeof opt==='object') for(const key of Object.keys(opt)) {
          opt[key]=lookup(opt[key]);
          if(typeof opt[key]==='string')optionsText.add(opt[key].trim());
        }
      }
      if (Array.isArray(itm.value)) labels(itm.value,styling);
    }
  }
  function localizeDetails(id,content) {
    if (!content) return;
    metadata(id,content.metadata);
    const styling = own(dict.stylers,id);
    labels(content.initialSettings,styling);
    const original = content.readme;
    if (typeof original!=='string') return;
    if (styling) {
      let md = original.replace(/\r\n/g,'\n');
      /*README*/
      content.readme = md;
    } else if (own(dict.guides,id) && content.metadata?.version===dict.guides[id][0]) {
      content.readme = '## 中文使用速查\n\n'+dict.guides[id][1]+'\n\n---\n\n## 作者原文\n\n'+original;
    }
  }
  // 使用本地消息通道收取译文，保留原始源代码、配置与选项值。
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(msg?.command===command){receiveMt(msg);return;}
    if(!msg || !msg.data) return;
    const d=msg.data;
    if ((msg.type==='reply'&&msg.command==='getInitialAppSettings') ||
        (msg.type==='event'&&msg.command==='setNewAppSettings')) {
      if (typeof d.appUISettings?.language==='string') {
        const was=active;
        active=/^zh[-_]cn$/i.test(d.appUISettings.language);
        if (was!==active) queueMicrotask(refresh);
      }
      return;
    }
    if (!active || msg.type!=='reply') return;
    switch(msg.command) {
      case 'getInstalledMods':
        for(const [id,item] of Object.entries(d.installedMods||{})) metadata(id,item?.metadata);
        break;
      case 'getFeaturedMods':
        for(const [id,item] of Object.entries(d.featuredMods||{})) metadata(id,item?.metadata);
        break;
      case 'getRepositoryMods':
        for(const [id,item] of Object.entries(d.mods||{})) {
          metadata(id,item?.repository?.metadata); metadata(id,item?.installed?.metadata);
        }
        break;
      case 'getModSourceData': case 'getRepositoryModSourceData':
        localizeDetails(d.modId,d.data); break;
    }
  },true);
  function ui(text) {
    if(own(dict.ui,text)) return dict.ui[text];
    if (text.startsWith('Selected: ')) return '已选版本 '+text.slice(10);
    if (text.startsWith('YAML Parse Error: ')) return 'YAML 解析错误　'+text.slice(18);
    let m = text.match(/^Invalid key in YAML: '(.+)' is not a valid setting$/);
    if(m) return 'YAML 中没有名为“'+m[1]+'”的设置项。';
    m = text.match(/^Type mismatch for '(.+)': expected (.*), but got (.*)$/);
    if(m) return '“'+m[1]+'”的类型不匹配，应为 '+m[2]+'，实际为 '+m[3]+'。';
    if (/[\u4e00-\u9fff]/.test(text)) return text.replace(/(^|[^a-zA-Z])Mods?(?![a-zA-Z])/g,'$1插件');
    return text;
  }
  function localized(raw,node) {
    const key=raw.trim();
    let value=key, tip='';
    if(pairs.has(key)) {
      const [cn,en] = pairs.get(key);
      const use=active && (!machinePairs.has(key) || enabled);
      value=use ? (both ? cn+'（'+en+'）' : cn) : en;
      tip=use ? en : '';
    } else if(active) {
      value=ui(key);
      if(supported && enabled && value===key && eligible(key) && inScope(node.parentElement,key)){
        const cn=mtValue(key);
        if (cn){value=both ? cn+'（'+key+'）' : cn;tip=key;}
        if(!broken && splitMt(key).some(s=>!machine.has(s.trim())))requestText(node,key);
      }
    }
    return [value===key?raw:raw.replace(key,()=>value),tip];
  }
  function translateNode(node) {
    const host=node.parentElement;
    if(!host || !node.data.trim() || host.closest(skip)) return;
    const old=records.get(node);
    const raw=old?.last===node.data?old.raw:node.data;
    const [t,tip]=localized(raw,node);
    if (t===raw && !old) return;
    if (old?.tip && host.title===old.tip && !tip) host.removeAttribute('title');
    if (tip && (!host.title || host.title===old?.tip || host.title===raw)) host.title=tip;
    records.set(node,{raw,last:t,tip});
    if(node.data!==t) node.data=t;
  }
  function translateAttr(el) {
    if(!el.hasAttribute('placeholder') || el.closest('textarea,.monaco-editor,.monaco-diff-editor')) return;
    const text=el.getAttribute('placeholder');
    const a=attrs.get(el);
    const raw= a?.last===text ? a.raw : text;
    if(!own(dict.ui,raw))return;
    const value=active?dict.ui[raw]:raw;
    if(value!==text) { attrs.set(el,{raw,last:value}); el.setAttribute('placeholder',value); }
  }
  function visit(root) {
    if(root.nodeType===3){translateNode(root);return;}
    if(root.nodeType===1 && root.matches('input'))translateAttr(root);
    if(root.nodeType!==1||root.closest(skip))return;
    translateAttr(root);
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
      acceptNode(n){return n.nodeType===1 && n.tagName!=='INPUT' && n.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;}
    });
    for(let n=walker.nextNode();n;n=walker.nextNode()) {
      if(n.nodeType===3) translateNode(n); else translateAttr(n);
    }
  }
  const toggle=document.createElement('button');
  toggle.type='button';toggle.setAttribute('data-zh-switch','');
  toggle.title='切换插件名称、简介与自动译文的中英对照显示。悬停可看原文。';
  toggle.style.cssText='font:inherit;cursor:pointer;height:32px;line-height:30px;border:1px solid #555;padding:0 12px;border-radius:2px;white-space:nowrap;background:transparent;color:inherit';
  autoButton.style.cssText=toggle.style.cssText+';min-width:112px;';
  status();
  function attach() {
    if(!active){toggle.remove();autoButton.remove();return;}
    if(!toggle.isConnected || !autoButton.isConnected) {
      const header=document.querySelector('[class*="AppHeader__HeaderButtonsWrapper"],.sc-brhn5g-3');
      if(header) {header.prepend(autoButton,toggle);checkMtOnce();}
    }
  }
  function refresh(){
    toggle.textContent=both?'仅看中文':'中英对照';
    toggle.setAttribute('aria-pressed',String(both));
    toggle.style.color=both?'#4eb2ff':'inherit';
    toggle.style.borderColor=both?'#168fdf':'#555';
    attach(); visit(document.body);
  }
  toggle.addEventListener('click',()=>{both=!both;refresh();});
  const change=new MutationObserver(changes=>{
    if(!active && pairs.size===0)return;
    for(const c of changes) {
      if(c.type==='characterData') translateNode(c.target);
      else if(c.type==='attributes') translateAttr(c.target);
      else for(const n of c.addedNodes) if(n.isConnected) visit(n);
    }
    if(!toggle.isConnected && active) attach();
  });
  change.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder']});
})();
