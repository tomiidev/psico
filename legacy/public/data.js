const cases=[
['014','09:00',[8,9,7,6,8,7,9,8,7,8,11,13],[74,71,77,81,72,76,67,74,79,73,61,52],'Refiere que prolongó su jornada laboral y se acostó más tarde. Al día siguiente notó cansancio.','Retomar cómo fue el cierre de la jornada y el horario de descanso.',['Jornada extendida','Acostarse tarde','Cansancio']],
['028','10:00',[11,10,9,10,11,8,7,8,6,7,6,6],[54,62,67,64,66,74,76,72,77,79,81,83],'Retomó las caminatas de mañana.','Conversar sobre la continuidad de las caminatas.'],
['037','11:30',[5,6,5,5,4,6,4,5,6,5,6,5],[78,71,74,79,83,73,82,76,71,72,null,null],'Interrumpió el uso de la pulsera.','Confirmar si desea continuar el registro.'],
['042','14:00',[9,7,6,5,6,7,7,6,8,8,8,9],[70,78,77,80,79,76,77,75,73,74,73,71],'Describió cambios en los horarios de estudio.','Revisar la rutina de la tarde.'],
['056','15:00',[4,5,6,6,5,4,5,6,5,5,8,10],[80,74,76,75,81,84,80,75,81,78,74,72],'Relata una mudanza reciente.','Explorar cómo vivió la primera semana en su nuevo hogar.'],
['063','16:30',[7,8,6,6,5,6,7,5,6,6,6,5],[68,67,74,78,80,72,74,79,77,78,79,81],'Mantuvo los encuentros con amistades.','Retomar actividades compartidas.']
].map(([id,time,q,is,note,plan,path])=>({id:'PAC-'+id,time,q,is,note,plan,path,notes:[],draft:'',seen:false}))
const dates=Array.from({length:12},(_,i)=>new Date(Date.UTC(2026,11,22-7*(11-i))).toLocaleDateString('es-UY',{day:'numeric',month:'short',timeZone:'UTC'}))
if(typeof module!=='undefined')module.exports=cases
