'use strict';
// node tests/beta-settings.cjs [path-to-taskbar-thumbnail-size.data.txt]
// WH_ZH_TEST_RUNTIME points at an unpacked runtime containing python, mtlib and mtmodel.
// Only parse the public YAML settings block. Never build/load the original mod.
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createInterface}=require('node:readline');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const yaml=require('js-yaml');
const work=path.resolve(__dirname,'../..');
const dist=path.resolve(__dirname,'../dist-beta');
const runtime=path.resolve(process.env.WH_ZH_TEST_RUNTIME||work);
const fixture=process.argv[2]||process.env.WH_ZH_TEST_FIXTURE||path.join(work,'taskbar-thumbnail-size.data.txt');
const python=process.env.WH_ZH_TEST_PYTHON||path.join(runtime,'python','python.exe');
const chrome=process.env.CHROME_PATH||[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium','/usr/bin/google-chrome',
].find(p=>fs.existsSync(p));
const data=fs.readFileSync(fixture,'utf8');
assert.match(data,/^\/\/ @id\s+taskbar-thumbnail-size\s*$/m);
const block=data.match(/==WindhawkModSettings==\s*\/\*([\s\S]*?)\*\/\s*\/\/ ==\/WindhawkModSettings==/);
assert(block,'missing YAML block');
const items=yaml.load(block[1]).map(item=>{
  const keys=Object.keys(item).filter(k=>!k.startsWith('$'));
  assert.equal(keys.length,1);
  const key=keys[0], value=item[key];
  assert(['number','boolean'].includes(typeof value));
  return {key,value,name:item.$name,description:item.$description};
});
assert.equal(items.length,7);
const sources=items.flatMap(item=>[item.name,item.description]);
assert(sources.every(t=>typeof t==='string'&&/[a-z]/i.test(t)&&!/\p{Script=Han}/u.test(t)));
const panel=fs.readFileSync(path.join(dist,'panel.js'),'utf8');
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body data-theme="dark">
<div id="root"><header data-testid="app-header"><div><span class="ant-badge"><button data-testid="nav-home">主页</button></span></div></header>
<section data-testid="mod-details" data-mod-id="taskbar-thumbnail-size"><div class="ant-card">
<div role="tab" aria-selected="true"><span data-testid="mod-details-tab-settings">设置</span></div>
<div class="ant-card-body"><form id="settings"></form></div></div></section></div></body></html>`;

function mount({panel,items}) {
  const add=(parent,tag,cls,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);return el;
  };
  const form=document.querySelector('#settings');
  for(const item of items){
    const row=add(form,'div');
    row.dataset.testid='mod-setting';row.dataset.settingKey=item.key;
    const meta=add(row,'div','windhawk-row-meta');
    add(meta,'h4','windhawk-row-meta-title',item.name);
    add(meta,'div','windhawk-row-meta-description',item.description);
    const input=add(row,'input');
    input.name=item.key;
    if(typeof item.value==='boolean'){input.type='checkbox';input.checked=item.value;}
    else {input.type='number';input.value=String(item.value);}
  }
  const port=new EventTarget();
  port.addEventListener('message',e=>port.onmessage?.(e));
  port.postMessage=frame=>{
    window.localWorker(frame).then(data=>port.dispatchEvent(new MessageEvent('message',{data})))
      .catch(e=>{window.bridgeFailure=String(e.message);});
  };
  new Function('windhawkExtension',panel)(port);
}

async function run(){
  const tmp=fs.mkdtempSync(path.join(work,'.wh-settings-'));
  const pending=[],errors=[],translated=new Map();
  let browser,proc,closed;
  try {
    // Keep worker.py unmodified, with explicitly scoped, disposable storage.
    for(const name of ['mtlib','mtmodel']){
      const from=fs.realpathSync(path.join(runtime,name));
      fs.symlinkSync(from,path.join(tmp,name),process.platform==='win32'?'junction':'dir');
    }
    for(const name of ['worker.py','preload.py'])fs.copyFileSync(path.join(dist,name),path.join(tmp,name));
    const env={LOCALAPPDATA:tmp,TEMP:tmp,TMP:tmp,TMPDIR:tmp,OMP_NUM_THREADS:'3',OPENBLAS_NUM_THREADS:'1'};
    if(process.platform==='win32'){
      env.SystemRoot=process.env.SystemRoot;env.WINDIR=env.SystemRoot;
      env.PATH=path.join(env.SystemRoot,'System32')+';'+env.SystemRoot;
    }
    proc=spawn(python,['-I','-B','-S','-X','utf8','-u','worker.py'],
      {env,cwd:tmp,stdio:['pipe','pipe','pipe'],windowsHide:true,shell:false});
    closed=once(proc,'close');
    const fail=e=>{errors.push(e.message);for(const p of pending.splice(0))p.reject(e);};
    proc.on('error',fail);proc.stdin.on('error',fail);
    proc.on('exit',code=>{if(code!==0||pending.length)fail(Error('worker exited: '+code));});
    proc.stderr.resume();
    createInterface({input:proc.stdout}).on('line',line=>{
      const head=pending.shift();
      if(!head)return fail(Error('unsolicited worker response'));
      try{head.resolve(JSON.parse(line));}catch(e){head.reject(e);}
    });
    const call=req=>new Promise((resolve,reject)=>{
      if(!proc.stdin.writable||errors.length)return reject(Error('worker unavailable'));
      pending.push({resolve,reject});proc.stdin.write(JSON.stringify(req)+'\n');
    });
    const initial=await call({op:'stats'});
    assert(initial.ok && initial.persistent && !initial.cached && !initial.corrected,'expected fresh isolated cache');
    browser=await chromium.launch({headless:true,executablePath:chrome,
      args:['--disable-background-networking','--disable-component-update','--no-first-run']});
    const ctx=await browser.newContext({offline:true,serviceWorkers:'block',locale:'zh-CN',viewport:{width:1180,height:960}});
    const origin='https://fixture.invalid/';
    await ctx.route('**/*',route=>{
      if(route.request().isNavigationRequest()&&route.request().url()===origin)
        return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
      errors.push('unexpected browser network request');return route.abort();
    });
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.exposeFunction('localWorker',async frame=>{
      const colon=frame.indexOf(':');
      assert(colon>0);
      const req=JSON.parse(frame.slice(colon+1));
      assert(['translate','lookup','stats','export','health'].includes(req.op)
        || (req.op==='preload'&&req.action==='status'),'unexpected host action');
      if(req.texts)assert(req.texts.every(t=>sources.includes(t)),'only display text may reach MT');
      const reply=await call(req);
      assert(reply.ok,'worker returned an error: '+req.op);
      if(req.op==='translate')req.texts.forEach((t,i)=>translated.set(t,reply.translations[i]));
      return frame.slice(0,colon+1)+JSON.stringify(reply);
    });
    await page.goto(origin);
    await page.evaluate(mount,{panel,items});
    await page.waitForFunction(()=>{
      const nodes=document.querySelectorAll('.windhawk-row-meta>*');
      return window.bridgeFailure||(nodes.length===14&&[...nodes].every(n=>/\p{Script=Han}/u.test(n.textContent)));
    },undefined,{timeout:20000}).catch(()=>{});
    const result=await page.evaluate(()=>({
      texts:[...document.querySelectorAll('.windhawk-row-meta>*')].map(n=>n.textContent),
      values:[...document.querySelectorAll('[data-testid=mod-setting]')].map(row=>{
        const input=row.querySelector('input');
        return [row.dataset.settingKey,input.name,input.type==='checkbox'?input.checked:input.valueAsNumber];
      }),
      failure:window.bridgeFailure,
    }));
    assert(!result.failure,result.failure);
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.values,items.map(({key,value})=>[key,key,value]));
    const good=t=>/\p{Script=Han}/u.test(t)&&!/[a-z]{3}/i.test(t);
    const count=result.texts.filter(good).length;
    const stats=await call({op:'stats'});
    console.log('Taskbar Thumbnail Size | Chinese labels and descriptions '+count+'/14 | unchanged values 7/7 | worker texts '+translated.size+' | isolated cache '+stats.cached);
    for(let i=0;i<items.length;i++)console.log(items[i].key,result.texts[2*i],result.texts[2*i+1]);
    assert(translated.size>0,'real worker was not reached');
    assert.equal(result.texts.length,14);
    for(const [i,t]of result.texts.entries()){
      if(translated.has(sources[i]))assert.equal(t,translated.get(sources[i]),'wrong worker response for '+i);
    }
    assert.equal(count,14);
    assert.equal(stats.corrected,0);
  }finally{
    if(browser)await browser.close();
    if(proc){
      proc.stdin.end();
      const timer=setTimeout(()=>proc.kill(),3000);
      try{await closed.catch(()=>{});}finally{clearTimeout(timer);}
    }
    // Never recurse into the linked runtime directories. Only remove test-owned paths.
    for(const name of ['mtlib','mtmodel','worker.py','preload.py']){
      try{fs.unlinkSync(path.join(tmp,name));}catch(e){if(e.code!=='ENOENT')throw e;}
    }
    const store=path.join(tmp,'Windhawk-zh-CN');
    if(fs.existsSync(store)){
      for(const name of ['translations-v2.sqlite3','translations-v2.sqlite3-wal','translations-v2.sqlite3-shm','translations-v2.sqlite3-journal','ui-status.json']){
        const p=path.join(store,name);if(fs.existsSync(p))fs.unlinkSync(p);
      }
      fs.rmdirSync(store);
    }
    fs.rmdirSync(tmp);
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
