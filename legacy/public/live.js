const onlineDemo=location.protocol==='http:'
function widget(){
 if(!onlineDemo)return '<section class="survey">Para recibir respuestas del celular, iniciá Pulso con Iniciar.cmd y abrí el panel local.</section>'
 const records=p.records||[]
 return '<section class="survey"><div class="row"><div><h3>PHQ-9 · Formulario móvil</h3><small id="sync">' +syncText+ '</small></div>'+btn('Generar QR','invite()')+'</div>'+records.slice().reverse().map((r,i)=>'<details '+(!i&&r.answers[8]?'open':'')+'><summary>'+new Date(r.at).toLocaleString('es-UY')+' · '+r.total+'/27 · Ver respuestas</summary>'+r.answers.map((a,j)=>'<p>'+ (j+1)+'. '+questions[j]+' · <b>'+options[a]+'</b></p>').join('')+'</details>').join('')+'</section>'
}
async function invite(){
 const id=p.id
 $('editor').innerHTML='<h2>Formulario móvil · '+esc(directory[id])+' · '+id+'</h2><p>Creando enlace…</p>'
 modal.showModal()
 try{
 const r=await fetch('/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})
 if(!r.ok)throw Error()
 const data=await r.json()
 if(!modal.open||!$('editor').querySelector('h2')?.textContent.startsWith('Formulario móvil'))return
 $('editor').innerHTML='<div class="row"><h2>Formulario móvil · '+esc(directory[id])+' · '+id+'</h2>'+btn('Cerrar','modal.close()')+'</div><p>'+(data.local?'Solo disponible en esta computadora.':'Escaneá desde un celular en la misma Wi-Fi privada.')+'</p><img style="display:block;margin:auto;max-width:100%" alt="QR del formulario" src="'+data.qr+'"><p>Un envío · 30 minutos. Generar otro QR invalida el anterior.</p><a target="_blank" rel="noopener" href="'+data.url+'">Probar en esta computadora ↗</a><p id="receipt" data-id="'+id+'">Esperando respuestas…</p><small>Solo datos ficticios. Red local sin cifrado. No diagnostica ni atiende urgencias.</small>'
 }catch{$('editor').innerHTML='<p>Error de conexión. Volvé a generar el enlace.</p>'+btn('Cerrar','modal.close()')}
}

let syncText='Conectando…'
async function syncPanel(){
 try{
 const r=await fetch('/results',{signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error()
 const results=await r.json()
 let changed=false
 cases.forEach((c,i)=>{
 const records=results[c.id]||[],latest=records.at(-1)
 if(c.records?.at(-1)?.at===latest?.at)return
 changed=true;c.records=records;c.seen=false
 if(latest&&$('receipt')?.dataset.id===c.id)$('receipt').textContent='✓ Respuestas recibidas'
 })
 if(mode===4||mode===3||mode===0&&tab===0){
 const v=calendar.version
 await loadSchedule()
 if(!modal.open&&v!==calendar.version)changed=true
 }
 if(changed)render()
 syncText='Conectado · Actualización automática'
 }catch{syncText='Sin conexión · Reintentando…'}
 if($('sync'))$('sync').textContent=syncText
 if(mode===2||mode<2&&tab===3)await refreshTracking()
 setTimeout(syncPanel,1500)
}

