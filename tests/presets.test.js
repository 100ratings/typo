'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const version=JSON.parse(fs.readFileSync(path.join(__dirname,'../version.json'),'utf8')).version;
const code=source.slice(source.indexOf('const VERSION='),source.indexOf('/* ===== End shared configuration ===== */'));
const base='https://100ratings.github.io/typo/';
function boot({url=base,storage={},ios=false,standalone=false,cookie='',locked=false}={}){
  const data=new Map(Object.entries(storage).map(([k,v])=>[k,JSON.stringify(v)]));
  const loc=new URL(url);let cookieWrites=[],reloads=0;
  loc.reload=()=>reloads++;
  const doc={get cookie(){return cookie},set cookie(v){cookieWrites.push(v);cookie=v.includes('Max-Age=0;')?'':v.split(';')[0]}};
  const listeners={};
  const sandbox={URL,btoa,atob,location:loc,document:doc,history:{state:null,replaceState(_,__,href){loc.href=href}},navigator:{userAgent:ios?'iPhone':'Chrome',standalone},matchMedia:()=>({matches:standalone}),addEventListener:(e,f)=>listeners[e]=f,normalizeCategory:v=>v||'names',localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(locked)throw Error();data.set(k,v)}}};
  vm.createContext(sandbox);
  vm.runInContext(code+'\nthis.api={S,PRESET_DEFAULTS,PRESET_ENUMS,makePresetLink,encodePreset,decodePreset,presetSnapshot,presetFromLink,applyPreset,getStatus:()=>presetStatus};',sandbox);
  return {api:sandbox.api,data,loc,cookieWrites,listeners,reloads:()=>reloads};
}
const clone=o=>JSON.parse(JSON.stringify(o));
const a=boot(),{api}=a;
const defaults=clone(api.PRESET_DEFAULTS),keys=Object.keys(defaults);
const htmlKeys=[...html.matchAll(/data-(?:set|tog)="([^"]+)"/g)].map(m=>m[1]).concat(['noteStart','wordList']);
assert.deepEqual([...new Set(htmlKeys)].sort(),keys.sort());
let seed=147804;
function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
for(let n=0;n<5000;n++){
  const s={};
  for(const k of keys)s[k]=typeof defaults[k]==='boolean'?!!random(2):api.PRESET_ENUMS[k][random(api.PRESET_ENUMS[k].length)];
  if(s.twoPp&&s.trig==='always')s.trig='line';
  const link=api.makePresetLink({...s,captures:['PRIVATE'],homeImg:'data:image/png;base64,PRIVATE'});
  assert.equal(new URL(link).searchParams.get('v'),version);
  assert.deepEqual(clone(api.presetFromLink(link)),s);
  const receiver=boot({url:link,storage:{'typo.captures':[{o:'private'}],'typo.settings':defaults,'typo.walk':true}});
  assert.deepEqual(clone(receiver.api.S),s);
  assert.equal(receiver.loc.hash,'');
  assert.equal(receiver.data.get('typo.captures'),'[{"o":"private"}]');
  assert.equal(receiver.data.get('typo.walk'),'true');
  assert.deepEqual(JSON.parse(receiver.data.get('typo.settings')),s);
}
const desired={...defaults,wordList:'animals',fx:'letter',trig:'line',line:'3',keepFirst:false,haptics:false};
const link=api.makePresetLink(desired),token=new URL(link).hash.slice(8);
const rawToken=o=>btoa(JSON.stringify(o)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
for(const invalid of ['','!','abc','x'.repeat(2049),rawToken({v:2,s:defaults}),rawToken({v:1,s:{...defaults,haptics:'false'}}),rawToken({v:1,s:{...defaults,line:'0'}}),rawToken({v:1,s:{wordList:'animals'}}),rawToken({v:1,s:null})]){
  assert.equal(api.decodePreset(invalid),null);
  const b=boot({url:base+'#config='+invalid,storage:{'typo.settings':desired}});
  assert.deepEqual(clone(b.api.S),desired);
}
assert.equal(api.presetFromLink(link.replace('100ratings.github.io','elsewhere.example')),null);
assert.equal(api.presetFromLink(link.replace('/typo/','/other/')),null);
assert.equal(api.presetFromLink(base),null);
const ios=boot({url:link,ios:true});
assert.equal(ios.cookieWrites.length,1);
assert.match(ios.cookieWrites[0],/Max-Age=86400; Path=\/typo\/; SameSite=Lax; Secure/);
const cookie=ios.cookieWrites[0].split(';')[0];
const installed=boot({ios:true,standalone:true,cookie});
assert.deepEqual(clone(installed.api.S),desired);
assert.match(installed.cookieWrites[0],/Max-Age=0/);
const already=boot({ios:true,standalone:true,cookie,storage:{'typo.settings':defaults}});
assert.deepEqual(clone(already.api.S),defaults);
assert.match(already.cookieWrites[0],/Max-Age=0/);
assert.equal(boot({url:link}).cookieWrites.length,0);
const locked=boot({url:link,locked:true});
assert.equal(locked.loc.hash,'#config='+token);
assert.match(locked.api.getStatus(),/não foi possível salvá-la/);
const direct=boot({storage:{'typo.settings':desired}});
assert.deepEqual(clone(direct.api.S),desired);
assert.equal(direct.data.get('typo.settings'),JSON.stringify(desired));
direct.loc.hash='config='+token;direct.listeners.hashchange();assert.equal(direct.reloads(),1);
assert(!html.includes('<section id="home"'));
assert(!source.includes("show('home')"));
assert.match(source,/#setBack'\)\.addEventListener\('click',e=>\{if\(!notHap\(e\)&&!dictionaryFailed\)perform\(true\)\}/);
assert.match(source,/function leaveNote\(\)\{.*exitToSettings\(\)/);
assert.match(source,/if\(current==='boot'&&!updateReloading\)perform\(true\)/);
assert.match(source,/if\(location.hash.startsWith\('#config='\)\)url.hash=location.hash/);
console.log(JSON.stringify({roundTrips:5000,settings:keys.length,malformedInput:8,foreignLink:2,storagePreserved:true,installBridge:true,hashNavigation:true,routeChecks:true},null,2));
