const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const base=process.argv[2];
const js=fs.readFileSync(path.resolve(base,JSON.parse(fs.readFileSync(path.resolve(base,'package.json'),'utf8')).main),'utf8');
const orig=fs.readFileSync(path.join(base,'dist','extension.js'),'utf8');
const begin=js.indexOf('this._panel.webview.onDidReceiveMessage((e=>{if(e&&e.command==="windhawkLocalTranslate")');
const end=js.indexOf(',null,this._disposables)',begin)+',null,this._disposables)'.length;
assert(begin>0&&end>begin);
const added=js.slice(begin,end);
assert.equal(js.replace(added,'this._panel.webview.onDidReceiveMessage((e=>this._handleMessage(e)),null,this._disposables)').replace('data-content="panel" data-zh-mt="1"','data-content="panel"'),orig);
const req=require('module').createRequire(path.resolve(base,'dist','extension.zh-local.js'));
let handler,reply,forwarded;
const mock={_panel:{webview:{onDidReceiveMessage:f=>handler=f,postMessage:r=>{reply=r;return true;}}},_disposables:[],_handleMessage(m){forwarded=m}};
const bridge=req('../wh-local-en-zh-1/mt-bridge.cjs');
new Function('require',added).call(mock,req);
(async()=>{
 const old={command:'getAppSettings'};
 handler(old);assert(forwarded===old);
 const start=Date.now();
 await handler({command:'windhawkLocalTranslate',type:'messageWithReply',messageId:-123,data:{texts:['Show current temperature','Hide the clock when a game is running.', 'Daily Weather Forecast', 'Restart File Explorer to apply changes.']}});
 assert.equal(reply.messageId,-123);
 assert.equal(reply.data.translations.length,4);
 assert(reply.data.translations.every(x=>/\p{Script=Han}/u.test(x)));
 console.log('PASS',Date.now()-start,'ms',reply.data.translations);
 await handler({command:'windhawkLocalTranslate',type:'messageWithReply',messageId:-124,data:{texts:['A'.repeat(700)]}});
 assert(reply.data.unavailable);
 console.log('PASS original commands forwarded, real translation, invalid batch rejected');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>bridge.close())
