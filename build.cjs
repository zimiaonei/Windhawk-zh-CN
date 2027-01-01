'use strict';
// Build the public package with Node 18+. Never bundle downloaded dependencies.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const arg = process.argv[2];
process.chdir(__dirname);
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const write = (name, text) => fs.writeFileSync(path.join('dist', name), text);
const sha = name => createHash('sha256').update(fs.readFileSync(path.join('dist', name))).digest('hex').toUpperCase();
// Preserve the final CRLF of the original 1.7.3 templates for existing installations.
const part = file => read('src/' + file).trimEnd() + (file === 'selfcheck.js' ? '\r\n' : '\n\r\n');
const dict = {};
for (const key of ['mods', 'stylers', 'styler', 'guides', 'readmes', 'ui', 'common']) {
  dict[key] = JSON.parse(read('data/' + key + '.json'));
}
for (const [id, row] of Object.entries(dict.mods)) {
  assert.match(id, /^[\w-]+$/);
  assert.equal(row.length, 4);
  assert(row.every(s => typeof s === 'string'));
  for (const cn of row.slice(2)) assert.match(cn, /\p{Script=Han}/u);
}
if (fs.existsSync('dist/runtime.zip')) throw Error('Move the legacy dist directory aside before building');
fs.mkdirSync('dist', {recursive: true});
function compile(file, target) {
  const code = part(file)
    .replace('/*AUTO*/', () => part('auto.js') + part('selfcheck.js'))
    .replace('/*DATA*/null', () => JSON.stringify(dict))
    .replace('/*README*/', () => "md = md.trim().split(/(\\n\\n+)/).map(p=>own(dict.readmes,p)?dict.readmes[p]:p).join('');");
  assert(!code.includes('/*DATA*/'));
  new (require('node:vm').Script)(code, {filename: file});
  write(target, code);
}
compile('app.js', 'offline-v1.js.bak');
compile('app-mt.js', 'windhawk-zh-cn.js');
console.log('Catalog entries', Object.keys(dict.mods).length, 'UI SHA-256', sha('windhawk-zh-cn.js'));
if (arg === '--ui-only') process.exit(0);
assert(!arg, 'Use node build.cjs without a runtime archive');
write('mt-bridge.cjs', read('runtime/mt-bridge.cjs').replace(/\n$/, '\r\n'));
write('worker.py', read('runtime/worker.py'));
write('dependencies.json', read('runtime/dependencies.json'));
write('legacy-v1.sha256', read('runtime/legacy-v1.sha256').replace(/\n/g, '\r\n'));
assert.equal(sha('legacy-v1.sha256'), '3EE160EA757282B337361BADF2A07820E4466B877DC35DA93F9BD4CE82E54152');
const owned = ['mt-bridge.cjs','worker.py'].map(f => sha(f) + ' ' + f + '\n').join('');
write('legacy-v1.sha256', owned.replace(/\n/g,'\r\n')+read('runtime/legacy-v1.sha256').split('\n').slice(2).join('\r\n'));
write('files.sha256', owned + read('runtime/files.sha256'));
const vars = {
  STATIC: sha('offline-v1.js.bak'),
  JS: sha('windhawk-zh-cn.js'),
  LOCK: sha('dependencies.json'),
  LEGACY: sha('legacy-v1.sha256'),
  LIST: sha('files.sha256'),
};
let manager = read('installer/manage.template.ps1').replace('# DOWNLOAD_HELPERS', () => read('installer/dependencies.ps1'));
for (const [key, hash] of Object.entries(vars)) {
  const token = '__' + key + '__';
  assert(manager.includes(token), token);
  manager = manager.replaceAll(token, hash);
}
assert(!/__\w+__/.test(manager));
write('manage.ps1', '\uFEFF' + manager.replace(/\n/g, '\r\n'));
for (const [name, mode] of [['安装汉化','Install'],['检查安装','Status'],['仅保留人工汉化','Static'],['一键还原','Restore'],['预下载依赖','Prepare']]) {
  write(name + '.cmd', [
    '@echo off', 'setlocal',
    '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoLogo -NoProfile -NonInteractive -File "%~dp0manage.ps1" -Action ' + mode,
    'set "result=%errorlevel%"', 'if /i not "%~1"=="--no-pause" pause', 'exit /b %result%', ''
  ].join('\r\n'));
}
for (const [src, dst] of [['docs/usage.txt','使用说明.txt'], ['THIRD_PARTY.md','开源组件说明.txt']]) {
  write(dst, '\uFEFF' + read(src).replace(/\n/g,'\r\n'));
}
console.log('Built dist/', vars);
