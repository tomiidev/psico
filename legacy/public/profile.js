const sections=['Resumen','Historia clínica','Evoluciones','Seguimiento','Mapa de relaciones','Documentos','Datos personales']
const connected=typeof location!=='undefined'&&location.protocol==='http:'
const rawName=c=>directory[c.id]||c.id
function flash(text){
 const el=document.createElement('div');el.className='toast';el.role='status';el.textContent=text
 document.body.append(el);setTimeout(()=>el.remove(),4500)
}
async function postProfile(action,data,id){
 const response=await fetch('/profile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,...data})})
 if(!response.ok)throw Error()
 return response.json()
}
function registerCase(id,fields){
 let c=cases.find(x=>x.id===id)
 if(!c){
 c={id,fresh:true,q:[],is:[],time:'',draft:'',notes:[],seen:false,plan:'Completar el motivo de consulta y acordar los primeros objetivos.'}
 cases.push(c)
 }
 if(fields.name)directory[id]=fields.name
 Object.assign(c,fields)
 if(fields.notes)c.notes.forEach(n=>n.date=stamp(n.at))
 return c
}
async function boot(){
 if(!connected){render();return}
 try{
 const r=await fetch('/profiles')
 if(!r.ok)throw Error()
 for(const [id,fields] of Object.entries(await r.json()))registerCase(id,fields)
 await loadSchedule();render();syncPanel()
 }catch{$('detail').innerHTML='<section>No pudimos cargar las fichas. '+btn('Reintentar','boot()')+'</section>'}
}
function navigate(i){
 tab=i;render()
 if(i===3&&connected)refreshTracking()
}
function sheet(){
 const last=p.notes[0]?.date||(!p.fresh?'8 dic':'')
 return '<div class="row head"><div class="row">'+initials(p)+'<div><h1>'+person(p)+'</h1><small>'+p.id+' · '+nextLabel(p)+(last?' · Última evolución '+last:'')+'</small></div></div><div class="tools">'+btn('＋ Agendar sesión','bookSession()')+btn(p.draft?'Continuar nota':'＋ Nueva nota','edit()','primary')+'</div></div><div class="tabs">'+sections.map((s,i)=>btn(s,'navigate('+i+')',tab===i?'chosen':'')).join('')+'</div>'+(tab===0?patientAgenda():'')+[overview,clinical,historyView,personalTracking,mapView,documentsView,personal][tab]()
}
function overview(){
 const focus=p.clinical?.next||p.notes[0]?.body||p.clinical?.reason||p.plan
 const path=p.notes.find(n=>n.path)?.path||p.path
 const fromNote=!p.clinical?.next&&p.notes.length
 const title=fromNote?'Última evolución':!p.clinical?.next&&p.clinical?.reason?'Motivo de consulta':'Para retomar'
 const preview=path?'<div class="miniPath">'+path.map(t=>'<b>'+esc(t)+'</b>').join('<span>→</span>')+'</div>':'<p>Agregá una secuencia al revisar una evolución.</p>'
 const prompt='<div class="grid recap"><section><h3>'+title+'</h3><p class="entry">'+esc(focus)+'</p>'+btn(fromNote?'Ver evoluciones →':'Historia clínica →',fromNote?'navigate(2)':'navigate(1)','link')+'</section><section class="mapPreview"><h3>Mapa de relaciones</h3>'+preview+btn('Abrir mapa →','navigate(4)','link')+'</section></div>'
 if(p.fresh&&!p.records?.length&&(p.notes.length||p.clinical))return prompt+'<section><h2>Seguimiento</h2><p>Aún no hay respuestas del paciente.</p>'+btn('Abrir seguimiento','navigate(3)','primary')+'</section>'
 if(p.fresh&&!p.records?.length)return '<section><h2>Primeros pasos</h2><p>Podés empezar con una nota o registrar el motivo de consulta. Los datos de contacto son opcionales.</p><div class="row start">'+btn('Completar historia','navigate(1)','primary')+btn('Configurar seguimiento','navigate(3)')+'</div></section>'+prompt
 return prompt+summary()
}
function inputField(label,name,value='',type='text',extra=''){
 return '<label>'+label+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+extra+'></label>'
}
function identityFields(c){
 return inputField('Nombre y apellido','name',c?rawName(c):'','text','required maxlength="90" autocomplete="off"')+inputField('Correo para seguimientos · opcional','email',c?.email,'email','maxlength="254"')
}
function newPatient(){
 if(!connected){flash('Abrí el panel desde Iniciar.cmd para guardar pacientes.');return}
 $('editor').innerHTML='<div class="row"><h2>Nuevo paciente</h2>'+btn('Cerrar','modal.close()')+'</div><form onsubmit="saveFields(event,0)">'+identityFields()+'<p id="similar"></p><small>Usá datos ficticios. Crear la ficha no envía correos. Sin diagnóstico ni atención de urgencias.</small><div class="row actions"><button class="primary">Crear ficha</button><button name="note">Crear y escribir nota</button></div><p role="alert"></p></form>'
 modal.showModal()
 const field=$('editor').querySelector('input')
 field.focus()
 field.oninput=()=>{$('similar').textContent=cases.some(c=>normalizeName(rawName(c))===normalizeName(field.value.trim()))?'Ya existe una ficha con este nombre. Verificá si es la misma persona.':''}
}
function personal(){
 return '<section><h2>Datos personales</h2><p>Solo para identificar y contactar al paciente. Si cambiás el correo, se pausa su programación.</p><form onsubmit="saveFields(event,6)">'+identityFields(p)+'<div class="pair">'+inputField('Teléfono','phone',p.phone,'tel','maxlength="40"')+inputField('Fecha de nacimiento','birth',p.birth,'date','max="'+new Date().toISOString().slice(0,10)+'"')+'</div>'+submitFields()+'</form></section>'
}
function submitFields(){return '<div class="row"><button class="primary">Guardar cambios</button><small role="alert"></small></div>'}
function clinical(){
 const fields={reason:'Motivo de consulta',background:'Antecedentes relevantes',goals:'Objetivos acordados',next:'Para retomar en la próxima sesión'}
 return '<section><h2>Historia clínica</h2><p>Completá solo lo relevante. Lo que escribas en el último campo aparecerá en el resumen.</p><form onsubmit="saveFields(event,1)" class="clinical">'+Object.entries(fields).map(([key,label])=>'<label>'+label+'<textarea maxlength="10000" name="'+key+'">'+esc(p.clinical?.[key]||'')+'</textarea></label>').join('')+submitFields()+'</form></section>'
}
async function saveFields(e,kind){
 e.preventDefault()
 const form=e.target,c=p,fields=Object.fromEntries(new FormData(form)),note=e.submitter?.name==='note'
 for(const key in fields)fields[key]=fields[key].trim()
 const error=form.querySelector('[role=alert]')
 if(kind!==1&&!fields.name){error.textContent='Ingresá un nombre.';return}
 if(kind===0)Object.assign(fields,{birth:'',phone:''})
 const buttons=form.querySelectorAll('button')
 buttons.forEach(b=>b.disabled=true)
 try{
 const {id,paused}=await postProfile(kind===0?'create':kind===1?'clinical':'personal',fields,c?.id)
 const saved=registerCase(id,kind===1?{clinical:fields}:fields)
 if(!kind){modal.close();go(cases.indexOf(saved));if(note)edit()}
 else if(c===p&&tab===kind){if(c.buffers)delete c.buffers[kind];render()}
 flash(paused?'Datos guardados. Seguimiento pausado.':kind?'Cambios guardados':'Ficha creada')
 }catch{error.textContent='No se pudo guardar. Revisá los datos y la conexión.'}
 finally{buttons.forEach(b=>b.disabled=false)}
}
function personalTracking(){
 if(!connected)return '<section>Iniciá el panel local para programar envíos.</section>'
 const plan=tracking.plans.find(x=>x.id===p.id),rows=tracking.history.filter(x=>x.id===p.id)
 return '<section><div class="row"><h2>PHQ-9 por correo</h2>'+btn(plan?'Editar programación':'Programar correo','configure('+cases.indexOf(p)+')','primary')+'</div><p>'+(plan?(plan.active?(plan.live===+tracking.live?'Próximo envío '+stamp(plan.due)+' · Cada '+plan.period+' días':'Reconfirmar modo'):'Envíos pausados'):'Sin programación')+'</p><small>'+(trackingError?'Sin conexión':tracking.live?'SMTP activo':'Simulación · No salen correos')+'</small>'+rows.map(r=>'<p>'+stamp(r.created)+' · '+r.kind+' · '+r.state+(r.url?' · <a target="_blank" rel="noopener" href="'+esc(r.url)+'">Abrir formulario</a>':'')+'</p>').join('')+'</section>'+widget()
}
function documentsView(){
 return '<section><h2>Documentos</h2><p>PDF de hasta 5 MB. Usá solo documentos ficticios sin identificadores.</p><label class="upload">Adjuntar PDF<input type="file" accept=".pdf,application/pdf" onchange="uploadPDF(this)"></label><p role="alert" id="uploadStatus"></p>'+(p.docs?.map(d=>'<div class="row file"><div>'+esc(d.title)+'<br><small>'+stamp(d.at)+'</small></div><a download="documento.pdf" href="/file/'+p.id+'/'+d.num+'">Descargar</a></div>').join('')||'<p>Todavía no hay documentos.</p>')+'</section>'
}
async function uploadPDF(input){
 const c=p,file=input.files[0],status=$('uploadStatus')
 if(!file)return
 input.disabled=true;status.textContent='Guardando…'
 try{
 if(file.size>5242880)throw Error()
 const base64=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(file)})
 const doc=await postProfile('document',{title:file.name,base64},c.id)
 ;(c.docs??=[]).unshift(doc)
 if(p===c&&tab===5)render()
 flash('Documento adjuntado')
 }catch{status.textContent='No se pudo guardar. Verificá que sea un PDF de hasta 5 MB.';input.disabled=false;input.value=''}
}
function restoreFields(){
 if(typeof document.querySelectorAll!=='function'||![1,6].includes(tab))return
 const form=$('detail').querySelector('form')
 if(!form)return
 const c=p,key=tab
 c.buffers??={}
 const warn=()=>form.querySelector('[role=alert]').textContent='Borrador · Guardá antes de recargar'
 if(c.buffers[key]){
 for(const [name,value] of Object.entries(c.buffers[key]))form.elements.namedItem(name).value=value
 warn()
 }
 form.oninput=()=>{c.buffers[key]=Object.fromEntries(new FormData(form));warn()}
}
