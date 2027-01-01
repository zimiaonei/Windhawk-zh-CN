// Shared by the two Windhawk management views. Host data only enters text nodes or form values.
function createZhPanel(api) {
  'use strict';
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function btn(label, action, cls) {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }
  function row(cls, ...children) {
    const box = el('div', cls);
    box.append(...children);
    return box;
  }
  function field(name, input) {
    const label = el('label', 'zp-field');
    label.append(el('span', '', name), input);
    return label;
  }
  function area(hint, lines) {
    const a = el('textarea');
    a.placeholder = hint;
    a.rows = lines;
    a.spellcheck = false;
    a.autocomplete = 'off';
    return a;
  }
  function select(pairs) {
    const s = el('select');
    for (const [value, label] of pairs) s.add(new Option(label, value));
    s.addEventListener('change', async () => {
      try { await api.setPrefs({mode: mode.value, size: Number(size.value)}); }
      catch { syncPrefs(); notify('显示设置保存失败，请重试。'); }
    });
    return s;
  }
  const button = btn('翻译管理', () => open(false));
  button.dataset.zhPanelButton = '';
  button.setAttribute('aria-haspopup', 'dialog');
  button.style.cssText = 'font:inherit;color:inherit;white-space:nowrap;cursor:pointer;padding:0 11px;height:32px;line-height:30px;background:transparent;border:1px solid currentColor;border-color:color-mix(in srgb,currentColor 35%,transparent);border-radius:4px';
  const dialog = el('dialog');
  dialog.dataset.zhPanel = '';
  dialog.lang = 'zh-CN';
  dialog.dir = 'ltr';
  dialog.setAttribute('aria-label', '翻译管理');
  const style = el('style');
  style.textContent = `
    dialog[data-zh-panel] {
      color-scheme:light dark; --bg:#fff; --ink:#20242b; --muted:#576372; --edge:#dbe0e6;
      --pad:#f4f7fa; --accent:#0067ba; --solid:#0067ba; --alert:#b3261e;
      width:min(656px,calc(100vw - 24px));max-width:none;max-height:calc(100vh - 24px);
      padding:0;margin:auto;border:1px solid var(--edge);border-radius:13px;
      color:var(--ink);background:var(--bg);box-shadow:0 20px 72px #0005;
      font:14px/1.55 "Segoe UI","Microsoft YaHei UI",sans-serif;
      pointer-events:auto;user-select:text;text-align:left;overflow:hidden;
    }
    @media(prefers-color-scheme:dark){
      dialog[data-zh-panel]{--bg:#202226;--ink:#f1f4f8;--muted:#aeb9c6;--edge:#40464f;--pad:#292d33;--accent:#76c5ff;--alert:#ff9c93}
    }
    dialog[data-zh-panel][data-theme=dark]{color-scheme:dark;--bg:#202226;--ink:#f1f4f8;--muted:#aeb9c6;--edge:#40464f;--pad:#292d33;--accent:#76c5ff;--alert:#ff9c93}
    dialog[data-zh-panel][data-theme=light]{color-scheme:light;--bg:#fff;--ink:#20242b;--muted:#576372;--edge:#dbe0e6;--pad:#f4f7fa;--accent:#0067ba;--alert:#b3261e}
    dialog[data-zh-panel][open]{display:flex;flex-direction:column}
    dialog[data-zh-panel]::backdrop{background:#060c176e}
    [data-zh-panel] *{box-sizing:border-box;min-width:0}
    [data-zh-panel] [hidden]{display:none!important}
    [data-zh-panel] .zp-head,[data-zh-panel] .zp-foot{padding:14px 22px;flex:none}
    [data-zh-panel] .zp-head{border-bottom:1px solid var(--edge)}
    [data-zh-panel] .zp-foot{border-top:1px solid var(--edge);color:var(--muted);font-size:13px;overflow-wrap:anywhere}
    [data-zh-panel] .zp-body{padding:18px 22px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
    [data-zh-panel] .zp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    [data-zh-panel] .zp-grow{flex:1 1 auto}
    [data-zh-panel] .zp-stack{display:grid;gap:13px}
    [data-zh-panel] .zp-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    [data-zh-panel] .zp-title{font-size:19px;font-weight:600;letter-spacing:.02em}
    [data-zh-panel] .zp-caption{font-size:13px;line-height:1.55;color:var(--muted);overflow-wrap:anywhere}
    [data-zh-panel] .zp-box{padding:13px 15px;border-radius:9px;background:var(--pad)}
    [data-zh-panel] .zp-line{border-top:1px solid var(--edge);padding-top:13px}
    [data-zh-panel] .zp-field{display:grid;gap:5px;color:var(--ink);font-weight:500}
    [data-zh-panel] :is(button,select,input,textarea){margin:0;border:1px solid var(--edge);border-radius:6px;font:inherit;font-weight:400;color:var(--ink);background:var(--bg);padding:6px 10px;line-height:1.45}
    [data-zh-panel] :is(input,select,textarea){width:100%;user-select:text}
    [data-zh-panel] textarea{resize:vertical;min-height:54px;max-height:32vh}
    [data-zh-panel] :is(button,select,summary){cursor:pointer}
    [data-zh-panel] button:not(:disabled):hover{border-color:var(--accent);filter:brightness(1.08)}
    [data-zh-panel] button:disabled{cursor:not-allowed;opacity:.5}
    [data-zh-panel] :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    [data-zh-panel] button.zp-main{background:var(--solid);border-color:var(--solid);color:white}
    [data-zh-panel] .zp-quiet{background:transparent;border-color:transparent;color:var(--accent)}
    [data-zh-panel] .zp-danger{color:var(--alert)}
    [data-zh-panel] .zp-nav{gap:2px;padding:3px;background:var(--pad);border-radius:8px}
    [data-zh-panel] .zp-nav button{color:var(--muted);background:transparent;border-color:transparent}
    [data-zh-panel] .zp-nav [aria-pressed=true]{background:var(--bg);color:var(--accent);font-weight:600;box-shadow:0 1px 3px #0002}
    [data-zh-panel] .zp-term{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;text-align:left;width:100%;padding:8px 10px}
    [data-zh-panel] .zp-term span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    [data-zh-panel] .zp-term span:first-child{color:var(--muted)}
    [data-zh-panel] .zp-list{display:grid;gap:5px;max-height:204px;overflow:auto}
    [data-zh-panel] .zp-list:empty{display:none}
    [data-zh-panel] .zp-progress{display:block;width:100%;height:7px;accent-color:var(--solid);margin-top:7px}
    [data-zh-panel] .zp-count{font-variant-numeric:tabular-nums;color:var(--accent)}
    [data-zh-panel] details[open]>summary{margin-bottom:10px}
    @media(max-width:540px){
      [data-zh-panel] .zp-grid{grid-template-columns:1fr}
      [data-zh-panel] :is(.zp-head,.zp-foot,.zp-body){padding:12px}
      [data-zh-panel] .zp-head .zp-nav{order:3;width:100%}
      [data-zh-panel] .zp-nav button{flex:1}
      [data-zh-panel] .zp-box{padding:10px}
    }
  `;
  const footer = el('div', 'zp-foot');
  footer.setAttribute('role','status');
  const hint = '本机离线翻译。按住 Ctrl 单击译文，即可修改。';
  const body = el('div', 'zp-body');
  const page = el('section','zp-stack'), terms = el('section','zp-stack');
  const overview = btn('翻译设置', () => switchPage(false));
  const glossary = btn('纠错词库', () => switchPage(true));
  const close = btn('关闭', () => dialog.close());
  const header = row('zp-head zp-row', el('div','zp-title zp-grow','翻译管理'), row('zp-nav zp-row',overview,glossary), close);
  body.append(page, terms);
  dialog.append(style,header,body,footer);
  let pending = false, ready = false, loading = false, state = 'idle', confirming = '', transition = null;
  let entries = [], loaded = false, toast, toastTimer;
  const count = n => Math.max(0,Math.floor(Number(n)||0));
  const format = n => count(n).toLocaleString('zh-CN');
  function notify(text) {
    const msg = String(text || hint);
    footer.textContent = msg;
    clearTimeout(toastTimer);
    toast?.remove();
    if (!dialog.open && text) {
      toast = el('div','',msg);
      toast.dataset.zhPanelNotice = '';
      toast.setAttribute('role','status');
      toast.style.cssText = 'position:fixed;z-index:2147483647;bottom:18px;left:50%;transform:translateX(-50%);max-width:90vw;overflow-wrap:anywhere;pointer-events:none;padding:9px 15px;border-radius:7px;color:#fff;background:#273342;box-shadow:0 4px 16px #0003;font:14px/1.5 "Segoe UI",sans-serif';
      document.body.append(toast);
      toastTimer = setTimeout(()=>toast.remove(),3500);
    }
  }
  function switchPage(editing) {
    page.hidden = editing;
    terms.hidden = !editing;
    overview.setAttribute('aria-pressed',String(!editing));
    glossary.setAttribute('aria-pressed',String(editing));
    body.scrollTop = 0;
    dismissConfirm();
    if (editing && ready && !loaded && !pending) loadTerms();
  }
  function syncPrefs() {
    const prefs = api.prefs() || {};
    mode.value = ['zh','both','raw'].includes(prefs.mode) ? prefs.mode : 'zh';
    size.value = [90,100,110,120].includes(+prefs.size) ? String(prefs.size) : '100';
  }
  function open(editing) {
    const theme = document.documentElement.dataset.theme || document.body.dataset.theme || '';
    if (/^(dark|light)$/.test(theme)) dialog.dataset.theme = theme;
    else if (document.body.classList.contains('vscode-dark')) dialog.dataset.theme = 'dark';
    else if (document.body.classList.contains('vscode-light')) dialog.dataset.theme = 'light';
    else delete dialog.dataset.theme;
    if (!dialog.isConnected) document.body.append(dialog);
    if (!dialog.open) dialog.showModal();
    notify('');
    syncPrefs();
    loaded = false;
    switchPage(editing);
    refresh();
  }
  function edit(src, dst) {
    source.value = String(src ?? '');
    value.value = String(dst ?? '');
    open(true);
    controls();
    value.focus();
    value.select();
  }
  const mode = select([['zh','中文'],['both','双语'],['raw','原文']]);
  const size = select([90,100,110,120].map(n=>[n,n+'%']));
  const cached = el('strong','zp-count','—'), corrected = el('strong','zp-count','—');
  const storage = el('div','zp-caption','正在读取本机缓存…');
  const reload = btn('刷新',()=>refresh(true),'zp-quiet');
  const clear = btn('清除自动缓存',()=>confirmAction('clear'),'zp-quiet zp-danger');
  const stats = row('zp-box',row('zp-row',el('span','','自动缓存'),cached,el('span','','人工纠错'),corrected,
    el('span','zp-grow'),reload,clear),storage);
  const catalog = btn('一键预翻译',()=>run('catalog'),'zp-main');
  const all = btn('全量预翻译',()=>confirmAction('all'));
  const pause = btn('暂停',()=>run(state==='paused'?'resume':'pause'));
  const stop = btn('停止',()=>confirmAction('stop'),'zp-danger');
  const info = el('strong','zp-grow'), total = el('span','zp-count'), label = el('div','zp-caption');
  const bar = el('progress','zp-progress');
  bar.setAttribute('aria-label','预翻译进度');
  const task = row('zp-box',row('zp-row',info,total,pause,stop),bar,label);
  const confirmText = el('div','zp-grow');
  const accept = btn('确认',async()=>{
    const op=confirming;
    dismissConfirm();
    if(op==='clear') await change({op},'已清除自动缓存，人工纠错已保留。');
    if(op==='delete') await change({op:'correct',source:source.value.trim(),value:''},'已删除这条纠错。',true);
    if(op==='all'||op==='stop') await run(op);
    if(op==='import') await importTerms(true);
  },'zp-main');
  const cancel = btn('取消',dismissConfirm);
  const question = row('zp-box zp-row',confirmText,cancel,accept);
  question.setAttribute('role','alert');
  question.hidden = true;
  function dismissConfirm() {
    confirming='';
    question.hidden=true;
  }
  function confirmAction(op) {
    const actions={
      all:['将访问 Windhawk 官方目录，并下载全部公开插件的元数据、说明和设置。耗时较长，翻译在本机完成。','开始全量预翻译'],
      stop:['确定停止本次预翻译吗？','确认停止'],
      clear:['确定清除本机自动翻译缓存吗？人工纠错将保留。','确认清除'],
      delete:['确定删除当前原文对应的纠错吗？','确认删除'],
      import:['导入将更新相同原文的译文。建议先导出备份。','确认导入']
    };
    confirming=op;
    confirmText.textContent=actions[op][0];
    accept.textContent=actions[op][1];
    (op==='delete'||op==='import'?terms:page).append(question);
    question.hidden=false;
    cancel.focus();
    question.scrollIntoView({block:'nearest'});
  }
  if(api.findMods){
    const query=el('input'), results=el('div','zp-list');
    query.type='search';
    query.autocomplete='off';
    query.placeholder='输入中文、英文或插件 ID，如「任务栏」';
    query.maxLength=100;
    query.addEventListener('input',()=>{
      results.replaceChildren();
      const q=query.value.trim();
      if(!q)return;
      const mods=api.findMods(q);
      if(!mods.length)results.append(el('div','zp-caption','内置词典中没有匹配项。新插件可在 Windhawk 搜索页查看。'));
      for(const [id,zh,en,description] of mods){
        const item=btn('',()=>{
          dialog.close();
          location.hash='/mods-browser/'+encodeURIComponent(id);
        },'zp-term');
        item.title=description;
        item.append(el('span','',zh),el('span','',en));
        results.append(item);
      }
    });
    page.append(row('zp-stack',field('中文查找插件',query),results));
  }
  page.append(row('zp-grid',field('显示模式',mode),field('译文字号',size)),stats,
    row('zp-stack',row('zp-row',catalog,el('span','zp-caption zp-grow','补齐官方目录中新增或更新的插件名称和简介。')),
      row('zp-row',all,el('span','zp-caption zp-grow','另从 Windhawk 官方目录下载公开插件的元数据、说明和设置。'))),
    task,el('div','zp-caption','预翻译会联网读取官方目录。文字只在本机翻译，可随时暂停，关闭面板不会停止任务。'));
  const source = area('粘贴需要纠正的完整原文',2);
  const value = area('填写希望显示的中文',2);
  source.maxLength=value.maxLength=2048;
  const save = btn('保存纠错',()=>change({op:'correct',source:source.value.trim(),value:value.value.trim()},'纠错已保存。'),'zp-main');
  const remove = btn('删除此条',()=>confirmAction('delete'),'zp-quiet zp-danger');
  const reset = btn('新增',()=>{source.value=value.value='';dismissConfirm();controls();source.focus();});
  const search = el('input');
  search.type='search';
  search.placeholder='搜索原文或译文';
  search.setAttribute('aria-label','搜索纠错词库');
  const list=el('div','zp-list'), tally=el('span','zp-caption zp-grow');
  let limit=40;
  const more=btn('显示更多',()=>{limit+=40;renderTerms();},'zp-quiet');
  const transfer=el('details','zp-line');
  const json=area('例如 [["Weather report", "天气预报"]]',5);
  const copy=btn('导出纠错',()=>loadTerms(true));
  const paste=btn('导入纠错',()=>importTerms(false));
  transfer.append(el('summary','','导入或导出纠错 JSON'), row('zp-stack',
    el('div','zp-caption','只包含人工纠错。导出后按 Ctrl+C 复制，导入前在下框按 Ctrl+V 粘贴。'),
    field('原文与译文的配对数组',json),row('zp-row',copy,paste)));
  terms.append(el('div','zp-caption','按完整原文匹配。可在插件页面按住 Ctrl 单击译文，直接打开这里。'),
    row('zp-grid',field('原文',source),field('中文译文',value)),row('zp-row',save,reset,remove),
    row('zp-line zp-stack',search,list,row('zp-row',tally,more)),transfer);
  for(const input of [source,value,json])input.addEventListener('input',()=>{dismissConfirm();controls();});
  search.addEventListener('input',()=>{limit=40;renderTerms();});
  function renderTerms() {
    const q=search.value.trim().toLowerCase();
    const found=q?entries.filter(pair=>pair.some(text=>text.toLowerCase().includes(q))):entries;
    list.replaceChildren();
    for(const [src,dst] of found.slice(0,limit)) {
      const item=btn('',()=>{
        source.value=src;value.value=dst;
        dismissConfirm();controls();value.focus();value.select();
      },'zp-term');
      item.append(el('span','',src),el('span','',dst));
      item.title=src+' → '+dst;
      list.append(item);
    }
    tally.textContent=loaded?(found.length?'共 '+format(found.length)+' 条，点击任一条修改。':q?'没有匹配的纠错。':'还没有人工纠错。'):'';
    more.hidden=found.length<=limit;
    controls();
  }
  function controls() {
    const busy=state==='running'||state==='paused';
    const locked=pending||!ready;
    pause.hidden=stop.hidden=!busy;
    pause.textContent=state==='paused'?'继续':'暂停';
    pause.disabled=stop.disabled=!!transition;
    catalog.disabled=all.disabled=clear.disabled=locked||busy||!!transition;
    reload.disabled=loading||pending;
    save.disabled=locked||!source.value.trim()||!value.value.trim()||source.value.length>2048||value.value.length>2048;
    remove.disabled=locked||!loaded||!entries.some(([s])=>s===source.value.trim());
    copy.disabled=locked;
    paste.disabled=locked||!json.value.trim();
    accept.disabled=confirming==='stop'?!!transition:locked||(['all','clear'].includes(confirming)&&(busy||!!transition));
    for(const b of [save,remove,paste,copy,catalog,all,clear]){
      b.title=!ready?'本地翻译组件未就绪，请在翻译设置中刷新。':busy&&[catalog,all,clear].includes(b)?'请先完成或停止当前任务。':'';
    }
  }
  async function request(data) {
    const reply=await api.call(data);
    if(!reply?.ok) throw Error(reply?.error||'本地翻译组件暂不可用，请刷新后重试。');
    if(reply.cached!=null)cached.textContent=format(reply.cached);
    if(reply.corrected!=null)corrected.textContent=format(reply.corrected);
    if(reply.persistent!=null)storage.textContent=reply.persistent?'保存在本机，重新打开后仍可使用。':'仅本次会话有效。关闭前请导出需要保留的纠错。';
    return reply;
  }
  async function refresh(manual=false) {
    if(loading)return;
    loading=true;controls();
    try {
      await request({op:'stats'});
      ready=true;
      if(manual)notify('统计已刷新。');
      if(!terms.hidden&&!pending&&!loaded)await loadTerms();
    } catch(e) {
      ready=false;
      cached.textContent=corrected.textContent='—';
      storage.textContent='本地翻译组件未就绪，预翻译和词库管理暂不可用。';
      if(dialog.open)notify(e.message||storage.textContent);
    } finally {loading=false;controls();}
  }
  function validPair(p) {
    return Array.isArray(p)&&p.length===2&&p.every(s=>typeof s==='string'&&s.trim().length>0&&s.length<=2048);
  }
  async function readTerms() {
    const result=await request({op:'export'});
    if(!Array.isArray(result.entries)||!result.entries.every(validPair))throw Error('无法读取纠错词库，请刷新后重试。');
    entries=result.entries;
    loaded=true;
    renderTerms();
  }
  async function loadTerms(exporting=false) {
    if(pending)return;
    pending=true;controls();
    try {
      await readTerms();
      if(exporting) {
        json.value=JSON.stringify(entries,null,2);json.focus();json.select();
        notify('已选中 '+format(entries.length)+' 条纠错，按 Ctrl+C 复制。');
      }
    }catch(e){notify(e.message||'读取失败。');}
    finally{pending=false;controls();}
  }
  async function importTerms(confirmed) {
    let pairs;
    try {pairs=JSON.parse(json.value);}catch{}
    if(!Array.isArray(pairs)||!pairs.length||!pairs.every(validPair)){
      notify('请粘贴由原文和译文组成的 JSON 数组。每段文字须为 1 至 2048 个字符。');return;
    }
    if(!confirmed){confirmAction('import');return;}
    await change({op:'import',entries:pairs},'纠错已导入。');
  }
  async function change(data,success,empty=false) {
    if(pending||!ready)return;
    pending=true;controls();
    try {
      await request(data);
      loaded=false;
      await api.changed();
      if(empty&&source.value.trim()===data.source)source.value=value.value='';
      if(!terms.hidden)await readTerms();
      notify(success);
    }catch(e){notify(e.message||'保存失败，请稍后重试。');}
    finally{pending=false;controls();}
  }
  async function run(op) {
    if(transition)return;
    // Some hosts acknowledge the start immediately, others resolve after the entire batch.
    // Unlock the task controls as soon as progress confirms the requested transition.
    const ticket=transition={op};
    dismissConfirm();
    controls();
    try {
      const result=await api.preload(op);
      if(result?.ok===false)throw Error(result.error||'预翻译操作失败。');
    }catch(e){notify(e.message||'预翻译暂不可用，请稍后重试。');}
    finally{if(transition===ticket)transition=null;controls();}
  }
  function progress(p={}) {
    const prev=state;
    const names={idle:'尚未开始',running:'正在预翻译',paused:'已暂停',done:'预翻译完成',error:'预翻译出错'};
    state=Object.prototype.hasOwnProperty.call(names,p.state)?p.state:'idle';
    if(transition&&(state==='done'||state==='error'||state==='idle'||
       (state==='paused'&&transition.op==='pause')||
       (state==='running'&&['catalog','all','resume'].includes(transition.op))))transition=null;
    const n=count(p.done),max=count(p.total),failed=count(p.failed);
    info.textContent=names[state];
    total.textContent=(max?format(n)+' / '+format(max):n?format(n):'')+(failed?' · 失败 '+format(failed):'');
    bar.hidden=state==='idle'||state==='error'&&!max;
    if(max){bar.max=max;bar.value=Math.min(n,max);}else bar.removeAttribute('value');
    label.textContent=String(p.label||'');
    if(confirming==='stop'&&state!=='running'&&state!=='paused')dismissConfirm();
    controls();
    if(prev!==state&&(state==='done'||state==='error'||state==='idle'||state==='paused')&&dialog.open)refresh();
  }
  dialog.addEventListener('cancel',e=>{if(confirming){e.preventDefault();dismissConfirm();}});
  dialog.addEventListener('close',dismissConfirm);
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  progress();
  function dispose() {
    clearTimeout(toastTimer);
    toast?.remove();
    if (dialog.open) dialog.close();
    dialog.remove();
    button.remove();
  }
  return {button,edit,progress,notify,dispose};
}
