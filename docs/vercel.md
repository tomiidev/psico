# Pulso en Vercel, Atlas y Resend

Esta variante admite varios consultorios y profesionales por base. Antes del despliegue, seguí la [guía de instalación y migración multitenant](multitenant.md). SQLite local sigue siendo individual. Usar datos ficticios durante la validación. La conexión a Atlas arranca vacía y crea colecciones `web_*` independientes. No importa SQLite ni utiliza el esquema experimental de `npm run mongo:init`. No compartir una base entre proyectos, previews o entornos.

Para habilitar el [panel de superadministración](multitenant.md#panel-de-superadministración) en /admin, generá una credencial independiente con `npm run admin:init` y configurá `PULSO_ADMIN_ACCOUNT` en el servidor.

## Configuración

1. Crear una base de prueba en Atlas con soporte para transacciones, un usuario con permisos de lectura y escritura únicamente sobre esa base y acceso de red desde el entorno de ejecución. Obtener la URI de conexión de la aplicación. No dejar credenciales en Git ni en mensajes.
2. Ejecutar `npm run cloud:init` en una terminal privada. Guardar la contraseña en un gestor y conservar las tres variables privadas. El usuario predeterminado es `profesional`. Para elegir otro, usar `npm run cloud:init -- tomas`. Si ya existe PULSO_ACCOUNT, conservarlo y entrar con `profesional` y la contraseña anterior después del despliegue. Para recuperar el acceso, reemplazar PULSO_ACCOUNT por el de una cuenta nueva y actualizar el despliegue. Mantener estable PULSO_TOKEN_KEY para los recordatorios.
3. En Vercel usar el proyecto actual, preset Next.js, raíz del repositorio, Node 24 y compilación `npm run build`. Usar el runtime de Next.js de Vercel. El comando `npm start` corresponde al servidor local. Cargar las variables siguientes exclusivamente en el entorno correspondiente y volver a desplegar. No usar prefijos NEXT_PUBLIC_.

| Variable | Valor |
| --- | --- |
| PULSO_CLOUD | 1 |
| PULSO_URL | https://psico-sepia.vercel.app |
| MONGODB_URI | URI privada mongodb+srv de Atlas |
| MONGODB_DB | pulso_piloto |
| PULSO_ACCOUNT | Generado por cloud:init |
| PULSO_TOKEN_KEY | Generado por cloud:init |
| CRON_SECRET | Generado por cloud:init |
| PULSO_SEND | no durante las pruebas |
| RESEND_API_KEY | Nueva clave con permiso de envío al activar correo |
| SMTP_FROM | Remitente verificado en Resend al activar correo |

Usar siempre el dominio canónico de PULSO_URL. Las escrituras verifican el origen. Las vistas previas requieren otra base y su propia URL. El servidor usa la [API de Resend](https://resend.com/docs/api-reference/emails/send-email) y no necesita SMTP_PASS. Revocar cualquier clave compartida. Desactivar el seguimiento de clics para evitar reescrituras de enlaces personales.

## Prueba de aceptación

1. Abrir una ventana privada. La raíz debe ir a /login. /profiles debe devolver 401 sin sesión. Iniciar sesión y crear una ficha ficticia. Verificar agenda, nota y PDF de hasta 3 MiB. El límite contempla el tamaño del JSON con base64 y los [límites de las funciones](https://vercel.com/docs/functions/limitations).
2. En Seguimiento, generar QR y abrirlo en otro teléfono sin sesión. La ruta /encuesta por sí sola muestra instrucciones. El enlace usa /encuesta# seguido de una clave individual. Los nuevos QR no vencen por tiempo. Generar otro para el mismo paciente invalida el anterior. Enviar las nueve respuestas y verificar ficha, gráfico y Por revisar. Reusar el enlace debe mostrar que ya fue utilizado. Marcar revisado, recargar y verificar que otra respuesta vuelva a abrir el caso.
3. Con PULSO_SEND=no, usar un destinatario ficticio, pulsar Enviar ahora y programar y abrir el formulario desde el historial. Comprobar que al pausar se invalide. Verificar que el cierre de sesión devuelva al login.
4. Para probar entrega, configurar una clave nueva, un remitente autorizado y PULSO_SEND=yes. Volver a desplegar y reconfirmar el plan con un destinatario controlado que haya aceptado la prueba. Revisar el resultado en Resend y la recepción en el teléfono. Pendiente indica aceptación por el proveedor. No se procesan rebotes. Ante Verificar envío comprobar el estado en el proveedor antes de repetir.

## Operación y límites

- /cron exige Authorization Bearer con CRON_SECRET. Vercel Cron se configura en vercel.json para las 12 UTC, alrededor de las 9 de Uruguay. En [Hobby](https://vercel.com/docs/cron-jobs/usage-and-pricing) se ejecuta una vez al día dentro de esa hora. Las fechas son la primera hora admisible. Se procesan hasta diez planes y diez recordatorios por ejecución, sujetos al tiempo de la función. Para más volumen o precisión, aumentar la frecuencia en un plan compatible y supervisar los atrasos. Enviar ahora no espera al cron. El correo vence a las 72 horas y el recordatorio es elegible a partir de 24 horas.
- Las sesiones duran 24 horas. Un nuevo inicio revoca la sesión anterior de esa cuenta. El registro web_audit cubre las operaciones clínicas exitosas del panel, incluidas las consultas de equipo, agenda, seguimiento, resultados y descargas. No equivale a una auditoría clínica completa.
- Antes de usar datos reales, validar permisos, copias y restauración en Atlas, retención, privacidad, monitoreo de errores y protocolo profesional de revisión. Las copias SQLite no cubren Atlas. El cuestionario sigue siendo de demostración. La agenda se almacena en un documento y las notas dentro de cada ficha. El panel carga el conjunto completo. Evaluar paginación y separación de históricos antes de escalar.
- Verificación aislada con Node 24 y Edge instalados: `npm run build`, `npm run test:cloud`, `npm test` y `npm run test:panel`. La prueba cloud levanta MongoDB temporal y Next en 127.0.0.1:3178. Intercepta las llamadas a Resend. No utiliza datos de Atlas.
