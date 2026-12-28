const {randomUUID}=require('node:crypto')
const day=86400000
module.exports=function agenda(db,run,get){
 db.exec(`CREATE TABLE IF NOT EXISTS sessions(
 num INTEGER PRIMARY KEY,id TEXT NOT NULL,start INTEGER NOT NULL,minutes INTEGER NOT NULL,
 series TEXT,seq INTEGER,period INTEGER,removed TEXT);
 CREATE INDEX IF NOT EXISTS byStart ON sessions(start);
 CREATE TABLE IF NOT EXISTS calendar_version(version INTEGER NOT NULL)`)
 if(!get('SELECT version FROM calendar_version')){
 db.exec('BEGIN IMMEDIATE')
 try{
 for(const c of require('../public/data.js'))run('INSERT INTO sessions(id,start,minutes) VALUES(?,?,50)',c.id,Date.parse('2026-12-22T'+c.time+':00-03:00'))
 run('INSERT INTO calendar_version VALUES(1)')
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 }
 const version=()=>get('SELECT version FROM calendar_version').version
 const list=()=>({version:version(),rows:db.prepare('SELECT * FROM sessions WHERE removed IS NULL ORDER BY start').all()})
 function change({id,action,num,scope,start,minutes,period,count,revision,undo}){
 db.exec('BEGIN IMMEDIATE')
 try{
 const reject=(error,conflict)=>{db.exec('ROLLBACK');return {error,conflict,...list()}}
 if(version()!==revision)return reject('La agenda cambió. Revisá los horarios e intentá de nuevo.')
 let rows=[],cancelKey=null
 if(action==='restore'){
 if(typeof undo!=='string')return reject('Cancelación inválida.')
 rows=db.prepare('SELECT * FROM sessions WHERE removed=? AND id=?').all(undo,id)
 if(!rows.length)return reject('No se encontró la cancelación.')
 }else if(action==='create'){
 if(![0,7,14,28].includes(period)||!Number.isInteger(count)||count<1||count>52||(!period&&count!==1)||(period&&count<2))return reject('Elegí entre 2 y 52 consultas para la serie.')
 const series=period?randomUUID():null
 rows=Array.from({length:count},(_,seq)=>({id,start:start+seq*day*period,minutes,series,seq,period}))
 }else{
 if(!['move','cancel'].includes(action)||!['one','future'].includes(scope)||!Number.isInteger(num))return reject('Acción inválida.')
 const first=get('SELECT * FROM sessions WHERE id=? AND num=? AND removed IS NULL',id,num)
 if(!first)return reject('La sesión ya no está disponible.')
 const future=first.series&&scope==='future'
 rows=future?db.prepare('SELECT * FROM sessions WHERE series=? AND seq>=? AND removed IS NULL ORDER BY seq').all(first.series,first.seq):[first]
 if(action==='cancel'){
 cancelKey=randomUUID()
 for(const row of rows)run('UPDATE sessions SET removed=? WHERE num=?',cancelKey,row.num)
 }else{
 const series=future?randomUUID():null
 rows=rows.map(r=>({...r,start:start+(r.start-first.start),minutes,series,period:future?r.period:0}))
 }
 }
 if(!cancelKey){
 const skip=new Set(rows.map(r=>r.num))
 const other=list().rows.filter(r=>!skip.has(r.num))
 for(const row of rows){
 const {start:t,minutes:m}=row
 if(!Number.isSafeInteger(t)||t%60000||t<Date.UTC(2000,0,1)||t>Date.UTC(2100,0,1)||!Number.isInteger(m)||m<10||m>240)return reject('Revisá la fecha y la duración de 10 a 240 minutos.')
 if(action!=='restore'&&t<Date.now())return reject('Elegí una hora futura.')
 if((t+day-10800000)%day+m*60000>day)return reject('La consulta debe terminar en el mismo día.')
 const collision=other.find(r=>t<r.start+r.minutes*60000&&t+m*60000>r.start)
 if(collision)return reject('Horario ocupado. No se guardó ningún cambio.',collision)
 other.push(row)
 }
 for(const row of rows){
 const {num,start,minutes,series,seq,period}=row
 if(num)run('UPDATE sessions SET start=?,minutes=?,series=?,period=?,removed=NULL WHERE num=?',start,minutes,series,period,num)
 else run('INSERT INTO sessions(id,start,minutes,series,seq,period) VALUES(?,?,?,?,?,?)',id,start,minutes,series,seq,period)
 }
 }
 run('UPDATE calendar_version SET version=version+1')
 db.exec('COMMIT')
 return {...list(),undo:cancelKey,affected:rows.length}
 }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {list,change}
}
