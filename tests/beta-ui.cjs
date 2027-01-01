'use strict';
// Run after building dist-beta/panel.js: node tests/beta-ui.cjs
// DOM fixtures follow Windhawk 2.0.0-beta.1 TSX. No Windhawk installation,
// user profile, host process, model, HTTP server, or saved corrections are needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const extension = fs.readFileSync(path.join(__dirname, '../dist-beta/panel.js'), 'utf8');
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(f => fs.existsSync(f));
const fixture = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>body{margin:20px;font:15px/1.5 sans-serif}header,header>div{display:flex;align-items:center;gap:8px}
h4{margin:4px 0}section,article{margin:8px 0}td{padding:2px 10px}body[data-theme=dark]{color:#eee;background:#222}</style>
</head><body data-theme="light"><div id="root">
<header data-testid="app-header">
 <div><button>Windhawk</button></div>
 <div class="AppHeader__HeaderButtonsWrapper-sc-fixture">
  <span class="ant-badge"><button data-testid="nav-home">主页</button></span>
  <span class="ant-badge"><button data-testid="nav-explore">搜索</button></span>
 </div>
</header>
<section data-testid="repository-mods">
 <div data-testid="mod-card" data-mod-id="test-weather-card" class="ModCard__ModCardWrapper-sc-fixture">
  <div class="ant-card ModCard__ModCardWrapperInner-sc-fixture"><div class="ant-card-body"><div class="ant-card-meta"><div class="ant-card-meta-detail">
   <div class="ant-card-meta-title">
    <div data-testid="mod-card-title"><span class="ant-typography ModCard__ModCardTitle-sc-fixture" id="cardName">Morning Rain Forecast</span><span>已安装</span></div>
    <span id="author">Fixture Author</span>
   </div>
   <div class="ant-card-meta-description" id="cardBrief">Display a weather report before breakfast.</div>
  </div></div></div></div>
 </div>
</section>
<section data-testid="installed-mods-table">
 <table><tbody class="ant-table-tbody"><tr data-row-key="test-cloud-report" class="ant-table-row">
  <td></td>
  <td><span><span><input data-testid="mod-row-select" type="checkbox"></span><span><a id="tableName" class="ModsTableBlock__ModNameLink-sc-fixture">Evening Cloud Report</a></span></span></td>
  <td><span class="ant-typography" id="tableBrief">Display clouds in the evening.</span></td>
  <td>Fixture Author</td>
 </tr></tbody></table>
</section>
<section data-testid="mod-details" data-mod-id="test-weather-card">
 <div class="ant-card ModDetails__ModDetailsCard-sc-fixture">
  <div class="ant-card-head"><div class="ant-card-head-title"><div class="ModDetailsHeader__ModDetailsHeaderWrapper-sc-fixture">
   <button data-testid="mod-details-back">返回</button>
   <div class="ant-card-meta"><div class="ant-card-meta-detail"><div class="ant-card-meta-title">
    <div class="ModDetailsHeader__CardTitleWrapper-sc-fixture">
     <div class="ModDetailsHeader__CardTitleFirstLine-sc-fixture"><div id="detailName">Morning Rain Forecast</div><div id="detailId" class="ModDetailsHeader__CardTitleModId-sc-fixture">test-weather-card</div></div>
     <div class="ModMetadataLine__MetadataLineWrapper-sc-fixture">Fixture Author</div>
     <span class="ant-typography ModDetailsHeader__CardTitleDescription-sc-fixture" id="detailBrief">Display a weather report before breakfast.</span>
    </div>
   </div></div></div>
  </div></div>
  <div role="tablist">
   <div role="tab" aria-selected="true" class="ant-tabs-tab-active"><span data-testid="mod-details-tab-details">详情</span></div>
   <div role="tab" aria-selected="false"><span data-testid="mod-details-tab-settings">设置</span></div>
   <div role="tab" aria-selected="false"><span data-testid="mod-details-tab-changelog">更新日志</span></div>
  </div></div>
  <div class="ant-card-body" id="tabBody">
   <div dir="ltr" class="ReactMarkdownCustom__ReactMarkdownStyleWrapper-sc-fixture">
    <h2 id="heading">Viewing a local forecast</h2>
    <p id="readme">Select a city to see the weather forecast.</p>
    <p>See <a id="guide" href="https://guide.invalid/only-a-fixture">the weather guide</a>.</p>
    <pre><code id="sample">Never translate this fixture code</code></pre>
    <p><code id="inlineCode">System Code Example</code></p>
    <p id="native">作者已有中文说明。</p>
   </div>
  </div>
 </div>
</section>
<div class="monaco-editor"><span id="editor">Untouched editor text</span></div>
</div></body></html>`;
const settings = `<form><div data-testid="mod-settings-toolbar">设置</div>
 <div data-testid="mod-setting" data-setting-key="weather.options">
  <div class="windhawk-row-meta">
   <h4 class="windhawk-row-meta-title"><span class="SettingTitleWrapper-sc-fixture">
    <button data-testid="mod-setting-collapse" type="button" aria-expanded="true">−</button>
    <span id="group" class="SettingTitleText-sc-fixture">Weather display preferences</span>
    <span id="summary" data-testid="mod-setting-summary">My saved display value</span>
   </span></h4>
   <div id="groupDescription" class="windhawk-row-meta-description">Choose how weather information is displayed.</div>
  </div>
  <div data-testid="mod-setting" data-setting-key="weather.options.city">
   <div class="windhawk-row-meta">
    <h4 class="windhawk-row-meta-title" id="settingTitle">Name of the nearest city</h4>
    <div class="windhawk-row-meta-description" id="settingDescription">Type the name of your city.</div>
   </div>
   <input id="editable" value="My personal city name" placeholder="Sample city">
   <textarea id="textArea">My personal weather note</textarea>
  </div>
 </div>
</form>`;
const log = `<div dir="ltr" class="ReactMarkdownCustom__ReactMarkdownStyleWrapper-sc-fixture"><ul>
 <li id="release">Added support for evening forecasts.</li></ul></div>`;

// Injected only into the isolated test page. This asynchronous EventTarget
// mirrors both supported message listener styles of the native port.
function install(src) {
  const port = new EventTarget();
  const terms = new Map(), cache = new Map();
  const trace = window.testTrace = { calls: [], errors: [] };
  const stats = () => ({ok:true,persistent:true,cached:cache.size,corrected:terms.size});
  function reply(req) {
    trace.calls.push(req);
    switch (req.op) {
      case 'health': return {...stats(),ready:true,available:true};
      case 'stats': return stats();
      case 'options': return {ok:true,labels:['Clear sky','Heavy rain']};
      case 'export': return {...stats(),entries:Array.from(terms)};
      case 'correct':
        if (req.value) terms.set(req.source,req.value);
        else terms.delete(req.source);
        return stats();
      case 'import':
        for (const [source,value] of req.entries) terms.set(source,value);
        return {...stats(),imported:req.entries.length};
      case 'clear': cache.clear();return stats();
      case 'lookup':
      case 'translate': {
        if (!Array.isArray(req.texts) || req.texts.length<1 || req.texts.length>8) {
          throw Error('Invalid translation batch length');
        }
        const translations = req.texts.map(text => {
          if (terms.has(text)) return terms.get(text);
          if (req.op==='translate' && !cache.has(text)) cache.set(text,'模拟译文'+(cache.size+1));
          return cache.get(text)||'';
        });
        return {ok:true,translations};
      }
      case 'preload': return {ok:true,state:'idle',done:0,total:0,failed:0,label:''};
      default: throw Error('Unexpected request: '+req.op);
    }
  }
  port.addEventListener('message',e=>port.onmessage?.(e));
  port.addEventListener('close',e=>port.onclose?.(e));
  port.postMessage = message => {
    try {
      if(typeof message!=='string'||message.indexOf(':')<1)throw Error('Invalid port frame');
      const split=message.indexOf(':'), id=message.slice(0,split);
      const req=JSON.parse(message.slice(split+1));
      const data=id+':'+JSON.stringify(reply(req));
      setTimeout(()=>port.dispatchEvent(new MessageEvent('message',{data})),15);
    } catch(e){trace.errors.push(String(e));}
  };
  window.disposeFixture=()=>port.dispatchEvent(new Event('close'));
  new Function('windhawkExtension',src)(port);
}

async function run() {
  const browser = await chromium.launch({executablePath:chrome,headless:true,
    args:['--disable-background-networking','--disable-component-update','--no-first-run']});
  const errors=[], requests=[];
  try {
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1160,height:1050},
      offline:true,serviceWorkers:'block'});
    const url='https://wh.local.invalid/';
    await context.route('**/*',route=>{
      if (route.request().url()===url && route.request().isNavigationRequest())
        return route.fulfill({contentType:'text/html;charset=utf-8',body:fixture});
      requests.push(route.request().resourceType());
      return route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.evaluate(install,extension);
    const byId=id=>page.locator('#'+id);
    const modal=page.locator('dialog[data-zh-panel]');
    const click=name=>modal.getByRole('button',{name,exact:true}).click();
    async function expectText(id,expected) {
      const locator=byId(id);
      await locator.scrollIntoViewIfNeeded();
      try {
        await page.waitForFunction(({id,expected})=>{
          const text=document.getElementById(id)?.textContent.trim();
          return expected==null?/\p{Script=Han}/u.test(text||''):text===expected;
        },{id,expected});
      }catch(error) {
        const info=await page.evaluate(()=>({errors:testTrace.errors,ops:testTrace.calls.map(q=>q.op).slice(-12)}));
        throw Error(id+' expected '+(expected??'Chinese')+' but found '+JSON.stringify(await locator.textContent())+
          '. Mock trace: '+JSON.stringify(info)+'. UI errors: '+JSON.stringify(errors),{cause:error});
      }
    }
    async function tab(name,markup) {
      await page.evaluate(({name,markup})=>{
        for(const t of document.querySelectorAll('[role="tab"]')) {
          const selected=!!t.querySelector('[data-testid="mod-details-tab-'+name+'"]');
          t.setAttribute('aria-selected',String(selected));
          t.classList.toggle('ant-tabs-tab-active',selected);
        }
        // Only compile the hardcoded fixture markup above. No host/user text.
        const range=document.createRange();
        document.querySelector('#tabBody').replaceChildren(range.createContextualFragment(markup));
      },{name,markup});
    }
    for(const id of ['cardName','cardBrief','tableName','tableBrief','detailName','detailBrief','heading','readme']) {
      await expectText(id);
    }
    assert.equal(await byId('cardName').textContent(),await byId('detailName').textContent());
    assert.equal(await byId('author').textContent(),'Fixture Author');
    assert.equal(await byId('detailId').textContent(),'test-weather-card');
    assert.equal(await byId('sample').textContent(),'Never translate this fixture code');
    assert.equal(await byId('inlineCode').textContent(),'System Code Example');
    assert.equal(await byId('editor').textContent(),'Untouched editor text');
    assert.equal(await byId('native').textContent(),'作者已有中文说明。');
    assert.equal(await byId('guide').getAttribute('href'),'https://guide.invalid/only-a-fixture');
    console.log('PASS cards, list, details, README and preserved non-translatable fields');
    await tab('changelog',log);
    await expectText('release');
    await tab('settings',settings);
    for(const id of ['group','groupDescription','settingTitle','settingDescription']) await expectText(id);
    await page.evaluate(()=>{
      const tooltip=document.createElement('span');
      tooltip.dataset.testid='mod-setting-description-text';
      tooltip.id='compactHint';
      tooltip.textContent='This example uses a short description.';
      document.body.append(tooltip);
      const next=document.querySelector('[data-testid="mod-card"]').cloneNode(true);
      next.dataset.modId='fixture-afternoon';
      next.querySelector('#cardName').id='laterName';
      next.querySelector('#cardBrief').id='laterBrief';
      next.querySelector('#author').removeAttribute('id');
      next.querySelector('#laterName').textContent='Afternoon Sunlight Report';
      next.querySelector('#laterBrief').textContent='Notify me about the afternoon sunshine.';
      document.querySelector('[data-testid="repository-mods"]').append(next);
    });
    await expectText('compactHint');
    await expectText('laterName');
    await expectText('laterBrief');
    await page.evaluate(()=>{
      const select=document.createElement('div');
      select.className='ant-select';
      select.innerHTML='<span id="staticOption" class="ant-select-content-value">Heavy rain</span><input aria-controls="weather-menu">';
      document.querySelector('[data-setting-key="weather.options.city"]').append(select);
      const menu=document.createElement('div');
      menu.className='ant-select-dropdown';
      menu.innerHTML='<div id="weather-menu" role="listbox"></div><span id="dynamicOption" class="ant-select-item-option-content">Personal display value</span><span id="staticPopup" class="ant-select-item-option-content">Clear sky</span>';
      document.body.append(menu);
    });
    await expectText('staticOption');
    await expectText('staticPopup');
    await expectText('dynamicOption','Personal display value');
    assert.equal(await byId('summary').textContent(),'My saved display value');
    assert.equal(await byId('editable').inputValue(),'My personal city name');
    assert.equal(await byId('textArea').inputValue(),'My personal weather note');
    console.log('PASS tab replacement, compact description, nested settings and dynamically added card');
    const source='Name of the nearest city', correction='距离最近的城市';
    await byId('settingTitle').click({modifiers:['Control']});
    await modal.waitFor({state:'visible'});
    const fields=modal.locator('textarea:visible');
    assert.equal(await fields.nth(0).inputValue(),source);
    await fields.nth(1).fill(correction);
    await click('保存纠错');
    await page.waitForFunction(()=>testTrace.calls.some(q=>q.op==='correct'));
    await modal.locator('.zp-term').filter({hasText:correction}).first().waitFor();
    await click('关闭');
    await expectText('settingTitle',correction);
    // A React-style remount must use the new correction, never a stale response.
    await tab('settings',settings);
    await expectText('settingTitle',correction);
    const manage=page.getByRole('button',{name:'翻译管理',exact:true});
    await manage.click();
    await modal.waitFor({state:'visible'});
    const mode=modal.locator('select').first();
    await mode.selectOption('raw');
    await click('关闭');
    await expectText('settingTitle',source);
    await expectText('laterName','Afternoon Sunlight Report');
    await manage.click();
    await mode.selectOption('both');
    await click('关闭');
    await page.waitForFunction(({correction,source})=>{
      const t=document.querySelector('#settingTitle').textContent;
      return t.includes(correction)&&t.includes(source);
    },{correction,source});
    await manage.click();
    await mode.selectOption('zh');
    await modal.locator('select').nth(1).selectOption('110');
    await click('全量预翻译');
    const confirm=modal.locator('[role=alert]');
    assert.match(await confirm.innerText(),/官方目录/);
    await click('取消');
    await click('清除自动缓存');
    assert.match(await confirm.innerText(),/人工纠错/);
    await click('取消');
    await click('关闭');
    await expectText('settingTitle',correction);
    assert.equal(await byId('editable').inputValue(),'My personal city name');
    assert.equal(await byId('textArea').inputValue(),'My personal weather note');
    await manage.click();
    await modal.getByPlaceholder(/输入中文/).fill('任务栏缩略图大小');
    await modal.getByRole('button',{name:/任务栏缩略图大小/}).first().click();
    assert.match(page.url(),/#\/mods-browser\/taskbar-thumbnail-size$/);
    await page.evaluate(()=>window.disposeFixture());
    await expectText('laterName','Afternoon Sunlight Report');
    assert.equal(await manage.count(),0);
    const trace=await page.evaluate(()=>window.testTrace);
    assert.deepEqual(trace.errors,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
    assert(!trace.calls.some(q=>q.op==='clear'||q.op==='preload'&&['all','catalog'].includes(q.action)));
    assert(trace.calls.some(q=>q.op==='correct'&&q.source===source&&q.value===correction));
    const sent=trace.calls.filter(q=>q.op==='translate'||q.op==='lookup').flatMap(q=>q.texts);
    assert(sent.some(t=>t==='Afternoon Sunlight Report'),'the dynamic card must use the port');
    for(const text of sent)assert(!/fixture code|System Code Example|Untouched editor text|My personal|saved display value|Fixture Author|guide\.invalid|weather\.options|test-weather-card/i.test(text),'Unexpected private, code or identity text sent for translation');
    console.log('PASS correction, remount, display modes, static dropdowns, search, restore and mock-port boundaries');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
