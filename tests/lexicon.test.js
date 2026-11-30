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
const examples=[
 ['Eduarda','names','Eduarda'],['Eduardq','names','Eduarda'],['Eduardp','names','Eduardo'],
 ['Eduarfa','names','Eduarda'],['Fotsgs','animals','Girafa'],['Joao','names','João'],
 ['estadosunidos','countries','estados unidos'],['chavedecarro','objects','chave de carro'],
 ['controleremoto','objects','controle remoto'],['cavalomarinho','animals','cavalo marinho'],
 ['estadosunidps','countries','estados unidos'],['chavedecarrp','objects','chave de carro'],
 ['qqqqqqqqqqqqqqqq','names','qqqqqqqqqqqqqqqq'],
 ['hospital','objects','hospital'],['serviço','objects','serviço'],
];
for(const [typed,list,expected] of examples)assert.equal(read(typed,list)[0],expected,typed+' / '+list);
let exact=0,compounds=0;
for(const [list,entries] of Object.entries(rows))for(const [w,score] of entries){
 assert(Number.isInteger(score)&&score>=100&&score<=1000);
 assert.deepEqual(read(w,list),[w],list+': '+w);
 exact++;
 if(w.includes(' ')){
  assert.equal(read(w.replaceAll(' ',''),list)[0],w);
  compounds++;
 }
}
// Exercise a reproducible sample of adjacent-key mistypes. The oracle checks
// strict list membership and the same distance rule for every suggested word.
// A different *exact* word legitimately wins, even if it was a typing error.
const sample=run(`(()=>{
 let seed=4293;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
 let total=0,top1=0,top3=0,ties=0;
 for(const [list,entries] of Object.entries(CATEGORY_DATA)){
   const dict=new Map(entries.map(([w,s])=>[w,s]));
   for(let trial=0;trial<300;trial++){
     const [word]=entries[random(entries.length)],raw=compact(word);
     const i=random(raw.length),old=raw[i];
     const alternatives=[...KEY_POS.keys()].filter(c=>{const cost=adjacentCost(old,c);return cost>0&&Number.isFinite(cost)});
     if(!alternatives.length)continue;
     const typed=raw.slice(0,i)+alternatives[random(alternatives.length)]+raw.slice(i+1);
     const {alts}=reading(typed,list);
     if(!alts.length)return {error:'empty result'};
     let previous=null;
     for(const w of alts){
       if(!dict.has(w))return {error:'outside list',list,typed,w};
       const joined=compact(w);
       if(joined.length!==typed.length)return {error:'wrong length',list,typed,w};
       let changes=0;
       for(let j=0;j<joined.length;j++){
         const c=adjacentCost(typed[j],joined[j]);
         if(!Number.isFinite(c))return {error:'distant key',list,typed,w};
         if(c)changes++;
       }
       if(previous&&(previous.changes>changes||(previous.changes===changes&&previous.score<dict.get(w))))return {error:'wrong ranking',list,typed,w};
       if(previous&&previous.changes===changes)ties++;
       previous={changes,score:dict.get(w)};
     }
     total++;if(alts[0]===word)top1++;if(alts.includes(word))top3++;
   }
 }
 return {total,top1,top3,ties};
})()`);
assert(!sample.error,JSON.stringify(sample));
assert(sample.ties>0);
console.log(JSON.stringify({exact,compounds,...sample},null,2));
