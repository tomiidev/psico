const directory={
 'PAC-014':'Lucía Pereira','PAC-028':'Martín Silva','PAC-037':'Valentina Castro',
 'PAC-042':'Joaquín Méndez','PAC-056':'Camila Rodríguez','PAC-063':'Diego Fernández'
}
const person=c=>esc(rawName(c))
const normalizeName=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const matches=c=>normalizeName(rawName(c)+' '+c.id).includes(normalizeName(query))
const initials=c=>'<span class="portrait shade'+cases.indexOf(c)+'">'+esc(rawName(c).split(/\s+/).slice(0,2).map(x=>x[0]).join(''))+'</span>'
const statusFor=c=>c.records?.some(r=>r.answers[8])&&pending(c)?'Revisar ítem 9':c.draft?'Borrador en curso':pending(c)?(c.records?.length?'Nueva respuesta':c.is[11]==null?'Faltan registros':'Cambio por revisar'):c.notes.length?'Nota confirmada':c.seen?'Revisado':c.fresh?'Sin mediciones':'Al día'
let group='Todos',compactPatients=false
const patientFilters=[
 ['Todos',()=>true],
 ['Por revisar',c=>pending(c)],
 ['Con borrador',c=>!!c.draft]
]
function clearPatients(){
 group='Todos'
 query=$('lookup').value=''
 cards()
 $('lookup').focus()
}
function home(){
 $('detail').innerHTML='<div class="row"><div><h1>Mis pacientes</h1><p>'+dayName(today(),true)+' · '+onDay(today()).length+' consultas hoy · '+cases.filter(pending).length+' por revisar</p></div><input id="lookup" type="search" aria-label="Buscar paciente" placeholder="Buscar por nombre o código" value="'+esc(query)+'" oninput="query=this.value.trim();cards()">'+btn('＋ Nuevo paciente','newPatient()','primary')+'</div><div class="directoryTools"><div class="row" id="filters" role="group" aria-label="Filtrar pacientes">'+patientFilters.map(([label],i)=>'<button id="filter'+i+'" onclick="group=patientFilters['+i+'][0];cards()">'+label+' <span id="count'+i+'"></span></button>').join('')+'</div><div class="views" role="group" aria-label="Vista de pacientes"><button id="tilesView" onclick="compactPatients=false;cards()"><svg aria-hidden="true" width="16" height="16" fill="currentColor"><path d="M1 1h6v6H1zm8 0h6v6H9zM1 9h6v6H1zm8 0h6v6H9z"/></svg>Tarjetas</button><button id="listView" onclick="compactPatients=true;cards()"><svg aria-hidden="true" width="16" height="16" stroke="currentColor" stroke-width="2"><path d="M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10"/></svg>Lista</button></div></div><div id="cards"></div>'
 cards()
}
function cards(){
 const found=cases.map((c,i)=>({c,i})).filter(({c})=>matches(c))
 let visible=[]
 patientFilters.forEach(([label,test],i)=>{
   const rows=found.filter(({c})=>test(c))
   $('count'+i).textContent=rows.length
   $('filter'+i).ariaPressed=String(group===label)
   if(group===label)visible=rows
 })
 $('tilesView').ariaPressed=String(!compactPatients)
 $('listView').ariaPressed=String(compactPatients)
 $('cards').className=compactPatients?'compact':''
 $('cards').innerHTML=visible.map(({c,i})=>{
 const records=c.records||[],last=records.at(-1)
 const focus=c.notes.length?c.notes[0].body:c.clinical?.next||c.plan
 return '<section class="profile"><div class="row">'+initials(c)+'<div class="identity">'+btn(person(c),'go('+i+')','link')+'<small>'+esc(c.id)+' · '+nextLabel(c)+'</small></div></div><div class="row"><span class="badge '+(pending(c)?'attention':'')+'">'+statusFor(c)+'</span><small>PHQ-9 · '+(last||!c.fresh?(last?.total??c.q[11])+'/27':'—')+'</small></div><div class="focus"><small>'+(c.notes.length?'Última evolución':'Para retomar')+'</small><p>'+esc(focus)+'</p></div><div class="row">'+btn('Abrir ficha →','go('+i+')','link')+btn(c.draft?'Continuar nota':'＋ Nota','go('+i+');edit()')+'</div></section>'
 }).join('')||'<section class="emptyPatients"><h2 role="status">Sin coincidencias</h2><p>Probá con otro nombre, código o filtro.</p>'+btn('Ver todos los pacientes','clearPatients()')+'</section>'
}
function go(i){mode=0;query='';choose(i)}
const $=id=>document.getElementById(id), modal=document.querySelector('dialog')
let p=cases[0],tab=0,mode=3,weeks=8,query=''
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt=v=>v==null?'Sin datos':(v/100).toFixed(2).replace('.',',')
function change(c){
 const count=c.records?.length
 if(count){
 const check=c.records.some(r=>r.answers[8]>0)
 return (check?'Revisar ítem 9 en el desglose · ':'')+'Formulario recibido · Último PHQ-9 '+c.records.at(-1).total+'/27'
 }
 if(c.fresh)return ''
 if(c.is[11]==null)return 'Sin registros de actividad en las últimas dos semanas.'
 const a=c.q[11]-c.q[9],b=c.is[11]-c.is[9]
 return [a>=4?'PHQ-9 subió '+a+' puntos':'',b<=-15?'IS bajó '+fmt(-b):''].filter(Boolean).join(' y ')
}
const pending=c=>change(c)&&!c.seen
const btn=(s,f,k='')=>'<button type="button" class="'+k+'" onclick="'+f+'">'+s+'</button>'
function list(){
 $('list').innerHTML=cases.map((c,i)=>((mode===1&&!pending(c))||!matches(c))?'':btn('<time>'+(upcoming(c)[0]?hm(upcoming(c)[0].start):'—')+'</time><div>'+person(c)+'<small>'+statusFor(c)+'</small></div>'+(pending(c)?'<i class="dot"></i>':''),'choose('+i+')','patient '+(p===c?'chosen':''))).join('')||'<p>Sin resultados</p>'
}
function choose(i){p=cases[i];tab=0;render()}
function switchMode(i){mode=i;query='';if(i===4){showDay(today());return}if(i===3){group="Todos";render();return}if(i===2){render();refreshTracking();return}choose(i?cases.findIndex(pending):0)}
function render(){
 $('menu').innerHTML=[[3,'Pacientes'],[4,'Agenda'],[1,'Por revisar · '+cases.filter(pending).length],[2,'Seguimientos']].map(([i,s])=>btn(s,'switchMode('+i+')',(mode===0?3:mode)===i?'chosen':'')).join('')
 $('agenda').hidden=mode>=2
 if(mode===4){calendarView();return}
 if(mode===3){home();return}
 if(mode===2){trackingView();return}
 $('agenda').innerHTML='<h2>'+(mode?'Por revisar':'Pacientes')+'</h2><p>'+dayName(today(),true)+'</p><input aria-label="Nombre o código" placeholder="Nombre o código…" value="'+esc(query)+'" oninput="query=this.value.trim();list()"><div id="list"></div>'
 list()
 if(!p){$('detail').innerHTML='<section>Sin cambios pendientes.</section>';return}
 $('detail').innerHTML=sheet();restoreFields()
 if(tab===4&&typeof ResizeObserver!=='undefined')mountRelations()
 if(typeof document.querySelectorAll==='function')for(const el of document.querySelectorAll('.trajectory'))el.scrollLeft=el.scrollWidth
}
function points(){
 const fixed=p.fresh?[]:dates.map((label,i)=>({label,q:p.q[i],is:p.is[i],at:Date.UTC(2026,11,22-7*(11-i),3)})).slice(-weeks)
 return fixed.concat((p.records||[]).map(r=>({label:stamp(r.at),q:r.total,is:null,at:r.at,received:true}))).sort((a,b)=>a.at-b.at)
}
function summary(){
 return (pending(p)?'<div class="notice row"><div><b>Cambios desde la última sesión</b><br>'+change(p)+'</div>'+btn('Marcar revisado','review()')+'</div>':'')+
 (typeof widget==='function'?widget():'')+'<section><div class="row"><h2>Trayectoria longitudinal</h2><select '+(p.fresh?'hidden':'')+' aria-label="Período" onchange="weeks=+this.value;render()">'+[4,8,12].map(n=>'<option value="'+n+'" '+(weeks===n?'selected':'')+'>Base de '+n+' semanas</option>').join('')+'</select></div><div class="legend"><div><span style="color:#7354bb">● PHQ-9　<b>'+(p.records?.at(-1)?.total??p.q[11])+'</b></span><small>/ 27</small></div><div><span style="color:#08796e">● Estabilidad interdiaria　<b>'+fmt(p.is[11])+'</b></span><small>/ 1</small></div></div>'+chart()+'<details><summary>Ver valores y fuentes</summary><p>'+(p.records?.length?'Puntos llenos del formulario y puntos huecos de la base ficticia. Espaciado por registro, no por duración.':'PHQ-9 e IS simulados.')+' Cada línea usa su propia escala. Los huecos indican falta de medición.</p><table><tr><th>Registro</th><th>PHQ-9</th><th>IS</th></tr>'+points().map(d=>'<tr><td>'+d.label+'</td><td>'+d.q+'</td><td>'+fmt(d.is)+'</td></tr>').join('')+'</table></details></section>'
}
function review(){p.seen=true;if(mode)switchMode(1);else render()}
function chart(){
 const data=points(),n=data.length
 let s='<div class="scroll trajectory"><svg style="min-width:'+(Math.max(560,n*62))+'px" class="chart" viewBox="0 0 800 250" role="img" aria-label="PHQ-9 arriba e IS abajo. Valores en la tabla desplegable.">'
 const x=i=>n===1?400:48+702*i/(n-1)
 ;[data.map(d=>d.q),data.map(d=>d.is)].forEach((series,j)=>{
 const color=j?'#08796e':'#7354bb',top=16+j*116,max=j?100:27,y=v=>top+80*(1-v/max)
 for(let v of [0,j?50:15,max])s+='<path d="M45 '+y(v)+'H755" stroke="#e7eded" stroke-dasharray="4 4"/><text x="2" y="'+(y(v)+4)+'">'+(j?v/100:v)+'</text>'
 series.forEach((v,i,a)=>{
 if(!j&&(i===n-1||i%(Math.ceil(n/7))===0&&i<n-1-Math.floor(n/10)))s+='<text x="'+x(i)+'" y="241" text-anchor="middle">'+data[i].label.split(',')[0].slice(0,8)+'</text>'
 if(v==null)return
 if(a[i-1]!=null)s+='<path d="M'+x(i-1)+' '+y(a[i-1])+' L'+x(i)+' '+y(v)+'" stroke="'+color+'" stroke-width="3"/>'
 s+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4.5" fill="'+(data[i].received?color:'white')+'" stroke="'+color+'" stroke-width="3"><title>'+data[i].label+' · '+(j?fmt(v):v)+'</title></circle>'
 })
 })
 return s+'</svg></div>'
}
const eventKey=s=>s.trim().replace(/\s+/g,' ').normalize('NFC').toLowerCase()
const shortDay=d=>d.split('-').reverse().join('/')
function sequences(){
 const rows=p.notes.filter(n=>n.path).map(n=>({...n,day:n.sessionDay||ymd(n.at)}))
 if(p.path)rows.push({path:p.path,body:p.note,date:'8 dic',day:'2026-12-08',sample:true})
 return rows.sort((a,b)=>b.day.localeCompare(a.day))
}
function updatePeriod(clear=false){
 if(clear)$('period').value='all'
 const custom=$('period').value==='custom'
 $('bounds').hidden=!custom
 const start=$('mapFrom').value,end=$('mapTo').value
 let rows=sequences()
 if(custom)rows=rows.filter(n=>(!start||n.day>=start)&&(!end||n.day<=end))
 else if(!clear&&$('period').value!=='all'){
   const days=new Set([...new Set(rows.map(n=>n.day))].slice(0,Number($('period').value)))
   rows=rows.filter(n=>days.has(n.day))
 }
 $('mapBody').innerHTML=rows.length?relationBody(rows):
   '<div class="blankMap" role="status">'+(start>end&&end?'La fecha inicial debe ser anterior o igual a la final.':'No hay secuencias en este período.')+btn('Ver todo el historial','updatePeriod(true)','link')+'</div>'
 mountRelations()
}
function chronology(rows){
 const days=[...new Set(rows.map(n=>n.day))].reverse()
 const events=new Map()
 rows.forEach(({path,day},i)=>path.forEach(label=>{
   const k=eventKey(label)
   if(!events.has(k))events.set(k,{label,days:new Set(),ids:new Set()})
   const e=events.get(k)
   e.days.add(day)
   e.ids.add(i)
 }))
 const recurrent=[...events.values()].filter(e=>e.days.size>1).sort((a,b)=>b.days.size-a.days.size)
 const dates=days.map(day=>'<th scope="col"><button class="trace" aria-pressed="false" data-rows="'+rows.flatMap((n,i)=>n.day===day?[i]:[]).join(',')+'">'+shortDay(day)+'</button></th>').join('')
 const tracks=recurrent.map(e=>'<tr><th scope="row"><button class="trace" aria-pressed="false" data-rows="'+[...e.ids].join(',')+'">'+esc(e.label)+' <span>'+e.days.size+'/'+days.length+'</span></button></th>'+
   days.map(day=>e.days.has(day)?'<td><span aria-label="Registrado" role="img">●</span></td>':'<td aria-label="Sin registro">–</td>').join('')+'</tr>').join('')
 return '<div class="chronology"><h3>Eventos recurrentes · '+recurrent.length+'</h3><small>Seleccioná una fecha o un evento para destacar sus recorridos. Cada punto indica una fecha con al menos una mención.</small><div class="scroll"><table><thead><tr><th scope="col">Fechas con secuencia</th>'+dates+'</tr></thead><tbody>'+tracks+'</tbody></table></div>'+
   (!tracks?'<p>Cuando un evento aparezca en dos fechas distintas, vas a ver su recorrido acá.</p>':'')+
   '<small>Se agrupan textos iguales sin distinguir mayúsculas ni espacios extra. Si falta la fecha de sesión, se usa la de carga.</small></div>'
}
function samplePeriods(){
 return [
   ['11-03','Pantallas de noche','Acostarse tarde','Se quedó mirando videos y se acostó pasada la medianoche.'],
   ['11-10','Acostarse tarde','Cansancio','Se durmió tarde y sintió cansancio al levantarse.'],
   ['11-17','Pantallas de noche','Acostarse tarde','Usó el celular en la cama y retrasó el descanso.'],
   ['11-24','Acostarse tarde','Cansancio','Después de otra noche corta refirió cansancio durante la mañana.'],
   ['12-01','Acostarse tarde','Cansancio','Se acostó tarde el domingo y notó cansancio el lunes.'],
   ['12-08','Pausa al terminar','Caminata','Hizo una pausa al cerrar la computadora y salió a caminar.'],
   ['12-15','Pausa al terminar','Caminata','Repitió la pausa después del trabajo y caminó por el barrio.'],
   ['12-22','Pausa al terminar','Caminata','Al cerrar la jornada descansó unos minutos y salió a caminar con una amiga.']
 ].reverse().map(([d,a,b,body])=>({day:'2026-'+d,path:[a,b],sample:true,body}))
}
function openComparison(demo){
 const rows=demo?samplePeriods():sequences()
 const days=[...new Set(rows.map(n=>n.day))].reverse()
 const mid=Math.ceil(days.length/2)
 const field=(label,id,value)=>'<label>'+label+'<input type="date" id="'+id+'" value="'+(value||'')+'" onchange="refreshComparison()"></label>'
 const range=(name,id,start,end)=>'<fieldset><legend>'+name+'</legend>'+field('Desde',id+'Start',start)+field('Hasta',id+'End',end)+'</fieldset>'
 const panel=document.querySelector('.relations')
 panel.innerHTML='<div class="row"><h2>Comparar períodos</h2>'+btn('← Volver al mapa','navigate(4)','link')+'</div>'+
   (demo?'<p class="demoFlag">Caso ficticio · 8 sesiones de ejemplo, independientes de la ficha abierta.</p>':'<p>'+person(p)+' · Se usa la fecha de carga si falta la de sesión.</p>')+
   '<div class="ranges">'+range('A · Anterior','a',days[0],days[mid-1])+range('B · Posterior','b',days[mid],days.length>1?days.at(-1):'')+'</div>'+
   '<div class="periodTools"><label>Comparar <select id="patternType" onchange="refreshComparison()"><option value="pair">Relaciones consecutivas</option><option value="single">Eventos individuales</option></select></label></div><div id="comparison" data-demo="'+demo+'"></div>'
 refreshComparison()
}
function comparePatterns(rows,split,single){
 const patterns=new Map(),totals=[new Set(),new Set()]
 rows.forEach(({day,path},i)=>{
   const side=day<split?0:1
   totals[side].add(day)
   const parts=single?path.map(t=>[t]):path.slice(1).map((t,j)=>[path[j],t])
   for(const labels of parts){
     const key=JSON.stringify(labels.map(eventKey))
     if(!patterns.has(key))patterns.set(key,{labels,dates:[new Set(),new Set()],ids:new Set()})
     const item=patterns.get(key)
     item.dates[side].add(day)
     item.ids.add(i)
   }
 })
 const groups=[[],[],[]]
 for(const item of patterns.values()){
   const [a,b]=item.dates.map(set=>set.size)
   groups[!a?0:b?1:2].push({...item,a,b})
 }
 return {groups,counts:totals.map(set=>set.size)}
}
function refreshComparison(){
 const target=$('comparison')
 const [a,z,b,y]=['aStart','aEnd','bStart','bEnd'].map(id=>$(id).value)
 const warn=message=>target.innerHTML='<p class="notice" role="status">'+message+'</p>'
 if(!a||!z||!b||!y)return warn('Completá los dos intervalos. Se necesitan al menos dos fechas con secuencias.')
 if(a>z||b>y||z>=b)return warn('Revisá las fechas. A debe terminar antes de que empiece B y cada intervalo debe estar en orden.')
 const rows=(target.dataset.demo==='true'?samplePeriods():sequences()).filter(({day})=>(day>=a&&day<=z)||(day>=b&&day<=y))
 const {groups,counts}=comparePatterns(rows,b,$('patternType').value==='single')
 if(counts.includes(0))return warn('Faltan secuencias en '+(!counts[0]&&!counts[1]?'ambos períodos':counts[0]?'B':'A')+'. Ajustá las fechas para poder comparar.')
 const names=['Aparecen en B','Se mantienen','Sin registro en B']
 const cards=groups.map((items,i)=>'<div class="patternGroup"><h3>'+names[i]+' · '+items.length+'</h3>'+
   (items.map(item=>'<button class="trace pattern" data-rows="'+[...item.ids].join(',')+'" aria-pressed="false"><b>'+item.labels.map(esc).join(' → ')+'</b><span>A &nbsp;'+item.a+'/'+counts[0]+'　→　B &nbsp;'+item.b+'/'+counts[1]+'</span></button>').join('')||'<small>Sin coincidencias</small>')+'</div>').join('')
 const single=$('patternType').value==='single'
 const pairs=single?comparePatterns(rows,b,false).groups:groups
 target.innerHTML=(single?'<div class="patternGrid">'+cards+'</div>':'')+
   connectionMap(pairs,counts)+'<small>Las flechas indican orden temporal. La falta de menciones no confirma que el evento haya cesado.</small>'+sourceList(rows,b)
 mountRelations()
}
function connectionMap(groups,counts){
 const names=['Aparece en B','Se mantiene','Sin registro en B']
 const legend=groups.map((g,i)=>'<span class="change'+i+'">'+names[i]+' · '+g.length+'</span>').join('')
 return '<div class="connectionMap"><h3>Red de eventos</h3><div class="changeLegend">'+legend+'</div>'+
   '<p>El grosor indica frecuencia. A y B muestran fechas con la relación sobre fechas con secuencias. La línea punteada indica cero registros.</p>'+
   networkView(groups,counts)+'</div>'
}
function networkView(groups,counts){
 const nodes=new Map(),edges=[]
 function node(label,ids){
   const key=eventKey(label)
   if(!nodes.has(key))nodes.set(key,{index:nodes.size,label,ids:new Set(),degree:0})
   const n=nodes.get(key)
   ids.forEach(id=>n.ids.add(id))
   n.degree++
   return n.index
 }
 groups.forEach((group,status)=>group.forEach(({labels,ids,a,b})=>{
   const [from,to]=labels.map(label=>node(label,ids))
   edges.push({from,to,status,ids,labels,values:counts.length===1?[a]:[a,b]})
 }))
 const buttons=[...nodes.values()].map(n=>'<button class="trace vertex'+(n.degree>1?' hub':'')+'" data-rows="'+[...n.ids]+'" title="'+esc(n.label)+'" aria-pressed="false"><b>'+esc(n.label)+'</b><small>'+n.ids.size+(n.ids.size===1?' nota':' notas')+'</small></button>').join('')
 const links=edges.map(({from,to,status,ids,labels,values})=>{
   const text=values.map((v,i)=>(values.length===1?'':i?'B ':'A ')+v+'/'+counts[i])
   return '<button class="trace connection change'+status+'" data-from="'+from+'" data-to="'+to+'" data-rows="'+[...ids]+'" data-rates="'+values.map((v,i)=>v/counts[i])+'" aria-pressed="false" aria-label="'+esc(labels.join(' → '))+' · '+text.join(', ')+'">'+text.map(t=>'<span>'+t+'</span>').join('')+'</button>'
 }).join('')
 return '<div class="row netTools"><small>Seleccioná un nodo o una conexión para ver sus notas. Arrastrá los nodos para moverlos.</small><div class="tools"><button id="lessZoom" aria-label="Alejar">−</button><button id="moreZoom" aria-label="Acercar">+</button><button id="layoutReset">Reordenar</button></div></div><div class="netWindow"><div class="netSize"><div id="network"><svg aria-hidden="true"></svg>'+links+buttons+'</div></div></div>'
}
function arrangeNetwork(nodes,edges){
 const remaining=new Set(nodes),levels=[]
 while(remaining.size){
   let ready=[...remaining].filter(n=>!edges.some(e=>e.to===n&&remaining.has(e.from)))
   if(!ready.length)ready=[[...remaining][0]]
   ready.forEach(n=>remaining.delete(n))
   levels.push(ready)
 }
 const height=Math.max(310,Math.max(...levels.map(l=>l.length))*158+64)
 const width=Math.max(610,224+(levels.length-1)*316)
 levels.forEach((level,j)=>level.forEach((n,i)=>{
   n.x=levels.length===1?width/2:112+j*(width-224)/(levels.length-1)
   n.y=32+(height-64)*(i+.5)/level.length
   if(level.length===1&&levels.length>1)n.y+=j%2?32:-32
 }))
 return {width,height}
}
function mountRelations(){
 const graph=$('network')
 if(!graph)return
 const panel=graph.closest('.relations'),svg=graph.querySelector('svg')
 const nodes=[...graph.querySelectorAll('.vertex')].map(el=>({el}))
 const edges=[...graph.querySelectorAll('.connection')].map(el=>({
   el,from:nodes[+el.dataset.from],to:nodes[+el.dataset.to],rates:el.dataset.rates.split(',').map(Number)
 }))
 const controls=[...panel.querySelectorAll('.trace')],sources=[...panel.querySelectorAll('.source')]
 const frame=graph.parentElement,viewport=frame.parentElement
 let size,scale=1
 function zoom(value){
   scale=Math.min(1.6,Math.max(.35,value))
   graph.style.transform='scale('+scale+')'
   frame.style.width=size.width*scale+'px'
   frame.style.height=size.height*scale+'px'
 }
 function position(el,x,y){
   el.style.left=x+'px'
   el.style.top=y+'px'
 }
 function draw(){
   nodes.forEach(n=>position(n.el,n.x,n.y))
   svg.innerHTML=edges.map(({el,from:a,to:b,rates},index)=>{
     const color=getComputedStyle(el).getPropertyValue('--ink').trim()
     const dx=b.x-a.x,dy=b.y-a.y
     const reverse=edges.some(e=>e.from===b&&e.to===a)
     const loop=a===b
   let bend=loop?-76:reverse?(dx>0||(!dx&&dy>0)?-64:64):0
   if(!loop&&!reverse&&Math.abs(dx)>440){
     const middle=nodes.filter(n=>(n.x-a.x)*(n.x-b.x)<0)
     const midY=(a.y+b.y)/2
     const options=[-90,90,-135,135,-180,180].filter(d=>midY+d>29&&midY+d<size.height-29)
     const clear=options.find(d=>middle.every(n=>{
       const t=(n.x-a.x)/dx
       return Math.abs(n.y-a.y-t*dy-4*t*(1-t)*d)>85
     }))
     bend=clear??options[0]??0
   }
     const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2+bend
     position(el,cx,cy)
     const marker='head'+index
     const defs='<defs><marker id="'+marker+'" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="14" refX="12" refY="7" orient="auto"><path d="M0 0L13 7L0 14Z" fill="'+color+'"/></marker></defs>'
     const paths=rates.map((rate,i)=>{
       const offset=rates.length===1?0:i?12:-12
       const side=Math.sign(dx)||1
       const horizontal=Math.abs(dx)>Math.abs(dy)*.65
       const x1=a.x+(horizontal?side*79:offset),x2=b.x-(horizontal?side*81:-offset)
       const y1=a.y+(horizontal?offset:Math.sign(dy)*35),y2=b.y+(horizontal?offset:-Math.sign(dy)*37)
     const d=loop?'M'+(a.x-42+offset)+' '+(a.y-35)+' c-80 -56 164 -56 84 0':
         'M'+x1+' '+y1+' Q'+cx+' '+((y1+y2)/2+2*bend)+' '+x2+' '+y2
       return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+(rate?1+9*rate:1.5)+'" '+(rate?'marker-end="url(#'+marker+')"':'stroke-dasharray="4 5" opacity=".6"')+'/>'
     }).join('')
     return '<g opacity="'+(el.classList.contains('dimmed')?.15:1)+'">'+defs+paths+'</g>'
   }).join('')
 }
 function reset(){
   size=arrangeNetwork(nodes,edges)
   graph.style.width=size.width+'px'
   graph.style.height=size.height+'px'
   zoom(Math.max(.78,Math.min(1,viewport.clientWidth/size.width)))
   viewport.scrollTo(0,0)
   draw()
 }
 $('layoutReset').onclick=reset
 $('lessZoom').onclick=()=>zoom(scale-.15)
 $('moreZoom').onclick=()=>zoom(scale+.15)
 function select(control){
   const ids=new Set(control?.dataset.rows.split(','))
   const selected=nodes.find(n=>n.el===control)
   const linked=edges.filter(e=>selected?e.from===selected||e.to===selected:e.el===control)
   const neighbors=new Set(linked.flatMap(e=>[e.el,e.from.el,e.to.el]))
   controls.forEach(button=>{
     button.ariaPressed=String(button===control)
     const related=neighbors.size&&graph.contains(button)?neighbors.has(button):button.dataset.rows.split(',').some(id=>ids.has(id))
     button.classList.toggle('dimmed',!!control&&!related)
   })
   sources.forEach((s,i)=>s.hidden=!!control&&!ids.has(String(i)))
   $('sourceCount').textContent='Notas de origen · '+(control?ids.size:sources.length)
   $('resetMap').hidden=!control
   draw()
 }
 controls.forEach(button=>button.onclick=()=>select(button.ariaPressed==='true'?null:button))
 $('resetMap').onclick=()=>select(null)
 nodes.forEach(n=>{
   const el=n.el
   el.onpointerdown=e=>{
     if(e.button!==0)return
     el.setPointerCapture(e.pointerId)
     const {x,y}=n
     let moved=false
     el.onpointermove=m=>{
       const dx=m.clientX-e.clientX,dy=m.clientY-e.clientY
       if(!moved&&Math.hypot(dx,dy)<5)return
       moved=true
       n.x=Math.max(84,Math.min(size.width-84,x+dx/scale))
       n.y=Math.max(42,Math.min(size.height-42,y+dy/scale))
       draw()
     }
     el.onlostpointercapture=()=>{
       el.onpointermove=null
       if(moved){
         const cancel=click=>click.stopImmediatePropagation()
         el.addEventListener('click',cancel,{capture:true,once:true})
         setTimeout(()=>el.removeEventListener('click',cancel,true),0)
       }
     }
   }
 })
 reset()
 select(null)
}
function mapView(){
 const rows=sequences()
 const heading='<div class="row"><h2>Mapa de relaciones</h2>'+btn(p.draft?'Continuar borrador':'＋ Registrar secuencia','edit()','link')+'</div><div class="tools compareTools">'+(rows.length?btn('Comparar períodos','openComparison(false)','primary'):'')+btn('Ver ejemplo ficticio','openComparison(true)')+'</div>'
 if(!rows.length)return '<section class="relations">'+heading+'<div class="blankMap"><h3>Tu primera secuencia</h3><p>Escribí una nota y elegí «Revisar evolución». Desplegá «Agregar secuencia al mapa» y registrá qué ocurrió primero y qué pasó después.</p></div></section>'
 return '<section class="relations">'+heading+'<div class="periodTools"><label>Período <select id="period" onchange="updatePeriod()"><option value="all">Todo el historial</option><option value="5">Últimas 5 fechas</option><option value="10">Últimas 10 fechas</option><option value="custom">Rango de fechas</option></select></label><div id="bounds" hidden><label>Desde<input type="date" id="mapFrom" onchange="updatePeriod()"></label><label>Hasta<input type="date" id="mapTo" onchange="updatePeriod()"></label></div></div><div id="mapBody">'+relationBody(rows)+'</div></section>'
}
function relationBody(rows){
 const {groups,counts}=comparePatterns(rows,'9999-12-31',false)
 return chronology(rows)+'<p>Las flechas muestran orden temporal y su grosor indica la frecuencia por fecha registrada.</p>'+networkView([groups.flat()],[counts[0]])+sourceList(rows)
}
function sourceList(rows,comparison=false){
 return '<div class="row"><h3 id="sourceCount" aria-live="polite"></h3><button id="resetMap" class="link" hidden>Ver todo el mapa</button></div>'+
 rows.map(n=>'<details class="source"><summary><small>'+(comparison?(n.day<comparison?'A · ':'B · '):'')+(n.sample?'Ejemplo':n.sessionDay?'Sesión':'Carga')+' · '+shortDay(n.day)+'</small> '+n.path.map(esc).join(' → ')+'</summary><p class="entry">'+esc(n.body)+'</p></details>').join('')
}

function historyView(){
 if(p.fresh&&!p.notes.length)return '<section><h2>Evoluciones</h2><p>Todavía no hay evoluciones confirmadas.</p>'+btn('Escribir primera nota','edit()','primary')+'</section>'
 return [...p.notes,...(p.fresh?[]:[{body:p.note+'\n'+p.plan,date:'8 dic'}])].map((n,i)=>'<section><div class="row"><h3>'+(n.sessionDay?'Sesión '+shortDay(n.sessionDay)+' · Carga ':'')+n.date+' · '+person(p)+' · '+p.id+'</h3>'+btn('Copiar para HCE','copyNote('+i+',this)','link')+'</div><p class="entry">'+esc(n.body)+'</p></section>').join('')
}
async function copyNote(i,b){
 const text=p.id+' · '+(p.notes[i]?.date||'8 dic 2026')+'\n'+b.parentElement.nextElementSibling.textContent
 try{await navigator.clipboard.writeText(text);b.textContent='Copiado ✓'}catch{const r=document.createRange();r.selectNodeContents(b.parentElement.nextElementSibling);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='Texto seleccionado · Ctrl+C'}
}
function edit(){
 $('editor').innerHTML='<div class="row"><h2>Nota · '+person(p)+' · '+p.id+'</h2>'+btn('Cerrar','modal.close()')+'</div><p>Solo datos ficticios. El borrador se pierde al recargar.</p>'+btn('Usar dictado de ejemplo','sample()','link')+'<textarea id="body" aria-label="Nota" placeholder="Qué relató, qué trabajaron y qué acordaron…" oninput="p.draft=this.value"></textarea>'+btn('Revisar evolución →','preview()','primary')+'<p><small>Apoyo descriptivo sin diagnóstico. Requiere revisión profesional.</small></p>'
 $('body').value=p.draft;modal.showModal();$('body').focus()
}
function sample(){if(!p.draft.trim()){p.draft=$('body').value='Relata que después de una reunión se acostó tarde. Acordamos registrar horarios.'}else $('body').focus()}
function preview(){
 if(!p.draft.trim()){ $('body').placeholder='Escribí una nota para continuar';$('body').focus();return }
 $('editor').innerHTML='<div class="row"><h2>Revisar · '+person(p)+' · '+p.id+'</h2>'+btn('Cerrar','modal.close()')+'</div><label>Evolución editable<textarea id="body" oninput="p.draft=this.value"></textarea></label><label>Fecha de sesión (opcional)<input id="noteDay" type="date" max="'+ymd(today())+'"></label><details '+(tab===4?'open':'')+'><summary>Agregar secuencia al mapa (opcional)</summary><input id="first" placeholder="Qué ocurrió primero"><input id="last" placeholder="Qué ocurrió después"></details><p id="warn">Confirmá el código y el contenido antes de copiar a la HCE.</p>'+btn('Confirmar evolución','save()','primary')+'<p><small>Apoyo descriptivo sin diagnóstico. Requiere revisión profesional.</small></p>'
 $('body').value=p.draft
}
async function save(){
 const c=p;let a=$('first').value.trim(),b=$('last').value.trim()
 if(!p.draft.trim()||!!a!==!!b){$('warn').textContent='Completá la nota y ambos eventos o dejá ambos eventos vacíos.';return}
 if($('noteDay').validity && !$('noteDay').reportValidity())return
 const note={body:p.draft,path:a?[a,b]:null,sessionDay:$('noteDay').value}
 if(connected){
 const button=$('editor').querySelector('.primary')
 button.disabled=true
 try{const {at}=await postProfile('note',note,p.id);note.at=at;note.date=stamp(at)}
 catch{$('warn').textContent='No se pudo guardar. Tu borrador sigue disponible.';button.disabled=false;return}
 }else {note.at=Date.now();note.date=dayName(note.at)}
 c.notes.unshift(note);c.draft='';if(p===c){modal.close();tab=2;render()}
}
boot()
