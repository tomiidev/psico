const {randomUUID}=require('node:crypto')
module.exports=function(db,contacts,run,get,contact){
 contacts.exec('CREATE TABLE IF NOT EXISTS identity(id TEXT PRIMARY KEY,name TEXT,phone TEXT,birth TEXT)')
 db.exec(`CREATE TABLE IF NOT EXISTS histories(id TEXT PRIMARY KEY,reason TEXT,background TEXT,goals TEXT,next TEXT);
 CREATE TABLE IF NOT EXISTS notes(id TEXT,at INTEGER,body TEXT,path TEXT);
 CREATE TABLE IF NOT EXISTS documents(id TEXT,title TEXT,at INTEGER,content BLOB)`)
 if(!db.prepare('PRAGMA table_info(notes)').all().some(c=>c.name==='sessionDay'))db.exec('ALTER TABLE notes ADD COLUMN sessionDay TEXT')
 const valid=(s,n)=>typeof s==='string'&&s.length<=n
 const known=id=>!!contacts.prepare('SELECT 1 FROM identity WHERE id=?').get(id)
 function profiles(){
 const out={}
 for(const r of contacts.prepare('SELECT * FROM identity').all())out[r.id]=r
 for(const r of db.prepare('SELECT * FROM histories').all())(out[r.id]??={}).clinical=r
 for(const {id,at,body,path,sessionDay} of db.prepare('SELECT * FROM notes ORDER BY rowid DESC').all())((out[id]??={}).notes??=[]).push({at,body,path:JSON.parse(path),sessionDay})
 for(const {id,num,title,at} of db.prepare('SELECT rowid AS num,id,title,at FROM documents ORDER BY rowid DESC').all())((out[id]??={}).docs??=[]).push({num,title,at})
 for(const {id,email} of contacts.prepare('SELECT * FROM contacts').all())(out[id]??={}).email=email
 return out
 }
 function update(data){
 const {action,name,phone,birth,email,reason,background,goals,next,body,path,title,base64}=data
 const id=action==='create'?'PAC-'+randomUUID().slice(0,12).replace('-','').toUpperCase():data.id
 const at=Date.now()
 switch(action){
 case 'create':case 'personal':
 if(!valid(name,90)||!name.trim()||!valid(phone,40)||!valid(birth,10)||birth&&!/^\d{4}-\d{2}-\d{2}$/.test(birth)||!valid(email,254)||email&&!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))return
 const paused=contact(id)!==email&&!!get('SELECT 1 FROM plans WHERE id=?',id)
 if(paused){
 run('UPDATE plans SET active=0 WHERE id=?',id)
 run("UPDATE invites SET state='Cancelado',expires=0 WHERE id=? AND kind!='QR' AND expires>? AND state!='Respondido'",id,at)
 }
 contacts.prepare('INSERT OR REPLACE INTO identity VALUES(?,?,?,?)').run(id,name.trim(),phone,birth)
 contacts.prepare('INSERT OR REPLACE INTO contacts VALUES(?,?)').run(id,email)
 return {id,paused}
 case 'clinical':
 if(![reason,background,goals,next].every(s=>valid(s,10000)))return
 run('INSERT OR REPLACE INTO histories VALUES(?,?,?,?,?)',id,reason,background,goals,next)
 return {id}
 case 'note':
 if(!valid(body,30000)||!body.trim()||path!==null&&!(Array.isArray(path)&&path.length===2&&path.every(x=>valid(x,300)&&x.trim())))return
 const day=data.sessionDay??''
 if(day&&(!valid(day,10)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>new Date(at-10800000).toISOString().slice(0,10)))return
 run('INSERT INTO notes(id,at,body,path,sessionDay) VALUES(?,?,?,?,?)',id,at,body,JSON.stringify(path),day||null)
 return {at}
 case 'document':
 if(!valid(title,200)||!valid(base64,7000000))return
 const content=Buffer.from(base64,'base64')
 if(content.length>5242880||content.subarray(0,5).toString()!=='%PDF-')return
 return {num:run('INSERT INTO documents VALUES(?,?,?,?)',id,title,at,content).lastInsertRowid,at,title}
 }
 }
 return {known,profiles,update,file:(id,num)=>get('SELECT content FROM documents WHERE id=? AND rowid=?',id,num)?.content}
}
