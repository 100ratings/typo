const vm=require('node:vm'), assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const source=fs.readFileSync(path.join(root,'adapter.js'),'utf8');
const updates=fs.readFileSync(path.join(root,'updates.js'),'utf8');
async function tick(){await new Promise(r=>setImmediate(r))}
async function testBridge(){
 let messages=[], handler={}, css={}, size={x:16,y:49,width:396,height:48}, count=0, ts=0;
 const context={document:{documentElement:{style:{setProperty(k,v){css[k]=v}}},readyState:'complete',addEventListener(e,fn){handler[e]=fn},querySelector:()=>({getBoundingClientRect:()=>size})},webkit:{messageHandlers:{notas:{postMessage(m){messages.push(m)}}}},performance:{now:()=>ts},requestAnimationFrame:fn=>setImmediate(()=>{ts+=16;fn()}),setTimeout,clearTimeout,innerHeight:926,innerWidth:428,Event:class{},dispatchEvent(){count++}};context.window=context;vm.createContext(context);vm.runInContext(source,context);
 context.__notasGeometry({top:47,bottom:34,left:0,right:0,height:926});
 assert.equal(css['--notas-safe-top'],'47px');assert.equal(css['--notas-safe-bottom'],'34px');assert.equal(count,1);
 await context.__notasReady();assert(messages.some(m=>m.op==='ready'));
 context.__notasPulse(8);context.__notasPulse(20);assert.deepEqual(messages.filter(m=>m.op==='haptic').map(m=>m.ms),[8,20]);
 assert.equal(context.__notasHapticLevels,true);
 for(const level of ['subtle','natural','marked']){context.__notasPulse(8,level);assert.equal(messages.at(-1).level,level);context.__notasPulse(20,level);assert.equal(messages.at(-1).level,level)}
 context.__notasPulse(12,'invalid');assert.equal(messages.at(-1).level,undefined);
 handler.pointerdown({isTrusted:false});assert.equal(context.__notasInteracted,false);
 handler.touchstart({isTrusted:true});handler.pointerdown({isTrusted:true});assert.equal(context.__notasInteracted,true);assert.equal(messages.filter(m=>m.op==='interaction').length,1);
 const req=context.__notasRequest('copy',{link:'test'});const id=messages.at(-1).id;context.__notasReply(id,{ok:true});await req;
 const err=context.__notasRequest('check');context.__notasReply(messages.at(-1).id,{ok:false,error:'offline'});await assert.rejects(err,/offline/);
}
async function scenario({auto=true,remote='1.0.24',click=false,clickAfter=false,leave=false,failed=false,offline=false,deny=false}={}){
 let calls=[],states=[],reloaded=0,resolveDownload, pending;
 let context={remoteVersion:null,VERSION:'1.0.23',updateReloading:false,current:auto?'notes':'settings',text:'',pendingInputs:[],compareVersions:(a,b)=>a.localeCompare(b,undefined,{numeric:true}),updateVersionUI:s=>states.push(s),$(){return{}},location:{reload(){reloaded++}},__notasInteracted:click,__notasRequest(op,args){calls.push(op);if(op==='check')return offline?Promise.reject(Error()):Promise.resolve({ok:true,version:remote});if(op==='download')return new Promise((resolve,reject)=>{resolveDownload=()=>failed?reject(Error()):resolve({version:remote})});if(op==='activate')return Promise.resolve({activated:!deny})}};
 context.window=context;vm.createContext(context);vm.runInContext(updates,context);pending=context.checkUpdates(auto);await tick();
 if(!auto&&!offline){pending=context.updateApp(false);await tick()}
 if(resolveDownload){if(clickAfter)context.__notasInteracted=true;if(leave)context.current='notes';resolveDownload()}
 await pending;
 return {calls,states,reloaded,context};
}
(async()=>{
 await testBridge();
 assert.equal((await scenario()).reloaded,1);
 assert.deepEqual((await scenario({remote:'1.0.23'})).calls,['check']);
 assert.deepEqual((await scenario({click:true})).calls,['check']);
 assert.deepEqual((await scenario({clickAfter:true})).calls,['check','download']);
 assert.equal((await scenario({failed:true})).reloaded,0);
 assert.equal((await scenario({offline:true})).reloaded,0);
 assert.equal((await scenario({auto:false})).reloaded,1);
 assert.equal((await scenario({auto:false,leave:true})).reloaded,0);
 assert.equal((await scenario({deny:true})).reloaded,0);
 console.log('Native bridge: geometry, first paint, haptics, single interaction message, request success/failure, 9 update scenarios passed');
})().catch(e=>{console.error(e);process.exit(1)});

// The settings regression fixture models browsers without the native adapter.
