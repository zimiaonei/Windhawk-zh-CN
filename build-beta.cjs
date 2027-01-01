'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
process.chdir(__dirname);
const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const write=(f,t)=>fs.writeFileSync('dist-beta/'+f,t);
const hash=f=>createHash('sha256').update(fs.readFileSync('dist-beta/'+f)).digest('hex').toUpperCase();
const crlf=s=>s.replace(/\n/g,'\r\n');
fs.mkdirSync('dist-beta',{recursive:true});
const dict={};
for(const id of ['mods','stylers','styler','common','readmes','ui'])dict[id]=JSON.parse(read('data/'+id+'.json'));
const js=read('beta/ui.js').replace('/*DATA*/null',()=>JSON.stringify(dict)).replace('/*PANEL*/',()=>read('src/panel.js'));
new Function('windhawkExtension',js);
write('panel.js',js);
write('mods.json',read('data/mods.json'));
const mod='windhawk-zh-local.wh.cpp';
write(mod,read('beta/'+mod));
for(const f of ['worker.py','preload.py','files.sha256','dependencies.json'])write(f,read('runtime/'+f));
const own=['worker.py','preload.py','mods.json','panel.js',mod].map(name=>hash(name)+' '+name).join('\n');
const template=read('installer/manage.template.ps1');
const shared=template.slice(template.indexOf('function Get-Digest'),template.indexOf("if($Action -eq 'Prepare')"));
assert(shared.includes('function Confirm-LocalDirectory'));
const download=read('installer/dependencies.ps1').replace("'mt-bridge.cjs','worker.py'","'worker.py','preload.py','mods.json','panel.js'");
assert(download.includes("'preload.py'"));
const script=read('beta/manage.template.ps1')
  .replace('__HELPERS__',()=>shared+'\n'+download)
  .replace('__LOCK__',hash('dependencies.json')).replace('__LIST__',hash('files.sha256')).replace('__OWNED__',own);
assert(!/__\w+__/.test(script));
write('manage.ps1','\uFEFF'+crlf(script));
for(const action of ['Install','Restore']){
  write(action.toLowerCase()+'.cmd',[
    '@echo off','setlocal',
    '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -NonInteractive -File "%~dp0manage.ps1" -Interactive -Action '+action,
    'set "result=%errorlevel%"','if /i not "%~1"=="--no-pause" pause','exit /b %result%',''
  ].join('\r\n'));
}
write('使用说明.txt','\uFEFF'+crlf(read('beta/README.txt')));
write('开源组件说明.txt','\uFEFF'+crlf('2.0 Beta 适配版沿用下述 1.0.1 的 7 个依赖和 614 个上游文件，自有脚本和安装方式已更新。安装、还原和缓存操作请参阅本包使用说明。\n\n'+read('THIRD_PARTY.md')));
console.log('Windhawk 2.0 beta:',Object.keys(dict.mods).length,'mods. Panel:',hash('panel.js'));
