'use strict';
// Exercise the production note state machine, lexical engine, key actions,
// new-note button, finish and reveal with a deterministic clock and DOM stubs.
// Run: node tests/two-participants.test.js [path-to-app.js]
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const exhaustive=process.argv.includes('--exhaustive');
const app=fs.readFileSync(process.argv.slice(2).find(v=>!v.startsWith('--'))||path.join(root,'app.js'),'utf8');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
let now=100000;
const els=new Map();
function el(id){
 if(!els.has(id))els.set(id,{textContent:'',style:{},scrollWidth:0,clientWidth:100,scrollTop:0,events:{},classList:{add(){},remove(){},toggle(){}},addEventListener(n,f){this.events[n]=f},getBoundingClientRect(){return {top:100,bottom:50}}});
 return els.get(id);
}
const c=vm.createContext({console,performance,setTimeout,clearTimeout,Date:class extends Date{static now(){return now}},$ :el,document:{querySelector:el,querySelectorAll:()=>[]},requestAnimationFrame:f=>f(),resetKeyboardTouches(){},fitHeight(){},syncPoolHaptics(){},buildQT(){},buildKB(){},show(){},render(){},updateShiftKey(){},applyNotesTheme(){},vib(){},fitLine(){},deferInput:()=>false,scroller:el('#scroller'),notes:el('#notes'),S:{},CUR:null,CAPS:[],LS:{set(){}},normSp:s=>s.replace(/\s+/g,' ').trim(),pendingInputs:[]});
for(const f of ['categories.js','engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
const run=s=>vm.runInContext(s,c);
run(slice('function neighbour(c)','/* ============ RENDER'));
run(slice('function captureReading(c)','const $='));
run(slice('function acceptSuggestion(w)',"$('#qt').addEventListener('pointercancel'"));
run(slice('/* key actions */','/* pointer handling:'));
run(slice('function fmtDate(d)','function leaveNote()'));
run(slice('function doReveal(on)','/* keep a long phrase'));
run('let current="notes",revealing=false;');
const JSONof=s=>JSON.parse(JSON.stringify(run(s)));
const state=()=>JSONof('({text,real,tm,touchOffsets,secretWord,forceWord:typeof forceWord==="undefined"?null:forceWord,twoStage:typeof twoStage==="undefined"?null:twoStage})');
const word=(s,category)=>run('reading('+JSON.stringify(s)+','+JSON.stringify(category)+').alts[0]');
function acceptPending(){if(run('consentPending'))el('#participantConsentYes').events.click()}
function type(s){for(const ch of s){now+=120;run('trickState()');acceptPending();if(ch==='\n')run('doReturn()');else if(ch===' ')run('doSpace()');else run('shift=false;insertChar('+JSON.stringify(ch)+')')}}
function tapReturn(){now+=120;run('doReturn()');acceptPending()}
function wait(sec){now+=sec*1000}
function erase(kind){
  if(kind==='new'){run('finishNote()');el('#nNew').events.click();acceptPending();return}
  const method=kind==='all'?'doDelete(false,true)':kind==='word'?'doDelete(true)':'doDelete(false)';
  for(let i=0;run('text.length')>0;i++){assert(i<256,'erase stalled');now+=80;run(method);acceptPending()}
}
function boot(opts){
  Object.assign(c.S,{twoPp:true,twoCont:false,twoFree:false,trig:'line',line:'3',armS:'5',relS:'5',fx:'letter',nb:'either',keepFirst:false,lockSpace:true,lockQT:true,underline:false,decoy:true,platform:'ios',region:'uk',clock:'24',wordList:'animals',...opts});
  run('CAPS=[];perform(true)');assert.equal(run('presentationAuthorized'),false);assert.equal(run('consentPending'),'a');acceptPending(); now+=1000;
}
function invariant(){const s=state();assert.equal(s.real.length,s.text.length);assert.equal(s.tm.length,s.text.length);assert.equal(s.touchOffsets.length,s.text.length)}
const lines=n=>Array.from({length:n},()=> 'teste\n').join('');
const cases=[
 ['Girafa','animals'],['Fotsgs','animals'],['Tubarão','animals'],['Tamandua','animals'],['Eduarda','names'],['Joao','names'],['Flabuan','names'],['Estadosunidos','countries'],['chavedecarro','objects'],['Brasil','countries']
];
let passed=0,actionChecks=0;
async function main(){
 await run('loadDictionary('+JSON.stringify(fs.readFileSync(path.join(root,'dictionary.txt'),'utf8'))+')');
 for(const mode of ['standard','continuation','free'])
 for(const trig of ['line','pause'])
 for(const line of [1,2,3,4,5])
 for(const fx of ['space','letter'])
 for(const [raw,category] of cases)
 for(const lockSpace of [true,false]){
  // Free overrides a previously saved continuation selection.
  const cont=mode==='continuation',free=mode==='free';
  boot({twoCont:cont||free,twoFree:free,trig,line:String(line),fx,wordList:category,lockSpace});
  const answer=word(raw,category);assert(answer,raw);
  if(trig==='line')type(lines(line-1));else{type('teste');wait(5.1)}
  type(raw);invariant();
  assert.equal(state().secretWord,raw,'A raw capture');
  // Confirm A via the reveal, without exposing B's target before the handoff.
  if(passed%2===0){run('doReveal(true)');assert(el('#nDate').textContent.includes(answer));run('doReveal(false)')}
  let bprefix='';
  if(cont){
    if(trig==='line'){tapReturn();type(lines(line-1));bprefix=state().text;}
    else {wait(5.2);type(' teste');bprefix=state().text;wait(5.1)}
  }else{
    erase(['all','word','char','new'][passed%4]);
    assert.equal(state().text,'');
    if(!free){
      if(trig==='line'){type(lines(line-1));bprefix=state().text;}
      else {type('teste');bprefix=state().text;wait(5.1)}
    }
  }
  assert.equal(state().secretWord,raw,'A frozen exactly across handoff');
  const bInput='zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz';
  type(bInput);
  assert.equal(state().text,bprefix+answer,JSON.stringify({mode,trig,line,fx,raw,category,lockSpace,actual:state().text,expected:bprefix+answer}));
  invariant();assert.equal(state().secretWord,raw);
  assert.equal(JSONof('CAPS[0]?.o'),raw,'A remains the saved capture');
  run('doReveal(true)');assert(el('#nDate').textContent.includes(answer));run('doReveal(false)');
  passed++;actionChecks+=5;
 }
 // Confirming a short B word completes the target without extra keystrokes,
 // undoing forced letters rewinds position, and blocked space stays blocked.
 for(const mode of ['standard','continuation','free']){
  boot({twoCont:mode==='continuation',twoFree:mode==='free',line:'1'});
  type('Girafa');
  if(mode==='continuation')tapReturn();else erase('char');
  const prefix=state().text;
  type('z');assert.equal(state().text,prefix+'G');
  run('doSpace()');assert.equal(state().text,prefix+'G');
  type('z');run('doDelete(false)');assert.equal(state().text,prefix+'G');type('z');assert.equal(state().text,prefix+'Gi');
  run('finishNote()');assert.equal(state().text,prefix+'Girafa');invariant();
  actionChecks+=5;
 }
 // A backspaces to correct a word, then confirms it, then B clears it.
 boot({line:'1'});type('Girafax');run('doDelete(false)');type('');run('finishNote()');el('#nNew').events.click();acceptPending();type('zzzzzz');assert.equal(state().text,'Girafa');
 // No usable dictionary match: do not force raw nonsense or invent a result.
 for(const mode of ['standard','continuation','free']){
   boot({twoCont:mode==='continuation',twoFree:mode==='free',line:'1'});
   type('xxxxxxxxxxxxxxxxxxxxxxxxxxxx');assert(!word('xxxxxxxxxxxxxxxxxxxxxxxxxxxx','animals'));
   if(mode==='continuation')tapReturn();else erase('all');
   const prefix=state().text;type('teste');assert.equal(state().text,prefix+'teste');run('doReveal(true)');assert.equal(el('#nDate').textContent,'Sem correspondência');run('doReveal(false)');
 }
 // Pausing while B already started the force must not lose the target.
 for(const mode of ['standard','continuation','free']){
  boot({twoCont:mode==='continuation',twoFree:mode==='free',trig:'pause',line:'3'});
  type('teste');wait(5.1);type('Girafa');
  if(mode==='continuation'){wait(5.2);run('trickState()');type('teste');wait(5.1)}
  else {erase('char');if(mode!=='free'){type('teste');wait(5.1)}}
  const prefix=state().text;type('z');wait(30);run('trickState()');type('zz');wait(40);type('zzz');
  assert.equal(state().text,prefix+'Girafa');invariant();
  tapReturn();assert.equal(state().text,prefix+'Girafa\n');
  type('normal');assert.equal(state().text,prefix+'Girafa\nnormal');actionChecks+=4;
 }
 // Completing B with Return also works after a single tap.
 for(const mode of ['standard','continuation','free']){
  boot({twoCont:mode==='continuation',twoFree:mode==='free',line:'1'});
  type('Girafa');if(mode==='continuation')tapReturn();else erase('all');
  const prefix=state().text;tapReturn();assert.equal(state().text,prefix,'Return before B types must not skip the force');type('z');tapReturn();assert.equal(state().text,prefix+'Girafa\n');invariant();
 }
 // Suggestions cannot replace the target, even when the lock is disabled.
 boot({twoFree:true,line:'1',lockQT:false,decoy:false});type('Girafa');erase('all');
 run('acceptSuggestion("Abacate")');assert.equal(state().text,'G');type('zzzzz');assert.equal(state().text,'Girafa');
 // Deleting B's forced output a second time keeps the original A, not B.
 erase('all');type('zzzzzz');assert.equal(state().text,'Girafa');assert.equal(state().secretWord,'Girafa');
 // The same captured touch-aware answer is used by the peek, the forced
 // word and saved history, including after finish and when A is fully erased.
 const rawWithTouch='roavio';
 const touchEvidence=[[.09375,.375],[-.15625,.3125],[.125,.0625],[.21875,-.34375],[.375,-.3125],[.4375,-.4375]].map(([x,y])=>({x,y,aspect:(54/39)**2}));
 assert.equal(word(rawWithTouch,'names'),'otávio');
 for(const mode of ['standard','continuation','free']){
   boot({twoCont:mode==='continuation',twoFree:mode==='free',line:'1',wordList:'names'});
   for(let i=0;i<rawWithTouch.length;i++){now+=120;run('shift=false;insertChar('+JSON.stringify(rawWithTouch[i])+','+JSON.stringify(touchEvidence[i])+')')}
   invariant();
   run('doReveal(true)');assert(el('#nDate').textContent.startsWith('flávio'));run('doReveal(false)');
   assert.equal(JSONof('CAPS[0].read.alts[0]'),'flávio');
   assert.equal(JSONof('CAPS[0].readSource'),'touch-v1');
   assert(!JSON.stringify(JSONof('CAPS')).includes('aspect'),'coordinates must never enter persisted captures');
   if(mode==='continuation')tapReturn();else erase(mode==='free'?'all':'new');
   assert.equal(state().forceWord,'flávio');assert(state().touchOffsets.every(v=>v===null));
   const prefix=state().text;type('zzzzzz');assert.equal(state().text,prefix+'flávio');invariant();
   run('doReveal(true)');assert(el('#nDate').textContent.startsWith('flávio'));run('doReveal(false)');
   run('perform(true)');assert.equal(run('captureReading(CAPS[0]).alts[0]'),'flávio');
   assert(state().touchOffsets.length===0);
 }
 // A corrected word must discard the removed touch and keep its new tap.
 boot({twoPp:false,line:'1',wordList:'names'});
 for(let i=0;i<rawWithTouch.length;i++)run('shift=false;insertChar('+JSON.stringify(rawWithTouch[i])+','+JSON.stringify(touchEvidence[i])+')');
 run('doDelete(false); insertChar("o")');invariant();
 assert.equal(state().touchOffsets.at(-1),null);
 run('finishNote()');assert(state().touchOffsets.every(v=>v===null));
 // A pre-existing read object without the validated touch marker is stale.
 assert.equal(run('captureReading({o:"roavio",wordList:"names",consented:true,read:{alts:["flávio"]}}).alts[0]'),'otávio');
 assert.equal(run('captureReading({o:"roavio",wordList:"names",consented:true,readSource:"touch-v1",read:{alts:["girafa"]}}).alts[0]'),'otávio');
 // Starting a real new presentation must erase the old A session.
 boot({line:'1'});type('Girafa');erase('all');type('zzzzzz');run('perform(true)');acceptPending();type('Eduarda');assert.equal(state().secretWord,'Eduarda');assert.equal(state().twoStage,'a');
 // Regression: single participant (trick still captures normally).
 boot({twoPp:false,line:'3'});type('teste\nteste\nGirafa');assert.equal(JSONof('trickText().o'),'Girafa');assert.equal(state().secretWord,'');invariant();
 // Opening a note without an explicitly authorized presentation must never
 // analyze, store, substitute or reveal words, including in two-person mode.
 for(const twoPp of [false,true])for(const twoFree of [false,true])for(const trig of ['always','line','pause']){
   boot({twoPp,twoFree,trig,line:'1',wordList:'names'});
   run('perform(true);CAPS=[]');
   // While the panel is visible, keyboard actions cannot insert or store anything.
   run('insertChar("x");doSpace();doReturn();finishNote();doReveal(true)');
   assert.equal(state().text,'');assert.equal(run('CAPS.length'),0);
   assert.equal(el('#participantConsent').hidden,false);
   assert.equal(run('notes.inert'),true);
   el('#participantConsentNo').events.click();assert.equal(run('presentationAuthorized'),false);
   for(let i=0;i<rawWithTouch.length;i++)run('shift=false;insertChar('+JSON.stringify(rawWithTouch[i])+','+JSON.stringify(touchEvidence[i])+')');
   assert.equal(state().text,rawWithTouch);assert.equal(state().real,rawWithTouch);
   assert(state().tm.every(v=>!v));assert(state().touchOffsets.every(v=>v===null));
   run('doReveal(true)');assert.equal(run('revealing'),false);
   run('finishNote()');assert.equal(run('CAPS.length'),0);assert.equal(state().secretWord,'');
   el('#nNew').events.click();el('#participantConsentNo').events.click();type('Girafa');assert.equal(state().text,'Girafa');assert.equal(run('CAPS.length'),0);
 }
 // Single participant's new note starts outside the previous consent.
 boot({twoPp:false,trig:'always'});type('Girafa');run('finishNote()');el('#nNew').events.click();assert.equal(run('presentationAuthorized'),false);
 // B has a separate choice, including after A consented. No B input is
 // replaced or collected if B declines, and A's prior result remains intact.
 for(const mode of ['standard','continuation','free']){
   boot({twoCont:mode==='continuation',twoFree:mode==='free',line:'1'});
   type('Girafa');
   if(mode==='continuation')run('doReturn()');else run('doDelete(false,true)');
   assert.equal(run('consentPending'),'b');assert.equal(run('presentationAuthorized'),false);
   const previous=state().text;run('insertChar("x");doSpace();doReveal(true)');
   assert.equal(state().text,previous);assert.equal(run('revealing'),false);
   el('#participantConsentNo').events.click();type('teste');assert.equal(state().text,previous+'teste');
   assert.equal(JSONof('CAPS[0].o'),'Girafa');assert.equal(state().forceWord,'');
   assert(state().touchOffsets.every(v=>v===null));
 }
 // A saved prior result may be read; an unconsented raw capture is never reranked.
 assert.equal(run('captureReading({o:"roavio",wordList:"names",read:{alts:["flávio"]}}).alts[0]'),'flávio');
 assert.equal(run('captureReading({o:"roavio",wordList:"names"}).alts.length'),0);
 let exhaustivePresentations=0;
 if(exhaustive){
   const rows=JSONof('CATEGORY_DATA');
   for(const [category,entries] of Object.entries(rows)){
     for(const [entry] of entries){
       const raw=entry.replaceAll(' ','');
       for(const mode of ['standard','continuation','free']){
         const cont=mode==='continuation',free=mode==='free',line=1+exhaustivePresentations%5;
         const trig=exhaustivePresentations%2?'pause':'line';
         boot({twoCont:cont,twoFree:free,trig,line:String(line),wordList:category,fx:'letter'});
         if(trig==='line')type(lines(line-1));else{type('teste');wait(5.1)}
         type(raw);
         if(cont){if(trig==='line'){tapReturn();type(lines(line-1))}else{wait(5.1);type('teste');wait(5.1)}}
         else{erase('all');if(!free){if(trig==='line')type(lines(line-1));else{type('teste');wait(5.1)}}}
         const prefix=state().text;const answer=word(raw,category);
         assert(answer&&answer.toLowerCase().replaceAll(' ','')===entry.toLowerCase().replaceAll(' ',''));
         type('z');run('finishNote()');
         assert.equal(state().text,prefix+answer,JSON.stringify({mode,trig,line,entry,category}));
         invariant();assert.equal(state().secretWord,raw);
         exhaustivePresentations++;
       }
     }
     console.log('Full list '+category+': '+entries.length*3+' presentations passed');
   }
 }
 console.log(JSON.stringify({simulatedPresentations:passed,exhaustivePresentations,checks:actionChecks,triggerTypes:2,lines:5,eraseMethods:4,effects:2,lists:4,additionalRegressions:'passed'},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
