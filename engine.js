/* TYPO PT-BR: motor lexical local, sem dependências e sem chamadas externas. */
'use strict';
const PT_ROWS=['qwertyuiop','asdfghjklç','zxcvbnm'];
const PT_ALPHA='abcdefghijklmnopqrstuvwxyzç';
const DCONS='bcdfghjklmnpqrstvwxyz';
const SHORT=new Set('a à o e é de da do em eu tu me te se um as os ao ou no na nós já só só se si há'.split(' '));
const _strip=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const norm=s=>String(s).normalize('NFC').toLocaleLowerCase('pt-BR');
function matchCase(src,rep){if(!src||!rep)return rep;if(src.length>1&&src===src.toUpperCase())return rep.toUpperCase();return src[0]===src[0].toUpperCase()?rep[0].toUpperCase()+rep.slice(1):rep;}
let DICT=[],RANK=new Map(),FOLD=new Map(),BYLEN=new Map(),BANK=new Map(),PREFIX=new Map(),ready=false;
const KP=new Map();PT_ROWS.forEach((r,y)=>[...r].forEach((c,x)=>KP.set(c,[x+[0,.45,1.45][y],y])));
const NEAR=new Uint8Array(128*128);for(const [a,x] of KP)for(const [b,y] of KP)if(a!==b&&a.charCodeAt(0)<128&&b.charCodeAt(0)<128&&Math.hypot(x[0]-y[0],x[1]-y[1])<1.25)NEAR[(a.charCodeAt(0)<<7)+b.charCodeAt(0)]=1;
function isNear(a,b){return !!NEAR[(a.charCodeAt(0)<<7)+b.charCodeAt(0)];}
async function loadDictionary(raw){
 const list=raw.replace(/^\uFEFF/,'').split(/\r?\n/);
 ready=false;DICT=[];RANK.clear();FOLD.clear();BYLEN.clear();BANK.clear();PREFIX.clear();cache.clear();
 let started=performance.now(), processed=0;
 for(const line of list){
  // Yield short slices so painting and keyboard events can run during indexing.
  if((++processed&255)===0&&performance.now()-started>=8){await new Promise(resolve=>setTimeout(resolve,0));started=performance.now();}
  const w=line.normalize('NFC').toLowerCase();
  if(!w||RANK.has(w))continue;
  const i=DICT.length;DICT.push(w);RANK.set(w,i);
  const f=/^[a-z]+$/.test(w)?w:w.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();if(!FOLD.has(f))FOLD.set(f,w);
  if(!/^\p{L}+$/u.test(w))continue;
  const k=f.length+':'+f[0], bk=BYLEN.get(k)||[];bk.push([f,w,i]);BYLEN.set(k,bk);
  if(w.length>=2){const b=BANK.get(w.length+':'+w[0])||[];b.push(w);BANK.set(w.length+':'+w[0],b);}
  for(let l=1;l<=Math.min(7,f.length);l++){const p=f.slice(0,l),a=PREFIX.get(p);if(!a)PREFIX.set(p,[w]);else if(a.length<4)a.push(w);}
 }
 ready=true;return DICT.length;
}
function exact(w){return RANK.has(norm(w))?norm(w):FOLD.get(_strip(w));}
const known=w=>!!exact(w);
const cache=new Map();
function typoCost(t,c,cap){const n=t.length,m=c.length;if(Math.abs(n-m)*.5>cap)return 99;
 const ac=Array.from(t,x=>x.charCodeAt(0)),bc=Array.from(c,x=>x.charCodeAt(0));let p2=new Int16Array(m+1),p=new Int16Array(m+1),q=new Int16Array(m+1);for(let j=0;j<=m;j++)p[j]=j*16;
 for(let i=1;i<=n;i++){const ti=ac[i-1],tp=ac[i-2]||0,nearBase=ti<<7;const ic=ti===tp||NEAR[nearBase+tp]?10:20;q[0]=p[0]+ic;let min=q[0];
 for(let j=1;j<=m;j++){const cj=bc[j-1],nr=NEAR[nearBase+cj];let v=p[j-1]+(ti===cj?0:nr?9:20),ins=p[j]+(nr||ic<20?10:20),del=q[j-1]+16;if(ins<v)v=ins;if(del<v)v=del;if(i>1&&j>1&&ti===bc[j-2]&&tp===cj){const tr=p2[j-2]+11;if(tr<v)v=tr}q[j]=v;if(v<min)min=v;}
 if(min>cap*20)return 99;const tmp=p2;p2=p;p=q;q=tmp;
 }return p[m]/20;}
function guesses(word){const t=_strip(word);if(t.length<2||t.length>35)return [];if(cache.has(t))return cache.get(t).map(([w,c])=>[matchCase(word,w),c]);
 const cap=Math.min(2.6,.8+t.length*.23),found=[],firsts=new Set([t[0],t[1]]);for(const k of KP.keys())if(isNear(t[0],k))firsts.add(k);
 for(let l=Math.max(2,t.length-2);l<=t.length+2;l++)for(const k of firsts)for(const [f,w,i] of BYLEN.get(l+':'+k)||[]){const cost=typoCost(t,f,cap);if(cost>cap)continue;const score=cost+.022*Math.log2(i+2)+.08*Math.abs(l-t.length);found.push([score,w,cost]);}
 found.sort((a,b)=>a[0]-b[0]);const out=[];const seen=new Set();for(const [,w,c] of found){const f=_strip(w);if(seen.has(f))continue;seen.add(f);out.push([w,c]);if(out.length===3)break;}
 if(cache.size>500)cache.clear();cache.set(t,out);return out.map(([w,c])=>[matchCase(word,w),c]);}
function segment(w){const s=_strip(w),n=s.length;if(n<5||n>80)return null;const best=Array(n+1).fill(Infinity),path=Array(n+1).fill(null);best[0]=0;path[0]=[];
 for(let i=1;i<=n;i++)for(let j=Math.max(0,i-30);j<i;j++){if(!path[j]||path[j].length>=5)continue;const f=s.slice(j,i),v=FOLD.get(f);if(!v||(f.length<=2&&!SHORT.has(v)))continue;const rank=RANK.get(v);const c=best[j]+5+Math.log2(rank+30)*.35;if(c<best[i]){best[i]=c;path[i]=[...path[j],v];}}
 return path[n]&&path[n].length>1?path[n].join(' '):null;}
function options(w){const v=exact(w);if(v)return [matchCase(w,v)];const s=segment(w),g=guesses(w),out=[];if(g[0]&&g[0][1]<=.9)out.push(g[0][0]);if(s)out.push(matchCase(w,s));for(const [x] of g)if(!out.includes(x))out.push(x);return out.length?out.slice(0,3):[w];}
function reading(raw){const toks=String(raw).normalize('NFC').split(/\s+/).map(t=>t.replace(/^\P{L}+|\P{L}+$/gu,'')).filter(Boolean),merged=[];
 if(!toks.length)return {alts:[String(raw)]};for(let i=0;i<toks.length;i++){const a=toks[i],b=toks[i+1];if(b&&!(known(a)&&known(b))&&known(a+b)){merged.push(a+b);i++;}else merged.push(a);}
 return {alts:merged.length===1?options(merged[0]):[merged.map(w=>options(w)[0]).join(' ')]};}
let recentReps=[];
function pickReplacement(word,keepFirst){const w=norm(word),L=w.length,f=_strip(w);if(L<2||!/^\p{L}+$/u.test(w))return null;const first=w[0],all=[];
 for(const [k,v] of BANK){const sep=k.indexOf(':');if(+k.slice(0,sep)!==L)continue;const same=k.slice(sep+1)===first;if(keepFirst!==same)continue;all.push(...v.slice(0,1000));}
 const eligible=all.filter(x=>_strip(x)!==f&&!recentReps.includes(x)),strict=eligible.filter(x=>{const a=_strip(x);return (L<3||a[1]!==f[1])&&(L<4||a.slice(0,3)!==f.slice(0,3))&&(L<5||a.slice(-3)!==f.slice(-3));});
 const pool=strict.length?strict:eligible.length?eligible:all.filter(x=>_strip(x)!==f);pool.sort((a,b)=>RANK.get(a)-RANK.get(b));let result;if(pool.length)result=pool[Math.floor(Math.random()*Math.min(pool.length,40))];else result=[...w].map((c,i)=>keepFirst&&i===0?c:PT_ALPHA[(PT_ALPHA.indexOf(_strip(c))+1+Math.floor(Math.random()*25))%PT_ALPHA.length]).join('');
 recentReps.unshift(result);recentReps=recentReps.slice(0,8);return result;}
function completions(frag){const f=_strip(frag);return (PREFIX.get(f)||[]).filter(w=>_strip(w)!==f).slice(0,2);}
function decoys(len,avoid,seed){const f=_strip(avoid||''),out=[];let c=_strip(seed||'');if(!c||c===f[0])c=DCONS[((f.charCodeAt(0)||9)+len)%DCONS.length];for(const l of [len,len+1,len-1,len+2]){if(l<2)continue;for(const w of BANK.get(l+':'+c)||[]){if(_strip(w)===f||out.includes(w))continue;out.push(w);if(out.length===4)return out;}}return out;}
