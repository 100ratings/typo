// Native-only adapter, injected before the existing web application
(() => {
  'use strict';
  const bridge = window.webkit?.messageHandlers?.notas;
  if (!bridge) return;
  let next = 0;
  const pending = new Map();
  window.__notasInteracted = false;
  window.__notasReply = (id, result) => {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    if (result.ok) p.resolve(result);
    else p.reject(new Error(result.error || 'Operação indisponível'));
  };
  window.__notasRequest = (op, args = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Tempo limite excedido'));
    }, 45000);
    pending.set(id, {resolve,reject,timer});
    try { bridge.postMessage({op,id,...args}); }
    catch (e) { clearTimeout(timer);pending.delete(id);reject(e); }
  });
  window.__notasHapticLevels = true;
  window.__notasPulse = (ms,level) => { try { bridge.postMessage({op:'haptic',ms,...(['subtle','natural','marked'].includes(level)?{level}:{})}); } catch (_) {} };
  const mark = e => {
    if (!e.isTrusted || window.__notasInteracted) return;
    window.__notasInteracted = true;
    bridge.postMessage({op:'interaction'});
  };
  for (const type of ['pointerdown','touchstart','keydown']) document.addEventListener(type,mark,{capture:true,passive:true});
  let geometry = {top:0,bottom:0,left:0,right:0,height:0};
  const applyGeometry = () => {
    const root = document.documentElement;
    if (!root) return;
    for (const edge of ['top','bottom','left','right']) root.style.setProperty('--notas-safe-'+edge,geometry[edge]+'px');
    if (geometry.height > 0) root.style.setProperty('--notas-native-height',geometry.height+'px');
  };
  window.__notasGeometry = (g) => {
    const changed = Object.keys(geometry).some(k => Math.abs(geometry[k]-(g[k]||0))>.5);
    geometry = g; applyGeometry();
    if (changed && document.readyState !== 'loading') window.dispatchEvent(new Event('resize'));
  };
  window.__notasApplyGeometry = applyGeometry;
  document.addEventListener('DOMContentLoaded',applyGeometry,{once:true});
  window.__notasReady = () => new Promise(resolve => {
    const started = performance.now();
    let prev = null, count = 0;
    const measure = () => {
      applyGeometry();
      const els = ['#notes','#notes .nav','#kb','#fmt'];
      const dims = [innerWidth,innerHeight,...Object.values(geometry), ...els.flatMap(s=>{
        const b=document.querySelector(s)?.getBoundingClientRect();return b?[b.x,b.y,b.width,b.height]:[0,0,0,0];
      })];
      const same=prev&&dims.every((n,i)=>Math.abs(n-prev[i])<.5);
      count=same?count+1:0; prev=dims;
      if((count>=2&&geometry.height>0)||performance.now()-started>=350){
        bridge.postMessage({op:'ready'});resolve();
      }else requestAnimationFrame(measure);
    };
    requestAnimationFrame(measure);
  });
})();
