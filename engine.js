/* TYPO PT-BR: motor lexical local, sem dependências e sem chamadas externas. */
'use strict';
const PT_ROWS=['qwertyuiop','asdfghjklç','zxcvbnm'];
const PT_ALPHA='abcdefghijklmnopqrstuvwxyzç';
const DCONS='bcdfghjklmnpqrstvwxyz';
const _strip=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const norm=s=>String(s).normalize('NFC').toLocaleLowerCase('pt-BR');
function matchCase(src,rep){if(!src||!rep)return rep;if(src.length>1&&src===src.toUpperCase())return rep.toUpperCase();return src[0]===src[0].toUpperCase()?rep[0].toUpperCase()+rep.slice(1):rep;}
let DICT=[],RANK=new Map(),BANK=new Map(),PREFIX=new Map(),ready=false;
async function loadDictionary(raw){
 const list=raw.replace(/^\uFEFF/,'').split(/\r?\n/);
 ready=false;DICT=[];RANK.clear();BANK.clear();PREFIX.clear();
 let started=performance.now(), processed=0;
 for(const line of list){
  // Yield short slices so painting and keyboard events can run during indexing.
  if((++processed&255)===0&&performance.now()-started>=8){await new Promise(resolve=>setTimeout(resolve,0));started=performance.now();}
  const w=line.normalize('NFC').toLowerCase();
  if(!w||RANK.has(w))continue;
  const i=DICT.length;DICT.push(w);RANK.set(w,i);
  const f=/^[a-z]+$/.test(w)?w:w.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  if(!/^\p{L}+$/u.test(w))continue;
  if(w.length>=2){const b=BANK.get(w.length+':'+w[0])||[];b.push(w);BANK.set(w.length+':'+w[0],b);}
  for(let l=1;l<=Math.min(7,f.length);l++){const p=f.slice(0,l),a=PREFIX.get(p);if(!a)PREFIX.set(p,[w]);else if(a.length<4)a.push(w);}
 }
 ready=true;return DICT.length;
}
/* Secret reading: independent of the ordinary dictionary and its loading.
   PT_ROWS mirrors the visible keyboard: the first two rows have ten keys,
   the third is centered (starts 1.5 columns to the right). */
const KEY_POS=new Map();
PT_ROWS.forEach((r,y)=>[...r].forEach((c,x)=>KEY_POS.set(c,[x+(y===2?1.5:0),y])));
const CATEGORY_INDEX=new Map();
const normalizeCategory=id=>Object.prototype.hasOwnProperty.call(CATEGORY_DATA,id)?id:'names';
const normalizePhrase=s=>norm(s).trim().replace(/\s+/gu,' ');
const compact=s=>s.replace(/\s+/gu,'');
function physicalKey(c){return c==='ç'?c:_strip(c)}
const KEY_COSTS=new Map();
function adjacentCost(a,b){
  if(a===b)return 0;
  const key=a+b;
  if(KEY_COSTS.has(key))return KEY_COSTS.get(key);
  // Accents/cedilla are orthographic equivalents, not distant typos.
  let cost=Infinity;
  if(_strip(a)===_strip(b))cost=0;
  else {
    const x=KEY_POS.get(physicalKey(a)),y=KEY_POS.get(physicalKey(b));
    if(x&&y){
      const dx=x[0]-y[0],dy=x[1]-y[1],d=dx*dx+dy*dy;
      // Only the immediately surrounding keys, including diagonals.
      if(d<=2)cost=d;
    }
  }
  if(KEY_COSTS.size>=4096)KEY_COSTS.clear();
  KEY_COSTS.set(key,cost);
  return cost;
}
// Numeric keyboard table: the row pitch is 54px and the letter pitch is
// 32–43px on supported iPhones. Keep the same strict one-neighbor boundary;
// use the real relative pitch to distinguish plausible substitutions inside it.
const KEY_CHARS=[...PT_ALPHA];
const KEY_IDS=new Map(KEY_CHARS.map((c,i)=>[c,i]));
const KEY_COUNT=KEY_CHARS.length;
const KEY_TABLE=KEY_CHARS.map(a=>KEY_CHARS.map(b=>{
  const d=adjacentCost(a,b);
  if(!Number.isFinite(d))return null;
  if(!d)return {n:0,dist:0};
  const [ax,ay]=KEY_POS.get(a),[bx,by]=KEY_POS.get(b),dx=ax-bx,dy=ay-by;
  return {n:1,dist:dx*dx+1.8*dy*dy-1};
}));
// Mixture of regular typing and directional drift, based on the relative
// keyboard geometry. Probabilities are hypotheses evaluated on simulations.
const CHANNELS=[
  {err:.055,dx:0,dy:0,weight:.18},
  {err:.18,dx:0,dy:0,weight:.18},
  {err:.45,dx:0,dy:0,weight:.15},
  {err:.80,dx:0,dy:0,weight:.12},
  ...[[-1,0],[1,0],[0,-1],[0,1]].flatMap(([x,y])=>[.55,.90].map(err=>({err,dx:3.3*x,dy:3.3*y,weight:.045}))),
  ...[[-1,-1],[1,1],[-1,1],[1,-1]].map(([x,y])=>({err:.75,dx:2.5*x,dy:2.5*y,weight:.02}))
];
const LOG_WEIGHTS=CHANNELS.map(c=>Math.log(c.weight));
const LOG_PROBS=CHANNELS.map(({err,dx,dy})=>{
  const matrix=new Float64Array(KEY_COUNT*KEY_COUNT);
  KEY_CHARS.forEach((b,j)=>{
    const [bx,by]=KEY_POS.get(b);
    const weights=KEY_CHARS.map((a,i)=>{
      const p=KEY_TABLE[i][j];if(!p||!p.n)return 0;
      const [ax,ay]=KEY_POS.get(a),x=ax-bx,y=ay-by;
      return Math.exp(-.55*(x*x+1.8*y*y)+dx*x+dy*y);
    });
    const sum=weights.reduce((a,b)=>a+b,0);
    for(let i=0;i<KEY_COUNT;i++)matrix[j*KEY_COUNT+i]=KEY_TABLE[i][j]?.n===0?
      Math.log(1-err):weights[i]?Math.log(err*weights[i]/sum):-Infinity;
  });
  return matrix;
});
// Stable log-sum-exp across the directional/ordinary typing models.
function channelCost(pairs,count,scores){
  let max=-Infinity;
  for(let m=0;m<CHANNELS.length;m++){
    let score=LOG_WEIGHTS[m],matrix=LOG_PROBS[m];
    for(let i=0;i<count;i++)score+=matrix[pairs[i]];
    scores[m]=score;if(score>max)max=score;
  }
  let sum=0;for(const v of scores)sum+=Math.exp(v-max);
  return -max-Math.log(sum);
}
function encodeWord(word){
  const out=new Int8Array(word.length);
  for(let i=0;i<word.length;i++)out[i]=KEY_IDS.get(physicalKey(word[i]))??-1;
  return out;
}
for(const [id,rows] of Object.entries(CATEGORY_DATA)){
  const exact=new Map(),folded=new Map(),lengths=new Map();
  for(const [word,score] of rows){
    const text=normalizePhrase(word),joined=compact(text),fold=_strip(joined);
    const entry={word:text,joined,fold,score,keys:encodeWord(joined),spaces:text.length-joined.length};
    exact.set(text,entry);
    if(!folded.has(fold))folded.set(fold,[]);
    folded.get(fold).push(entry);
    const len=joined.length;
    if(!lengths.has(len))lengths.set(len,[]);
    lengths.get(len).push(entry);
  }
  CATEGORY_INDEX.set(id,{exact,folded,lengths,maxLength:Math.max(...lengths.keys())});
}
// The large user-supplied dictionary is indexed only when selected.
// Exact results cover the entire list; fuzzy candidates are shortlisted
// by compatible length plus first/last two normalized characters.
async function indexDictionaryCategory(raw){
 const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/);
 const exact=new Map(),folded=new Map(),prefix=new Map(),suffix=new Map();
 let maxLength=0,started=performance.now();
 for(let i=0;i<lines.length;i++){
  if((i&511)===0&&performance.now()-started>8){
   await new Promise(resolve=>setTimeout(resolve,0));started=performance.now();
  }
  const word=normalizePhrase(lines[i]);
  if(!word||exact.has(word)||!/^\p{L}+(?: \p{L}+)*$/u.test(word))continue;
  const joined=compact(word),fold=_strip(joined),len=joined.length;
  const entry={word,joined,fold,score:500,spaces:word.length-len,keys:null};
  exact.set(word,entry);maxLength=Math.max(maxLength,len);
  let group=folded.get(fold);
  if(!group){group=[];folded.set(fold,group)}group.push(entry);
  for(const [map,key] of [[prefix,len+':'+fold.slice(0,2)],[suffix,len+':'+fold.slice(-2)]]){
   group=map.get(key);if(!group){group=[];map.set(key,group)}group.push(entry);
  }
 }
 if(exact.size<1000)throw Error('Dicionário indisponível ou incompleto');
 function select(joined,delta){
  const len=joined.length+delta,fold=_strip(joined);
  const a=prefix.get(len+':'+fold.slice(0,2))||[];
  const b=suffix.get(len+':'+fold.slice(-2))||[];
  const out=[],seen=new Set();
  const add=x=>{if(!seen.has(x)){seen.add(x);if(!x.keys)x.keys=encodeWord(x.joined);out.push(x)}};
  // Closest candidates preserving both edges are scored first.
  if(a.length&&b.length){
   const set=new Set(b);
   for(const x of a){if(set.has(x))add(x);if(out.length>=4500)break}
  }
  for(const row of [a,b]){
   for(const x of row){if(out.length>=4500)break;add(x)}
   if(out.length>=4500)break;
  }
  return out;
 }
 CATEGORY_INDEX.set('dictionary',{exact,folded,lengths:new Map(),maxLength,select,expanded:true});
 return exact.size;
}
function pair(a,b){return a>=0&&b>=0?KEY_TABLE[a][b]:null}
function isNear(a,b){return a!==undefined&&b!==undefined&&!!pair(a,b)}
function sameKey(a,b){return a>=0&&a===b}
// A touch offset is relative to the accepted key's center, not a screen
// coordinate. Missing evidence (keyboard actions, accents, cancellation, old
// captures) leaves the original lexical likelihood unchanged.
function touchMatrix(typed,evidence){
  if(!Array.isArray(evidence)||evidence.length!==typed.length)return null;
  const matrix=new Float32Array(typed.length*KEY_COUNT);
  let any=false;
  for(let i=0;i<typed.length;i++){
    const t=evidence[i];
    if(!t||!Number.isFinite(t.x)||!Number.isFinite(t.y)||typed[i]<0)continue;
    if(Math.abs(t.x)>.75||Math.abs(t.y)>.75)continue;
    const [ax,ay]=KEY_POS.get(KEY_CHARS[typed[i]]);
    // These are dimensionless fractions of each key pitch. Keep the signal
    // bounded so a borderline touch cannot outweigh many correct letters.
    const aspect=Number.isFinite(t.aspect)?Math.max(1,Math.min(3,t.aspect)):1.8;
    for(let j=0;j<KEY_COUNT;j++){
      if(!KEY_TABLE[typed[i]][j]?.n)continue;
      const [bx,by]=KEY_POS.get(KEY_CHARS[j]);
      matrix[i*KEY_COUNT+j]=Math.max(-2.4,Math.min(2.4,2*(t.x*(ax-bx)+aspect*t.y*(ay-by))));
    }
    any=true;
  }
  return any?matrix:null;
}
function touchPair(workspace,i,key){return workspace.touch?workspace.touch[i*KEY_COUNT+key]:0}
// Length differences allow only gaps of ONE kind (omissions OR extra taps),
// never an insertion+deletion to disguise a physically distant substitution.
// At most two gaps on longer inputs, or one adjacent-order inversion.
function alignFeatures(typed,expected,emit,workspace){
  const diff=expected.length-typed.length,gaps=Math.abs(diff),matched=Math.min(typed.length,expected.length);
  if(gaps>2||gaps===2&&matched<5)return;
  const skipExpected=diff>0,pairs=workspace.pairs,scores=workspace.scores;
  const guard=Math.max(1,Math.floor(matched*.25));
  function walk(i,j,left,n,dist,repeats,count,swap,swapNear,touch){
    while(i<typed.length&&j<expected.length){
      if((gaps===2||swap)&&n>guard)return;
      if(left){
        if(skipExpected){
          const k=expected[j],rep=sameKey(k,expected[j-1])||sameKey(k,expected[j+1]);
          walk(i,j+1,left-1,n,dist,repeats+Number(rep),count,swap,swapNear,touch);
        }else{
          const k=typed[i];
          if(isNear(k,typed[i-1])||isNear(k,typed[i+1])||isNear(k,expected[j-1])||isNear(k,expected[j])){
            const rep=sameKey(k,typed[i-1])||sameKey(k,typed[i+1]);
            walk(i+1,j,left-1,n,dist,repeats+Number(rep),count,swap,swapNear,touch);
          }
        }
      }
      // One reversal of consecutive taps: at least one exact key and the
      // other exact/neighbor. Neither key may stand for a distant letter.
      if(!gaps&&!swap&&i+1<typed.length&&typed[i]!==typed[i+1]&&expected[j]!==expected[j+1]){
        const p=pair(typed[i+1],expected[j]),q=pair(typed[i],expected[j+1]);
        if(p&&q&&p.n+q.n<=1){
          pairs[count]=expected[j]*KEY_COUNT+typed[i+1];
          pairs[count+1]=expected[j+1]*KEY_COUNT+typed[i];
          walk(i+2,j+2,left,n+p.n+q.n,dist+p.dist+q.dist,repeats,count+2,1,p.n+q.n,touch+touchPair(workspace,i+1,expected[j])+touchPair(workspace,i,expected[j+1]));
        }
      }
      const a=pair(typed[i],expected[j]);
      if(!a)return;
      pairs[count++]=expected[j]*KEY_COUNT+typed[i];
      n+=a.n;dist+=a.dist;touch+=touchPair(workspace,i,expected[j]);i++;j++;
    }
    if((gaps===2||swap)&&n>guard)return;
    if(left){
      if(skipExpected&&i===typed.length&&expected.length-j===left){
        while(j<expected.length){repeats+=Number(sameKey(expected[j],expected[j-1])||sameKey(expected[j],expected[j+1]));j++}
      }else if(!skipExpected&&j===expected.length&&typed.length-i===left){
        while(i<typed.length){
          const k=typed[i];
          if(!isNear(k,typed[i-1])&&!isNear(k,typed[i+1])&&!isNear(k,expected[j-1]))return;
          repeats+=Number(sameKey(k,typed[i-1])||sameKey(k,typed[i+1]));i++;
        }
      }else return;
    }
    if(i===typed.length&&j===expected.length){
      emit({changes:n,gap:gaps,distance:dist,repeats,channel:channelCost(pairs,count,scores),omission:skipExpected?gaps:0,swap,swapNear,touch});
    }
  }
  walk(0,0,gaps,0,0,0,0,0,0,0);
}
// Expanded alignment is a separate search, never a replacement for exact
// or ordinary matches. Only actual adjacent keys may substitute; a missing
// tap and an extra tap must be separated by >=2 aligned letters. This avoids
// treating an arbitrary distant substitution as an insertion plus deletion.
// Search at most three gaps, two reversals, and three total structural edits.
function alignRecovery(typed,expected,emit,workspace){
  const m=typed.length,n=expected.length,min=Math.min(m,n);
  if(min<4||Math.abs(m-n)>3)return;
  const pairs=workspace.pairs,scores=workspace.scores;
  const guard=Math.max(1,Math.floor(min*.25));
  function walk(i,j,om,ex,sw,changes,dist,repeats,count,swapNear,touch,lastGap,aligned,mixed){
    const gaps=om+ex,struct=gaps+sw;
    if(struct>3||sw>2||gaps>3||sw===2&&gaps||Math.abs((n-j)-(m-i))>3-struct)return;
    if(gaps>=2&&min<5||gaps>=3&&min<6)return;
    if(changes>Math.max(2,Math.floor(Math.min(m-ex,n-om)*.75)))return;
    while(i<m||j<n){
      if(struct<3){
        // A gap of the opposite kind has to explain displacement across
        // actual intervening taps, not just substitute a far-away key.
        if(j<n&&(lastGap!==2||aligned>=2)){
          const k=expected[j];
          walk(i,j+1,om+1,ex,sw,changes,dist,repeats+Number(sameKey(k,expected[j-1])||sameKey(k,expected[j+1])),count,swapNear,touch,1,0,mixed||lastGap===2);
        }
        if(i<m&&(lastGap!==1||aligned>=2)){
          const k=typed[i];
          if(isNear(k,typed[i-1])||isNear(k,typed[i+1])||isNear(k,expected[j-1])||isNear(k,expected[j])){
            const rep=sameKey(k,typed[i-1])||sameKey(k,typed[i+1]);
            walk(i+1,j,om,ex+1,sw,changes,dist,repeats+Number(rep),count,swapNear,touch,2,0,mixed||lastGap===1);
          }
        }
        if(sw<2&&i+1<m&&j+1<n&&typed[i]!==typed[i+1]&&expected[j]!==expected[j+1]){
          const p=pair(typed[i+1],expected[j]),q=pair(typed[i],expected[j+1]);
          if(p&&q&&p.n+q.n<=1){
            pairs[count]=expected[j]*KEY_COUNT+typed[i+1];pairs[count+1]=expected[j+1]*KEY_COUNT+typed[i];
            walk(i+2,j+2,om,ex,sw+1,changes+p.n+q.n,dist+p.dist+q.dist,repeats,count+2,swapNear+p.n+q.n,touch+touchPair(workspace,i+1,expected[j])+touchPair(workspace,i,expected[j+1]),lastGap,aligned+2,mixed);
          }
        }
      }
      if(i===m||j===n)return;
      const p=pair(typed[i],expected[j]);
      if(!p)return;
      pairs[count++]=expected[j]*KEY_COUNT+typed[i];
      changes+=p.n;dist+=p.dist;touch+=touchPair(workspace,i,expected[j]);i++;j++;aligned++;
      if(changes>Math.max(2,Math.floor(Math.min(m-ex,n-om)*.75)))return;
    }
    // Skip paths already reachable by the primary search.
    const novel=(om>0&&ex>0)||gaps===3||sw===2||gaps&&sw||((gaps===2||sw)&&changes>guard);
    if(!novel||count<4)return;
    // A mixed gap / reversal cannot be made entirely of changed letters:
    // require actual evidence of a word, not just a permissive edit radius.
    if(count-changes<2)return;
    emit({changes,gap:gaps,distance:dist,repeats,channel:channelCost(pairs,count,scores),omission:om,swap:sw,swapNear,touch,mixed:Number(mixed)});
  }
  walk(0,0,0,0,0,0,0,0,0,0,0,0,0,false);
}
// The separate features allow reproducible tuning without changing the lists.
function candidateFeatures(raw,category='names',evidence=null,recover=false){
  const original=String(raw),phrase=normalizePhrase(original);
  const stripped=phrase.replace(/^\P{L}+|\P{L}+$/gu,'');
  if(!stripped||!/^\p{L}+(?: \p{L}+)*$/u.test(stripped))return {original,candidates:[]};
  const idx=CATEGORY_INDEX.get(normalizeCategory(category)),hit=idx.exact.get(stripped);
  if(hit)return {original,exact:hit.word};
  const joined=compact(stripped),fold=_strip(joined),equivalent=idx.folded.get(fold);
  if(equivalent?.length){
    const ordered=[...equivalent].sort((a,b)=>Number(b.joined===joined)-Number(a.joined===joined)||b.score-a.score);
    return {original,exact:ordered[0].word};
  }
  if(joined.length<2||joined.length>idx.maxLength+(recover?3:2))return {original,candidates:[]};
  const typed=encodeWord(joined);
  if(typed.some(k=>k<0))return {original,candidates:[]};
  const candidates=[],spaces=stripped.length-joined.length;
  const workspace={pairs:new Int16Array(typed.length),scores:new Float64Array(CHANNELS.length),touch:touchMatrix(typed,evidence)};
  for(const delta of recover?[0,1,-1,2,-2,3,-3]:[0,1,-1,2,-2]){
    if(Math.abs(delta)===2&&Math.min(typed.length,typed.length+delta)<5)continue;
    for(const entry of (idx.select?idx.select(joined,delta):idx.lengths.get(joined.length+delta))||[]){
      const paths=[];
      (recover?alignRecovery:alignFeatures)(typed,entry.keys,features=>paths.push(features),workspace);
      if(paths.length)candidates.push({entry,paths,spaceMismatch:spaces?Math.abs(spaces-entry.spaces):0});
    }
  }
  return {original,candidates,length:joined.length};
}
// Calibrated on deterministic simulated typos; these are relative likelihood
// weights, not probabilities measured on real performers or spectators.
const READING_WEIGHTS=Object.freeze({gap:5.5,distance:.1,repeat:.6,prior:2,space:.4,channel:1,linear:.5,omission:-1.5,swap:2.5,swapNear:.5,twoBonus:.5,touch:1,mixed:1.5});
function pathCost(f,w){
  return (w.touch||0)*(f.touch||0)+(w.mixed||0)*(f.mixed||0)+w.linear*f.changes+w.channel*f.channel+w.gap*f.gap+w.distance*f.distance-w.repeat*f.repeats+w.omission*f.omission+w.swap*f.swap+w.swapNear*f.swapNear-(!f.gap&&!f.swap&&f.changes===2?w.twoBonus:0);
}
function scoreFeatures(data,w=READING_WEIGHTS){
  const candidates=[];
  for(const c of data.candidates||[]){
    let best=Infinity,path=null;
    for(const f of c.paths){const cost=pathCost(f,w);if(cost<best){best=cost;path=f}}
    candidates.push({entry:c.entry,cost:best-w.prior*c.entry.score/1000+w.space*c.spaceMismatch,path});
  }
  return candidates.sort((a,b)=>a.cost-b.cost||b.entry.score-a.entry.score||a.entry.word.localeCompare(b.entry.word,'pt-BR'));
}
function formatRanked(original,candidates){
  const alts=[],seen=new Set();
  for(const {entry} of candidates){
    if(seen.has(entry.fold))continue;
    seen.add(entry.fold);alts.push(matchCase(original,entry.word));
    if(alts.length===3)break;
  }
  return alts;
}
function rankFeatures(data,w=READING_WEIGHTS){
  if(data.exact)return [matchCase(data.original,data.exact)];
  return formatRanked(data.original,scoreFeatures(data,w));
}
// Separate category calibration permits later tuning without touching approved
// entries or their individual familiarity scores.
const CATEGORY_WEIGHTS=Object.freeze({
  names:Object.freeze({...READING_WEIGHTS,omission:-2.3,prior:1,repeat:1.2}),
  animals:Object.freeze({...READING_WEIGHTS,omission:-2.3,prior:2.5}),
  objects:Object.freeze({...READING_WEIGHTS,omission:-2.3,prior:1.5,repeat:1.2}),
  countries:Object.freeze({...READING_WEIGHTS,omission:-2.3,prior:2.5})
});
const RECOVERY_POLICY=Object.freeze({minLength:6,weakPerKey:1.2,maxPerKey:3.0,improvement:2,penalty:.8});
function recoverRanked(primary,secondary,length,policy=RECOVERY_POLICY){
  // Only recovery candidates within the calibrated cost limit may compete.
  const accepted=secondary.filter(c=>(c.cost+policy.penalty)/length<=policy.maxPerKey);
  if(!accepted.length)return primary;
  const b=primary[0]?.cost??Infinity,a=accepted[0].cost+policy.penalty;
  const merged=[...primary,...accepted.map(c=>({...c,cost:c.cost+policy.penalty}))].sort((x,y)=>x.cost-y.cost||y.entry.score-x.entry.score||x.entry.word.localeCompare(y.entry.word,'pt-BR'));
  if(a+policy.improvement<b)return merged;
  // When the original first choice is not clearly beaten, keep it first.
  // The secondary decoder may still contribute a plausible alternative.
  if(!primary.length)return merged;
  return [primary[0],...merged.filter(c=>c.entry.fold!==primary[0].entry.fold)];
}
function readingWithEvidence(raw,category,evidence,policy=RECOVERY_POLICY,weights=null){
  const data=candidateFeatures(raw,category,evidence);
  if(data.exact)return [matchCase(data.original,data.exact)];
  // Preserve the original substitution ranking when the highest-likelihood
  // alignment has no missing/extra taps. Apply the category calibration to
  // gap cases, where its improvements were independently validated.
  let w=weights||READING_WEIGHTS,primary=scoreFeatures(data,w);
  if(!weights&&(!primary.length||primary[0].path?.gap)){
    w=CATEGORY_WEIGHTS[category]||READING_WEIGHTS;primary=scoreFeatures(data,w);
  }
  const length=data.length??0;
  if(length<policy.minLength||(primary.length&&primary[0].cost/length<policy.weakPerKey))return formatRanked(data.original,primary);
  const secondary=scoreFeatures(candidateFeatures(raw,category,evidence,true),w);
  return formatRanked(data.original,recoverRanked(primary,secondary,length,policy));
}
// Cache ONLY string-based readings. Touch evidence stays inside the current
// note in RAM, never in the global reading cache or the persisted touch log.
const READING_CACHE=new Map();
function reading(raw,category='names',evidence=null){
  const original=String(raw),id=normalizeCategory(category),key=id+'\0'+original;
  if(Array.isArray(evidence)&&evidence.some(Boolean))return {alts:readingWithEvidence(original,id,evidence)};
  let alts=READING_CACHE.get(key);
  if(!alts){
    alts=readingWithEvidence(original,id,null);
    if(original.length<=128){
      if(READING_CACHE.size>=128)READING_CACHE.delete(READING_CACHE.keys().next().value);
      READING_CACHE.set(key,alts);
    }
  }
  return {alts:alts.slice()};
}
let recentReps=[];
function pickReplacement(word,keepFirst){const w=norm(word),L=w.length,f=_strip(w);if(L<2||!/^\p{L}+$/u.test(w))return null;const first=w[0],all=[];
 for(const [k,v] of BANK){const sep=k.indexOf(':');if(+k.slice(0,sep)!==L)continue;const same=k.slice(sep+1)===first;if(keepFirst!==same)continue;all.push(...v.slice(0,1000));}
 const eligible=all.filter(x=>_strip(x)!==f&&!recentReps.includes(x)),strict=eligible.filter(x=>{const a=_strip(x);return (L<3||a[1]!==f[1])&&(L<4||a.slice(0,3)!==f.slice(0,3))&&(L<5||a.slice(-3)!==f.slice(-3));});
 const pool=strict.length?strict:eligible.length?eligible:all.filter(x=>_strip(x)!==f);pool.sort((a,b)=>RANK.get(a)-RANK.get(b));let result;if(pool.length)result=pool[Math.floor(Math.random()*Math.min(pool.length,40))];else result=[...w].map((c,i)=>keepFirst&&i===0?c:PT_ALPHA[(PT_ALPHA.indexOf(_strip(c))+1+Math.floor(Math.random()*25))%PT_ALPHA.length]).join('');
 recentReps.unshift(result);recentReps=recentReps.slice(0,8);return result;}
function completions(frag){const f=_strip(frag);return (PREFIX.get(f)||[]).filter(w=>_strip(w)!==f).slice(0,2);}
function decoys(len,avoid,seed){const f=_strip(avoid||''),out=[];let c=_strip(seed||'');if(!c||c===f[0])c=DCONS[((f.charCodeAt(0)||9)+len)%DCONS.length];for(const l of [len,len+1,len-1,len+2]){if(l<2)continue;for(const w of BANK.get(l+':'+c)||[]){if(_strip(w)===f||out.includes(w))continue;out.push(w);if(out.length===4)return out;}}return out;}
