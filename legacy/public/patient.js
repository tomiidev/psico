const token=location.hash.slice(1),view=document.getElementById('screen'),answers=[]
async function request(path,data={}){
 const r=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...data})})
 if(r.status===410)return {expired:true}
 if(r.status===409)return {used:true}
 if(!r.ok)throw Error()
 return r.json()
}
function show(html){view.innerHTML=html;view.focus();window.scrollTo(0,0)}
function button(label,fn,style=''){
 const el=document.createElement('button');el.className=style;el.innerHTML=label;el.onclick=fn;view.append(el);return el
}
const help='<aside>Si estos pensamientos te afectan, contactá a un profesional de salud cuanto antes. Si sentís que podés hacerte daño, acudí a una emergencia ahora y pedile a alguien de confianza que te acompañe. Este envío no solicita asistencia.</aside>'
function ask(i,editing=false){
 show('<div class="line"><small>Pregunta '+(i+1)+' de 9</small><small>Últimas 2 semanas</small></div><progress aria-label="Pregunta actual" value="'+(i+1)+'" max="9"></progress><p>Durante las últimas dos semanas, ¿con qué frecuencia te molestó lo siguiente?</p><h1>'+questions[i]+'</h1>')
 options.forEach((opt,k)=>{
 const el=button(opt+'<i></i>',()=>{answers[i]=k;editing||i===8?reviewAnswers():ask(i+1)},answers[i]===k?'selected':'')
 el.setAttribute('aria-pressed',answers[i]===k)
 })
 if(editing||i)button(editing?'Volver al resumen':'← Anterior',()=>editing?reviewAnswers():ask(i-1),'back')
 if(!i)view.insertAdjacentHTML('beforeend','<small>Solo al enviar, el panel profesional de prueba recibirá tus respuestas. Podés cerrar sin enviar.</small>')
}
function reviewAnswers(){
 show((answers[8]?help:'')+'<h1>Revisá tus respuestas</h1><p>Tocá una respuesta para cambiarla antes de enviar.</p>')
 const submit=button('Enviar respuestas',async()=>{
 for(const el of view.querySelectorAll('button'))el.disabled=true
 submit.textContent='Enviando…'
 try{finish(await request('submit',{answers}))}catch{reviewAnswers();view.insertAdjacentHTML('afterbegin','<aside>No pudimos confirmar el envío. Revisá la conexión y volvé a intentar.</aside>')}
 },'submit')
 answers.forEach((a,i)=>button((i+1)+'. '+questions[i]+'<span>'+options[a]+' · Editar</span>',()=>ask(i,true),'review'))
}
function finish(r){
 show(r.expired?'<h1>El enlace ya no está disponible</h1>Pedí uno nuevo al profesional.':r.used?'<h1>Este enlace ya fue utilizado</h1>Podés cerrar esta ventana.':'<h1>✓ Respuestas recibidas</h1><p>El registro llegó al panel de prueba. Podés cerrar esta ventana.</p>')
 if(answers[8])view.insertAdjacentHTML('beforeend',help)
}
async function start(){
 try{const r=await request('check');r.used||r.expired?finish(r):ask(0)}
 catch{show('<h1>No pudimos conectar</h1>');button('Volver a intentar',start)}
}
start()
window.addEventListener('hashchange',()=>location.reload())
