const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),qr=require('qrcode')
if(fs.existsSync(__dirname+'/../../.env')&&!process.env.PULSO_TEST)process.loadEnvFile(__dirname+'/../../.env')
const ids=new Set(require('../public/data.js').map(c=>c.id))
const ip=process.env.PULSO_IP||Object.values(os.networkInterfaces()).flat().find(x=>x.address.startsWith('192.168.'))?.address||'127.0.0.1'
const port=Number(process.env.PORT||4872)
const store=require('./store.cjs')('http://'+ip+':'+port,process.env.PULSO_TEST?'':undefined,process.env.PULSO_TEST?{}:process.env)
const schedule=()=>store.tick().catch(()=>console.error('Error del programador'))
setInterval(schedule,10000)
setTimeout(schedule,1000)
const assets=['/patient.html','/patient.js','/questions.js','/mobile.css']
const panel=['/index.html','/app.js','/style.css','/data.js','/live.js','/tracking.js','/profile.js','/calendar.js']
function handler(local,publicURL){
 return async(req,res)=>{
 const send=(status,data,type='application/json')=>{
 res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; script-src 'self' "+(local?"'unsafe-inline'":"")})
 res.end(type==='application/json'?JSON.stringify(data):data)
 }
 try{
 const host=publicURL?.host||(local?'127.0.0.1':ip)+':'+port
 if(req.headers.host!==host || (req.headers.origin&&req.headers.origin!==(publicURL?.origin||'http://'+host)))return send(403,{})
 const path=req.url==='/'?'/index.html':req.url
 if(req.method==='GET'){
 if(local&&path==='/calendar')return send(200,store.agenda.list())
 if(local&&path==='/profiles')return send(200,store.profiles())
 const match=local&&path.match(/^\/file\/(PAC-[A-Z0-9]+)\/(\d+)$/)
 if(match){
 const pdf=store.file(match[1],Number(match[2]))
 if(!pdf)return send(404,{})
 res.setHeader('Content-Disposition','attachment; filename="documento-'+match[2]+'.pdf"')
 return send(200,pdf,'application/octet-stream')
 }
 if(local&&path==='/results')return send(200,store.results())
 if(local&&path==='/tracking')return send(200,store.snapshot())
 if(assets.includes(path)||local&&panel.includes(path))return send(200,fs.readFileSync(__dirname+'/../public'+path),path.endsWith('js')?'text/javascript':path.endsWith('css')?'text/css':'text/html')
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(404,{})
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>(local&&path==='/profile'?7500000:1024))return send(413,{})}
 const data=JSON.parse(body),{id,token,answers}=data
 const known=local&&typeof id==='string'&&(ids.has(id)||store.known(id))
 if(known&&path==='/calendar')return send(200,store.agenda.change(data))
 if(local&&path==='/profile'&&(known||data.action==='create')){
 const result=store.update(data)
 return result?send(200,result):send(422,{})
 }
 if(local&&known&&path==='/contact')return send(200,{email:store.contact(id)})
 if(local&&known&&path==='/plan'){
 if(!store.plan(data))return send(422,{})
 schedule();return send(200,{ok:true})
 }
 if(local&&path==='/invite'&&known){
 const key=store.issue(id,'QR',Date.now())
 const url='http://'+ip+':'+port+'/patient.html#'+key
 return send(200,{url,qr:await qr.toDataURL(url,{width:240,margin:2}),local:ip==='127.0.0.1'})
 }
 const item=store.lookup(token)
 if(!item||item.expires<Date.now())return send(410,{})
 if(path==='/check')return send(200,{used:!!(item.state==='Respondido')})
 if(path!=='/submit')return send(404,{})
 if((item.state==='Respondido'))return send(409,{})
 if(!Array.isArray(answers)||answers.length!==9||!answers.every(n=>Number.isInteger(n)&&n>=0&&n<=3))return send(422,{})
 if(!store.submit(token,answers))return send(409,{})
 return send(201,{ok:true})
 }catch{send(400,{})}
 }
}
http.createServer(handler(true)).listen(port,'127.0.0.1',()=>console.log('Panel http://127.0.0.1:'+port))
if(ip!=='127.0.0.1')http.createServer(handler(false)).listen(port,ip,()=>console.log('Formulario móvil en '+ip))

if(!process.env.PULSO_TEST&&process.env.PULSO_URL?.startsWith('https://')){
 http.createServer(handler(false,new URL(process.env.PULSO_URL))).listen(port+2,'127.0.0.1')
}
