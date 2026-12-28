let tracking={plans:[],history:[],live:false},filter='Todos',lastTracking='',trackingError=false
const stamp=t=>new Date(t).toLocaleString('es-UY',{timeZone:'America/Montevideo',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'})
const localDate=t=>new Date(t-10800000).toISOString().slice(0,16)
function openCase(i){mode=0;query='';choose(i)}
function trackingView(){
 if(!onlineDemo){$('detail').innerHTML='<section>Iniciá el servidor con Iniciar.cmd para acceder a los seguimientos.</section>';return}
 const {live,plans,history}=tracking
 const rows=cases.map((c,i)=>{
 const plan=plans.find(x=>x.id===c.id),recent=history.find(x=>x.id===c.id)
 const records=c.records||[],last=records.at(-1),prev=records.at(-2),delta=prev?last.total-prev.total:null
 const status=recent?.state||(plan?.active?'Programado':'Sin configurar')
 const next=!plan?'—':!plan.active?'Pausado':plan.live!==+live?'Reconfirmar modo':stamp(plan.due)
 if(filter!=='Todos'&&filter!==status)return ''
 return '<tr><td>'+btn(person(c),'openCase('+i+')','link')+'</td><td><span class="badge">'+status+'</span><br><small>'+(recent?recent.kind+' · '+stamp(recent.created):'')+'</small></td><td>'+next+'<br><small>'+(plan?'Cada '+plan.period+' días':'')+'</small></td><td>'+(last?'<b>'+last.total+'</b> / 27'+(delta===null?'':' · '+(delta>0?'+':'')+delta)+'<br><small>'+stamp(last.at)+'</small>':'—')+'</td><td>'+btn(plan?'Editar':'Programar','configure('+i+')')+'</td></tr>'
 }).join('')
 $('detail').innerHTML='<div class="row"><h1>Seguimientos</h1><small>PHQ-9 · Hora de Uruguay</small></div><p class="notice">'+(trackingError?'Sin conexión. Mostrando la última información disponible.':live?'SMTP habilitado · Los envíos saldrán por correo.':'Simulación · No salen correos. Abrí el formulario desde el historial para probar el recorrido.')+'</p><section><div class="row"><h2>Pacientes</h2><select aria-label="Filtrar por estado" onchange="filter=this.value;trackingView()">'+['Todos','Programado','Pendiente','Respondido','Sin respuesta','Error de envío','Sin configurar'].map(f=>'<option '+(f===filter?'selected':'')+'>'+f+'</option>').join('')+'</select></div><div class="scroll"><table><tr><th>Paciente</th><th>Último envío</th><th>Próximo envío</th><th>Último PHQ-9 · Δ</th><th></th></tr>'+ (rows||'<tr><td colspan="5">Sin coincidencias</td></tr>')+'</table></div><small>Δ compara las dos últimas respuestas recibidas. El historial simulado inicial queda fuera del cálculo.</small></section><section><h2>Historial de envíos</h2><div class="scroll"><table>'+history.map(r=>'<tr><td>'+esc(directory[r.id]||r.id)+'</td><td>'+stamp(r.created)+' · '+r.kind+'</td><td>'+r.state+(r.reminder?' · Recordatorio '+r.reminder:'')+'</td><td>'+(r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener">Abrir formulario ↗</a>':r.at?r.total+'/27 · '+stamp(r.at):'—')+'</td></tr>').join('')+'</table></div>'+(history.length?'':'<p>Acá aparecerán los envíos programados y los QR generados.</p>')+'</section>'
}
async function refreshTracking(){
 if(!onlineDemo||mode!==2&&!(mode<2&&tab===3))return
 try{
 const r=await fetch('/tracking',{signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error()
 const data=await r.json(),key=JSON.stringify(data)
 if(mode!==2&&!(mode<2&&tab===3))return
 if(trackingError||key!==lastTracking){trackingError=false;tracking=data;lastTracking=key;if(mode===2)trackingView();else render()}
 }catch{trackingError=true;if(mode===2)trackingView()}
}
async function configure(i){
 const id=cases[i].id,plan=tracking.plans.find(x=>x.id===id),live=tracking.live
 $('editor').innerHTML='Cargando…';modal.showModal()
 try{
 const r=await fetch('/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})
 const {email}=await r.json()
 $('editor').innerHTML='<div class="row"><h2>Seguimiento · '+person(cases[i])+' · '+id+'</h2>'+btn('Cerrar','modal.close()')+'</div><form id="planForm"><label>Correo de destino<input required type="email" id="address" autocomplete="off" placeholder="nombre@ejemplo.com" value="'+esc(email)+'"></label><div class="row"><label>Próximo envío · Uruguay<input id="due" required type="datetime-local" value="'+localDate(plan?.due||Date.now()+3600000)+'"></label><label>Frecuencia<br><select id="period">'+[7,14,28].map(n=>'<option value="'+n+'" '+((plan?.period??14)===n?'selected':'')+'>Cada '+n+' días</option>').join('')+'</select></label></div><label><input type="checkbox" id="remind" '+(plan?.remind===0?'':'checked')+'> Recordar a las 24 h si sigue pendiente</label><label><input type="checkbox" id="active" '+(plan?.active===0?'':'checked')+'> Programación activa</label><p>El enlace vence a las 72 h. Pausar cancela los enlaces de correo pendientes. El servidor debe permanecer encendido.</p>'+(live?'<label><input type="checkbox" id="confirmLive"> Confirmo el envío real a esta dirección</label>':'<p>Modo simulación · Usá un correo ficticio.</p>')+'<p role="alert" id="error"></p><div class="row"><button class="primary">Guardar</button><button name="now">Enviar ahora y programar</button></div></form><small>Demo sin diagnóstico ni atención de urgencias.</small>'
 $('planForm').onsubmit=async e=>{
 e.preventDefault()
 const active=$('active').checked,now=e.submitter?.name==='now',due=now?Date.now():Date.parse($('due').value+':00-03:00')
 if(now&&!active||active&&!now&&due<Date.now()||active&&live&&!$('confirmLive').checked){$('error').textContent='Verificá la fecha futura, la activación y la confirmación del envío.';return}
 const body={id,email:$('address').value.trim(),period:+$('period').value,remind:$('remind').checked,active,due,confirmLive:!!$('confirmLive')?.checked}
 for(const b of e.target.querySelectorAll('button'))b.disabled=true
 try{
 const result=await fetch('/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!result.ok)throw Error()
 cases[i].email=body.email;if(cases[i].buffers?.[6])cases[i].buffers[6].email=body.email;modal.close();await refreshTracking()
 }catch{$('error').textContent='No se pudo guardar. Revisá la dirección y la conexión.';for(const b of e.target.querySelectorAll('button'))b.disabled=false}
 }
 }catch{$('editor').innerHTML='No se pudo abrir la configuración.'+btn('Cerrar','modal.close()')}
}
