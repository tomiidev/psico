const {DatabaseSync}=require('node:sqlite')
const {randomBytes}=require('node:crypto')
const mail=require('nodemailer')
const day=86400000
function createStore(base,dir=require('node:path').resolve(__dirname,'../../storage/sqlite'),env=process.env){
 if(dir)require('node:fs').mkdirSync(dir,{recursive:true})
 const open=name=>new DatabaseSync(dir?dir+'/'+name+'.sqlite':':memory:')
 const db=open('seguimientos'),contacts=open('directorio')
 contacts.exec('CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,email TEXT NOT NULL)')
 db.exec(`CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,due INTEGER,period INTEGER,remind INTEGER,active INTEGER,live INTEGER);
 CREATE TABLE IF NOT EXISTS invites(token TEXT PRIMARY KEY,id TEXT,kind TEXT,created INTEGER,expires INTEGER,state TEXT,remindAt INTEGER,reminder TEXT);
 CREATE TABLE IF NOT EXISTS responses(token TEXT PRIMARY KEY,id TEXT,at INTEGER,answers TEXT,total INTEGER);
 UPDATE invites SET state='Verificar envío' WHERE state='Enviando';
 UPDATE invites SET reminder='Verificar envío' WHERE reminder='Enviando';`)
 const get=(sql,...args)=>db.prepare(sql).get(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 const contact=id=>contacts.prepare('SELECT email FROM contacts WHERE id=?').get(id)?.email||''
 const live=Boolean(env.SMTP_HOST&&env.SMTP_USER&&env.SMTP_PASS&&env.SMTP_FROM&&/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(env.PULSO_URL||'')&&env.PULSO_SEND==='yes')
 const origin=live?env.PULSO_URL:base
 const port=Number(env.SMTP_PORT||465)
 const transport=mail.createTransport(live?{host:env.SMTP_HOST,port,secure:port===465,requireTLS:true,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},connectionTimeout:10000,socketTimeout:30000}:{jsonTransport:true})
 const link=key=>origin+'/patient.html#'+key
 const lookup=key=>get('SELECT * FROM invites WHERE token=?',key)
 function issue(id,kind,now,remind=false){
 const key=randomBytes(24).toString('base64url')
 run("UPDATE invites SET state='Reemplazado',expires=0 WHERE id=? AND kind=? AND state!='Respondido' AND expires>?",id,kind,now)
 run('INSERT INTO invites VALUES(?,?,?,?,?,?,?,NULL)',key,id,kind,now,now+(kind==='QR'?1800000:3*day),kind==='QR'?'Pendiente':'Enviando',remind?now+day:null)
 return key
 }
 function submit(token,answers,at=Date.now()){
 db.exec('BEGIN IMMEDIATE')
 try{
 const item=lookup(token)
 if(!item||item.expires<=at||item.state==='Respondido'){db.exec('ROLLBACK');return false}
 run('INSERT INTO responses VALUES(?,?,?,?,?)',token,item.id,at,JSON.stringify(answers),answers.reduce((a,b)=>a+b,0))
 run("UPDATE invites SET state='Respondido',remindAt=NULL WHERE token=?",token)
 db.exec('COMMIT');return true
 }catch(e){db.exec('ROLLBACK');throw e}
 }
 function results(){
 const out={}
 for(const r of db.prepare('SELECT id,at,answers,total FROM responses ORDER BY at,rowid').all())
 (out[r.id]??=[]).push({at:r.at,total:r.total,answers:JSON.parse(r.answers)})
 return out
 }
 function plan({id,email,due,period,remind,active,confirmLive}){
 if(typeof email!=='string'||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)||!Number.isSafeInteger(due)||due<0||due>8640000000000000||![7,14,28].includes(period)||typeof active!=='boolean'||typeof remind!=='boolean'||(active&&live&&!confirmLive))return false
 if(contact(id)!==email||!active)run("UPDATE invites SET expires=0,state='Cancelado' WHERE id=? AND kind!='QR' AND expires>? AND state!='Respondido'",id,Date.now())
 contacts.prepare('INSERT OR REPLACE INTO contacts VALUES(?,?)').run(id,email)
 run('INSERT OR REPLACE INTO plans VALUES(?,?,?,?,?,?)',id,due,period,+remind,+active,+live)
 if(!remind)run('UPDATE invites SET remindAt=NULL WHERE id=?',id)
 return true
 }
 async function deliver(key,again){
 const item=lookup(key)
 const field=again?'reminder':'state'
 try{
 await transport.sendMail({from:live?env.SMTP_FROM:'demo@example.invalid',to:contact(item.id),subject:again?'Recordatorio de tu registro':'Tu registro está disponible',text:'Hola,\n\nPodés completar tu registro desde este enlace personal de un solo uso. No lo compartas.\n\n'+link(key)+'\n\nDisponible hasta '+new Date(item.expires).toLocaleString('es-UY',{timeZone:'America/Montevideo'})+' (Uruguay). Si no esperabas este mensaje, ignoralo. No respondas con datos personales.'})
 run("UPDATE invites SET "+field+"=? WHERE token=? AND "+field+"='Enviando'",again?'Enviado':'Pendiente',key)
 }catch{run("UPDATE invites SET "+field+"='Error de envío' WHERE token=? AND "+field+"='Enviando'",key)}
 }
 let busy=false
 async function tick(now=Date.now()){
 if(busy)return
 busy=true
 try{
 for(const p of db.prepare('SELECT * FROM plans WHERE active=1 AND live=? AND due<=?').all(+live,now)){
 const step=p.period*day
 const current=get('SELECT * FROM plans WHERE id=?',p.id)
 if(!current.active||current.due!==p.due||current.live!==+live)continue
 const key=issue(p.id,live?'Email':'Simulación',now,current.remind)
 run('UPDATE plans SET due=? WHERE id=?',p.due+(Math.floor((now-p.due)/step)+1)*step,p.id)
 await deliver(key,false)
 }
 for(const {token} of db.prepare("SELECT token FROM invites WHERE kind=? AND state='Pendiente' AND remindAt<=? AND expires>?").all(live?'Email':'Simulación',now,now)){
 if(run("UPDATE invites SET remindAt=NULL,reminder='Enviando' WHERE token=? AND state='Pendiente' AND remindAt IS NOT NULL",token).changes)await deliver(token,true)
 }
 }finally{busy=false}
 }
 function snapshot(){
 const plans=db.prepare('SELECT * FROM plans').all()
 const history=db.prepare("SELECT i.*,r.total,r.at FROM invites i LEFT JOIN responses r USING(token) ORDER BY created DESC,i.rowid DESC").all().map(({token,...r})=>{
 if(r.expires<=Date.now()&&r.state==='Pendiente')r.state='Sin respuesta'
 if(!live&&r.kind==='Simulación'&&r.state==='Pendiente')r.url=link(token)
 return r
 })
 return {live,plans,history}
 }
 return {agenda:require('./agenda.cjs')(db,run,get),...require('./profiles.cjs')(db,contacts,run,get,contact),lookup,submit,results,plan,issue,tick,snapshot,contact,close(){db.close();contacts.close()}}
}
module.exports=createStore

