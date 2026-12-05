'use strict';
// Exercise the real keyboard geometry and event handlers without depending on
// a browser installation or claiming to measure the iPhone's Taptic Engine.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'app.js'),'utf8');
const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const code=[
  source.match(/const HAP=.*?;\n/)[0],
  source.match(/const vib=.*?;\n/)[0],
  source.match(/const notHap=.*?;\n/)[0],
  slice('const LAY={','function updateShiftKey()'),
  slice('/* pointer handling:', '/* ============ NOTES FLOW'),
  slice("$('#qt').addEventListener('pointerdown'",'function acceptSuggestion(w)'),
  source.match(/\$\('#qt'\).addEventListener\('pointercancel'.*?;\n/)[0],
].join('\n');
class Element{
  constructor(){
    this.dataset={};this.style={};this.classes=new Set();this.children=[];
    this.events={};this.parts={};
    this.classList={add:(...s)=>s.forEach(x=>this.classes.add(x)),
      remove:(...s)=>s.forEach(x=>this.classes.delete(x)),
      contains:x=>this.classes.has(x),toggle:(x,b)=>b?this.classes.add(x):this.classes.delete(x)};
  }
  createSwitch(){
    const sw=new Element();sw.classList.add('hap-sw');sw.parent=this;
    sw.remove=()=>{if(this.switch===sw)this.switch=null};
    this.switch=sw;
  }
  set innerHTML(value){this.html=value;if(value.includes('class="hap-sw"'))this.createSwitch()}
  get innerHTML(){return this.html}
  insertAdjacentHTML(){this.createSwitch()}
  appendChild(e){e.parent=this;this.children.push(e)}
  querySelector(s){return s==='.hap-sw'?this.switch||null:(this.parts[s]||(this.parts[s]=new Element()))}
  closest(s){if(s==='.s'&&this.classes.has('s'))return this;return this.parent?.closest(s)||null}
  addEventListener(t,fn){this.events[t]=fn}
  setPointerCapture(id){this.capture=id}
  getBoundingClientRect(){return {left:0,top:0}}
}
function harness(width,height,haptics=true,api=false){
  const els=new Map(),get=s=>els.get(s)||els.set(s,new Element()).get(s);
  get('#kb').clientWidth=width;
  const typed=[],touches=[],vibrations=[],timers=new Map();let now=0,nextTimer=0;
  const c={presentationAuthorized:true,consentPending:null,S:{haptics,platform:'ios',kbRaise:0},mode:'abc',PT_ROWS:['qwertyuiop','asdfghjklç','zxcvbnm'],
    window:{innerWidth:width,innerHeight:height},document:{createElement:()=>new Element(),querySelectorAll:()=>[]},
    $:get,navigator:api?{vibrate:n=>{vibrations.push(n);return true}}:{},esc:s=>s,
    ICON:{shift:'shift',del:'del',enter:'enter'},updateShiftKey(){},layoutAboveKB(){},showPop(){},hidePop(){},
    qtWords:['Eu','O','A'],acceptSuggestion:w=>typed.push('suggest:'+w),
    insertChar:(ch,touch)=>{typed.push(ch);touches.push(touch)},doSpace:()=>typed.push(' '),doReturn:()=>typed.push('\n'),
    doShift:()=>typed.push('shift'),doDelete:word=>typed.push(word?'delWord':'del'),
    doMode:()=>{typed.push('mode');run("mode=mode==='abc'?'num':'abc';buildKB()")},
    doMode2:()=>{typed.push('mode2');run("mode=mode==='num'?'sym':'num';buildKB()")},
    setTimeout(fn,delay){let id=++nextTimer;timers.set(id,{fn,at:now+delay});return id},
    clearTimeout:id=>timers.delete(id)
  };
  vm.createContext(c);
  const run=s=>vm.runInContext(s,c);
  run(code+'\nbuildKB()');
  const keys=()=>run('KEYS'), type=t=>keys().find(k=>k.type===t);
  function send(kind,k,id=1,point=null){
    const sw=k.el.querySelector('.hap-sw'), target=sw||k.el;
    get('#keys').events[kind]({target,pointerId:id,pointerType:'touch',clientX:point?.x??(k.hx+k.hr)/2,clientY:point?.y??(k.hy+k.hb)/2});
    return target;
  }
  function advance(ms){
    const until=now+ms;
    while(true){const take=[...timers].filter(([,t])=>t.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!take)break;
      timers.delete(take[0]);now=take[1].at;take[1].fn()}
    now=until;
  }
  const active=()=>run('active.size');
  function tap(k,id=1,end='pointerup'){
    const target=send('pointerdown',k,id);
    assert.equal((haptics?target:get('#keys')).capture,id,'capture must stay on the actual control');
    send(end,k,id);send('lostpointercapture',k,id);
    assert.equal(active(),0);
  }
  return{c,run,keys,type,send,tap,active,advance,typed,touches,vibrations,get,timers};
}
// A touch point belongs to the accepted tap, even across cancellation,
// overlap, slides, or release of native pointer capture. It is relative to
// the current keyboard geometry and never changes the key itself.
for(const width of [320,375,390,414,430]){
 const a=harness(width,844),r=a.keys().find(k=>k.label==='r'),t=a.keys().find(k=>k.label==='t');
 const at=(k,dx,dy)=>({x:k.x+k.w/2+dx*(k.w+6),y:k.y+k.h/2+dy*(k.h+12)});
 a.send('pointerdown',t,1,at(t,-.375,.125));a.send('pointerup',t,1,at(t,-.375,.125));
 assert.equal(a.typed.at(-1),'t');assert.equal(a.touches.at(-1).x,-.375);assert.equal(a.touches.at(-1).y,.125);
 a.send('pointerdown',t,2,at(t,-.375,0));a.send('pointermove',r,2,at(r,.25,0));a.send('pointercancel',r,2,at(r,-.3,0));
 assert.equal(a.typed.at(-1),'r');assert.equal(a.touches.at(-1).x,.25);
 a.send('pointerdown',t,3,at(t,-.25,0));a.send('pointerdown',r,4,at(r,.25,0));a.send('pointerup',r,4,at(r,.25,0));
 assert.equal(a.touches.at(-2).x,-.25);assert.equal(a.touches.at(-1).x,.25);
 a.send('lostpointercapture',t,3);assert.equal(a.active(),0);assert.equal(a.run('activeTouch.size'),0);
}
// The ordinary note permits taps without producing coordinate evidence.
const ordinary=harness(390,844);ordinary.run('presentationAuthorized=false');
ordinary.tap(ordinary.keys().find(k=>k.label==='r'));
assert.equal(ordinary.typed.at(-1),'r');assert.equal(ordinary.touches.at(-1),null);
ordinary.run('consentPending="a"');const blockedKey=ordinary.keys().find(k=>k.label==='t');
ordinary.send('pointerdown',blockedKey,9);ordinary.send('pointerup',blockedKey,9);
assert.equal(ordinary.typed.length,1);assert.equal(ordinary.active(),0);

let regular=0,cancelled=0,overlapped=0,slides=0,transitions=0;
for(const width of [320,375,390,414,430]){
  const a=harness(width,844);
  for(let i=0;i<2000;i++){
    const candidates=a.keys().filter(k=>k.type==='char'),k=candidates[i%candidates.length];
    a.tap(k,i+1);assert.equal(a.typed.at(-1),k.label);regular++;
  }
  assert.equal(a.typed.length,2000);
  // Switches for shared physical positions must remain exactly the same DOM
  // objects, visible and on the same coordinates, through each layout switch.
  for(let i=0;i<200;i++){
    for(const type of ['mode','mode2','mode2','mode']){
      const k=a.type(type),oldSwitch=k.el.querySelector('.hap-sw');
      const oldSlot=k.slot,coords=[k.hx,k.hr,k.hy,k.hb];
      const target=a.send('pointerdown',k,i+1);
      assert.equal(target,oldSwitch);
      const current=a.keys().find(x=>x.slot===oldSlot);
      assert.ok(current,'captured slot should remain in the next layout');
      assert.equal(current.el,k.el);
      assert.equal(current.el.querySelector('.hap-sw'),oldSwitch);
      assert.deepEqual([current.hx,current.hr,current.hy,current.hb],coords);
      assert.notEqual(current.el.style.display,'none');
      a.send('pointerup',current,i+1);a.send('lostpointercapture',current,i+1);
      assert.equal(a.active(),0);transitions++;
    }
  }
}
const a=harness(390,844);
for(let i=0;i<2000;i++){
  const k=a.keys()[i%20];a.tap(k,i+1,'pointercancel');assert.equal(a.typed.at(-1),k.label);cancelled++;
}
assert.equal(a.typed.length,2000);
for(let i=0;i<1500;i++){
  const k=a.keys()[i%20],j=a.keys()[(i+1)%20];
  a.send('pointerdown',k,1);a.send('pointerdown',j,2);
  a.send('pointerup',k,1);a.send('lostpointercapture',k,1);
  a.send('pointercancel',j,2);a.send('lostpointercapture',j,2);
  assert.deepEqual(a.typed.slice(-2),[k.label,j.label]);assert.equal(a.active(),0);overlapped+=2;
}
for(let i=0;i<1000;i++){
  const k=a.keys()[i%20],j=a.keys()[(i+1)%20];
  a.send('pointerdown',k);a.send('pointermove',j);a.send('pointerup',j);a.send('lostpointercapture',j);
  assert.equal(a.typed.at(-1),j.label);assert.equal(a.active(),0);slides++;
}
assert.equal(a.typed.length,cancelled+overlapped+slides);
const d=harness(390,844),del=d.type('del'),letter=d.keys()[0];
d.send('pointerdown',del,1);d.advance(650);
const before=d.typed.filter(x=>x.startsWith('del')).length;
d.send('pointerdown',letter,2);d.send('pointerup',letter,2);d.send('lostpointercapture',letter,2);
d.advance(1000);
const after=d.typed.filter(x=>x.startsWith('del')).length;
assert.ok(after>before,'unrelated finger release must not stop repeat');
d.send('pointerup',del,1);d.send('lostpointercapture',del,1);
d.advance(10000);assert.equal(d.typed.filter(x=>x.startsWith('del')).length,after);
assert.equal(d.timers.size,0);
d.send('pointerdown',del,1);d.run('resetKeyboardTouches()');d.advance(10000);
assert.equal(d.active(),0);assert.equal(d.timers.size,0);
const off=harness(390,844,false,true);
for(let i=0;i<500;i++){const k=off.keys()[i%20];assert.equal(k.el.querySelector('.hap-sw'),null);off.tap(k,i+1)}
assert.equal(off.vibrations.length,0);
off.c.S.haptics=true;off.run('syncPoolHaptics()');
assert.ok(off.keys().every(k=>k.el.querySelector('.hap-sw')));
off.c.S.haptics=false;off.run('syncPoolHaptics()');
assert.ok(off.keys().every(k=>!k.el.querySelector('.hap-sw')));
const on=harness(390,844,true,true);
for(let i=0;i<500;i++)on.tap(on.keys()[i%20],i+1,i%3?'pointerup':'pointercancel');
assert.equal(on.vibrations.length,500);
const suggestion=new Element();suggestion.classList.add('s');suggestion.dataset.i='0';suggestion.createSwitch();
on.get('#qt').events.pointerdown({target:suggestion.switch});on.get('#qt').events.pointerup({target:suggestion.switch});
assert.equal(on.vibrations.length,501);assert.equal(on.typed.at(-1),'suggest:Eu');
on.c.S.haptics=false;on.get('#qt').events.pointerdown({target:suggestion.switch});
assert.equal(on.vibrations.length,501);
const short=harness(375,480);
assert.equal(short.keys()[0].h,29);
assert.equal(short.keys().length,32);
const area=css.match(/#keys \.k>\.hap-sw,#qt \.s>\.hap-sw,#hapTest>\.hap-sw\{([^}]+)\}/)?.[1];
assert.ok(area&&area.includes('width:100%')&&area.includes('height:100%')&&area.includes('pointer-events:auto')&&area.includes('opacity:0'));
assert.ok(!area.includes('appearance:none'));
console.log(JSON.stringify({regular,cancelled,overlapped,slides,transitions,disabled:500,vibrationAPI:500,total:regular+cancelled+overlapped+slides+transitions+1000,deleteRepeat:{before,after},nativePhysicalVibration:'not measured'},null,2));
