/* TYPO PT-BR | versão de demonstração local para revisão do autor. */
'use strict';
const VERSION='1.0.24';
const LS={get(k,d){try{let v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(_){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}};
/* ===== Shared configuration: explicit, versioned allowlist, never captured data ===== */
const PRESET_DEFAULTS=Object.freeze({twoPp:false,twoCont:false,twoFree:false,launch:false,decoy:true,platform:'ios',noteStart:'title',wordList:'names',trig:'always',armS:'10',relS:'10',line:'3',lockSpace:false,lockQT:true,fx:'space',keepFirst:true,nb:'either',underline:true,region:'uk',clock:'24',haptics:true,hold:'700',kbRaise:'0'});
const PRESET_ENUMS=Object.freeze({platform:['ios','android'],noteStart:['title','heading','subheading','body'],wordList:['names','animals','objects','countries'],trig:['always','pause','line'],armS:['5','10','15','20'],relS:['5','10','15','20'],line:['1','2','3','4','5'],fx:['space','letter'],nb:['left','right','either','random'],region:['uk','us'],clock:['12','24'],hold:['450','700','1100'],kbRaise:['0','20','40','60']});
function validPresetValue(k,v){return typeof PRESET_DEFAULTS[k]==='boolean'?typeof v==='boolean':PRESET_ENUMS[k].includes(v)}
function presetSnapshot(source,strict=false){
  if(!source||typeof source!=='object'||Array.isArray(source))return null;
  const out={};
  for(const k of Object.keys(PRESET_DEFAULTS)){
    const valid=Object.prototype.hasOwnProperty.call(source,k)&&validPresetValue(k,source[k]);
    if(strict&&!valid)return null;
    out[k]=valid?source[k]:PRESET_DEFAULTS[k];
  }
  if(out.twoPp&&out.trig==='always')out.trig='line';
  return out;
}
function encodePreset(source){return btoa(JSON.stringify({v:1,s:presetSnapshot(source)})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function decodePreset(token){
  if(typeof token!=='string'||token.length>2048||!/^[A-Za-z0-9_-]+$/.test(token))return null;
  try{
    const raw=JSON.parse(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-token.length%4)%4)));
    return raw&&raw.v===1?presetSnapshot(raw.s,true):null;
  }catch(_){return null}
}
function makePresetLink(source,base=location.href){const u=new URL('./',base);u.searchParams.set('v',VERSION);u.hash='config='+encodePreset(source);return u.href}
function presetFromLink(value,base=location.href){
  try{
    const u=new URL(value.trim()), root=new URL('./',base);
    if(u.origin!==root.origin||(u.pathname!==root.pathname&&u.pathname!==root.pathname+'index.html')||!u.hash.startsWith('#config='))return null;
    return decodePreset(u.hash.slice(8));
  }catch(_){return null}
}
const storedSettings=LS.get('typo.settings',null);
const S=Object.assign({},PRESET_DEFAULTS,storedSettings||{});
S.wordList=normalizeCategory(S.wordList);
const saveS=()=>LS.set('typo.settings',S);
let presetStatus='';
const presetStandalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const presetIOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const presetCookieName='notas_install_config';
function presetCookie(value,age){
  try{document.cookie=presetCookieName+'='+value+'; Max-Age='+age+'; Path='+new URL('./',location.href).pathname+'; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch(_){}
}
function readInstallPreset(){
  try{return decodePreset((document.cookie.split('; ').find(c=>c.startsWith(presetCookieName+'='))||'').slice(presetCookieName.length+1))}catch(_){return null}
}
function applyPreset(value){
  Object.assign(S,value);saveS();
  const saved=LS.get('typo.settings',null);
  const persisted=!!saved&&Object.keys(PRESET_DEFAULTS).every(k=>saved[k]===S[k]);
  if(persisted&&presetIOS()&&!presetStandalone())presetCookie(encodePreset(S),86400);
  if(!persisted)presetStatus='Configuração aplicada nesta sessão, mas não foi possível salvá-la neste aparelho';
  else presetStatus='Configuração importada e salva neste aparelho';
  return persisted;
}
(function restorePreset(){
  if(location.hash.startsWith('#config=')){
    const value=presetFromLink(location.href);
    if(!value){presetStatus='Link de configuração inválido ou incompatível';return}
    if(applyPreset(value))try{const u=new URL(location.href);u.hash='';history.replaceState(history.state,'',u.href)}catch(_){}
  }else if(presetStandalone()&&presetIOS()){
    const value=readInstallPreset();
    if(value&&!storedSettings)applyPreset(value);
    if(value)presetCookie('',0);
  }
})();
// A link opened in an already-active tab may change only the hash.
addEventListener('hashchange',()=>{if(location.hash.startsWith('#config='))location.reload()});
/* ===== End shared configuration ===== */
const NOTE_START_CLASSES=Object.freeze({title:'t',heading:'heading',subheading:'b subheading',body:'b'});
const noteStartStyle=()=>Object.prototype.hasOwnProperty.call(NOTE_START_CLASSES,S.noteStart)?S.noteStart:'title';

let CAPS=LS.get('typo.captures',[]).filter(c=>c&&typeof c.o==='string');let CUR=null;
const normSp=s=>s.replace(/\s+/g,' ').trim();
// Only actions that need the complete lexicon wait. Subsequent key actions
// retain their order rather than using a partial dictionary or losing a tap.
let pendingInputs=[];
function deferInput(action,needsDictionary=false){
  if(ready||(!needsDictionary&&!pendingInputs.length))return false;
  pendingInputs.push({note:CUR,action});return true;
}
function flushInputs(){
  const pending=pendingInputs;pendingInputs=[];
  for(const {note,action} of pending)if(note===CUR&&current==='notes')action();
}
// Persist only the existing derived lexical reading, never tap coordinates.
// Old captures (including stale read objects) are recomputed by the new model.
function captureReading(c){
  const id=normalizeCategory(c.wordList||S.wordList),a=c.read?.alts;
  if((c.readSource==='touch-v1'||c.consented!==true)&&Array.isArray(a)&&a.length<=3&&new Set(a).size===a.length&&a.every(w=>typeof w==='string'&&CATEGORY_INDEX.get(id).exact.has(norm(w))))return {alts:a.slice()};
  // Do not infer additional information from old, unconsented captures.
  return c.consented===true?reading(c.o,id):{alts:[]};
}
function updateReading(c,raw){
  if(c.consented===true&&c.o===raw&&c.readSource!=='touch-v1'){c.read=reading(raw,c.wordList||S.wordList);LS.set('typo.captures',CAPS)}
}
function entryUpdate(){
  if(!presentationAuthorized||!CUR?.consented||(S.twoPp&&twoStage==='b'&&CUR.saved))return;
  const t=trickText();if(!t.o)return;
  if(!CUR.saved){CUR.saved=true;CAPS.unshift(CUR);CAPS=CAPS.slice(0,50)}
  const same=CUR.o===t.o&&CUR.r===t.r;
  if(same&&lastReadRevision===evidenceRevision)return;
  lastReadRevision=evidenceRevision;
  // The saved result is authoritative for a finished, unchanged capture.
  const evidence=trickEvidence(),hasTouch=evidence.some(Boolean);
  if(same&&!hasTouch)return;
  if(CUR.o!==t.o){CUR.o=t.o;CUR.read=null;delete CUR.readSource}
  CUR.r=t.r;
  const c=CUR,raw=c.o;
  if(hasTouch){
    c.read=reading(raw,c.wordList||S.wordList,evidence);
    c.readSource='touch-v1';
    LS.set('typo.captures',CAPS);
  }else{
    LS.set('typo.captures',CAPS);setTimeout(()=>updateReading(c,raw),30);
  }
}
const $=s=>document.querySelector(s);
const HAP='<input type="checkbox" switch class="hap-sw" tabindex="-1">';
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const vib=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(_){}};
const mqDark=matchMedia('(prefers-color-scheme: dark)');const isDark=()=>mqDark.matches;
const notHap=e=>e.target.classList&&e.target.classList.contains('hap-sw');
/* root colour: WebKit samples it for the status bar area */
function setRoot(c){
  document.documentElement.style.backgroundColor=c;
  $('#sampler').style.backgroundColor=c;
  document.querySelectorAll('meta[name=theme-color]').forEach(m=>m.setAttribute('content',c));
}

/* full screen height. With the translucent status bar the web view starts at the very top and
   100lvh is the true screen height. If the app was installed before that meta existed, iOS keeps
   the old opaque bar and pushes the web view down, so lvh overshoots and the keyboard falls off
   the bottom. Detect that case and use the measured height instead. */
const probe=document.createElement('div');
probe.style.cssText='position:fixed;top:0;left:0;width:0;visibility:hidden;height:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
document.body.appendChild(probe);
function fitHeight(){
  const safeTop=probe.offsetHeight-parseFloat(getComputedStyle(probe).paddingBottom||0);
  const safeB=parseFloat(getComputedStyle(probe).paddingBottom)||0;
  document.documentElement.style.setProperty('--sab',safeB+'px');
  const standalone = navigator.standalone===true || matchMedia('(display-mode: standalone)').matches;
  const pushedDown = standalone && safeTop<8 && screen.height-window.innerHeight>30;
  document.documentElement.style.setProperty('--appH', pushedDown ? window.innerHeight+'px' : '100lvh');
}
fitHeight(); addEventListener('resize',fitHeight); addEventListener('orientationchange',()=>setTimeout(fitHeight,300));

function screenColor(id){return id==='settings'||id==='tutorial'?(isDark()?'#000000':'#f2f2f7'):(isDark()?'#000000':'#ffffff')}
let current='boot',dictionaryFailed=false;
function show(id){current=id;document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id===id));setRoot(screenColor(id));if(id==='settings')renderSettings();}
mqDark.addEventListener&&mqDark.addEventListener('change',()=>{applyNotesTheme();setRoot(screenColor(current))});
/* ===== Launch mode: fake home screen that zooms into the note ===== */
let HOMEIMG=null;
const idbKV=(()=>{ let dbp;
  const open=()=>dbp||(dbp=new Promise((res,rej)=>{ const r=indexedDB.open('typo',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }));
  return {
    get:k=>open().then(db=>new Promise((res,rej)=>{ const q=db.transaction('kv').objectStore('kv').get(k); q.onsuccess=()=>res(q.result||null); q.onerror=()=>rej(q.error); })),
    set:(k,v)=>open().then(db=>new Promise((res,rej)=>{ const t=db.transaction('kv','readwrite'); t.objectStore('kv').put(v,k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); })),
    del:k=>open().then(db=>new Promise((res,rej)=>{ const t=db.transaction('kv','readwrite'); t.objectStore('kv').delete(k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }))
  };
})();
idbKV.get('home').then(v=>{ HOMEIMG=v||null; if(current==='settings') renderLaunch(); }).catch(()=>{});

function startPerform(){ if(dictionaryFailed)return; if(S.launch && HOMEIMG){ showLaunch(); } else { perform(true); } }

function readImageFile(file){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(fr.result); fr.onerror=()=>rej(fr.error); fr.readAsDataURL(file); }); }

(function(){ const hf=$('#homeFile'); if(!hf) return;
  $('#homeUp').addEventListener('click',e=>{ if(notHap(e))return; hf.click(); });
  hf.addEventListener('change',async e=>{ const f=e.target.files&&e.target.files[0]; if(!f) return;
    try{ const raw=await readImageFile(f);
      await idbKV.set('home',raw); HOMEIMG=raw; if(!S.launch){ S.launch=true; saveS(); } }catch(err){}
    hf.value=''; if(current==='settings') renderSettings(); });
  $('#homeRemove').addEventListener('click',async e=>{ if(notHap(e))return; HOMEIMG=null; try{ await idbKV.del('home'); }catch(err){} if(current==='settings') renderSettings(); });
})();

function renderLaunch(){
  const has=!!HOMEIMG, th=$('#homeThumb'); if(th&&has) th.src=HOMEIMG;
  const tr=$('#homeThumbRow'); if(tr) tr.style.display=has?'':'none';
  const rm=$('#homeRemove'); if(rm) rm.style.display=has?'':'none';
  const up=$('#homeUpT'); if(up) up.textContent=has?'Substituir tela de início':'Importar tela de início';
  $('#launchPresentation').hidden=!(S.launch&&has&&!dictionaryFailed);
  const f=$('#launchFoot'); if(f) f.textContent = !S.launch ? 'Desativado. A nota abre diretamente.'
    : (has ? 'Use Abrir pela imagem. Toque na imagem para entrar na nota e entregue o aparelho ao participante para ele escolher se aceita a análise.'
           : 'Importe uma captura da tela de início do aparelho usado na apresentação.');
}

function showLaunch(){ const ov=$('#launchOv'); ov.style.backgroundImage='url("'+HOMEIMG+'")'; ov.classList.remove('opening'); ov.classList.add('show'); ov.onpointerdown=onLaunchTap; }
function onLaunchTap(e){ e.preventDefault(); const ov=$('#launchOv'); ov.onpointerdown=null;
  const ox=(e.clientX/window.innerWidth*100), oy=(e.clientY/window.innerHeight*100);
  perform(false);
  const n=notes; n.style.transformOrigin=ox+'% '+oy+'%'; n.classList.add('zoomwrap','zoomstart');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{ ov.classList.add('opening'); n.classList.remove('zoomstart'); }));
  setTimeout(()=>{ ov.classList.remove('show','opening'); ov.style.backgroundImage=''; n.classList.remove('zoomwrap'); n.style.transformOrigin=''; n.style.transform=''; }, 480);
}

$('#toTutorial').addEventListener('click',e=>{if(!notHap(e))show('tutorial')});
$('#tutBack').addEventListener('click',e=>{if(!notHap(e))show('settings')});
$('#setBack').addEventListener('click',e=>{if(!notHap(e)&&!dictionaryFailed)perform(true)});
$('#launchPresentation').addEventListener('click',()=>{if(S.launch&&HOMEIMG)startPerform()});
$('#dictionaryRetry').addEventListener('click',()=>location.reload());
function renderPresetStatus(){$('#presetStatus').textContent=presetStatus}
function presetFeedback(message){presetStatus=message;renderPresetStatus()}
function showPresetField(link=''){
  $('#presetFieldRow').hidden=false;$('#presetApply').hidden=!!link;
  const field=$('#presetField');field.readOnly=!!link;field.value=link;field.focus();if(link)field.select();
}
async function copyPreset(link){
  try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(link);presetFeedback('Link copiado')}catch(_){showPresetField(link);presetFeedback('Copie o link selecionado')}
}
$('#presetCopy').addEventListener('click',()=>copyPreset(makePresetLink(S)));
$('#presetShare').addEventListener('click',async()=>{
  const link=makePresetLink(S);
  if(!navigator.share){await copyPreset(link);return}
  try{await navigator.share({title:'Notɑs',url:link});presetFeedback('Configuração pronta para compartilhar')}catch(e){if(e.name!=='AbortError')await copyPreset(link)}
});
$('#presetImport').addEventListener('click',()=>{showPresetField();presetFeedback('Cole o link de configuração recebido')});
$('#presetApply').addEventListener('click',()=>{
  const value=presetFromLink($('#presetField').value);
  if(!value){presetFeedback('Link de configuração inválido ou incompatível');return}
  applyPreset(value);$('#presetField').value='';$('#presetFieldRow').hidden=true;$('#presetApply').hidden=true;renderSettings();
});
function renderSettings(){
 document.querySelectorAll('input[name="wordList"]').forEach(r=>{r.checked=r.value===S.wordList});
 document.querySelectorAll('input[name="noteStart"]').forEach(r=>{r.checked=r.value===noteStartStyle()});
 document.querySelectorAll('.seg').forEach(seg=>{const key=seg.dataset.set;seg.querySelectorAll('label').forEach(l=>{if(!l.querySelector('.hap-sw'))l.insertAdjacentHTML('afterbegin',HAP);l.setAttribute('role','button');l.classList.toggle('sel',String(S[key])===l.dataset.v);})});
 document.querySelectorAll('.tog').forEach(t=>t.classList.toggle('on',!!S[t.dataset.tog]));
 $('#decoyFoot').textContent=S.decoy?'As sugestões mostram palavras falsas, sem revelar a palavra original.':'As sugestões funcionam normalmente.';
 $('#rowNb').classList.toggle('hide',S.fx!=='letter');$('#rowUl').classList.toggle('hide',S.fx!=='space');
 $('#fxFoot').textContent=S.fx==='space'?'Ao pressionar espaço ou retorno, a palavra é substituída por outra de mesmo tamanho, '+(S.keepFirst?'com a mesma primeira letra.':'com uma primeira letra diferente.'):'Cada letra aparece como '+({left:'a letra da esquerda',right:'a letra da direita',either:'uma tecla vizinha',random:'uma letra aleatória'}[S.nb])+'.'+(S.keepFirst?' A primeira letra não muda.':'');
 $('#rowCont').classList.toggle('hide',!S.twoPp||S.twoFree);$('#rowFree').classList.toggle('hide',!S.twoPp);
 $('#twoFoot').textContent=!S.twoPp?'O participante A digita normalmente; pressione e segure a nota para revelar.':S.twoFree?'A digita no momento do efeito. B apaga tudo e digita qualquer palavra, sem repetir linhas ou pausas. Aparece a melhor correspondência de A na lista selecionada.':S.twoCont?'A digita no momento do efeito. B continua na mesma nota, sem apagar, e repete a sequência de linhas ou pausas. No próximo momento do efeito aparece a melhor correspondência de A.':'A digita no momento do efeito. B apaga tudo e repete as linhas ou pausas de A. No momento do efeito aparece a melhor correspondência de A na lista selecionada.';
 $('#rowArm').classList.toggle('hide',S.trig!=='pause');$('#rowRel').classList.toggle('hide',S.trig!=='pause');$('#rowLine').classList.toggle('hide',S.trig!=='line');$('#rowKbRaise').classList.toggle('hide',S.platform!=='android');
 $('#trigFoot').textContent=S.trig==='always'?'O efeito fica ativo sempre.':S.trig==='pause'?`A digitação começa normalmente. Após ${S.armS} segundos de pausa, o efeito é ativado. Outra pausa de ${S.relS} segundos encerra o efeito.`:`O efeito acontece na linha ${S.line}. As demais linhas funcionam normalmente.`;
 renderPresetStatus();$('#dictionaryError').hidden=!dictionaryFailed;renderLaunch();const list=$('#capList');if(!CAPS.length){list.innerHTML='<div class="row" style="color:var(--hSub)">Nenhuma palavra capturada</div>';return;}
 list.innerHTML=CAPS.slice(0,10).map(c=>{const tm=new Date(c.t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',hour12:S.clock==='12'});const rd=captureReading(c);const alts=rd.alts.slice(1);const g=alts.length?`<br><span class="t" style="font-weight:400">Sugestões: ${esc(alts.join(', '))}</span>`:'';return `<div class="row"><span class="w">${esc(rd.alts[0]||'Sem correspondência')}${g}</span><span class="t">Exibido: ${esc(c.r)}<br>${tm}</span></div>`}).join('');
}
document.querySelectorAll('input[name="wordList"]').forEach(r=>r.addEventListener('change',()=>{
 if(r.checked){S.wordList=normalizeCategory(r.value);saveS()}
}));
document.querySelectorAll('input[name="noteStart"]').forEach(r=>r.addEventListener('change',()=>{
 if(r.checked&&Object.prototype.hasOwnProperty.call(NOTE_START_CLASSES,r.value)){S.noteStart=r.value;saveS()}
}));
document.querySelectorAll('.seg').forEach(seg=>seg.addEventListener('click',e=>{const l=e.target.closest('label');if(!l||notHap(e))return;S[seg.dataset.set]=l.dataset.v;if(S.trig==='always'&&S.twoPp)S.trig='line';saveS();renderSettings()}));
document.querySelectorAll('.tog').forEach(t=>t.addEventListener('click',e=>{if(notHap(e))return;S[t.dataset.tog]=!S[t.dataset.tog];if(S.twoPp&&S.trig==='always')S.trig='line';saveS();renderSettings()}));
$('#clearCaps').addEventListener('click',e=>{if(notHap(e))return;CAPS=[];LS.set('typo.captures',CAPS);renderSettings()});
// The test uses the same direct native switch as the keyboard. On browsers
// with the Vibration API, request one pulse on the switch activation only.
$('#hapTest').addEventListener('click',e=>{if(notHap(e))vib(20)});
function neighbour(c){const lc=c.toLowerCase();let out=lc;const f=_strip(lc);if(S.nb==='random'){do{out=PT_ALPHA[Math.floor(Math.random()*PT_ALPHA.length)]}while(out===lc)}else{for(const r of PT_ROWS){const i=r.indexOf(lc)>=0?r.indexOf(lc):r.indexOf(f);if(i<0)continue;const l=r[i-1],rr=r[i+1];out=S.nb==='left'?l||rr:S.nb==='right'?rr||l:l&&rr?(Math.random()<.5?l:rr):l||rr;break}}return c===lc?out:out.toUpperCase()}
/* ============ NOTE MODEL ============
   text = what the note shows. real = what the spectator actually pressed.
   They always stay the same length, character for character, so deleting keeps them aligned. */
/* tm[i] is true when character i was typed while the trick was live. Only those characters are ever
   recorded; normal typing is never logged. */
let presentationAuthorized=false,consentPending=null;
let tm=[], touchOffsets=[], evidenceRevision=0,lastReadRevision=-1, phase='normal', lastKeyAt=0, hadNormal=false, trickUsed=false, trickChars=0;
/* Two participants: explicit A/B handoff, independent of effect edges.
   Preserve A's original keystrokes, but force only a validated lexical candidate. */
let twoStage='a', secretWord='', forceWord='', forceIdx=0, forceStart=-1, forceDone=false, deleteCapture='', twoTargetLine=0;
const twoContinuation=()=>presentationAuthorized&&S.twoPp&&S.twoCont&&!S.twoFree;
const currentLine=()=>text.split('\n').length;
function resetTwo(){
  twoStage='a';secretWord='';forceWord='';forceIdx=0;forceStart=-1;forceDone=false;deleteCapture='';twoTargetLine=+S.line;
}
function resetPause(){
  phase='normal';hadNormal=false;trickUsed=false;trickChars=0;lastKeyAt=Date.now();
}
function captureA(){
  if(!presentationAuthorized||!S.twoPp||twoStage!=='a')return;
  secretWord=trickText().o;
}
function sealA(raw,targetLine){
  if(!presentationAuthorized||!S.twoPp||twoStage!=='a'||!raw.trim())return false;
  secretWord=raw.trim();
  // Use the same category and ranking as the secret reveal. Never force garbage.
  forceWord=(CUR?.o===secretWord?captureReading(CUR):reading(secretWord,CUR?.wordList||S.wordList)).alts[0]||'';
  touchOffsets.fill(null);
  twoStage='b';twoTargetLine=targetLine;forceIdx=0;forceStart=-1;forceDone=false;deleteCapture='';
  requestParticipantConsent('b');
  return true;
}
function trickState(){
  if(!presentationAuthorized||consentPending)return false;
  if(S.twoPp&&twoStage==='b'){
    if(forceDone||!forceWord)return false;
    if(S.twoFree||(S.trig==='pause'&&forceStart>=0))return true;
  }
  if(S.trig==='line'){
    const line=S.twoPp&&twoStage==='b'?twoTargetLine:+S.line;
    return currentLine()===line;
  }
  if(S.trig!=='pause')return true;
  const idle=Date.now()-lastKeyAt;
  if(phase==='normal'&&!trickUsed&&hadNormal&&idle>=S.armS*1000){
    phase='trick';
    if(S.twoPp)trickChars=0;
  }else if(phase==='trick'&&trickChars>0&&idle>=S.relS*1000){
    if(twoContinuation()&&twoStage==='a'&&secretWord.trim()){
      entryUpdate();sealA(secretWord,+S.line);
    }
    phase='normal';hadNormal=false;trickUsed=S.twoPp?false:true;
    if(S.twoPp)trickChars=0;
  }
  return phase==='trick';
}
function tickTrick(){return trickState()}
const forcing=tr=>!!(!consentPending&&presentationAuthorized&&S.twoPp&&twoStage==='b'&&forceWord&&!forceDone&&(S.twoFree||tr));
const captureTrick=tr=>!consentPending&&presentationAuthorized&&tr&&(!S.twoPp||twoStage==='a');
function appendForced(all=false){
  if(forceIdx>=forceWord.length)return;
  if(forceStart<0)forceStart=text.length;
  const start=forceIdx;
  if(all)forceIdx=forceWord.length;
  else{
    // A compound's internal spaces are inserted automatically with the next letter.
    while(forceIdx<forceWord.length&&/\s/u.test(forceWord[forceIdx]))forceIdx++;
    if(forceIdx<forceWord.length)forceIdx++;
  }
  const chunk=forceWord.slice(start,forceIdx);
  text+=chunk;real+=chunk;for(let i=0;i<chunk.length;i++){tm.push(false);touchOffsets.push(null)}
  keyTouched(true,true);userShiftOff=false;if(shift&&!caps)shift=false;
}
function completeForce(){
  if(S.twoPp&&twoStage==='b'&&forceIdx>0&&!forceDone)appendForced(true);
}
function keyTouched(tr,letter){ lastKeyAt=Date.now(); if(letter){ if(tr) trickChars++; else hadNormal=true } }
function trickText(){
  let o='', r='';
  for(let i=0;i<real.length;i++){ if(tm[i]){ o+=real[i]; r+=text[i] } else { o+=' '; r+=' ' } }
  return { o:normSp(o), r:normSp(r) };
}
function trickEvidence(){
  const evidence=[];
  for(let i=0;i<real.length;i++)if(tm[i]&&/\p{L}/u.test(real[i]))evidence.push(touchOffsets[i]||null);
  return evidence;
}
let text='', real='', marks=[], editing=false, shift=false, caps=false, mode='abc', lastSpace=0, lastShiftTap=0, userShiftOff=false;

function commitWord(){ const r=swapWord(); entryUpdate(); return r }
function swapWord(){
  const m=text.match(/(\S+)$/); if(!m) return false;
  const start=text.length-m[1].length;
  const shownTok=text.slice(start), realTok=real.slice(start);if(shownTok!==realTok&&S.fx==='space')return false;
  const p=realTok.match(/^([^\p{L}]*)([\p{L}]+)([^\p{L}]*)$/u);
  if(!p) return false;
  const [,lead,core]=p;
  if(S.fx==='letter' || !tm[start+lead.length]) return false;
  const rep=pickReplacement(core,S.keepFirst);
  const out=rep?matchCase(core,rep):null;
  if(!out) return false;
  const s=start+lead.length;
  text=text.slice(0,s)+out+text.slice(s+core.length);
  if(S.underline){ const mk={s,e:s+out.length,id:String(Math.random()).slice(2)}; marks.push(mk); setTimeout(()=>fadeMark(mk),2600) }
  return true;
}
function fadeMark(mk){
  const el=document.querySelector(`[data-mk="${mk.id}"]`);
  if(el){ el.classList.add('fade'); setTimeout(()=>{marks=marks.filter(x=>x!==mk);render()},1300) }
  else marks=marks.filter(x=>x!==mk);
}
function autoShift(){
  if(caps) return;
  shift = !userShiftOff && (text==='' || /[.!?]\s+$/.test(text) || /\n$/.test(text));
}

/* ============ RENDER ============ */
const ed=$('#ed'), scroller=$('#scroller');
function render(){
  marks=marks.filter(m=>m.e<=text.length);
  const lines=[]; let buf='', open=null;
  const markAt=i=>marks.find(m=>i>=m.s&&i<m.e);
  for(let i=0;i<text.length;i++){
    const m=markAt(i);
    if(open && m!==open){ buf+='</span>'; open=null }
    const ch=text[i];
    if(ch==='\n'){ if(open){buf+='</span>';open=null} lines.push(buf); buf=''; continue }
    if(m && !open){ buf+=`<span class="ac" data-mk="${m.id}">`; open=m }
    buf+=esc(ch);
  }
  if(open) buf+='</span>';
  lines.push(buf);
  ed.innerHTML = lines.map((l,i)=>{
    const last=i===lines.length-1;
    return `<div class="${i===0?NOTE_START_CLASSES[noteStartStyle()]:'b'}">${l}${last?'<span class="caret blink" id="caret"></span>':''}${(!l&&!last)?'<br>':''}</div>`;
  }).join('');
  kickCaret(); renderQT(); updateShiftKey(); keepCaretVisible();
}
let caretT;
function kickCaret(){
  const c=$('#caret'); if(!c) return;
  c.classList.remove('blink'); clearTimeout(caretT);
  caretT=setTimeout(()=>{const c2=$('#caret'); c2&&c2.classList.add('blink')},520);
}
function keepCaretVisible(){
  const c=$('#caret'); if(!c||!editing) return;
  const cr=c.getBoundingClientRect();
  const fr=$('#fmt').getBoundingClientRect();
  const limit=(fr.height?fr.top:$('#kb').getBoundingClientRect().top)-16;
  if(cr.bottom>limit) scroller.scrollTop += cr.bottom-limit;
}

/* ============ QUICKTYPE (three slots built once, only their text changes) ============ */
let qtWords=['','',''];
const curly=s=>s.replace(/'/g,'’');
function buildQT(){
  $('#qt').innerHTML=[0,1,2].map(i=>`${i?'<div class="sep"></div>':''}<label class="s" data-i="${i}">${S.haptics?HAP:''}<span></span></label>`).join('');
}
function renderQT(){
  const m=text.match(/([\p{L}']+)$/u);
  let slots;
  if(!m){
    const start = text==='' || /[.!?]\s+$/.test(text) || /\n$/.test(text);
    slots = /\S$/.test(text) ? [['',''],['',''],['','']]
          : start ? [['Eu','Eu'],['O','O'],['A','A']] : [['eu','eu'],['que','que'],['e','e']];
  } else {
    const frag=m[1], lw=frag.toLowerCase(), sl=_strip(lw);
    const pool=ready?completions(frag):[];
    const comp=pool.slice(0,2).map(w=>{const c=matchCase(frag,w);return [c,c]});
    while(comp.length<2) comp.push(['','']);
    slots=[[S.platform==='android'?frag:`“${curly(frag)}”`,frag],comp[0],comp[1]];
  }
  if(S.decoy && trickState()){
    const shownFrag=(text.match(/(\S+)$/)||[''])[0];
    const realFrag=(real.match(/([\p{L}']+)$/u)||[''])[0];
    const seedM=shownFrag.match(/[\p{L}]/u); const seed=seedM?seedM[0]:'';
    const ds=ready?decoys(realFrag.length||shownFrag.length||5, realFrag, seed).map(w=>matchCase(shownFrag||w,w)):[];
    const d0 = shownFrag || ds[0] || '';
    const q0 = d0 ? (S.platform==='android'?d0:`“${curly(d0)}”`) : '';
    if(ready||shownFrag)slots=[[q0,''],[ds[0]||'',''],[ds[1]||'','']];else slots=slots.map(s=>[s[0],'']);
  }
  qtWords=slots.map(s=>s[1]);
  document.querySelectorAll('#qt .s span').forEach((sp,i)=>{ if(sp.textContent!==slots[i][0]) sp.textContent=slots[i][0] });
}
$('#qt').addEventListener('pointerdown',e=>{
  const s=e.target.closest('.s'); if(!s) return;
  if(S.haptics) vib(8);
  if(qtWords[s.dataset.i]) s.classList.add('dn');
});
$('#qt').addEventListener('pointerup',e=>{
  const s=e.target.closest('.s'); document.querySelectorAll('#qt .s.dn').forEach(x=>x.classList.remove('dn'));
  if(!s) return; const w=qtWords[s.dataset.i]; if(!w) return;
  acceptSuggestion(w);
});
function acceptSuggestion(w){
  if(consentPending)return;
  if(deferInput(()=>acceptSuggestion(w),true))return;
  const tr=tickTrick();
  if(consentPending)return;
  if(tr && S.lockQT) return;       // highlights like a real tap, then does nothing
  if(forcing(tr)){appendForced();render();return}
  if(S.twoPp&&twoStage==='a')deleteCapture='';
  const fragLen=(text.match(/[\p{L}']*$/u)||[''])[0].length;
  text=text.slice(0,text.length-fragLen)+w; real=real.slice(0,real.length-fragLen)+w;
  tm.length=text.length-w.length; touchOffsets.length=tm.length; for(let i=0;i<w.length;i++){tm.push(captureTrick(tr));touchOffsets.push(null)} evidenceRevision++; keyTouched(tr,true);captureA();
  commitWord(); text+=' '; real+=' '; tm.push(captureTrick(tr)); touchOffsets.push(null); evidenceRevision++; captureA();userShiftOff=false; autoShift(); render();
}
$('#qt').addEventListener('pointercancel',()=>document.querySelectorAll('#qt .s.dn').forEach(x=>x.classList.remove('dn')));

/* ============ KEYBOARD ============ */
const ICON={
  enter:'<svg class="ic" viewBox="0 0 24 24" style="stroke-width:2"><path d="M9 9l-4 4 4 4"/><path d="M5 13h10a4 4 0 0 0 4-4V6"/></svg>',
  shift:'<svg class="ic" viewBox="0 0 24 24"><path class="arrow" d="M12 3.2 3.6 11.9h4.6v5.6a1 1 0 0 0 1 1h5.6a1 1 0 0 0 1-1v-5.6h4.6z"/><path class="bar" d="M8.4 21h7.2" stroke-width="2"/></svg>',
  del:'<svg class="ic" viewBox="0 0 24 24"><path d="M9 5.2h10.3a1.8 1.8 0 0 1 1.8 1.8v10a1.8 1.8 0 0 1-1.8 1.8H9L2.9 12z"/><path d="M11.6 9.3l5.4 5.4M17 9.3l-5.4 5.4"/></svg>'
};
const LAY={
  abc:['qwertyuiop','asdfghjkl','zxcvbnm'],
  num:['1234567890','-/:;()£&@"',".,?!'"],
  sym:['[]{}#%^*+=','_\\|~<>€$¥•',".,?!'"]
};
let KEYS=[], kbH=0;
const keysEl=$('#keys');
// Stable physical slots, not the current layout's array indices. The native
// control under a finger must survive a mode change (especially ABC/123,
// symbols, delete, space and return, whose array indices used to change).
const POOL=new Map();
function poolEl(slot){
  if(!POOL.has(slot)){
    const l=document.createElement('label'); l.className='k'; l.dataset.slot=slot;
    l.innerHTML=`${S.haptics?HAP:''}<div class="v"></div>`;
    keysEl.appendChild(l); POOL.set(slot,l);
  }
  return POOL.get(slot);
}
function syncPoolHaptics(){
  POOL.forEach(l=>{ const sw=l.querySelector('.hap-sw');
    if(S.haptics&&!sw) l.insertAdjacentHTML('afterbegin',HAP); else if(!S.haptics&&sw) sw.remove() });
}
function buildKB(){
  const W=Math.min($('#kb').clientWidth||window.innerWidth,430), side=3, gap=6, kh=window.innerHeight<510?29:42, pitch=kh+12, top=8;   // cap to a phone width so the keyboard stays phone sized on wide/foldable screens (iPhone Duo unfolded)
  const keys=[];
  const isHeb=false;
  const rows=mode==='abc'?PT_ROWS:mode==='acc'?['áàâãéêíóôõ','úüç.,!?-@','()/:;']:LAY[mode];
  const cols=Math.max(10, rows[0].length, rows[1].length);
  const kw=(W-2*side-(cols-1)*gap)/cols;
  const add=(id,label,type,x,y,w,cls)=>keys.push({id,label,type,x,y,w,h:kh,cls:cls||''});
  const fw=Math.round(kw*1.27), y2=top+2*pitch;
  if(isHeb && mode==='abc'){
    const r0=[...rows[0]], x0a=(W-(r0.length*kw+(r0.length-1)*gap))/2;
    r0.forEach((c,i)=>add(c,c,'char',x0a+i*(kw+gap),top,kw));
    [...rows[1]].forEach((c,i)=>add(c,c,'char',side+i*(kw+gap),top+pitch,kw));
    const r2=[...rows[2]], dkw=(W-2*side-fw-gap-(r2.length-1)*gap)/r2.length;
    r2.forEach((c,i)=>add(c,c,'char',side+i*(dkw+gap),y2,dkw));
    add('del','','del',W-side-fw,y2,fw,'fn');
  } else {
    [...rows[0]].forEach((c,i)=>add(c,c,'char',side+i*(kw+gap),top,kw));
    const r1=[...rows[1]];
    if(r1.length===9){ const x0=(W-(9*kw+8*gap))/2; r1.forEach((c,i)=>add(c,c,'char',x0+i*(kw+gap),top+pitch,kw)) }
    else r1.forEach((c,i)=>add(c,c,'char',side+i*(kw+gap),top+pitch,kw));
    if(mode==='abc'||mode==='acc'){
      add('shift','','shift',side,y2,fw,'fn shift');
      const r2=[...rows[2]], x0=(W-(r2.length*kw+(r2.length-1)*gap))/2;
      r2.forEach((c,i)=>add(c,c,'char',x0+i*(kw+gap),y2,kw));
    } else {
      add('mode2',mode==='num'?'#+=':'123','mode2',side,y2,fw,'fn');
      const inner=W-2*(side+fw+gap*2.5), w5=(inner-4*gap)/5, x0=side+fw+gap*2.5;
      [...rows[2]].forEach((c,i)=>add(c,c,'char',x0+i*(w5+gap),y2,w5,'wide'));
    }
    add('del','','del',W-side-fw,y2,fw,'fn');
  }
  const y3=top+3*pitch;
  const mw=Math.round(kw*2.5+gap*1.5);
  add('mode',mode==='abc'?'123':'ABC','mode',side,y3,mw,'fn');
  add('space','espaço','space',side+mw+gap,y3,W-2*side-2*mw-2*gap,'wide');
  add('ret','retorno','ret',W-side-mw,y3,mw,'fn');
  const byRow={}; keys.forEach(k=>(byRow[k.y]||(byRow[k.y]=[])).push(k));
  const ys=Object.keys(byRow).map(Number).sort((a,b)=>a-b);
  ys.forEach((y,ri)=>{
    const row=byRow[y].sort((a,b)=>a.x-b.x);
    let charIndex=0;
    row.forEach((k,i)=>{
      k.slot=k.type==='char'?('r'+ri+'c'+charIndex++):(k.type==='shift'||k.type==='mode2'?'modifier':k.type);
      k.hx=i===0?0:(row[i-1].x+row[i-1].w+k.x)/2;
      k.hr=i===row.length-1?W:(k.x+k.w+row[i+1].x)/2;
      k.hy=ri===0?0:y-(pitch-kh)/2;
      k.hb=ri===ys.length-1?y+kh+12:y+kh+(pitch-kh)/2;
    });
  });
  KEYS=keys;
  keysEl.style.height=(top+3*pitch+kh+6)+'px';
  keys.forEach((k,i)=>{
    const l=poolEl(k.slot); k.el=l;
    l.className=`k ${k.cls}`; l.dataset.i=i; l.style.display='block';
    l.style.cssText=`left:${k.hx}px;top:${k.hy}px;width:${k.hr-k.hx}px;height:${k.hb-k.hy}px`;
    const v=l.querySelector('.v');
    v.style.cssText=`left:${k.x-k.hx}px;top:${k.y-k.hy}px;width:${k.w}px;height:${k.h}px`;
    const inner = k.type==='shift'?ICON.shift : k.type==='del'?ICON.del : (k.type==='ret'&&S.platform==='android')?ICON.enter : `<span>${esc(k.label)}</span>`;
    if(v.dataset.c!==inner){ v.innerHTML=inner; v.dataset.c=inner }
  });
  const visibleSlots=new Set(keys.map(k=>k.slot));
  POOL.forEach((l,slot)=>{ if(!visibleSlots.has(slot)) l.style.display='none' });
  $('#kbfoot').style.height=S.platform==='android'
    ? `calc(env(safe-area-inset-bottom, 0px) + ${Math.max(36,12+(+S.kbRaise||0))}px)`
    : 'max(46px, calc(env(safe-area-inset-bottom, 0px) + 30px))';
  updateShiftKey(); layoutAboveKB();
}
function updateShiftKey(){
  const up=shift||caps;
  KEYS.forEach(k=>{
    if(k.type==='char'&&(mode==='abc'||mode==='acc')){
      const s=k.el.querySelector('.v span'), t=up?k.label.toUpperCase():k.label;
      if(s.textContent!==t) s.textContent=t;
      k.el.classList.toggle('lc',!up);
    }
    if(k.type==='shift'){ k.el.classList.toggle('on',shift&&!caps); k.el.classList.toggle('lock',caps) }
  });
}
function layoutAboveKB(){
  kbH=$('#kb').offsetHeight;
  $('#fmt').style.bottom=(kbH+8)+'px';
  scroller.style.paddingBottom=(kbH+80)+'px';
}

/* popup balloon: one persistent element, only its geometry and letter change */
const popEl=$('#pop'), popSvg=popEl.querySelector('svg'), popPath=popEl.querySelector('path'), popCh=popEl.querySelector('.ch');
function showPop(k){
  const W=window.innerWidth;
  if(S.platform==='android'){
    const ext=Math.min(8,k.w*.18), bh=46, gap2=5;
    let left=-ext,right=k.w+ext;
    if(k.x+left<2){const d=2-(k.x+left);left+=d;right+=d}
    if(k.x+right>W-2){const d=(k.x+right)-(W-2);left-=d;right-=d}
    const H=bh, r=8, bw=right-left;
    popPath.setAttribute('d',`M${left+r} 0H${right-r}Q${right} 0 ${right} ${r}V${H-r}Q${right} ${H} ${right-r} ${H}H${left+r}Q${left} ${H} ${left} ${H-r}V${r}Q${left} 0 ${left+r} 0Z`);
    popSvg.setAttribute('width',bw);popSvg.setAttribute('height',H);popSvg.setAttribute('viewBox',`${left} 0 ${bw} ${H}`);
    popEl.style.left=(k.x+left)+'px';popEl.style.top=(keysEl.offsetTop+k.y-H-gap2)+'px';
    popEl.style.width=bw+'px';popEl.style.height=H+'px';
    popCh.style.top=((H-28)/2)+'px';
    popCh.firstChild.data=(shift||caps)&&(mode==='abc'||mode==='acc')?k.label.toUpperCase():k.label;
    popEl.classList.add('on'); return;
  }
  const ext=Math.min(14,k.w*.42), bh=58, neck=12;
  let left=-ext, right=k.w+ext;
  if(k.x+left<2){ const d=2-(k.x+left); left+=d; right+=d }
  if(k.x+right>W-2){ const d=(k.x+right)-(W-2); left-=d; right-=d }
  left=Math.min(left,0); right=Math.max(right,k.w);
  const H=bh+neck+k.h, r=10, kr=8.5, bw=right-left;
  popPath.setAttribute('d',`M${kr} ${H}Q0 ${H} 0 ${H-kr}L0 ${bh+neck}C0 ${bh+neck*.4} ${left} ${bh+neck*.5} ${left} ${bh-4}L${left} ${r}Q${left} 0 ${left+r} 0L${right-r} 0Q${right} 0 ${right} ${r}L${right} ${bh-4}C${right} ${bh+neck*.5} ${k.w} ${bh+neck*.4} ${k.w} ${bh+neck}L${k.w} ${H-kr}Q${k.w} ${H} ${k.w-kr} ${H}Z`);
  popSvg.setAttribute('width',bw); popSvg.setAttribute('height',H); popSvg.setAttribute('viewBox',`${left} 0 ${bw} ${H}`);
  popEl.style.left=(k.x+left)+'px'; popEl.style.top=(keysEl.offsetTop+k.y+k.h-H)+'px';
  popEl.style.width=bw+'px'; popEl.style.height=H+'px';
  popCh.style.top=((bh-35)/2+3)+'px';
  popCh.firstChild.data=(shift||caps)&&(mode==='abc'||mode==='acc')?k.label.toUpperCase():k.label;
  popEl.classList.add('on');
}
function hidePop(){ popEl.classList.remove('on') }

/* key actions */
function atWordStart(){ return text==='' || /\s$/.test(text) }
function insertChar(ch,touch=null){
  if(consentPending)return;
  if(deferInput(()=>insertChar(ch,touch)))return;
  if((mode==='abc'||mode==='acc') && (shift||caps)) ch=ch.toUpperCase();
  const letter=/[\p{L}]/u.test(ch);
  const tr=tickTrick();
  if(consentPending)return;
  if(forcing(tr)){
    if(letter){appendForced();render()}
    return;
  }
  if(S.twoPp&&twoStage==='a')deleteCapture='';
  let shown=ch;
  const capture=captureTrick(tr);
  if(capture && S.fx==='letter' && letter && !(S.keepFirst && atWordStart())) shown=neighbour(ch);
  text+=shown; real+=ch; tm.push(capture); touchOffsets.push(capture&&letter?touch:null); evidenceRevision++; keyTouched(tr,letter);captureA();
  if(shift&&!caps) shift=false;
  userShiftOff=false;
  if(mode!=='abc' && ch==="'"){ mode='abc'; buildKB() }
  render();
}
function doSpace(){
  if(consentPending)return;
  if(deferInput(doSpace,true))return;
  const tr=tickTrick();
  if(consentPending)return;
  if(forcing(tr)){
    if(!S.lockSpace&&forceIdx>0){completeForce();render()}
    keyTouched(true,false);return;
  }
  if(tr && S.lockSpace){ keyTouched(tr,false); return }
  if(S.twoPp&&twoStage==='a')deleteCapture='';
  const capture=captureTrick(tr),now=Date.now();
  if(now-lastSpace<420 && /[\p{L}0-9] $/u.test(text)){
    text=text.slice(0,-1)+'. '; real=real.slice(0,-1)+'. '; tm.pop(); tm.push(capture,capture); touchOffsets.pop(); touchOffsets.push(null,null); evidenceRevision++; keyTouched(tr,false);captureA();lastSpace=0; userShiftOff=false; autoShift(); render(); return;
  }
  commitWord(); text+=' '; real+=' '; tm.push(capture); touchOffsets.push(null); evidenceRevision++; keyTouched(tr,false);captureA();lastSpace=now; userShiftOff=false;
  if(mode!=='abc'){ mode='abc'; buildKB() }
  autoShift(); render();
}
function doReturn(){
  if(consentPending)return;
  if(deferInput(doReturn,true))return;
  const tr=tickTrick(),wasForce=forcing(tr),ln=currentLine();
  if(consentPending)return;
  if(wasForce){
    if(forceIdx===0){keyTouched(true,false);return}
    completeForce();forceDone=true;
  }
  if(S.twoPp&&twoStage==='a')deleteCapture='';
  commitWord(); text+='\n'; real+='\n'; tm.push(captureTrick(tr));touchOffsets.push(null);evidenceRevision++;keyTouched(tr,false);captureA();
  // A completed the selected line. B's effect is exactly N lines later,
  // including N=1 where a false-to-true edge can never identify a new person.
  if(twoContinuation()&&twoStage==='a'&&S.trig==='line'&&tr&&secretWord.trim())sealA(secretWord,ln+(+S.line));
  userShiftOff=false;if(mode!=='abc'){mode='abc';buildKB()}autoShift();render();
}
function doDelete(word, all=false){
  if(consentPending)return;
  if(deferInput(()=>doDelete(word,all)))return;
  if(!text) return;
  const n=all?0:word?text.replace(/\s*\S*$/,'').length:text.length-1;
  // Snapshot at the start of the erase gesture, not after the last character
  // disappears. If A resumes typing, the new live capture replaces it.
  if(S.twoPp&&twoStage==='a'&&!deleteCapture&&secretWord.trim()){
    deleteCapture=secretWord;entryUpdate();
  }
  text=text.slice(0,n);real=real.slice(0,n);tm.length=n;touchOffsets.length=n;evidenceRevision++;lastKeyAt=Date.now();
  if(S.twoPp){
    if(twoStage==='a'){
      if(n===0&&deleteCapture){sealA(deleteCapture,+S.line);resetPause()}
      else captureA();
    }
    if(twoStage==='b'){
      if(n===0){forceIdx=0;forceStart=-1;forceDone=false;twoTargetLine=+S.line;resetPause()}
      else if(forceStart>=0&&n<forceStart+forceIdx){forceIdx=Math.max(0,n-forceStart);forceDone=false;if(n<forceStart)forceStart=-1}
    }
  }
  userShiftOff=false;autoShift();render();
}
function doShift(){
  if(consentPending)return;
  if(deferInput(doShift))return;
  const now=Date.now();
  if(caps){ caps=false; shift=false }
  else if(now-lastShiftTap<320){ caps=true; shift=true }
  else { shift=!shift; if(!shift) userShiftOff=true }
  lastShiftTap=now; updateShiftKey();
}
function doMode(){
  if(consentPending)return;
  if(deferInput(doMode))return; mode = mode==='abc'?'num':'abc'; buildKB(); render() }
function doMode2(){
  if(consentPending)return;
  if(deferInput(doMode2))return; mode = mode==='num'?'sym':'num'; buildKB(); render() }

/* pointer handling: characters fire on release like iOS, shift/123/delete fire on press */
const active=new Map(),activeTouch=new Map(); let delTimer=null, delCount=0, delPointer=null;
function stopDeleteRepeat(){
  clearTimeout(delTimer); delTimer=null; delPointer=null;
}
function resetKeyboardTouches(){
  for(const k of active.values()) unpress(k);
  active.clear(); activeTouch.clear(); stopDeleteRepeat(); hidePop();
}
function keyAt(cx,cy){
  const r=keysEl.getBoundingClientRect(), x=cx-r.left, y=cy-r.top;
  return KEYS.find(k=>x>=k.hx&&x<k.hr&&y>=k.hy&&y<k.hb)||null;
}
function press(k){ if(k.type==='char'){ k.el.classList.add('pop'); showPop(k) } else k.el.classList.add('dn') }
function unpress(k){ k.el.classList.remove('pop','dn'); if(k.type==='char') hidePop() }
function touchFromEvent(k,e){
  if(consentPending||!presentationAuthorized||(S.twoPp&&twoStage==='b')||e.pointerType!=='touch'||mode!=='abc'||k.type!=='char'||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return null;
  const r=keysEl.getBoundingClientRect(),px=k.w+6,py=k.h+12;
  const x=(e.clientX-r.left-k.x-k.w/2)/px,y=(e.clientY-r.top-k.y-k.h/2)/py;
  if(Math.abs(x)>.75||Math.abs(y)>.75)return null;
  // Quantize to 1/32 of a key pitch. No absolute screen position is retained.
  return {x:Math.round(x*32)/32,y:Math.round(y*32)/32,aspect:(py/px)**2};
}
function fire(k,touch=null){
  if(k.type==='char') insertChar(k.label,touch);
  else if(k.type==='space') doSpace();
  else if(k.type==='ret') doReturn();
}
keysEl.addEventListener('pointerdown',e=>{
  if(consentPending)return;
  const k=keyAt(e.clientX,e.clientY); if(!k) return;
  // Keep the actual, directly touched native switch as the capture target.
  // Capturing on its label/ancestor can retarget a trusted native activation.
  // Do not synthesize clicks or prevent the native switch's default action.
  const target=S.haptics&&notHap(e)?e.target:(S.haptics?k.el:keysEl);
  try{ target.setPointerCapture(e.pointerId) }catch(_){}
  for(const [id,a] of active){ if(a.type==='char'){ unpress(a); fire(a,activeTouch.get(id)||null); active.delete(id); activeTouch.delete(id) } }
  if(S.haptics) vib(8);
  active.set(e.pointerId,k); activeTouch.set(e.pointerId,touchFromEvent(k,e)); press(k);
  if(k.type==='shift') doShift();
  else if(k.type==='mode'){ unpress(k); doMode() }
  else if(k.type==='mode2'){ unpress(k); doMode2() }
  else if(k.type==='del'){
    doDelete(false); stopDeleteRepeat(); delCount=0; delPointer=e.pointerId;
    const owner=delPointer;
    delTimer=setTimeout(function rep(){
      if(delPointer!==owner) return;
      delCount++; doDelete(delCount>12);
      if(delPointer===owner) delTimer=setTimeout(rep, delCount>12?220:95);
    },480);
  }
});
keysEl.addEventListener('pointermove',e=>{
  const a=active.get(e.pointerId); if(!a||a.type!=='char') return;
  const k=keyAt(e.clientX,e.clientY);
  if(k&&k.type==='char'){
    if(k!==a){unpress(a);active.set(e.pointerId,k);press(k)}
    activeTouch.set(e.pointerId,touchFromEvent(k,e));
  }
});
function endPtr(e,cancel){
  const k=active.get(e.pointerId);
  if(delPointer===e.pointerId) stopDeleteRepeat();
  if(!k) return;
  const touch=!cancel&&keyAt(e.clientX,e.clientY)===k?touchFromEvent(k,e):activeTouch.get(e.pointerId)||null;
  active.delete(e.pointerId); activeTouch.delete(e.pointerId); unpress(k);
  if(k.type==='del'||k.type==='shift'||k.type==='mode'||k.type==='mode2') return;
  fire(k,touch);   // fire on pointerup AND pointercancel: fast typing makes mobile browsers emit spurious cancels, and a dropped cancel was eating keystrokes
}
keysEl.addEventListener('pointerup',e=>endPtr(e,false));
keysEl.addEventListener('pointercancel',e=>endPtr(e,true));
// Some browsers can lose capture without delivering the usual end event.
// The active map makes this idempotent after a regular up/cancel.
keysEl.addEventListener('lostpointercapture',e=>endPtr(e,true));
$('#kb').addEventListener('contextmenu',e=>e.preventDefault());

/* ============ NOTES FLOW ============ */
const notes=$('#notes');
function applyNotesTheme(){ notes.classList.toggle('dark',isDark()); notes.classList.toggle('android',S.platform==='android') }
function fmtDate(d){
  const loc='pt-BR';
  const ds=d.toLocaleDateString(loc,S.region==='us'?{day:'2-digit',month:'2-digit',year:'numeric'}:{day:'numeric',month:'long',year:'numeric'});
  const ts=d.toLocaleTimeString(loc,{hour:'numeric',minute:'2-digit',hour12:S.clock==='12'});
  return ds+' às '+ts;
}
let noteDate='';
function requestParticipantConsent(stage){
  presentationAuthorized=false;consentPending=stage;
  touchOffsets.fill(null);resetKeyboardTouches();pendingInputs=[];
  const panel=$('#participantConsent');
  $('#consentA').hidden=stage==='b';
  $('#consentB').hidden=stage!=='b';
  $('#consentTwo').hidden=stage==='b'||!S.twoPp;
  notes.inert=true;panel.hidden=false;panel.focus?.({preventScroll:true});
}
function dismissParticipantConsent(){
  consentPending=null;notes.inert=false;$('#participantConsent').hidden=true;
}
function chooseParticipantConsent(accepted){
  if(!consentPending||current!=='notes')return;
  const stage=consentPending;dismissParticipantConsent();
  presentationAuthorized=accepted===true;
  if(stage==='a')CUR.consented=presentationAuthorized;
  // A declined or B declined: no capture or replacement for this participant.
  // The previous participant's already-consented history remains unchanged.
  touchOffsets.fill(null);resetKeyboardTouches();lastKeyAt=Date.now();
  if(!presentationAuthorized){forceWord='';forceDone=true;secretWord='';deleteCapture=''}
  render();
}
$('#participantConsentYes').addEventListener('click',()=>chooseParticipantConsent(true));
$('#participantConsentNo').addEventListener('click',()=>chooseParticipantConsent(false));
function perform(instant=false){
  presentationAuthorized=false;dismissParticipantConsent();
  resetKeyboardTouches(); pendingInputs=[];
  CUR={o:'',r:'',t:Date.now(),wordList:S.wordList,consented:false};
  tm=[]; touchOffsets=[]; evidenceRevision=0; lastReadRevision=-1; phase='normal'; lastKeyAt=Date.now(); hadNormal=false; trickUsed=false; trickChars=0;
  resetTwo();
  
  text=''; real=''; marks=[]; mode='abc'; caps=false; userShiftOff=false; autoShift();
  noteDate = S.platform==='android'
    ? 'Editado às '+new Date().toLocaleTimeString('pt-BR',{hour:'numeric',minute:'2-digit',hour12:S.clock==='12'})
    : fmtDate(new Date());
  $('#nDate').textContent=noteDate; const ne=$('#nEdited'); if(ne) ne.textContent=noteDate;
  applyNotesTheme();
  notes.classList.add('noanim');
  // On a real launch, the first rendered frame is already the editing state.
  editing=instant; notes.classList.toggle('editing',instant);
  show('notes'); fitHeight(); syncPoolHaptics(); buildQT(); buildKB(); scroller.scrollTop=0; render();requestParticipantConsent('a');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    notes.classList.remove('noanim');
    if(!instant) setEditing(true);
  }));
}
function setEditing(on){
  // The note itself does not depend on the lexicon.
  editing=on; notes.classList.toggle('editing',on);
  if(on){ autoShift(); render() } else {resetKeyboardTouches();touchOffsets.fill(null)}
}
$('#nDone').addEventListener('click',finishNote);
function finishNote(){
  if(!editing||consentPending) return;
  if(deferInput(finishNote,true))return;
  if(S.twoPp&&twoStage==='a'){deleteCapture='';captureA()}
  if(S.twoPp&&twoStage==='b'&&forceIdx>0&&!forceDone){completeForce();forceDone=true;render()}
  if(/\S$/.test(text)){ commitWord(); render() }   // a pending word is settled as the keyboard drops
  else entryUpdate();
  setEditing(false);
}
/* New-note button: clear the visible draft as if it had been erased manually,
   without starting a new performance or discarding A's captured word. */
$('#nNew').addEventListener('click',()=>{
  if(current!=='notes'||editing||consentPending) return;
  entryUpdate();
  // A new single-participant note requires a new verbal agreement. Only the
  // pre-agreed A/B handoff may reuse the authorized presentation.
  if(!presentationAuthorized||!S.twoPp){perform(true);return}
  doDelete(false,true);
  scroller.scrollTop=0;
  setEditing(true);
});

function leaveNote(){if(deferInput(leaveNote))return;entryUpdate();exitToSettings()}

/* back button: a tap only animates, holding it exits */
let backT=null;
['#nBack','#nBackA'].forEach(sel=>{ const btn=$(sel);
  btn.addEventListener('pointerdown',()=>{ backT=setTimeout(()=>{ backT=null; leaveNote() },900) });
  ['pointerup','pointercancel','pointerleave'].forEach(ev=>btn.addEventListener(ev,()=>clearTimeout(backT)));
});

/* long press reveal (keyboard down only) */
let lpT=null, lpStart=null, revealing=false;
const isChrome=t=>t.closest('.nav,.navA,#kb,#fmt,#bbar,.bbarA');
/* Touch: preventDefault on touchstart stops iOS from turning the hold into its own long press
   (selection, drag lift), which used to cancel the hold before the reveal could fire. */
let tStart=null, swipe=null;
function cancelHold(){ clearTimeout(lpT); lpT=null; tStart=null }
notes.addEventListener('touchstart',e=>{
  if(consentPending)return;
  if(e.touches.length===2){
    cancelHold();
    const a=e.touches[0], b=e.touches[1];
    swipe={y:(a.clientY+b.clientY)/2, x:(a.clientX+b.clientX)/2};
    return;
  }
  if(e.touches.length>2){ swipe=null; cancelHold(); return }
  if(isChrome(e.target)) return;
  const t=e.touches[0]; tStart={x:t.clientX,y:t.clientY};
  clearTimeout(lpT); lpT=setTimeout(()=>{ lpT=null; doReveal(true) }, +S.hold);
},{passive:false});
notes.addEventListener('touchmove',e=>{
  if(swipe && e.touches.length===2){
    const a=e.touches[0], b=e.touches[1];
    const dy=(a.clientY+b.clientY)/2-swipe.y, dx=Math.abs((a.clientX+b.clientX)/2-swipe.x);
    if(dy>70 && dx<80){ swipe=null; exitToSettings() }
    return;
  }
  if(tStart && !revealing){ const t=e.touches[0]; if(Math.hypot(t.clientX-tStart.x,t.clientY-tStart.y)>12) cancelHold() }
},{passive:true});
notes.addEventListener('touchend',e=>{
  if(e.touches.length<2) swipe=null;
  if(revealing && e.touches.length===0){ doReveal(false); tStart=null; return }
  if(tStart && lpT){ cancelHold(); setEditing(true) }   // a plain tap brings the keyboard back, like Notes
},{passive:true});
notes.addEventListener('touchcancel',()=>{ swipe=null; cancelHold(); if(revealing) doReveal(false) },{passive:true});
function exitToSettings(){
  if(deferInput(exitToSettings))return;
  resetKeyboardTouches(); cancelHold(); if(revealing) doReveal(false);
  if(editing) entryUpdate();
  setEditing(false);presentationAuthorized=false;dismissParticipantConsent();show('settings');
}
/* Mouse (desktop testing) */
notes.addEventListener('pointerdown',e=>{
  if(consentPending)return;
  if(e.pointerType==='touch' || isChrome(e.target)) return;
  lpStart={x:e.clientX,y:e.clientY,id:e.pointerId};
  clearTimeout(lpT); lpT=setTimeout(()=>{ lpT=null; doReveal(true) }, +S.hold);
});
notes.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch') return;
  if(!lpStart||e.pointerId!==lpStart.id||revealing) return;
  if(Math.hypot(e.clientX-lpStart.x,e.clientY-lpStart.y)>10){ clearTimeout(lpT); lpT=null; lpStart=null }
});
function lpEnd(e,cancel){
  if(e.pointerType==='touch') return;
  if(!lpStart||e.pointerId!==lpStart.id) return;
  const wasTimer=lpT; clearTimeout(lpT); lpT=null; lpStart=null;
  if(revealing){ doReveal(false); return }
  if(wasTimer && !cancel) setEditing(true);   // a plain tap brings the keyboard back, like Notes
}
notes.addEventListener('pointerup',e=>lpEnd(e,false));
notes.addEventListener('pointercancel',e=>lpEnd(e,true));
notes.addEventListener('contextmenu',e=>e.preventDefault());
function doReveal(on){
  // The selected list is already loaded; no need to wait for the visual dictionary.
  const dt=$('#nDate'), rv=$('#reveal');
  if(on){
    if(consentPending||!presentationAuthorized)return;
    let raw=null;
    if(S.twoPp && secretWord.trim()) raw=secretWord.trim();      // two participants: always the captured word of A
    if(!raw && editing){ const t=trickText(); if(t.o) raw=t.o; } // mid-typing: show what they've typed so far
    if(!raw&&CUR?.o) raw=CUR.o;                       // otherwise the last settled word
    if(!raw) return;
    entryUpdate();revealing=true; vib(12);
    const word = (CUR?.o===raw?captureReading(CUR):reading(raw,CUR?.wordList||S.wordList)).alts.join('  \u00B7  ')||'Sem correspondência';
    const navEl=$('.nav');
    const r=dt.getBoundingClientRect(), navB=navEl.getBoundingClientRect().bottom;
    const el = r.top>=navB-2 ? dt : rv;
    if(el===rv){ rv.style.top=(navB+6)+'px'; rv.style.display='block' }
    el.textContent=word; fitLine(el);
  } else { revealing=false; dt.textContent=noteDate; dt.style.fontSize=''; rv.style.display='none'; rv.style.fontSize='' }
}
/* keep a long phrase on one line by shrinking it a little */
function fitLine(el){
  el.style.fontSize='';
  let f=13; while(el.scrollWidth>el.clientWidth+1 && f>9){ f-=.5; el.style.fontSize=f+'px' }
}


// Teclado físico para testes e uso no computador; não abre o teclado nativo.
document.addEventListener('keydown',e=>{if(current!=='notes'||!editing||consentPending||e.metaKey||e.ctrlKey||e.altKey)return;if(e.key==='Backspace'){e.preventDefault();doDelete(false)}else if(e.key===' '){e.preventDefault();doSpace()}else if(e.key==='Enter'){e.preventDefault();doReturn()}else if(e.key.length===1){e.preventDefault();typePhysical(e.key.normalize('NFC'));}});
function typePhysical(ch){if(deferInput(()=>typePhysical(ch)))return;shift=false;insertChar(ch)}
// Lock page scaling without cancelling normal taps (the iOS switch needs them).
const blockPageZoom=e=>{if(e.cancelable)e.preventDefault()};
for(const type of ['gesturestart','gesturechange','gestureend','dblclick']){
  document.addEventListener(type,blockPageZoom,{capture:true,passive:false});
}
// Stop only multi-finger native movement, not the app's two-finger exit gesture
// or single-finger scrolling and keyboard taps. Do not stop event propagation.
document.addEventListener('touchmove',e=>{
  if(e.touches.length>1||(typeof e.scale==='number'&&e.scale!==1))blockPageZoom(e);
},{capture:true,passive:false});
// Older WebKit versions may still recognise a double tap on static content.
// Never cancel a tap on a key, label, or other real control.
let lastPageTap=null;
document.addEventListener('touchend',e=>{
  if(e.touches.length||e.changedTouches.length!==1||e.target.closest('#kb,.nav,.navA,#fmt,#bbar,.bbarA,button,label,input,select,textarea,a,summary,[role="button"]')){
    lastPageTap=null;return;
  }
  const t=e.changedTouches[0], now=e.timeStamp;
  if(lastPageTap&&now-lastPageTap.time<300&&Math.hypot(t.clientX-lastPageTap.x,t.clientY-lastPageTap.y)<24){
    blockPageZoom(e);lastPageTap=null;
  }else lastPageTap={time:now,x:t.clientX,y:t.clientY};
},{capture:true,passive:false});
// Desktop trackpads and modifier-based page-zoom shortcuts.
document.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)blockPageZoom(e)},{capture:true,passive:false});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&(['+','=','-','0','Add','Subtract'].includes(e.key)||['NumpadAdd','NumpadSubtract','Numpad0'].includes(e.code)))blockPageZoom(e);
},{capture:true,passive:false});
window.addEventListener('resize',()=>{if(current==='notes'){buildKB();render()}});
// A versão é verificada uma vez por inicialização; botão manual apenas verifica.
let remoteVersion=null,updateReloading=false;
function compareVersions(a,b){const A=String(a).split('.').map(Number),B=String(b).split('.').map(Number);for(let i=0;i<Math.max(A.length,B.length);i++){const x=A[i]||0,y=B[i]||0;if(x>y)return 1;if(x<y)return -1}return 0}
function updateVersionUI(status){$('#versionText').textContent='v'+VERSION;const newer=!!remoteVersion&&compareVersions(remoteVersion,VERSION)>0;$('#updateBtn').disabled=!newer;$('#updateState').textContent=status||(newer?'Nova versão disponível':'Atualizado');}
async function checkUpdates(autoApply=false){updateVersionUI('Verificando…');try{const res=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();if(typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version))throw Error('Versão inválida');remoteVersion=data.version;updateVersionUI();if(autoApply&&compareVersions(remoteVersion,VERSION)>0&&new URL(location.href).searchParams.get('v')!==remoteVersion)updateApp();}catch(_){updateVersionUI('Não foi possível verificar')}}
function updateApp(){if(updateReloading||!remoteVersion||compareVersions(remoteVersion,VERSION)<=0)return;updateReloading=true;const url=new URL('./',location.href);url.searchParams.set('v',remoteVersion);url.searchParams.set('t',String(Date.now()));if(location.hash.startsWith('#config='))url.hash=location.hash;location.replace(url.href)}
$('#checkUpdatesBtn').addEventListener('click',()=>checkUpdates(false));$('#updateBtn').addEventListener('click',updateApp);
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const WALK=[['Bem-vindo ao TYPO','Uma maneira de revelar a palavra que alguém tentou digitar.'],['Adicione à tela de início','Instale o aplicativo pelo Safari ou pelo menu do navegador Android.'],['Configure o efeito','Abra Configurações e escolha como e quando a palavra será alterada.'],['Apresente','Antes de digitar, cada participante lê a explicação e escolhe se deseja participar. Se não aceitar, a nota funciona normalmente.'],['Revele a palavra','Pressione e segure a nota para revelar a palavra no lugar da data; solte para esconder.']];
let walkIdx=0;function closeWalk(){const e=$('#walkOv');if(e)e.remove();LS.set('typo.walk',true)}
function showWalk(){walkIdx=0;walkRender()}
function walkRender(){let el=$('#walkOv');if(!el){el=document.createElement('div');el.id='walkOv';el.className='ov show';document.body.appendChild(el)}const [title,desc]=WALK[walkIdx];el.innerHTML=`<div class="ovwrap ovcard" style="margin:auto 0"><div class="ovtitle">${title}</div><div class="ovsub">${desc}</div><div class="ovdots">${WALK.map((_,i)=>`<i class="${i===walkIdx?'on':i<walkIdx?'done':''}"></i>`).join('')}</div></div><div class="ovrow"><button class="ovlink" data-w="back">${walkIdx?'Voltar':'Pular'}</button><button class="ovbtn" data-w="next" style="flex:1">${walkIdx===WALK.length-1?'Começar':'Próximo'}</button></div>`;el.onclick=e=>{let b=e.target.closest('[data-w]');if(!b)return;if(b.dataset.w==='back'){if(!walkIdx)closeWalk();else{walkIdx--;walkRender()}}else if(walkIdx===WALK.length-1)closeWalk();else{walkIdx++;walkRender()}}}
$('#walkStart').addEventListener('click',e=>{if(!notHap(e))showWalk()});
// Let WebKit lay out the real viewport before painting the first note.
// The background remains the system theme, without showing unfinished controls.
function waitLaunchViewport(){
  return new Promise(resolve=>{
    const started=performance.now();
    let frames=0;
    function frame(){
      fitHeight();
      const safeTop=probe.offsetHeight-parseFloat(getComputedStyle(probe).paddingBottom||0);
      const iosStandalone=navigator.standalone===true;
      const opaqueBar=screen.height-window.innerHeight>30;
      if(++frames>=2&&(!iosStandalone||safeTop>=8||opaqueBar||performance.now()-started>=300)) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
async function init(){
  // Do not wait for the dictionary or the network update check to show the note.
  // Keep the first complete editing frame below the real iOS safe area.
  applyNotesTheme();
  setRoot(screenColor('notes'));
  checkUpdates(true);
  const dictRequest=fetch('./dictionary.txt?v='+VERSION).then(async r=>{
    if(!r.ok)throw Error('Dicionário indisponível');
    return r.text();
  });
  // Attach a handler immediately, even if the request fails before the viewport settles.
  dictRequest.catch(()=>{});
  await waitLaunchViewport();
  if(current==='boot'&&!updateReloading)perform(true);
  // Let the browser actually paint the note before building the lexical indexes.
  await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  try{
    const count=await loadDictionary(await dictRequest);
    if(count===0)throw Error('Dicionário vazio');
    flushInputs();
    if(current==='notes')renderQT();
    if(current==='settings')renderSettings();
    if(CUR?.o&&!CUR.read){const c=CUR,raw=c.o;setTimeout(()=>updateReading(c,raw),30);}
  }catch(err){
    ready=false;
    pendingInputs=[];
    dictionaryFailed=true;
    if(current==='notes')entryUpdate();
    if((current==='boot'||current==='notes')&&!updateReloading){setEditing(false);presentationAuthorized=false;dismissParticipantConsent();show('settings');}
    if(current==='settings')renderSettings();
    console.error(err);
  }
  if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
  }
}
init();
