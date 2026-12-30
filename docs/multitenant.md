# Consultorios en Pulso Cloud

Aplica a Next.js con MongoDB. El servidor local SQLite sigue siendo individual.
Cada cuenta pertenece a un solo consultorio. El usuario de PULSO_ACCOUNT conserva el consultorio default y el identificador professional. Cambiar esa variable entrega el acceso a sus datos a la nueva credencial. Usá el comando de alta para crear otros consultorios.

## Instalación y migración

Configurá MONGODB_URI, MONGODB_DB y las variables de [Vercel](vercel.md) en el entorno de administración. Comprobá que la base seleccionada sea la correcta.

- Para una base vacía ejecutá `npm run mongo:web`.
- Para actualizar la versión individual, verificá primero que todos los registros sin asignación correspondan al titular inicial. Hacé una copia de seguridad, probá sobre una copia y detené el tráfico, los procesos anteriores y cron. Ejecutá `npm run mongo:web -- --migrate-default`. Esta operación asigna los documentos sin identificadores al titular inicial, actualiza validadores e instala índices. Conserva los identificadores de pacientes y enlaces de encuestas. Los pasos se pueden repetir y no forman una única transacción.
- Si hay un error, mantené el servicio detenido, revisá el esquema y repetí la migración o restaurá la copia. Verificá con `npm run mongo:web` y desplegá la versión nueva antes de habilitar el tráfico. Las sesiones anteriores requieren otro inicio de sesión.
- Retirá el acceso de despliegues anteriores a esa base. Sus consultas globales podrían exponer datos de todos los consultorios. Para volver a la versión individual usá la copia anterior en una base separada.

## Panel de superadministración

1. Instalá el esquema actualizado con `npm run mongo:web` si la base ya es multitenant. Para una base individual seguí primero la migración de arriba.
2. En una terminal privada ejecutá `npm run admin:init -- administrador`. Guardá el usuario y la contraseña generada en el gestor de contraseñas. Copiá únicamente la variable privada `PULSO_ADMIN_ACCOUNT` al entorno cloud correspondiente. No reutilices la credencial clínica.
3. Desplegá la versión nueva o reiniciá el proceso local en modo cloud. Abrí `/admin`. La sesión administrativa dura una hora. Un nuevo ingreso invalida la sesión administrativa anterior. Para rotar la credencial repetí el alta y reemplazá la variable.
4. En **Planes** creá un plan con su precio mensual en pesos uruguayos enteros. En **Consultorios** creá el consultorio y el usuario titular. Guardá la contraseña cuando aparece, ya que se muestra una sola vez. Podés sumar colegas desde la fila del consultorio o desde **Profesionales**.
5. En **Suscripciones** editá el plan, estado y fecha de próxima renovación. Los estados activa y en prueba permiten acceso. La fecha es informativa. Los cobros y la renovación se gestionan por fuera de Pulso. Editar un plan cambia el precio de referencia para todos los consultorios vinculados.

`admin:init` se ejecuta una vez para configurar la cuenta Cloud, o cuando quieras rotarla; no se ejecuta para iniciar sesión. Mientras Vercel conserve el mismo `PULSO_ADMIN_ACCOUNT`, el usuario y la contraseña siguen siendo los mismos entre reinicios y despliegues. La sesión vence al cabo de una hora y se inicia otra con esas mismas credenciales. Si se pierde la contraseña, hay que generar una nueva y reemplazar la variable en Vercel.

Suspender un consultorio revoca las sesiones clínicas, bloquea nuevos ingresos y lo excluye de los próximos ciclos de envíos. Durante la suspensión se rechazan la consulta y el envío de respuestas mediante invitaciones públicas. Al reactivar, los planes clínicos pendientes pueden volver a ejecutarse. Desactivar un profesional afecta solo a esa cuenta. La cuenta inicial se administra mediante PULSO_ACCOUNT y puede bloquearse suspendiendo su consultorio.

El panel muestra datos de administración y excluye historias clínicas, archivos y respuestas. Los cambios se registran en web_admin_log. Las altas por terminal siguen disponibles y aparecen en el panel como consultorios sin plan hasta editarlos.

La pestaña **Programas** está disponible en Cloud. La biblioteca base se lee de `web_program_library` en MongoDB; `npm run mongo:web` instala sus plantillas iniciales y agrega solo las que todavía no existen. Las plantillas propias, asignaciones y respuestas se guardan en `web_programs`, acotadas al `tenantId` y `professionalId` de la sesión. Las respuestas públicas resuelven el ámbito a partir de la invitación firmada y conservan vencimiento y consumo único. Para bases ya instaladas, ejecutá `npm run mongo:web` antes de desplegar la versión que habilita el flujo.

## Administración por terminal

Desde una terminal privada con acceso administrativo, usá los siguientes ejemplos. Cada alta muestra una contraseña generada y el identificador del consultorio. Guardá la contraseña en un gestor seguro.

~~~sh
npm run mongo:member -- create ana
npm run mongo:member -- add bruno ID_DEL_CONSULTORIO
npm run mongo:member -- add carla default
npm run mongo:member -- disable bruno
~~~

El rol owner puede consultar la lista de profesionales activos de su consultorio mediante GET /team. El rol clinician carece de ese permiso. Ambos acceden exclusivamente a sus propios pacientes, agenda, archivos y seguimiento. El alta de pacientes asigna automáticamente al profesional autenticado. No hay transferencia de fichas ni acceso clínico compartido.

Desactivar una cuenta adicional bloquea sus solicitudes autenticadas y la excluye de futuros ciclos de cron. Sus enlaces públicos se bloquean durante la baja. Tras la reactivación vuelven a funcionar los enlaces pendientes que sigan vigentes para una ficha activa. Los QR pueden permanecer vigentes sin límite de tiempo. El usuario inicial se administra con PULSO_ACCOUNT. Los nombres de usuario son únicos en toda la instalación.

## Verificación

Consultá la [auditoría de aislamiento y permisos](auditoria-multitenant.md) y ejecutá `npm run test:isolation` para validar las restricciones con MongoDB temporal.

Ejecutá `npm run build` y `npm run test:cloud` para probar tres cuentas con MongoDB temporal y Edge. El cron procesa los profesionales activos en serie. Medí su duración antes de crecer para evitar el límite de 60 segundos de la ruta.
