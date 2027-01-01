'use strict';
// Integration harness: real 1.7.3 frontend + local MT bridge, isolated calls to the Windhawk host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
process.chdir(__dirname);
if(!process.argv[2])throw Error('Pass the Windhawk installation directory');
const root=path.resolve(process.argv[2],'UI/resources/app/extensions/windhawk/webview')+'/';
const entry='windhawk-zh-cn.js', commandName='windhawkLocalTranslate';
const read=f=>fs.readFileSync(f,'utf8');
const index=read(root+'index.html');
assert.equal(index.split(entry).length,2,'must load exactly one local translation script');
const bridge=require(root+'../wh-local-en-zh-1/mt-bridge.cjs');
const html=index.replace('<head>',`<head><base href="https://wh.local/"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' 'self'; img-src 'self' data:; script-src 'self' blob:; connect-src 'self' https://mods.windhawk.net; font-src 'self'">`).replace('<body ','<body data-content="panel" data-zh-mt="1" ');
const demo='daily-weather-forecast', extra='sunrise-and-sunset-times';
const name='Daily Weather Forecast',summary='Show the weather forecast on the taskbar.';
const source='// SyntheticSourceFixture\n', userText='WeatherPanelFixture', marker='PreserveThisCode', href='https://example.invalid/weather/details';
const metadata={id:demo,name,description:summary,version:'1.0.0',author:'演示插件',include:['explorer.exe'],architecture:['x86-64']};
const config={disabled:false,include:['explorer.exe'],exclude:[],includeCustom:[],excludeCustom:[],architecture:['x86-64'],version:'1.0.0',libraryFileName:'demo.dll',debugLoggingEnabled:false,loggingEnabled:false,includeExcludeCustomOnly:false,patternsMatchCriticalSystemProcesses:false};
const details={users:123,rating:4.5,ratingBreakdown:[0,1,2,3,20],published:1767100800000,updated:1767100800000,defaultSorting:123};
const installedMod={metadata,userRating:0,updateAvailable:false,config};
const remote={...metadata,id:extra,name:'Sunrise and Sunset Times',description:'Display the time of sunrise and sunset for your city.'};
const novelties={[extra]:{repository:{metadata:remote,details}}};
const appUISettings={language:'zh-CN',devModeOptOut:true,devModeUsedAtLeastOnce:false,loggingEnabled:false,updateIsAvailable:false,safeMode:false};
const initialSettings=[
 {key:'temperatureBadge',value:true,name:'Show current temperature',description:'Display the temperature next to the clock.'},
 {key:'forecastPanel',name:'Weather report',value:[
    {key:'forecastRange',name:'Number of days',description:'Choose how many days to display.',value:'DayOnly',options:[{DayOnly:'Today only'},{FullWeek:'Next seven days'}]},
    {key:'showAlerts',name:'Show weather alerts',value:true,description:'Notify me when a storm is approaching.'}
 ]},
 {key:'customTitle',name:'Custom title',value:'My weather report'},
 {key:'nativeZh',name:'已有中文标题',description:'这条说明保持原样。',value:true}
];
const settings={temperatureBadge:1,'forecastPanel.forecastRange':'DayOnly','forecastPanel.showAlerts':1,customTitle:userText,nativeZh:1};
const readme=['# Getting started','Open the settings and select your city.','Read the [full guide]('+href+') for more information.','Use `'+marker+'` to enable the weather panel.','```text\nDo not translate this sample code.\n```','原有的中文说明。'].join('\n\n');
const changelog='# Version 1.0.0\n\n- Added a new weather icon.\n';
const docs={metadata,source,initialSettings,readme};
const errors=[],translations=[],saves=[],blocked=[];
let browser,page;
const sample=async locator=>((await locator.allTextContents()).map(x=>x.trim()));
const waitFor=async (title,fn,ms=35000)=>{
 const start=Date.now();let got;
 while(Date.now()-start<ms){
   if(errors.length)throw Error('frontend/bridge error: '+errors[0]);
   got=await fn();
   if(got===true)return;
   await page.waitForTimeout(100);
 }
 throw Error(title+' failed. Last observed: '+JSON.stringify(got).slice(0,450));
};
const han=s=>/\p{Script=Han}/u.test(s);
const containsChinese=async (label,locator,count=1)=>waitFor(label,async()=>{const values=await sample(locator);return (values.length>=count&&values.every(han))||values;});
const hasText=async (label,locator,text)=>waitFor(label,async()=>{const values=await sample(locator);return (values.length===1&&values[0]===text)||values;});
const activeTab=label=>page.locator('[role=tab]:visible').filter({hasText:label}).first().click();
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-background-networking','--disable-component-update','--no-first-run']});
 const ctx=await browser.newContext({viewport:{width:1280,height:990},locale:'zh-CN',colorScheme:'dark',serviceWorkers:'block'});
 await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url()),rel=u.pathname.slice(1);
   if(u.host==='mods.windhawk.net'&&rel==='changelogs/'+demo+'.md')return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},contentType:'text/plain',body:changelog});
   if(u.host!=='wh.local'||rel.includes('..')){blocked.push(u.host);return route.abort();}
   if(!rel||rel==='index.html')return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
   const disk=root+rel;
   if(!fs.existsSync(disk)||!fs.statSync(disk).isFile())return route.fulfill({status:404,body:''});
   return route.fulfill({path:disk});
 });
 page=await ctx.newPage();page.setDefaultTimeout(6500);
 page.on('pageerror',e=>errors.push(e.message.slice(0,240)));
 await page.exposeFunction('offlineMock',async ({command,type,data,messageId})=>{
   let result;
   switch(command){
    case commandName:
      try{
       assert.equal(type,'messageWithReply');assert.equal(typeof messageId,'number');
       const {texts}=data;
       assert(Array.isArray(texts)&&texts.length>0&&texts.every(t=>typeof t==='string'));
       const forbidden=[marker,'Do not translate this sample code',userText,'SyntheticSourceFixture','forecastPanel','forecastRange','DayOnly','FullWeek','temperatureBadge','example.invalid','explorer.exe'];
       for(const txt of texts)assert(!forbidden.some(w=>txt.includes(w)),'Code, id, link target or config value reached MT');
       const answers=await bridge.translate(texts);
       assert(Array.isArray(answers));assert.equal(answers.length,texts.length);
       translations.push(...texts.map((s,i)=>[s,answers[i]]));
       result={translations:answers};
      }catch(e){errors.push(e.message.slice(0,250));result={translations:[]};}
      break;
    case 'getInitialAppSettings':result={appUISettings};break;
    case 'getInstalledMods':result={installedMods:{[demo]:installedMod}};break;
    case 'getFeaturedMods':result={featuredMods:{}};break;
    case 'getRepositoryMods':result={mods:novelties};break;
    case 'getModSourceData':case 'getRepositoryModSourceData':result={modId:data.modId,version:data.version,data:docs};break;
    case 'getModSettings':result={modId:data.modId,settings};break;
    case 'getModConfig':result={modId:data.modId,config};break;
    case 'setModSettings':saves.push(data);result={modId:data.modId,succeeded:true};break;
    default:errors.push('Unexpected host operation: '+command);return null;
   }
   return {command,type:'reply',messageId,data:result};
 });
 await page.addInitScript(()=>{
   let acquired=false;
   window.acquireVsCodeApi=()=>{
     if(acquired)throw Error('acquireVsCodeApi called twice');
     acquired=true;
     return Object.freeze({postMessage(msg){window.offlineMock(msg).then(r=>{if(r)setTimeout(()=>window.dispatchEvent(new MessageEvent('message',{data:r})),30);});},getState(){},setState(){}});
   };
 });
 await page.goto('https://wh.local/');
 const cardTitle=page.locator('[class*="ModCard__ModCardTitle-sc-"]:visible').first();
 const cardBrief=page.locator('[class*="ModCard__ModCardWrapperInner-"] .ant-card-meta-description:visible').first();
 const auto=page.locator('[data-zh-auto]'),both=page.locator('[data-zh-switch]');
 await auto.waitFor({state:'visible'});
 await containsChinese('new installed name',cardTitle);
 await containsChinese('new installed description',cardBrief);
 await cardTitle.hover();
 assert.equal(await cardTitle.getAttribute('title'),name,'hover title should preserve the original name');
 const firstTitle=(await sample(cardTitle))[0];
 await both.click();
 await waitFor('bilingual name',async()=>{const text=(await sample(cardTitle))[0]||'';return han(text)&&text.includes(name)||text;});
 await both.click();
 await hasText('Chinese only',cardTitle,firstTitle);
 await auto.click();
 await hasText('auto off original name',cardTitle,name);
 await hasText('auto off original description',cardBrief,summary);
 await auto.click();
 await hasText('auto on translated name',cardTitle,firstTitle);
 assert(translations.some(([s,t])=>han(t)),'no MT response');
 console.log('PASS card, hover, bilingual, auto off/on',firstTitle,(await sample(cardBrief))[0]);
 await page.locator('button:visible').filter({hasText:/详\s*情/}).first().click();
 const header=page.locator('[class*="ModDetailsHeader__CardTitleFirstLine-"]:visible > div:first-child');
 const desc=page.locator('[class*="ModDetailsHeader__CardTitleDescription-"]:visible');
 const md=page.locator('[class*="ModDetails__ModDetailsCard-"] [class*="ReactMarkdownCustom__ReactMarkdownStyleWrapper-"]:visible');
 await containsChinese('detail name',header);
 await containsChinese('detail description',desc);
 await containsChinese('guide heading',md.locator('h1').first());
 await containsChinese('guide paragraph',md.locator('p').first());
 assert.equal(await md.locator('a').first().getAttribute('href'),href);
 assert.equal(await md.locator('p code').innerText(),marker);
 assert.equal((await md.locator('pre').innerText()).trim(),'Do not translate this sample code.');
 assert((await md.innerText()).includes('原有的中文说明。'));
 console.log('PASS readme, code, links, Chinese',await sample(md.locator('p').first()));
 await activeTab(/更新日志/);
 await containsChinese('changelog list',md.locator('li').first());
 console.log('PASS changelog',await sample(md.locator('li')));
 await activeTab(/^设\s*置$/);
 const meta='[class*="ModDetailsSettings__SettingsListItemMeta-"]';
 const titles=page.locator(meta+' .ant-list-item-meta-title:visible'),descs=page.locator(meta+' .ant-list-item-meta-description:visible');
 const select=page.locator('[class*="ModDetailsSettings__SettingSelect-"]:visible').first();
 await containsChinese('setting titles, including nested',titles,6);
 await containsChinese('setting descriptions, including nested',descs,4);
 await containsChinese('selected option',select.locator('.ant-select-selection-item'));
 assert((await sample(titles)).includes('已有中文标题'));
 assert((await sample(descs)).includes('这条说明保持原样。'));
 assert.equal(await page.locator('input.ant-input:visible').first().inputValue(),userText);
 console.log('PASS settings and nested descriptions',await sample(titles),await sample(descs));
 await page.waitForTimeout(360);
 await page.mouse.move(20,60);
 await page.screenshot({path:'../ui-test.png',animations:'disabled'});
 await select.click();
 const options=page.locator('.ant-select-dropdown:visible .ant-select-item-option-content:visible');
 await containsChinese('nested menu options',options,2);
 const menuLabels=await sample(options);assert.notEqual(menuLabels[0],menuLabels[1]);
 console.log('PASS options',menuLabels);
 await options.nth(1).click();
 await page.locator('button:visible').filter({hasText:/^保\s*存$/}).first().click();
 await waitFor('mock save',async()=>saves.length===1);
 assert.equal(saves[0].modId,demo);
 assert.deepEqual(saves[0].settings,{...settings,'forecastPanel.forecastRange':'FullWeek'});
 console.log('PASS save exact keys and values');
 await page.waitForTimeout(240);
 await page.locator('button:visible').filter({hasText:/^搜\s*索$/}).first().click();
 await waitFor('online result appeared',async()=>await cardTitle.count()===1&&(await cardTitle.getAttribute('title'))===remote.name);
 await containsChinese('new repository name',cardTitle);
 await containsChinese('new repository description',cardBrief);
 console.log('PASS repository',await sample(cardTitle),await sample(cardBrief));
 const newZh=(await sample(cardTitle))[0];
 const search=page.locator('input[placeholder*="搜索"]:visible').first();
 await search.fill(newZh);
 await page.waitForTimeout(300);
 assert.equal(await cardTitle.count(),1,'find newly translated title in Chinese');
 await search.fill('Sunrise');
 await page.waitForTimeout(300);
 assert.equal(await cardTitle.count(),1,'find newly translated title in English');
 console.log('PASS bilingual search');
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log('PASS MT integration','installed',translations.length,'translated candidates');
})().catch(async e=>{
 console.error(e.stack?.slice(0,1000)||String(e));
 if(errors.length)console.error('Host/UI',errors.slice(0,4));
 if(page&&!page.isClosed())console.error((await page.locator('body').innerText().catch(()=>'' )).slice(0,900));
 process.exitCode=1;
}).finally(async()=>{if(browser)await browser.close();await bridge.close();});
