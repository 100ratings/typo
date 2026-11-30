// Native update implementation replaces only the web updater on the IPA
async function checkUpdates(autoApply=false){
  updateVersionUI('Verificando…');
  try{
    const result=await window.__notasRequest('check',{automatic:autoApply});
    remoteVersion=result.version;
    updateVersionUI();
    if(autoApply&&compareVersions(remoteVersion,VERSION)>0&&!window.__notasInteracted) await updateApp(true);
  }catch(_){updateVersionUI('Não foi possível verificar')}
}
async function updateApp(automatic=false){
  if(updateReloading||!remoteVersion||compareVersions(remoteVersion,VERSION)<=0)return;
  if(automatic&&window.__notasInteracted)return;
  updateVersionUI('Baixando atualização…');
  $('#updateBtn').disabled=true;
  try{
    const result=await window.__notasRequest('download',{version:remoteVersion});
    if((automatic&&(window.__notasInteracted||current!=='boot'&&current!=='notes'||text||pendingInputs.length))||(!automatic&&current!=='settings')){
      updateVersionUI('Atualização pronta');return;
    }
    updateReloading=true;
    const activated=await window.__notasRequest('activate',{version:result.version,automatic});
    if(!activated.activated){updateReloading=false;updateVersionUI('Atualização pronta');return}
    location.reload();
  }catch(_){updateReloading=false;updateVersionUI('Atualização não concluída, versão atual preservada')}
}
