const assert=require('node:assert/strict')
const elements={}
global.document={getElementById:id=>elements[id]??={value:''},querySelector:()=>({close(){},showModal(){}})}
require('node:vm').runInThisContext(['data.js','profile.js','calendar.js','app.js'].map(f=>require('node:fs').readFileSync(__dirname+'/../../legacy/public/'+f,'utf8')).join('\n')+`
if(cases.filter(pending).length!==3)throw Error('queue')
for(let i=0;i<6;i++){
 choose(i)
 for(weeks of [4,8,12])if(/NaN|undefined/.test(summary()+mapView()+historyView()))throw Error('render')
}
choose(0);sample();preview();$('first').value='a';$('last').value='b';save()
if(!mapView().includes('<b>a</b>'))throw Error('map')
choose(1);if(p.notes.length||p.draft)throw Error('isolation')
p.draft='<script>';choose(0);choose(1);if(p.draft!=='<script>')throw Error('draft')
switchMode(1);review();review();review();if(p)throw Error('queue')
`)
console.log('OK')
