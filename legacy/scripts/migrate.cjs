const create=require('../server/store.cjs')
;(async()=>{
const response=await fetch('http://127.0.0.1:4872/results')
if(!response.ok)throw Error()
const data=await response.json()
const db=create('',undefined,{})
const ids=require('../public/data.js').map(c=>c.id)
for(const [id,rows] of Object.entries(data)){
 if(!ids.includes(id))throw Error()
 for(const {at,answers,total} of rows){
 if(answers.length!==9||!answers.every(n=>Number.isInteger(n)&&n>=0&&n<=3)||answers.reduce((a,b)=>a+b)!==total)throw Error()
 if(!db.results()[id]?.some(r=>r.at===at&&r.total===total)){
 const key=db.issue(id,'Importado',at)
 if(!db.submit(key,answers,at))throw Error()
 }
 }
}
db.close()
console.log('Migración verificada')
})()
