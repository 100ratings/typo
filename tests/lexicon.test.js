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
assert.equal(run('bestAlignment("eduarda","eduardo")'),null);
const examples=[
 ['Eduarda','names','Eduarda'],['Eduardq','names','Eduarda'],['Eduardp','names','Eduardo'],
 ['Eduarfa','names','Eduarda'],['Fotsgs','animals','Girafa'],['Joao','names','João'],
 ['estadosunidos','countries','estados unidos'],['chavedecarro','objects','chave de carro'],
 ['controleremoto','objects','controle remoto'],['cavalomarinho','animals','cavalo marinho'],
 ['estadosunidps','countries','estados unidos'],['chavedecarrp','objects','chave de carro'],
 ['estadosunids','countries','estados unidos'],['chavedecarrro','objects','chave de carro'],
 ['brrasil','countries','brasil'],['giraf','animals','girafa'],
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
// Independent oracle: enumerate single omissions/extras and compare every
// remaining pair with the geometry rule; verify membership and ranking.
const sample=run(`(()=>{
 let seed=4293;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 const keys=[...KEY_POS.keys()];
 const compare=(a,b)=>{
   if(a.length!==b.length)return Infinity;
   let changes=0;
   for(let i=0;i<a.length;i++){const c=adjacentCost(a[i],b[i]);if(!Number.isFinite(c))return Infinity;if(c)changes++}
   return changes;
 };
 function rank(typed,word){
   const b=compact(word),d=b.length-typed.length;
   let c=Infinity;
   if(d===0)c=compare(typed,b);
   if(d===1)for(let i=0;i<b.length;i++)c=Math.min(c,compare(typed,b.slice(0,i)+b.slice(i+1)));
   if(d===-1)for(let i=0;i<typed.length;i++){
     const adj=[typed[i-1],typed[i+1],b[i-1],b[i]].filter(Boolean);
     if(!adj.some(x=>Number.isFinite(adjacentCost(typed[i],x))))continue;
     c=Math.min(c,compare(typed.slice(0,i)+typed.slice(i+1),b));
   }
   return {penalty:c+2*Math.abs(d),gap:Math.abs(d)};
 }
 const counts={neighbor:{total:0,top1:0,top3:0},omission:{total:0,top1:0,top3:0},extra:{total:0,top1:0,top3:0},mixed:{total:0,top1:0,top3:0},garbage:{total:0,empty:0}};
 for(const [list,entries] of Object.entries(CATEGORY_DATA)){
   const dict=new Map(entries.map(([w,s])=>[w,s]));
   function verify(typed){
     const {alts}=reading(typed,list);
     if(alts.length>3)throw Error('too many results');
     let prev=null;
     for(const w of alts){
       if(!dict.has(w))throw Error('outside list: '+list+' '+typed+' '+w);
       const {penalty,gap}=rank(typed,w);
       if(!Number.isFinite(penalty))throw Error('incompatible: '+list+' '+typed+' '+w);
       const score=dict.get(w);
       if(prev&&(prev.penalty>penalty||(prev.penalty===penalty&&(prev.gap>gap||(prev.gap===gap&&prev.score<score)))))throw Error('wrong ranking: '+list+' '+typed+' '+w);
       prev={penalty,gap,score};
     }
     return alts;
   }
   for(const kind of ['neighbor','omission','extra','mixed'])for(let n=0;n<300;n++){
     const [word]=entries[random(entries.length)],raw=compact(word);if(raw.length<3)continue;
     let typed=raw;
     if(kind==='neighbor'||kind==='mixed'){
       const i=random(typed.length),old=typed[i];
       const near=keys.filter(c=>{const cost=adjacentCost(old,c);return cost>0&&Number.isFinite(cost)});
       if(!near.length)continue;typed=typed.slice(0,i)+near[random(near.length)]+typed.slice(i+1);
     }
     if(kind==='omission'||kind==='mixed'){const i=random(typed.length);typed=typed.slice(0,i)+typed.slice(i+1)}
     if(kind==='extra'){const i=random(typed.length);typed=typed.slice(0,i)+typed[i]+typed.slice(i)}
     const alts=verify(typed),stats=counts[kind];if(!alts.length)throw Error('missing compatible candidate: '+kind+' '+list+' '+word+' '+typed);
     stats.total++;if(alts[0]===word)stats.top1++;if(alts.includes(word))stats.top3++;
   }
   for(let n=0;n<400;n++){
     const raw=Array.from({length:2+random(22)},()=>keys[random(keys.length)]).join('');
     const alts=verify(raw);counts.garbage.total++;if(!alts.length)counts.garbage.empty++;
   }
 }
 return counts;
})()`);
console.log(JSON.stringify({exact,compounds,...sample},null,2));
// Verify the actual reveal function never renders the raw fallback, and old
// cached history readings are recomputed instead of showing stale guesses.
const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const reveal=app.slice(app.indexOf('function doReveal(on){'),app.indexOf('/* keep a long phrase'));
const settings=app.slice(app.indexOf('function renderSettings(){'),app.indexOf("document.querySelectorAll('input[name=\"wordList\"]').forEach(r=>r.addEventListener"));
run(`const elements=new Map();
function $(id){
  if(!elements.has(id))elements.set(id,{textContent:'',innerHTML:'',style:{},classList:{toggle(){}},getBoundingClientRect:()=>({top:100,bottom:50})});
  return elements.get(id);
}
const document={querySelectorAll:()=>[]};
let S={wordList:'names',nb:'either',fx:'space',trig:'always',line:'3',clock:'24',platform:'ios'};
let CAPS=[],CUR={o:'Flabuan',wordList:'names'},editing=true,secretWord='',revealing=false,noteDate='DATA';
function entryUpdate(){}
function trickText(){return {o:CUR.o}}
function vib(){}
function fitLine(){}
function renderLaunch(){}
function esc(s){return String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function noteStartStyle(){return 'title'}
`);
run(reveal);run(settings);
assert.equal(run("doReveal(true); $('#nDate').textContent"),'Flaviana  ·  Flaviane  ·  Flaviano');
assert.equal(run("doReveal(false); $('#nDate').textContent"),'DATA');
assert.equal(run("CUR.o='Flebuan';doReveal(true);$('#nDate').textContent"),'Sem correspondência');
const history=run("CAPS=[{o:'Flabuan',r:'Dksvism',wordList:'names',read:{alts:['Flabuan']},t:0},{o:'Flebuan',r:'X',wordList:'names',read:{alts:['Flebuan']},t:0}];renderSettings();$('#capList').innerHTML");
assert(history.includes('Flaviane')&&history.includes('Sem correspondência'));
assert(!history.includes('Flabuan')&&!history.includes('Flebuan'));
console.log('Reveal and legacy history regressions: OK');
