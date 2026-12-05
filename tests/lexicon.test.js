/* Run with node tests/lexicon.test.js. No dependencies. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({console,performance,setTimeout});
for(const file of ['categories.js','engine.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx,{filename:file});
const run=code=>vm.runInContext(code,ctx);
const read=(word,list)=>JSON.parse(JSON.stringify(run('reading('+JSON.stringify(word)+','+JSON.stringify(list)+').alts')));
const rows=JSON.parse(JSON.stringify(run('CATEGORY_DATA')));
assert.deepEqual(Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,v.length])),{names:1967,animals:316,objects:1616,countries:204});
assert(!rows.objects.some(([w])=>['hospital','serviço'].includes(w)));
assert.equal(run('adjacentCost("a","o")'),Infinity);
assert.equal(run('candidateFeatures("eduardq","names").candidates.some(c=>c.entry.word==="eduardo")'),false);
const examples=[
 ['Eduarda','names','Eduarda'],['Eduardq','names','Eduarda'],['Eduardp','names','Eduardo'],
 ['Eduarfa','names','Eduarda'],['Fotsgs','animals','Girafa'],['Joao','names','João'],
 ['estadosunidos','countries','estados unidos'],['chavedecarro','objects','chave de carro'],
 ['controleremoto','objects','controle remoto'],['cavalomarinho','animals','cavalo marinho'],
 ['estadosunidps','countries','estados unidos'],['chavedecarrp','objects','chave de carro'],
 ['estadosunids','countries','estados unidos'],['chavedecarrro','objects','chave de carro'],
 ['brrasil','countries','brasil'],['giraf','animals','girafa'],
 ['estadsunids','countries','estados unidos'],['brrasill','countries','brasil'],
 ['chavdecaro','objects','chave de carro'],['Flavinae','names','Flaviane'],['Giarfa','animals','Girafa'],
];
for(const [typed,list,expected] of examples)assert.equal(read(typed,list)[0],expected,typed+' / '+list);
assert.deepEqual(read('Flabuan','names'),['Flaviana','Flaviane','Flaviano']);
for(const [typed,list] of [['Flebuan','names'],['hospital','objects'],['serviço','objects'],['qqqqqqqqqqqqqqqq','names'],['123','countries'],['','objects'],['@!','animals'],['a','countries']])assert.deepEqual(read(typed,list),[],typed);
let exact=0,compounds=0;
for(const [list,entries] of Object.entries(rows))for(const [w,score] of entries){
 assert(Number.isInteger(score)&&score>=100&&score<=1000);
 assert.deepEqual(read(w,list),[w],list+': '+w);exact++;
 if(w.includes(' ')){assert.equal(read(w.replaceAll(' ',''),list)[0],w);compounds++}
}
// An independent alignment oracle verifies every emitted candidate. It uses
// strings, direct geometry and explicit gap/inversion enumeration, not model
// weights or the production alignment routine.
const sample=run(`(()=>{
 let state=4293;const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)};
 const positions=new Map();['qwertyuiop','asdfghjklç','zxcvbnm'].forEach((row,y)=>[...row].forEach((c,x)=>positions.set(c,[x+(y===2?1.5:0),y])));
 const keys=[...positions.keys()],ph=c=>c==='ç'?c:_strip(c);
 const similarity=(a,b)=>{
   if(!a||!b)return Infinity;
   if(_strip(a)===_strip(b))return 0;
   const p=positions.get(ph(a)),q=positions.get(ph(b));if(!p||!q)return Infinity;
   return (p[0]-q[0])**2+(p[1]-q[1])**2<=2?1:Infinity;
 };
 const compare=(a,b)=>{
   if(a.length!==b.length)return Infinity;
   let changes=0;for(let i=0;i<a.length;i++)changes+=similarity(a[i],b[i]);return changes;
 };
 function compatible(typed,word){
   const b=word.replaceAll(' ',''),delta=b.length-typed.length,gaps=Math.abs(delta),matched=Math.min(b.length,typed.length),limit=Math.max(1,Math.floor(matched/4));
   if(!gaps){
     if(Number.isFinite(compare(typed,b)))return true;
     for(let i=0;i<typed.length-1;i++){
       if(ph(typed[i])===ph(typed[i+1])||ph(b[i])===ph(b[i+1]))continue;
       const n=similarity(typed[i+1],b[i])+similarity(typed[i],b[i+1]);
       if(n>1)continue;
       const reversed=typed.slice(0,i)+typed[i+1]+typed[i]+typed.slice(i+2);
       if(compare(reversed,b)<=limit)return true;
     }
     return false;
   }
   if(gaps>2||gaps===2&&matched<5)return false;
   const long=delta>0?b:typed,short=delta>0?typed:b;
   function tryRemove(indices){
     if(delta<0){
       for(const i of indices){
         const targetIndex=i-indices.filter(j=>j<i).length;
         const neighbors=[typed[i-1],typed[i+1],b[targetIndex-1],b[targetIndex]];
         if(!neighbors.some(c=>Number.isFinite(similarity(typed[i],c))))return false;
       }
     }
     const reduced=[...long].filter((_,i)=>!indices.includes(i)).join('');
     const changes=compare(reduced,short);
     return Number.isFinite(changes)&&(gaps===1||changes<=limit);
   }
   for(let i=0;i<long.length;i++){
     if(gaps===1&&tryRemove([i]))return true;
     if(gaps===2)for(let j=i+1;j<long.length;j++)if(tryRemove([i,j]))return true;
   }
   return false;
 }
 const counts={valid:0,noise:0,empty:0,top1:0,top3:0};
 for(const [list,entries] of Object.entries(CATEGORY_DATA)){
   const dict=new Set(entries.map(([w])=>w));
   const verify=typed=>{
     const alts=rankFeatures(candidateFeatures(typed,list));
     if(alts.length>3)throw Error('too many results');
     for(const w of alts){
       if(!dict.has(w))throw Error('outside list: '+list+' '+typed+' '+w);
       if(!compatible(typed.replaceAll(' ',''),w))throw Error('incompatible: '+list+' '+typed+' '+w);
     }
     return alts;
   };
   for(const kind of ['neighbor','omission','extra','mixed','doublegap','swap'])for(let n=0;n<300;n++){
     const [word]=entries[random(entries.length)],raw=word.replaceAll(' ','');if(raw.length<3)continue;
     let typed=raw;
     if(kind==='neighbor'||kind==='mixed'){
       const i=random(typed.length),old=typed[i];
       const near=keys.filter(c=>similarity(old,c)===1);
       if(!near.length)continue;typed=typed.slice(0,i)+near[random(near.length)]+typed.slice(i+1);
     }
     if(kind==='omission'||kind==='mixed'){const i=random(typed.length);typed=typed.slice(0,i)+typed.slice(i+1)}
     if(kind==='extra'){const i=random(typed.length);typed=typed.slice(0,i)+typed[i]+typed.slice(i)}
     if(kind==='doublegap'){if(typed.length<7)continue;for(let j=0;j<2;j++){const i=random(typed.length);typed=typed.slice(0,i)+typed.slice(i+1)}}
     if(kind==='swap'){const i=random(typed.length-1);typed=typed.slice(0,i)+typed[i+1]+typed[i]+typed.slice(i+2)}
     const alts=verify(typed);
     // A valid generated candidate must not be rejected; exact aliases can
     // legitimately outrank the intended word, so only measure ranking.
     if(!alts.length)throw Error('missing compatible candidate: '+kind+' '+list+' '+word+' '+typed);
     counts.valid++;counts.top1+=alts[0]===word;counts.top3+=alts.includes(word);
   }
   for(let n=0;n<500;n++){
     const raw=Array.from({length:2+random(22)},()=>keys[random(keys.length)]).join('');
     const alts=verify(raw);counts.noise++;counts.empty+=!alts.length;
   }
 }
 return counts;
})()`);
console.log(JSON.stringify({exact,compounds,...sample},null,2));
assert.equal(run("reading('FLAVIAnE','names').alts[0]"),'Flaviane');
assert.equal(run("reading('GIRAFA','animals').alts[0]"),'GIRAFA');
assert.equal(run("const copy=reading('Flavinae','names');copy.alts[0]='invented';reading('Flavinae','names').alts[0]"),'Flaviane');
assert(run("READING_CACHE.size<=128"));
// Verify the actual reveal function never renders the raw fallback, and old
// history from consented presentations may be recalculated; older raw captures cannot.
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const reveal=app.slice(app.indexOf('function doReveal(on){'),app.indexOf('/* keep a long phrase'));
const settings=app.slice(app.indexOf('function renderSettings(){'),app.indexOf("document.querySelectorAll('input[name=\"wordList\"]').forEach(r=>r.addEventListener"));
run(`const elements=new Map();
function $(id){
  if(!elements.has(id))elements.set(id,{textContent:'',innerHTML:'',style:{},classList:{toggle(){}},getBoundingClientRect:()=>({top:100,bottom:50})});
  return elements.get(id);
}
const window={__notasHapticLevels:false};
const document={querySelectorAll:()=>[]};
let S={wordList:'names',nb:'either',fx:'space',trig:'always',line:'3',clock:'24',platform:'ios'};
let consentPending=null,presentationAuthorized=true,CAPS=[],CUR={o:'Flabuan',wordList:'names',consented:true},editing=true,secretWord='',revealing=false,noteDate='DATA';
function entryUpdate(){}
function trickText(){return {o:CUR.o}}
function vib(){}
function fitLine(){}
function renderLaunch(){}
function renderPresetStatus(){}
let dictionaryFailed=false;
function esc(s){return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function noteStartStyle(){return 'title'}
`);
run(app.slice(app.indexOf('function captureReading(c)'),app.indexOf('function updateReading(c,raw)')));run(reveal);run(settings);
assert.equal(run("doReveal(true); $('#nDate').textContent"),'Flaviana  ·  Flaviane  ·  Flaviano');
assert.equal(run("doReveal(false); $('#nDate').textContent"),'DATA');
assert.equal(run("CUR.o='Flebuan';doReveal(true);$('#nDate').textContent"),'Sem correspondência');
const history=run("CAPS=[{o:'Flabuan',r:'Dksvism',wordList:'names',consented:true,read:{alts:['Flabuan']},t:0},{o:'Flebuan',r:'X',wordList:'names',consented:true,read:{alts:['Flebuan']},t:0}];renderSettings();$('#capList').innerHTML");
assert(history.includes('Flaviane')&&history.includes('Sem correspondência'));
assert(!history.includes('Flabuan')&&!history.includes('Flebuan'));
console.log('Reveal and legacy history regressions: OK');
