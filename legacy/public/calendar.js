let calendar={version:0,rows:[]},dayCursor,booking=null
const DAY=86400000,MIN=60000
const uy=t=>new Date(t-10800000).toISOString()
const ymd=t=>uy(t).slice(0,10)
const hm=t=>uy(t).slice(11,16)
const midnight=d=>Date.parse(d+'T00:00:00-03:00')
const today=()=>midnight(ymd(Date.now()))
const dayName=(t,long=false)=>new Date(t).toLocaleDateString('es-UY',{timeZone:'America/Montevideo',weekday:long?'long':'short',day:'numeric',month:long?'long':'short',year:long?'numeric':undefined})
const onDay=t=>calendar.rows.filter(r=>ymd(r.start)===ymd(t))
const upcoming=c=>calendar.rows.filter(r=>r.id===c.id&&r.start+r.minutes*MIN>Date.now())
const labelTime=t=>(ymd(t)===ymd(Date.now())?'Hoy':dayName(t))+' · '+hm(t)
const nextLabel=c=>{const r=upcoming(c)[0];return r?labelTime(r.start):'Sin próxima sesión'}
const clientFor=r=>cases.find(c=>c.id===r.id)||{id:r.id}
const periodLabel=n=>({7:'Semanal',14:'Cada 2 semanas',28:'Cada 4 semanas'}[n]||'Consulta única')
const futureRows=r=>r.series?calendar.rows.filter(x=>x.series===r.series&&x.seq>=r.seq):[r]
async function loadSchedule(){
 if(!connected)return
 const res=await fetch('/calendar')
 if(!res.ok)throw Error()
 const data=await res.json()
 if(data.version>calendar.version)calendar=data
}
function showDay(t){
 if(!Number.isFinite(t))return
 dayCursor=t;mode=4;query='';render()
}
function appointmentRow(r,patient=false){
 const c=clientFor(r),idx=cases.indexOf(c),ended=r.start+r.minutes*MIN<=Date.now()
 const title=patient?dayName(r.start,true):idx>=0?btn(person(c),'go('+idx+')','link'):esc(r.id)
 return '<div class="visit '+(ended?'elapsed':'')+'"><div class="timebox">'+hm(r.start)+'<small>'+hm(r.start+r.minutes*MIN)+'</small></div><div class="visitTitle">'+title+'<small>'+r.minutes+' min · '+periodLabel(r.period)+(ended?' · Pasada':'')+'</small></div><div class="tools">'+(!patient&&idx>=0?btn('Nota','go('+idx+');edit()','link'):'')+(ended?'':btn('Reagendar','bookSession('+r.num+')')+btn('Cancelar','cancelSession('+r.num+')','danger'))+'</div></div>'
}
function calendarView(){
 const d=dayCursor??today(),monday=d-((new Date(d).getUTCDay()+6)%7)*DAY,rows=onDay(d)
 const week=Array.from({length:7},(_,i)=>{
 const t=monday+i*DAY,n=onDay(t).length
 return btn('<small>'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]+'</small><b>'+new Date(t).getUTCDate()+'</b><small>'+ (n?n+' cita'+(n===1?'':'s'):'Libre')+'</small>','showDay('+t+')',(t===d?'picked ':'')+(t===today()?'current':''))
 }).join('')
 $('detail').innerHTML='<div class="row"><div><h1>Agenda</h1><p>Hora de Uruguay · '+dayName(d,true)+'</p></div>'+btn('＋ Agendar sesión','bookSession(0,true)','primary')+'</div><section class="planner"><div class="row"><div class="tools">'+btn('‹','showDay('+(d-7*DAY)+')')+btn('Hoy','showDay(today())')+btn('›','showDay('+(d+7*DAY)+')')+'</div><input aria-label="Ir a fecha" type="date" value="'+ymd(d)+'" min="2000-01-01" max="2099-12-31" onchange="showDay(midnight(this.value))"></div><div class="week">'+week+'</div><h2>'+rows.length+' '+(rows.length===1?'sesión':'sesiones')+'</h2>'+rows.map(r=>appointmentRow(r)).join('')+(rows.length?'':'<p>No hay consultas agendadas para este día.</p>')+'</section>'
}
function patientAgenda(){
 const rows=upcoming(p)
 if(!rows.length)return ''
 return '<section class="appointments"><small>Próxima sesión</small>'+appointmentRow(rows[0],true)+(rows.length>1?'<details><summary>Ver '+(rows.length-1)+' más</summary>'+rows.slice(1).map(r=>appointmentRow(r,true)).join('')+'</details>':'')+'</section>'
}
function suggest(d,minutes,skip=[],offsets=[0]){
 const free=[]
 for(let t=d+8*60*MIN;t+minutes*MIN<=d+20*60*MIN;t+=30*MIN){
 if(t<=Date.now()||offsets.some(delta=>calendar.rows.some(r=>!skip.includes(r.num)&&t+delta<r.start+r.minutes*MIN&&t+delta+minutes*MIN>r.start)))continue
 free.push(t)
 }
 return free
}
function pickSlot(t){$('sessionDate').value=ymd(t);$('sessionTime').value=hm(t);bookingPreview()}
function bookingPreview(){
 const d=midnight($('sessionDate').value),m=+$('minutes').value,r=booking.row
 const repeat=+$('repeat')?.value||0
 if($('repeat')){$('repeatCount').hidden=!repeat;$('count').disabled=!repeat}
 if(!Number.isFinite(d)||m<10||m>240)return
 const future=$('scope')?.value==='future'
 const affected=r?(future?futureRows(r):[r]):[]
 const size=repeat?Math.min(52,Math.max(1,Math.floor(+$('count').value))):1
 const offsets=r?affected.map(x=>x.start-r.start):Array.from({length:size},(_,i)=>i*repeat*DAY)
 $('slotTitle').textContent=offsets.length>1?'Horarios libres en todas las fechas':'Horarios libres para ese día'
 const slots=suggest(d,m,affected.map(x=>x.num),offsets)
 const time=$('sessionTime').value
 const start=Date.parse(ymd(d)+'T'+time+':00-03:00')
 const count=repeat?+$('count').value:1
 $('slots').innerHTML=slots.length?slots.slice(0,6).map(t=>btn(hm(t),'pickSlot('+t+')',t===start?'chosen':'')).join(''):'Sin sugerencias entre las 8 y las 20 h.'
 const end=r?start+affected.at(-1).start-r.start:start+(count-1)*repeat*DAY
 const n=r?affected.length:count
 $('bookingInfo').textContent=Number.isFinite(start)&&n>0&&n<=52?(n===1?'Una sesión':n+' sesiones · Última el '+dayName(end,true))+' · '+hm(start)+' a '+hm(start+m*MIN):''
 $('bookingError').textContent=''
}
function scopeSelect(r){
 const n=r?futureRows(r).length:0
 return n>1?'<label>Aplicar a<select id="scope"><option value="one">Solo esta sesión</option><option value="future">Esta y las siguientes ('+n+')</option></select></label>':''
}
function bookingDialog(title,fields,button,danger=false){
 $('editor').innerHTML='<div class="row"><h2>'+title+'</h2>'+btn('Cerrar','modal.close()')+'</div><form id="booking">'+fields+'<p role="alert" id="bookingError"></p><button class="'+(danger?'destructive':'primary')+'" type="submit">'+button+'</button></form><small>Hora de Uruguay · Sin avisos automáticos al paciente. Demo sin diagnóstico ni atención de urgencias.</small>'
 $('booking').onsubmit=e=>{e.preventDefault();commitBooking()}
 modal.showModal()
}
function bookSession(num=0,fromDay=false){
 if(!connected){flash('Iniciá Pulso desde Iniciar.cmd para agendar.');return}
 const r=calendar.rows.find(x=>x.num===num),c=r?clientFor(r):p
 booking={action:r?'move':'create',id:c?.id,row:r,revision:calendar.version}
 let d=Math.max(today(),fromDay?dayCursor??today():today())
 const m=r?.minutes||50
 let start=r?.start||suggest(d,m)[0]
 if(!start){d+=DAY;start=suggest(d,m)[0]||d+9*60*MIN}
 const who=fromDay?'<label>Paciente<select id="sessionPatient" required><option value="">Elegí un paciente</option>'+cases.map(x=>'<option value="'+x.id+'">'+person(x)+' · '+x.id+'</option>').join('')+'</select></label>':'<p><b>'+person(c)+'</b> · '+c.id+'</p>'
 bookingDialog(r?'Reagendar sesión':'Agendar sesión',who+(r?'<p>Actual · '+labelTime(r.start)+'</p>':'')+'<div class="sessionFields"><label>Fecha<input type="date" id="sessionDate" min="'+ymd(today())+'" max="2099-12-31" value="'+ymd(start)+'" required></label><label>Hora<input type="time" id="sessionTime" value="'+hm(start)+'" required></label><label>Minutos<input type="number" id="minutes" value="'+m+'" min="10" max="240" required></label></div><small id="slotTitle">Horarios libres para ese día</small><div class="tools" id="slots"></div>'+(r?scopeSelect(r):'<div class="pair"><label>Repetición<select id="repeat"><option value="0">No se repite</option><option value="7">Semanal</option><option value="14">Cada 2 semanas</option><option value="28">Cada 4 semanas</option></select></label><label id="repeatCount" hidden>Total de sesiones<input id="count" type="number" min="2" max="52" value="4"></label></div>')+'<p id="bookingInfo"></p>',r?'Guardar cambio':'Confirmar reserva')
 $('booking').oninput=bookingPreview
 bookingPreview()
}
function cancelSession(num){
 const row=calendar.rows.find(r=>r.num===num)
 booking={row,id:row.id,action:'cancel',revision:calendar.version}
 bookingDialog('Cancelar sesión','<p><b>'+person(clientFor(row))+'</b> · '+labelTime(row.start)+'</p>'+scopeSelect(row)+'<p>El horario quedará libre. Se conservarán las notas y la historia clínica.</p>','Confirmar cancelación',true)
}
async function commitBooking(restore){
 const b=restore||booking
 const data={action:b.action,id:b.id,revision:b.revision,num:b.row?.num,undo:b.undo}
 if(!restore){
 data.scope=$('scope')?.value||'one'
 if(b.action!=='cancel'){
 data.id=$('sessionPatient')?.value||b.id
 data.start=Date.parse($('sessionDate').value+'T'+$('sessionTime').value+':00-03:00')
 data.minutes=+$('minutes').value
 data.period=+$('repeat')?.value||0
 data.count=data.period?+$('count').value:1
 }
 $('booking').querySelector('[type=submit]').disabled=true
 }
 try{
 const response=await fetch('/calendar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!response.ok)throw Error()
 const result=await response.json()
 calendar={rows:result.rows,version:result.version}
 if(result.error){
 const msg=result.error+(result.conflict?' '+dayName(result.conflict.start,true)+' · '+hm(result.conflict.start)+' a '+hm(result.conflict.start+result.conflict.minutes*MIN):'')
 if(restore)flash(msg)
 else{b.revision=result.version;$('bookingError').textContent=msg}
 return
 }
 if(!restore)modal.close()
 if(mode===4&&data.start)dayCursor=midnight(ymd(data.start))
 render()
 if(result.undo){
 const toast=document.createElement('div');toast.className='toast tools';toast.role='status'
 toast.textContent=result.affected===1?'Sesión cancelada':result.affected+' sesiones canceladas'
 const undo=document.createElement('button');undo.textContent='Deshacer'
 undo.onclick=()=>{toast.remove();commitBooking({action:'restore',undo:result.undo,id:data.id,revision:result.version})}
 toast.append(undo);document.body.append(toast);setTimeout(()=>toast.remove(),12000)
 }else flash(restore?'Reserva restaurada':result.affected===1?'Sesión guardada':result.affected+' sesiones guardadas')
 }catch{if(restore)flash('No se pudo restaurar. Revisá la agenda.');else $('bookingError').textContent='No pudimos confirmar. Revisá la conexión y la agenda.'}
 finally{if(!restore&&$('booking'))$('booking').querySelector('[type=submit]').disabled=false}
}
