# Plan incremental de Clean Architecture para Pulso

[Auditoría y evidencia](auditoria-arquitectura.md)

## Cierre de la refactorización

Las ocho etapas se implementaron en dos iteraciones. La auditoría enlazada arriba describe el punto de partida. Las decisiones vigentes y las pruebas finales se detallan aquí.

| Flujo | Decisiones en application | Adaptador y garantía |
|---|---|---|
| Fichas cloud | changeChart y updateProfile coordinan recibos, notas, correcciones, documentos y archivo | mongodb/charts convierte identificadores, limita adjuntos y enlaza todas las operaciones a la sesión de la transacción |
| Fichas locales | localChart y updateProfile conservan las llamadas síncronas | sqlite/profiles comprueba sesiones y archiva en una transacción. Los recibos se almacenan en la conexión correspondiente al registro |
| Agenda | planSessions y agendaSnapshot aplican la revisión y las reglas de turnos | Los adaptadores mantienen transacciones nativas y devuelven la agenda vigente en conflictos |
| Encuestas y planes | survey decide admisibilidad, consumo, revisión y programación | mongodb/delivery resuelve el ámbito de la invitación y ejecuta la actualización condicional. El envío inmediato ocurre después del commit |
| Entregas | delivery coordina reserva, elegibilidad, confirmación y cron. reminders conserva la ejecución local | mongodb/cron crea un contexto por profesional. mail/resend traduce resultados del proveedor. La operación externa queda fuera de la transacción |
| Acceso | session autentica, comprueba habilitación y resuelve sesiones. manageAccount decide cambios y revocaciones | cloud, adminSession y admin mantienen sesiones separadas, persistencia, credenciales y registro administrativo |
| HTTP y React | Los contratos de entrada se componen en Next y el servidor local | Las rutas Next no consultan colecciones directamente. El panel extrae sondeo y sesión en hooks |

### Auditoría y recuperación

* En Mongo, clinicalWrite vincula profile, calendar, invite, once, plan y review a web_audit. Si falla la auditoría se revierte la transacción. Se probó con una nota, su recibo y el reintento. Los eventos registran operaciones, por lo que un reintento con recibo puede generar otra entrada sin duplicar el registro clínico.
* Para once e invite se audita la reserva. La generación del QR y la entrega externa pueden fallar después de confirmar la operación. Para plan se audita la configuración. La respuesta pública a una encuesta sigue usando consumo condicional. El cron usa estados de entrega. Las lecturas conservan la auditoría antes de devolver datos.
* La auditoría local conserva su base cifrada independiente. Registra el intento antes de la escritura y el resultado al terminar la respuesta. No existe una transacción distribuida entre esos archivos.
* El siguiente cron habilitado marca como «Verificar envío» las reservas con más de dos minutos sin confirmación. Los recordatorios nuevos usan el campo opcional reminderStarted. Los anteriores sin marca temporal también se consideran inciertos. La conciliación no vuelve a enviar mensajes. Un resultado incierto requiere comprobar el proveedor.
* Los borradores fallidos se conservan en la pestaña y se reintentan al archivar. Cerrar la pestaña sin confirmación puede perder cambios. No se agregó almacenamiento clínico al navegador.

### Contratos por entorno

| Operación | Cloud | Producción local | Demo local |
|---|---|---|---|
| POST /contact | 401 sin sesión, 422 si falta la ficha o es ajena, 200 con correo si existe | 404 tras autenticación | 200 con correo, cadena vacía si no tiene. 400 para ficha desconocida sin token |
| GET /profiles y /calendar | Sesión del profesional y ámbito del consultorio | Sesión local | Datos de prueba |
| POST /profile | Recibos, límites del adaptador y auditoría transaccional | Recibos locales y auditoría separada | SQLite de prueba |
| POST /plan y /invite | Sesión clínica, control de ámbito y confirmación para envío real | 404 tras autenticación | Seguimiento de demo |
| POST /check y /submit | Enlace público, validación de origen, límite y consumo único | 404 tras autenticación | Enlace del formulario móvil |
| GET /cron | Credencial de cron. Omite consultorios suspendidos | Sin cron cloud | Programador local |
| /admin/api | Sesión administrativa independiente | 404 | 404 |

Las pruebas de contacto verifican estado, cuerpo y caché. En cloud y producción local también verifican vencimiento de sesión para la respuesta autenticada. Las pruebas funcionales recorren los demás flujos. Esta tabla resume las diferencias relevantes y no enumera cada combinación de error.

### Verificación final

Se ejecutaron pruebas en cada extracción. La tanda conjunta de Node pasó 66 pruebas, incluidas 46 principales, 14 de aislamiento y migración y 6 del modelo Mongo. También pasaron ambos programas SQLite, el build de producción, la prueba web cloud y los seis escenarios del panel con Edge. El proveedor de correo se simuló. No se realizó despliegue, prueba de carga ni construcción de Docker.

## Historial de la primera iteración

Se ejecutó `npm test` por etapa y se sumó `test:isolation` desde contacto. Los números son acumulados de la suite principal por etapa, además de los dos programas SQLite. No se cambió el esquema ni se habilitaron rutas locales nuevas.

| Paso | Implementado | Pruebas principales |
|---|---|---:|
| 0 | Grafo de imports con esbuild, ciclo de ejemplo y dependencia inversa prohibida | 24 |
| 1 | Conservación del último borrador fallido en memoria, reintento al archivar y bloqueo si sigue pendiente. Sin descarte automático. | 27 |
| 2 | Lectura de correo con proyección y contexto obligatorio en charts. El adaptador SQLite ya tenía contact. Se evitó una función intermedia sin decisión propia. | 27 |
| 3 | agendaSnapshot aplica el plan a la copia transaccional de Mongo. SQLite separa persistencia y control de transacción. | 28 |
| 4 | Reglas comunes de borradores y correcciones, regla de archivo sobre filas y pruebas de reversión y concurrencia en Mongo | 30 |
| 5 | Cálculo común de vencimientos, adaptador Resend con transporte sustituible y pruebas de resultados inciertos | 32 |
| 6 | Resolución de sesión con dependencias inyectadas, lectura de equipo por titular y validación de suscripción separadas | 34 |
| 7 | Hooks para sesión y sondeo, estados de borrador traducidos en React y conversión de fecha local en calendar | 34 |

El cierre agregó un caso de autoguardado fallido antes de archivar, llevando el total principal a 35. Pasaron 12 pruebas de aislamiento y migración, 6 del modelo Mongo, la compilación nueva, el flujo cloud y los seis escenarios del panel.

## Objetivo y límites

Poder probar las decisiones de agenda, fichas y seguimiento sin iniciar Next, MongoDB, SQLite ni enviar correo. Conservar la interfaz, los modos de operación, las rutas, los datos y la compatibilidad con clientes existentes. Separar las correcciones funcionales en cambios propios. No se requiere migrar a TypeScript, adoptar un contenedor de dependencias ni reorganizar todo src.

## Distribución propuesta

| Ubicación | Responsabilidad | Ejemplo |
|---|---|---|
| src/domain | Decisiones puras sobre valores y estados | Puede archivarse una ficha según las sesiones y el instante actual |
| src/application | Coordinar una intención mediante funciones inyectadas, con contratos JSDoc junto al consumidor | Archivar, consultar contacto, registrar respuesta |
| src/infrastructure | Traducir a consultas, transacciones, archivos y servicios externos | Adaptador Mongo acotado al profesional, adaptador SQLite, Resend |
| src/presentation | Adaptar datos a React y manejar interacción | Avisos, formularios, sondeo y estado del borrador |
| src/app, src/mobile y scripts | Componer dependencias por entorno y traducir el transporte | Sesión, validación HTTP, cookies, códigos y cabeceras |

Extraer fábricas en src/composition solo cuando se repita el ensamblado. Las dependencias apuntan hacia application y domain. El dominio no importa application. Evitar exponer collection, filtros Mongo, sentencias SQL, Request o Response en contratos internos. Mantener CommonJS en módulos compartidos con consumidores síncronos mientras haya llamadas mediante require.

## Secuencia de entregas

Cada fila puede dividirse en cambios pequeños. Completar la condición de salida antes de sustituir el flujo siguiente. Las etapas 0 y 1 son independientes del diseño final.

| Paso | Cambio y archivos principales | Condición de salida |
|---|---|---|
| 0. Congelar contratos | Incorporar al seguimiento de versiones las pruebas locales de aislamiento y migración cuando se integre el trabajo en curso. Ampliar tests/architecture.test.mjs con análisis de imports y ciclos, incluyendo rutas relativas, CJS y ESM. Registrar por modo método, ruta, autorización, estado, cuerpo y cabeceras. | Una dependencia inversa de ejemplo falla en un fixture. La base actual pasa. Los cambios multitenant se conservan. |
| 1. Corregir borradores | En consultation y Panel separar estado pendiente, guardado y fallido. Propuesta funcional sujeta a decisión de producto: impedir archivo hasta reintento exitoso o descarte confirmado. | Probar fallo antes y durante archivo, dos ediciones rápidas, guardado posterior y tres tipos de borrador. Con fallo no sale archive ni se pierde el texto. |
| 2. Primera extracción | Migrar contact en app/[...path]/route.js y http/server.cjs con adaptadores en mongodb y sqlite. Mantener el control de modo en la frontera HTTP. | Misma respuesta y auditoría por modo, aislamiento probado y caso de uso sin dependencias externas. Ver detalle abajo. |
| 3. Agenda | Reutilizar planSessions. Separar la lectura de agenda, la decisión de aplicar cambios y la persistencia en charts.mjs y sqlite/agenda.cjs. Conservar la comprobación de revisión dentro de la operación atómica. | Misma batería de conflictos, recurrencia, excepción, cancelación, deshacer y ficha archivada. Dos cambios sobre la misma revisión no se aplican ambos. |
| 4. Fichas | Extraer primero la regla de archivo. Después notas, correcciones y documentos desde charts y sqlite/profiles, apoyándose en updateProfile. Definir el resultado de auditoría antes de modificar las escrituras. | Ensayar rollback, archivo concurrente con reserva, reintento con igual requestId y distinto contenido, adjuntos y fallo de auditoría. Mantener originales y recibos. |
| 5. Seguimiento | Extraer de reminders y delivery el próximo vencimiento y las transiciones compartidas. Separar emitir, responder, reservar entrega, enviar y confirmar. Adaptar proveedor y QR por fuera. | Reloj fijo, doble tick, enlace reemplazado, respuesta simultánea, suspensión entre reserva y envío, rechazo y timeout. Ningún correo real en pruebas. |
| 6. Identidad y administración | Separar resolución de sesión, listado de equipo y gestión de suscripción de cloud, admin y las dos rutas. Aislar el acceso global necesario para cron y tokens públicos. | Pasan aislamiento, migración, suspensión, revocación, roles y separación de cookies. Un administrador no obtiene acceso clínico por su sesión administrativa. |
| 7. Cliente y limpieza | Extraer de Panel la sesión y el sondeo, de Tracking los cálculos de fecha y de consultation los mensajes. Eliminar adaptadores transitorios después de verificar consumidores. | Panel, encuesta Next y móvil independiente pasan en escritorio y móvil. Sin temporizadores duplicados ni nuevas dependencias inversas. |

## Primer cambio estructural listo para implementar

1. Caracterizar POST /contact con un paciente existente, uno ausente, otro profesional, sesión vencida y modo local fuera de demo. Registrar también cómo se serializa un correo ausente. No ampliar permisos.
2. Definir en `src/application/getContact.cjs` una función que reciba una operación de lectura ya acotada. La entrada es el ID validado. La salida distingue ficha ausente de ficha con correo vacío. Si al implementar solo queda una delegación sin decisión, conservar el contrato directamente en el adaptador de entrada.
3. En Mongo recibir exclusivamente el workspace validado. Proyectar el correo y conservar la distinción entre documento ausente y campo ausente. En SQLite respetar la comprobación de paciente conocido y contactos de demo.
4. Dejar en cada controlador su traducción HTTP, incluida la auditoría y X-Session-Expires donde corresponda. Comparar con las pruebas del punto 1. Eliminar la consulta directa de la ruta.

## Reglas para las operaciones críticas

* Crear las dependencias clínicas por petición o por iteración del cron. Nunca compartir un workspace mutable entre usuarios. Mantener la resolución de enlaces públicos separada de la sesión del panel.
* En Mongo, construir los adaptadores de escritura dentro de atomic y enlazarlos a la misma sesión. En SQLite conservar las transacciones síncronas. Compartir decisiones puras cuando los mecanismos difieran. No atravesar una transacción SQLite síncrona con await.
* Diferenciar rechazo de negocio, acceso denegado, conflicto y fallo técnico. Introducir resultados internos por caso de uso y mapearlos a los códigos actuales. Nunca registrar notas, correos, tokens o documentos en diagnósticos.
* Separar reserva, efecto externo y confirmación. Ante entrega incierta, conciliar antes de reenviar. Probar con dobles de transporte. Una reversión del código no deshace un correo.

## Verificación y reversión

En cada entrega ejecutar `npm test` y las pruebas del caso modificado. Para persistencia y permisos sumar `npm run test:mongo` y `npm run test:isolation`. Antes de integrar ejecutar `npm run build`, luego `npm run test:cloud` y `npm run test:panel` en serie con bases temporales. Si cambia empaquetado, verificar también Docker y los recursos de .mobile. Comparar con la línea de base de la auditoría.

Mantener los puntos de entrada anteriores hasta verificar equivalencia. Revertir la entrega afectada si cambia un contrato, falla el aislamiento o aparece una escritura duplicada. No ejecutar en paralelo implementaciones que escriban o envíen. Cualquier cambio de esquema requiere otra entrega con prueba de lectura anterior, copia y restauración verificadas. Corregir el argumento sobrante del Dockerfile aparte.
