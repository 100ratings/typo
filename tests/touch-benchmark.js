/* Offline synthetic touch experiment at actual keyboard pitches. It models
   continuous, independently generated touch positions; not data from people.
   node tests/touch-benchmark.js baseline.js [seed] [repetitions] */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),cat=fs.readFileSync(path.join(root,'categories.js'),'utf8');
const load=(file,fields)=>new Function(cat+'\n'+fs.readFileSync(file,'utf8')+'\nreturn {'+fields+'}')();
const model=load(path.join(root,'engine.js'),'reading,readingWithEvidence,candidateFeatures,scoreFeatures,formatRanked,CATEGORY_WEIGHTS,CATEGORY_DATA,RECOVERY_POLICY');
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase(),physical=c=>c==='ç'?c:fold(c);
function makeRandom(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
function keyboard(width){
  const pitch=width/10,py=54,rows=['qwertyuiop','asdfghjklç','zxcvbnm'];
  // The normal character keys use the same row centers as buildKB. The
  // bottom row is centered and has a shift/delete button on either side.
  const keys=rows.flatMap((row,y)=>[...row].map((c,x)=>({c,x:.5+x+(y===2?1.5:0),y:y+.5})));
  return {keys,aspect:(py/pitch)**2};
}
const profiles=['normal','fast','horizontal_drift','vertical_drift','severe'];
function generate(seed=7338291,reps=1,sampleEvery=1){
  const r=makeRandom(seed),normal=()=>Math.sqrt(-2*Math.log(Math.max(r(),1e-12)))*Math.cos(2*Math.PI*r());
  const out=[],widths=[320,375,390,414,430];
  for(const [category,entries] of Object.entries(model.CATEGORY_DATA))for(let j=0;j<entries.length;j++){
    if(j%sampleEvery)continue;
    const [word,score]=entries[j],raw=[...word.replaceAll(' ','')].map(physical);
    for(let rep=0;rep<reps;rep++)for(const profile of profiles){
      const width=widths[Math.floor(r()*widths.length)],{keys,aspect}=keyboard(width);
      if(raw.length<2||raw.some(c=>!keys.some(k=>k.c===c)))continue;
      const sign=r()<.5?-1:1,dx=profile==='horizontal_drift'?sign*(.35+.4*r()):0,dy=profile==='vertical_drift'?sign*(.35+.4*r()):0;
      const sx=profile==='normal'?.22:profile==='fast'?.4:profile==='severe'?.63:.31,sy=profile==='normal'?.16:profile==='fast'?.30:profile==='severe'?.47:.24;
      let typed='',evidence=[];
      for(const c of raw){
        const center=keys.find(k=>k.c===c);
        let x=center.x+dx+normal()*sx,y=center.y+dy+normal()*sy;
        // Condition on taps landing in the letter area, not a modifier.
        // This experiment isolates the extra information in the same taps.
        const hit=keys.find(k=>Math.abs(x-k.x)<.5&&Math.abs(y-k.y)<.5);
        if(!hit){typed='';break}
        typed+=hit.c;evidence.push({x:Math.round((x-hit.x)*32)/32,y:Math.round((y-hit.y)*32)/32,aspect});
      }
      if(!typed||fold(typed)===fold(raw.join('')))continue;
      out.push({category,word,typed,evidence,score,width,profile});
    }
  }
  return out;
}
function evaluate(samples,models){
 const results={};const add=(group,s,a)=>{const t=group[s.profile]??={n:0,top1:0,top3:0};const all=group.total??={n:0,top1:0,top3:0};for(const v of [t,all]){v.n++;v.top1+=+(a[0]===s.word);v.top3+=+a.includes(s.word)}};
 for(const s of samples)for(const [id,read] of Object.entries(models)){
  const a=read(s);assert(a.length<=3);add(results[id]??={},s,a);
 }
 return results;
}
function print(results){for(const [id,rows] of Object.entries(results)){console.log(id,JSON.stringify(Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,{n:v.n,top1:+(100*v.top1/v.n).toFixed(3),top3:+(100*v.top3/v.n).toFixed(3)}]))))}}
if(require.main===module){
 const [baseline,seed,reps]=process.argv.slice(2),old=load(path.resolve(baseline),'reading'),samples=generate(Number(seed)||7338291,Number(reps)||1);
 console.log('Samples',samples.length);
 const t=performance.now();
 print(evaluate(samples,{old:s=>old.reading(s.typed,s.category).alts,without:s=>model.reading(s.typed,s.category).alts,with:s=>model.reading(s.typed,s.category,s.evidence).alts}));
 let shown=0;for(const s of samples){
  if(shown===6)break;
  const a=model.reading(s.typed,s.category).alts,b=model.reading(s.typed,s.category,s.evidence).alts;
  if(a[0]!==s.word&&b[0]===s.word){console.log('Example',s.word,s.typed,s.category,a,b);shown++}
 }
 console.log('ms',Math.round(performance.now()-t));
}
module.exports={generate,evaluate,print,model};
