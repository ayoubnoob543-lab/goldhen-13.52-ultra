(()=>{'use strict';const KEY='gh-ultra-tests-v1',RUN_KEY='gh-ultra-runlogs-v1',HOST_KEY='gh-ultra-hostlogs-v1',CFG_KEY='gh-ultra-sync-config-v1';const $=id=>document.getElementById(id);let logs=[];try{logs=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(logs))logs=[]}catch{logs=[]}
const save=()=>{localStorage.setItem(KEY,JSON.stringify(logs));render()};
function render(){const ok=logs.filter(x=>x.result==='success').length,fail=logs.filter(x=>x.result==='failure').length,total=logs.length,rate=total?Math.round(ok/total*100):0;$('attempts').textContent=total;$('success').textContent=ok;$('fails').textContent=fail;$('rate').style.width=rate+'%';$('rateText').textContent='Tasa de éxito: '+(total?rate+'%':'—');$('loglist').innerHTML=total?logs.slice().reverse().map(x=>'<div class="logrow"><time>'+new Date(x.time).toLocaleString()+'</time><b class="'+(x.result==='success'?'ok':'bad')+'">'+(x.result==='success'?'GOLDHEN ACTIVADO':'FALLO / CRASH')+'</b><small></small><span>'+escapeHtml(x.note||'Sin nota')+'</span></div>').join(''):'<div class="empty">Todavía no hay registros.</div>'}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderAuto(){
const runs=readArray(RUN_KEY),hosts=readArray(HOST_KEY),rows=[];
runs.slice().reverse().forEach(r=>{
const label={success:'PAYLOAD EJECUTADO · VERIFICAR CONSOLA',primitive_only:'FASE 1 OK',already_loaded:'SESIÓN YA MARCADA · NO SE REPITE',kernel_root_unverified:'ROOT DETECTADO · GOLDHEN SIN VERIFICAR',failure:'FALLO',retry:'REINTENTO',exception:'EXCEPCIÓN',running:'EN CURSO',watchdog_timeout:'TIMEOUT'}[r.outcome]||String(r.outcome||'RUN');
const events=(r.events||[]).slice(-10).map(e=>escapeHtml(e.elapsedMs+'ms · '+e.tag+(e.detail?' · '+e.detail:''))).join(' | ');
const p1=(r.events||[]).find(e=>e.tag==='PRIMITIVE-OK'||e.tag==='PRIMITIVE-ONLY');
const p1match=p1&&String(p1.detail||'').match(/ms=(\d+)/);
const p1ms=p1match?Number(p1match[1]):null;
const p1text=p1ms==null?'fase 1 n/d':('fase 1 '+p1ms+' ms / 4000 ms '+(p1ms<=4000?'✓':'×'));
rows.push('<div class="logrow"><time>'+escapeHtml(r.startedAt||'')+'</time><b class="'+((r.outcome==='success'||r.outcome==='already_loaded'||r.outcome==='primitive_only')?'ok':'bad')+'">'+label+'</b><span>FW '+escapeHtml(r.firmware||'?')+' · '+escapeHtml(r.durationMs||0)+' ms · '+(r.hostToChainMs==null?'inicio n/d':('host→JS '+r.hostToChainMs+' ms'))+' · '+escapeHtml(p1text)+' · '+((r.events||[]).length)+' eventos</span><small>'+events+'</small></div>');
});
hosts.slice().reverse().slice(0,12).forEach(e=>rows.push('<div class="logrow"><time>'+escapeHtml(e.time||'')+'</time><b>'+escapeHtml(e.tag||'HOST')+'</b><span>'+escapeHtml(e.detail||'')+'</span></div>'));
$('autologlist').innerHTML=rows.length?rows.join(''):'<div class="empty">Todavía no hay ejecuciones automáticas registradas.</div>';
}
function readArray(key){try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return[]}}
function exportAll(){
const payload={app:'GOLDHEN ULTRA',firmware:'13.52',exportedAt:new Date().toISOString(),manualLogs:logs,exploitRuns:readArray(RUN_KEY),hostEvents:readArray(HOST_KEY)};
const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
a.href=url;a.download='goldhen-ultra-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function add(result){const note=$('note').value.trim();logs.push({time:new Date().toISOString(),result,note,firmware:'13.52',source:'manual'});$('note').value='';$('state').textContent=result==='success'?'Activación confirmada por el usuario':'Fallo registrado';$('stateHint').textContent='Registro manual · '+new Date().toLocaleTimeString();save()}
$('ok').addEventListener('click',()=>add('success'));$('fail').addEventListener('click',()=>add('failure'));$('test').addEventListener('click',()=>{logs.push({time:new Date().toISOString(),result:'attempt',note:$('note').value.trim(),firmware:'13.52',source:'manual'});$('note').value='';$('state').textContent='Prueba iniciada';$('stateHint').textContent='Abre G2All y registra el resultado al terminar.';save()});
$('launch').addEventListener('click',()=>{logs.push({time:new Date().toISOString(),result:'launch',note:'G2All abierto desde GOLDHEN ULTRA',firmware:'13.52',source:'manual'});save()});
$('export').addEventListener('click',exportAll);$('exportAll').addEventListener('click',exportAll);
try{const cfg=JSON.parse(localStorage.getItem(CFG_KEY)||'{}');$('logEndpoint').value=cfg.endpoint||'';$('logKey').value=cfg.key||''}catch{}
$('syncGithub').addEventListener('click',async()=>{
const endpoint=$('logEndpoint').value.trim(),key=$('logKey').value.trim(),status=$('syncStatus');
if(endpoint.indexOf('https://')!==0||!key){status.textContent='Introduce el endpoint HTTPS y la clave del Worker.';return}
localStorage.setItem(CFG_KEY,JSON.stringify({endpoint,key}));status.textContent='Subiendo diagnóstico…';
try{
const compactRuns=readArray(RUN_KEY).slice(-5).map(r=>Object.assign({},r,{events:(r.events||[]).slice(-40)}));
const payload={schema:1,id:'bundle-'+Date.now().toString(36),firmware:'13.52',exportedAt:new Date().toISOString(),manualLogs:logs.slice(-40),exploitRuns:compactRuns,hostEvents:readArray(HOST_KEY).slice(-50)};
const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(payload)});
if(!res.ok)throw new Error('HTTP '+res.status+' '+(await res.text()).slice(0,180));
status.textContent='Logs enviados a GitHub correctamente.';
}catch(e){status.textContent='No se pudo subir: '+e.message}
});
$('clear').addEventListener('click',()=>{if(confirm('¿Borrar todo el historial guardado en este navegador?')){logs=[];save();$('state').textContent='Sin verificar';$('stateHint').textContent='Abre G2All y registra el resultado manualmente.'}});
$('sync').textContent='Historial manual local · el diagnóstico G2All se guarda automáticamente.';render();renderAuto();window.addEventListener('storage',renderAuto)})();