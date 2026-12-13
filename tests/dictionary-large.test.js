'use strict';
// Full-data regression for the optional Dicionário category
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const ctx=vm.createContext({console,performance,setTimeout});
const evalIn=code=>vm.runInContext(code,ctx);
for(const file of ['categories.js','engine.js'])evalIn(fs.readFileSync(path.join(root,file),'utf8'));
const file=fs.readFileSync(path.join(root,'dicionario-typo.txt'),'utf8');
ctx.extraDictionaryData=file;
(async()=>{
 assert.equal(evalIn('CATEGORY_INDEX.get("dictionary").expanded===true'),false);
 const count=await evalIn('indexDictionaryCategory(extraDictionaryData)');
 assert.equal(count,319480);
 assert.equal(evalIn('CATEGORY_INDEX.get("dictionary").expanded'),true);
 for(const w of ['abacaxi','abacate','casa','girafa','banana','café','chave','sapo','joão','abóbora','gato','zwingliano','feijão manteiga maravilha do mercado']){
  const r=evalIn('reading('+JSON.stringify(w)+',"dictionary").alts[0]');
  assert.equal(r,w,'Exact match: '+w);
 }
 assert.equal(evalIn('reading("feijaomanteigamaravilhadomercado","dictionary").alts[0]'),'feijão manteiga maravilha do mercado');
 for(const w of ['abacaxu','banans','caso','girafs','gatp']){
  const result=evalIn('reading('+JSON.stringify(w)+',"dictionary").alts');
  assert(Array.isArray(result)&&result.length<=3,'Bounded results');
 }
 for(const w of ['abacaxi','banana','girafa','anticonstitucional']){
  const n=evalIn('CATEGORY_INDEX.get("dictionary").select('+JSON.stringify(w)+',0).length');
  assert(n<=4500,'Candidate limit: '+w);
 }
 assert.equal(evalIn('CATEGORY_DATA.names.length'),1967);
 console.log('Dictionary exact matches, 319480 entries, compounds, fuzzy bounds, existing categories: OK');
})().catch(err=>{console.error(err);process.exitCode=1});
