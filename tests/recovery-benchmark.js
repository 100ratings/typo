/* Independent, reproducible stress test with combinations not represented by
   the ordinary benchmark. Run: node tests/recovery-benchmark.js baseline.js [seed] [reps]
   These synthetic cases are intentionally difficult, not spectator statistics. */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),cat=fs.readFileSync(path.join(root,'categories.js'),'utf8');
const load=(file,fields='reading,CATEGORY_DATA')=>new Function(cat+'\n'+fs.readFileSync(file,'utf8')+'\nreturn {'+fields+'}')();
const current=load(path.join(root,'engine.js'),'reading,CATEGORY_DATA,candidateFeatures,scoreFeatures,formatRanked,recoverRanked,CATEGORY_WEIGHTS,RECOVERY_POLICY');
const strip=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase(),physical=c=>c==='ç'?c:strip(c);
function makeRandom(seed){let n=seed>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
const pos={};['qwertyuiop','asdfghjklç','zxcvbnm'].forEach((row,y)=>[...row].forEach((c,x)=>pos[c]=[x+(y===2?1.5:0),y]));
const chars=Object.keys(pos),dist=(a,b)=>(pos[a][0]-pos[b][0])**2+(pos[a][1]-pos[b][1])**2;
const near=Object.fromEntries(chars.map(x=>[x,chars.filter(y=>strip(x)!==strip(y)&&dist(x,y)<=2)]));
const distant=Object.fromEntries(chars.map(x=>[x,chars.filter(y=>strip(x)!==strip(y)&&dist(x,y)>2&&dist(x,y)<=5)]));
function generate(seed=83481073,reps=1,sampleEvery=1){
 const r=makeRandom(seed),pick=a=>a[Math.floor(r()*a.length)];
 const indices=(a,n)=>{let arr=Array.from({length:a.length},(_,i)=>i);for(let i=arr.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr.slice(0,n)};
 function subs(a,n,bank=near){for(const i of indices(a,n))a[i]=pick(bank[a[i]])||a[i]}
 function omit(a,n){for(const i of indices(a,n).sort((x,y)=>y-x))a.splice(i,1)}
 function extra(a,n){while(n--){const i=Math.floor(r()*a.length);a.splice(i+1,0,r()<.6?a[i]:pick(near[a[i]]))}}
 function swap(a,n){let pairs=Array.from({length:a.length-1},(_,i)=>i).filter(i=>a[i]!==a[i+1]);while(n--&&pairs.length){let i=pick(pairs);[a[i],a[i+1]]=[a[i+1],a[i]];pairs=pairs.filter(j=>Math.abs(j-i)>1)}}
 const normal={
  single:a=>subs(a,1),omission:a=>omit(a,1),double:a=>subs(a,2),extra:a=>extra(a,1),
  heavy:a=>subs(a,Math.ceil(a.length*.7)),
 };
 const severe={
  two_omissions_heavy:a=>{if(a.length<7)return false;subs(a,Math.ceil(a.length*.5));omit(a,2)},
  two_extras_heavy:a=>{if(a.length<5)return false;subs(a,Math.ceil(a.length*.5));extra(a,2)},
  three_omissions:a=>{if(a.length<9)return false;omit(a,3)},
  three_extras:a=>{if(a.length<6)return false;extra(a,3)},
  swap_heavy:a=>{if(a.length<5)return false;subs(a,Math.ceil(a.length*.5));swap(a,1)},
  double_swap:a=>{if(a.length<5)return false;swap(a,2)},
  swap_omission:a=>{if(a.length<5)return false;swap(a,1);omit(a,1)},
  swap_extra:a=>{if(a.length<5)return false;swap(a,1);extra(a,1)},
  mixed_gap:a=>{if(a.length<5)return false;omit(a,1);extra(a,1)}
 };
 const outside={distant:a=>subs(a,1,distant),distant_mixed:a=>{subs(a,2);subs(a,1,distant)}};
 const out=[];
 for(const [category,entries] of Object.entries(current.CATEGORY_DATA)){
  for(let i=0;i<entries.length;i++){
   if(i%sampleEvery)continue;
   const [word,score]=entries[i],raw=[...word.replaceAll(' ','')].map(physical).join('');
   if(raw.length<3||[...raw].some(c=>!pos[c]))continue;
   for(let j=0;j<reps;j++)for(const [group,profiles] of Object.entries({normal,severe,outside}))for(const [mode,fn] of Object.entries(profiles)){
    let a=[...raw];if(fn(a)===false)continue;const typed=a.join('');
    if(strip(typed)===strip(raw)||typed.length<2)continue;
    out.push({category,word,typed,mode,group,score});
   }
  }
  for(let i=0;i<1500;i++){
   const len=2+Math.floor(r()*18),typed=Array.from({length:len},()=>pick(i%2?chars:'aaaaaaeeeeiiiiioooouuubcdfghjklmnpqrstvwxyzç')).join('');
   out.push({category,word:null,typed,mode:'noise',group:'noise'});
  }
 }
 return out;
}
function evaluate(samples,models){
 const members=Object.fromEntries(Object.entries(current.CATEGORY_DATA).map(([cat,rows])=>[cat,new Set(rows.map(([w])=>w))]));
 const stats={};const make=()=>({n:0,first:0,top3:0,empty:0});
 function add(t,s,a){t.n++;t.first+=+(a[0]===s.word);t.top3+=+a.includes(s.word);t.empty+=+(!a.length)}
 for(const s of samples){
  for(const [name,read] of Object.entries(models)){
   const a=read(s),b=stats[name]??={};
   assert(a.length<=3&&a.every(x=>members[s.category].has(x.toLowerCase())));
   for(const group of [s.group,s.mode===s.group?null:s.mode,s.group==='noise'?null:s.category,s.group==='noise'?null:'total'].filter(Boolean))add(b[group]??=make(),s,a)
  }
 }
 return stats;
}
function summary(t){return {n:t.n,first:+(100*t.first/t.n).toFixed(3),top3:+(100*t.top3/t.n).toFixed(3),empty:+(100*t.empty/t.n).toFixed(3)}}
if(require.main===module){
 const [baseline,seed,reps]=process.argv.slice(2);
 const examples=generate(Number(seed)||83481073,Number(reps)||1);
 const old=load(path.resolve(baseline));
 console.log('Samples',examples.length);
 const t=performance.now(),stats=evaluate(examples,{old:s=>old.reading(s.typed,s.category).alts,new:s=>current.reading(s.typed,s.category).alts});
 for(const k of Object.keys(stats.old))console.log(k,JSON.stringify({old:summary(stats.old[k]),new:summary(stats.new[k])}));
 console.log('ms',Math.round(performance.now()-t));
}
module.exports={generate,evaluate,summary,current,load};
