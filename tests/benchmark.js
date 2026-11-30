/* Reproducible held-out synthetic evaluation; no network, no dependencies.
   node tests/benchmark.js [baseline-engine.js or -] [repetitions per word] [seed]
   13 independent corruption profiles, all 4 lists, uniform and familiarity-weighted accuracy. */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'), CAT=fs.readFileSync(path.join(ROOT,'categories.js'),'utf8');
function load(file,fields){return new Function(CAT+'\n'+fs.readFileSync(file,'utf8')+'\nreturn {'+fields+'}')()}
const model=load(path.join(ROOT,'engine.js'),'reading,CATEGORY_DATA');
const entries=model.CATEGORY_DATA;
const members=Object.fromEntries(Object.entries(entries).map(([id,rows])=>[id,new Set(rows.map(([w])=>w))]));
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const pos={};['qwertyuiop','asdfghjklç','zxcvbnm'].forEach((row,y)=>[...row].forEach((c,x)=>pos[c]=[x+(y===2?1.5:0),y]));
const keys=Object.keys(pos),physical=c=>c==='ç'?c:fold(c);
const adj=Object.fromEntries(keys.map(a=>[a,keys.filter(b=>b!==a&&fold(b)!==fold(a)&&((pos[a][0]-pos[b][0])**2+(pos[a][1]-pos[b][1])**2)<=2)]));
const pick=(r,arr)=>arr[Math.floor(r()*arr.length)];
function weighted(r,arr,weights){let x=r()*weights.reduce((a,b)=>a+b,0);for(let i=0;i<arr.length;i++){x-=weights[i];if(x<0)return arr[i]}return arr.at(-1)}
function neighbor(c,r,dx=0,dy=0,shape=0){
  const p=physical(c),a=pos[p],near=adj[p];if(!near?.length)return c;
  return weighted(r,near,near.map(k=>{const b=pos[k],x=b[0]-a[0],y=b[1]-a[1];
   return Math.exp(-shape*(x*x+1.7*y*y)+dx*x+dy*y);
  }));
}
const modes=['single','double','mixed','omission','extra','two_omissions','two_extras','drift_horizontal','drift_vertical','heavy','swap','swap_mixed','two_gaps_mixed','noise'];
function corrupt(w,mode,r,shape=0.5){
 let s=[...w.replaceAll(' ','')].map(c=>r()<.85?physical(c):c),n=s.length;
 if(n<2)return s.join('');
 const sample=(count)=>{let indexes=Array.from({length:s.length},(_,i)=>i);for(let i=indexes.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[indexes[i],indexes[j]]=[indexes[j],indexes[i]]}return indexes.slice(0,count)};
 function subs(count){for(let i of sample(count))s[i]=neighbor(s[i],r,0,0,shape)}
 function omit(count){for(let i of sample(count).sort((a,b)=>b-a))s.splice(i,1)}
 function insert(count){for(let i=0;i<count;i++){let j=Math.floor(r()*s.length);s.splice(j+(r()<.5?0:1),0,r()<.6?physical(s[j]):neighbor(s[j],r,0,0,shape))}}
 switch(mode){
  case 'single':subs(1);break;
  case 'double':subs(Math.min(n,2+Number(r()<.35)));break;
  case 'mixed':subs(1+Number(r()<.45));if(n>3&&r()<.5)omit(1);else insert(1);break;
  case 'omission':omit(1);break;
  case 'extra':insert(1);break;
  case 'two_omissions':if(n>=7)omit(2);else return null;break;
  case 'two_extras':if(n>=5)insert(2);else return null;break;
  case 'drift_horizontal':case 'drift_vertical':{
   const d=r()<.5?-1:1,dx=mode==='drift_horizontal'?d*(2+r()*3):0,dy=mode==='drift_vertical'?d*(2+r()*3):0;
   const chance=.5+r()*.5; for(let i=0;i<n;i++)if(r()<chance)s[i]=neighbor(s[i],r,dx,dy,shape);break;
  }
  case 'swap':case 'swap_mixed':{if(n<3)return null;if(mode==='swap_mixed')subs(1);let valid=Array.from({length:s.length-1},(_,i)=>i).filter(i=>s[i]!==s[i+1]);if(!valid.length)return null;let i=pick(r,valid);[s[i],s[i+1]]=[s[i+1],s[i]];break}
  case 'two_gaps_mixed':if(n<7)return null;subs(1+Number(n>=10&&r()<.45));if(r()<.5)omit(2);else insert(2);break;
  case 'heavy':subs(Math.min(n,Math.max(2,Math.ceil(n*(.35+r()*.55)))));break;
 }
 return s.length>=2?s.join(''):null;
}
function generate(seed,reps,training=false){
 const r=rng(seed),out=[];
 for(const [cat,rows] of Object.entries(entries)){
  for(let i=0;i<rows.length;i++){
   // Every approved entry is tested in held-out validation; vary corruption
   // distributions separately from parameter calibration.
   const row=rows[i];
   for(let j=0;j<reps;j++){
    const mode=training?pick(r,modes.slice(0,-1)):modes[(j+i)%(modes.length-1)];
    const surface=corrupt(row[0],mode,r,training?.55:.15+r()*.8);
    if(surface!=null&&fold(surface)!==fold(row[0].replaceAll(' ','')))out.push({cat,word:row[0],typed:surface,mode,score:row[1]});
   }
  }
  // Noise independent of lexicon, with both uniform and common-letter draws.
  const n=training?250:1500;
  for(let i=0;i<n;i++){
   const length=2+Math.floor(r()*18),typed=Array.from({length},()=>pick(r,i%2?keys:'aaaaaaeeeeiiiiioooouuubcdfghjklmnpqrstvwxyzç')).join('');
   out.push({cat,word:null,typed,mode:'noise',score:0});
  }
 }
 return out;
}
function evaluate(samples,reading){
 const by={},cat={},overall={total:0,top1:0,top3:0,empty:0,noise:0,noiseAccepted:0,weightedTotal:0,weighted1:0,weighted3:0};
 const make=()=>({total:0,top1:0,top3:0,empty:0,noise:0,noiseAccepted:0,weightedTotal:0,weighted1:0,weighted3:0});
 const supportedBefore=make();
 for(const s of samples){
  const a=reading(s),expected=s.word,ok1=a[0]===expected,ok3=a.includes(expected);
  for(const k of a)assert(members[s.cat].has(k.toLowerCase()),'unlisted '+k);
  for(const record of [overall,by[s.mode]??=make(),cat[s.cat]??=make(),...(['single','double','mixed','omission','extra','drift_horizontal','drift_vertical','heavy'].includes(s.mode)?[supportedBefore]:[])]){
   if(expected===null){record.noise++;if(a.length)record.noiseAccepted++;continue}
   const weight=Math.exp((s.score-500)/180);
   record.total++;record.top1+=ok1;record.top3+=ok3;record.empty+=!a.length;record.weightedTotal+=weight;record.weighted1+=weight*ok1;record.weighted3+=weight*ok3;
  }
 }
 return {overall,by,cat,supportedBefore};
}
const percent=(a,b)=>+(100*a/b).toFixed(2);
const summary=x=>({n:x.total,top1:percent(x.top1,x.total),top3:percent(x.top3,x.total),weighted1:percent(x.weighted1,x.weightedTotal),weighted3:percent(x.weighted3,x.weightedTotal),empty:x.empty,noise:x.noise,noiseAccepted:x.noiseAccepted});
const summarize=x=>({overall:summary(x.overall),supportedBefore:summary(x.supportedBefore),by:Object.fromEntries(Object.entries(x.by).map(([k,v])=>[k,summary(v)])),cat:Object.fromEntries(Object.entries(x.cat).map(([k,v])=>[k,summary(v)]))});
if(require.main===module){
 const args=process.argv.slice(2),baselineFile=args[0],reps=Number(args[1]||52),seed=Number(args[2]||60584231);
 const samples=generate(seed,reps),t=performance.now();
 console.log('Validation samples',samples.length,'reps',reps,'seed',seed);
 if(baselineFile&&baselineFile!=='-'){
  const previous=load(path.resolve(baselineFile),'reading');
  const a=evaluate(samples,s=>previous.reading(s.typed,s.cat).alts);
  console.log('BASELINE',JSON.stringify(summarize(a)),'ms',Math.round(performance.now()-t));
 }
 const b=evaluate(samples,s=>model.reading(s.typed,s.cat).alts);
 console.log('OPTIMIZED',JSON.stringify(summarize(b)),'ms',Math.round(performance.now()-t));
}
module.exports={generate,evaluate,summarize,model};
