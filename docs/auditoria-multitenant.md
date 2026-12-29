# Auditoría de aislamiento de Pulso Cloud

La revisión abarca las rutas web de Next.js, el acceso a MongoDB desde la aplicación, las sesiones, el panel de administración, los enlaces públicos, la gestión de cuentas por terminal y el proceso de recordatorios. La verificación usa cuentas ficticias y una réplica temporal local. La versión individual de SQLite queda fuera del modelo multitenant.

## Permisos previstos

| Identidad | Operaciones permitidas | Límite |
| --- | --- | --- |
| Titular | Operaciones clínicas y consulta del equipo activo | Solo fichas propias. El listado de equipo se limita a su consultorio. |
| Profesional | Agenda, fichas, documentos, contacto, encuestas y seguimiento | Solo registros con ambos identificadores de su sesión. Sin listado del equipo. |
| Superadministrador | Altas, bajas, suscripciones, planes y listado de cuentas | Sesión independiente. Sin acceso a las rutas clínicas mediante esa sesión. |
| Paciente con enlace | Consultar el estado de una invitación y enviar una respuesta | Enlace vigente, ficha activa, asignación coincidente y profesional habilitado. |
| Proceso programado | Procesar vencimientos y recordatorios | Requiere secreto de cron. Ejecuta cada contexto por separado. |

## Cambios verificados

- El servidor verifica que titular, rol y consultorio sean compatibles. Los repositorios exigen un contexto clínico y protegen los campos de asignación en escrituras. El identificador de paciente por sí solo no autoriza acceso.
- La revisión de respuestas valida todas las claves en una transacción. Una selección con claves ajenas se rechaza completa. Repetir una revisión autorizada conserva el primer registro.
- Las invitaciones comprueban titularidad de la ficha y estado del profesional y del consultorio. La suspensión pausa el enlace. Al reactivar se pueden utilizar los enlaces pendientes que sigan siendo válidos. Los QR continúan sin vencimiento temporal.
- El cron verifica la vigencia del contexto y vuelve a comprobarla antes de entregar correo. Un envío ya aceptado por el proveedor no se puede retirar.
- La baja por terminal elimina la sesión. El panel registra consultas clínicas exitosas y el identificador de la ficha creada, sin copiar notas ni respuestas a la bitácora.

## Repetición de pruebas

1. Ejecutar npm run test:isolation. La prueba compara las seis colecciones clínicas antes y después de operaciones entre tres cuentas en ambos sentidos. Incluye dos colegas y un titular externo, reintentos, PDFs, cambios de ficha, agenda, revisión, invitaciones, suspensión, reactivación, cron y correo simulado. La prueba de migración verifica el acceso inicial.
2. Ejecutar npm run build y después npm run test:cloud con Edge. Verifica el circuito web, las sesiones separadas, el panel, las restricciones del equipo, las descargas, el cambio de cuenta en otra pestaña y la encuesta móvil.
3. Ejecutar npm test para los controles generales, agenda y persistencia local.

## Alcance y operación

La separación es lógica dentro de MongoDB y depende del código de la aplicación. La credencial del servidor permite consultar varios consultorios. Esta revisión no valida permisos externos de Atlas, copias, despliegues antiguos, configuración de Vercel ni cuentas de terceros. Restringir esos accesos y retirar credenciales compartidas antes de operar con datos reales.

Las verificaciones de permisos se hacen durante la solicitud. No garantizan interrumpir operaciones ya iniciadas ni retirar datos ya descargados. La bitácora no registra todos los rechazos ni constituye un registro inmutable. Los planes comerciales y la cantidad de usuarios contratados son reglas de negocio independientes.

Para activar estas correcciones, desplegar la versión probada. No requiere otro cambio de esquema en una base multitenant ya migrada.
