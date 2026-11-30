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
function adjacentCost(a,b){
  // Accents/cedilla are orthographic equivalents, not distant typos.
  if(_strip(a)===_strip(b))return 0;
  const x=KEY_POS.get(physicalKey(a)),y=KEY_POS.get(physicalKey(b));
  if(!x||!y)return Infinity;
  const dx=x[0]-y[0],dy=x[1]-y[1],d=dx*dx+dy*dy;
  // Only the immediately surrounding keys, including diagonals.
  return d<=2?d:Infinity;
}
for(const [id,rows] of Object.entries(CATEGORY_DATA)){
  const exact=new Map(),folded=new Map(),lengths=new Map();
  for(const [word,score] of rows){
    const text=normalizePhrase(word),joined=compact(text),fold=_strip(joined);
    const entry={word:text,joined,fold,score};
    exact.set(text,entry);
    if(!folded.has(fold))folded.set(fold,[]);
    folded.get(fold).push(entry);
    const len=joined.length;
    if(!lengths.has(len))lengths.set(len,[]);
    lengths.get(len).push(entry);
  }
  CATEGORY_INDEX.set(id,{exact,folded,lengths});
}
function reading(raw,category='names'){
  const original=String(raw);
  const phrase=normalizePhrase(original);
  // Ignore surrounding punctuation; do not invent a reading for numbers,
  // symbols or sentences that have no compatible entry in the selected list.
  const stripped=phrase.replace(/^\P{L}+|\P{L}+$/gu,'');
  if(!stripped||!/^\p{L}+(?: \p{L}+)*$/u.test(stripped))return {alts:[original]};
  const idx=CATEGORY_INDEX.get(normalizeCategory(category));
  const hit=idx.exact.get(stripped);
  if(hit)return {alts:[matchCase(original,hit.word)]};
  const joined=compact(stripped),fold=_strip(joined);
  const equivalent=idx.folded.get(fold);
  if(equivalent?.length){
    // An exact spelling without spaces outranks accent-folded equivalents.
    const ordered=[...equivalent].sort((a,b)=>
      Number(b.joined===joined)-Number(a.joined===joined)||b.score-a.score);
    return {alts:[matchCase(original,ordered[0].word)]};
  }
  const candidates=[];
  // Same number of letters: every nonmatching letter must be a real neighbor.
  // No insertion/deletion trick can turn A into a distant O.
  for(const entry of idx.lengths.get(joined.length)||[]){
    let changes=0,distance=0,valid=true;
    for(let i=0;i<joined.length;i++){
      const cost=adjacentCost(joined[i],entry.joined[i]);
      if(!Number.isFinite(cost)){valid=false;break}
      if(cost){changes++;distance+=cost}
    }
    if(valid)candidates.push({entry,changes,distance});
  }
  // The number of mistaken keys is the main criterion; scores order equally
  // plausible candidates, and physical distance resolves equal scores.
  candidates.sort((a,b)=>a.changes-b.changes||b.entry.score-a.entry.score||a.distance-b.distance||a.entry.word.localeCompare(b.entry.word,'pt-BR'));
  const alts=[],seen=new Set();
  for(const {entry} of candidates){
    if(seen.has(entry.fold))continue;
    seen.add(entry.fold);alts.push(matchCase(original,entry.word));
    if(alts.length===3)break;
  }
  return {alts:alts.length?alts:[original]};
}
let recentReps=[];
function pickReplacement(word,keepFirst){const w=norm(word),L=w.length,f=_strip(w);if(L<2||!/^\p{L}+$/u.test(w))return null;const first=w[0],all=[];
 for(const [k,v] of BANK){const sep=k.indexOf(':');if(+k.slice(0,sep)!==L)continue;const same=k.slice(sep+1)===first;if(keepFirst!==same)continue;all.push(...v.slice(0,1000));}
 const eligible=all.filter(x=>_strip(x)!==f&&!recentReps.includes(x)),strict=eligible.filter(x=>{const a=_strip(x);return (L<3||a[1]!==f[1])&&(L<4||a.slice(0,3)!==f.slice(0,3))&&(L<5||a.slice(-3)!==f.slice(-3));});
 const pool=strict.length?strict:eligible.length?eligible:all.filter(x=>_strip(x)!==f);pool.sort((a,b)=>RANK.get(a)-RANK.get(b));let result;if(pool.length)result=pool[Math.floor(Math.random()*Math.min(pool.length,40))];else result=[...w].map((c,i)=>keepFirst&&i===0?c:PT_ALPHA[(PT_ALPHA.indexOf(_strip(c))+1+Math.floor(Math.random()*25))%PT_ALPHA.length]).join('');
 recentReps.unshift(result);recentReps=recentReps.slice(0,8);return result;}
function completions(frag){const f=_strip(frag);return (PREFIX.get(f)||[]).filter(w=>_strip(w)!==f).slice(0,2);}
function decoys(len,avoid,seed){const f=_strip(avoid||''),out=[];let c=_strip(seed||'');if(!c||c===f[0])c=DCONS[((f.charCodeAt(0)||9)+len)%DCONS.length];for(const l of [len,len+1,len-1,len+2]){if(l<2)continue;for(const w of BANK.get(l+':'+c)||[]){if(_strip(w)===f||out.includes(w))continue;out.push(w);if(out.length===4)return out;}}return out;}
