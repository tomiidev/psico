# Pulso | Panel de consultorio

Para retomar el desarrollo, empezá por el [mapa de trabajo para agentes](contexto-agentes.md). Para Pulso Cloud con Next.js, MongoDB Atlas, encuesta pública y Resend, consultá la [guía de Vercel](vercel.md) y la [guía de consultorios](multitenant.md). Las instrucciones siguientes corresponden al servidor local con SQLite.

Usar exclusivamente datos ficticios. La demo no tiene autenticación. Solo el modo de producción cifra las bases. Copiar una evolución deja el texto en el portapapeles del equipo.

## Inicio y pruebas

Con Node.js 24, ejecutar desde la raíz `npm ci` y `npm run dev`. Abrir http://127.0.0.1:3000. Para probar la compilación de producción, detener el servidor de desarrollo, configurar el acceso profesional y ejecutar `npm run build` seguido de `npm start`.

Para la demo local del panel multitenant, usar `npm run dev:admin` y abrir http://127.0.0.1:3180/admin. Las cuentas ficticias se guardan en `storage/admin-demo.txt` y mantienen las mismas credenciales entre reinicios. La sesión y la base MongoDB temporal sí se reinician; borrar `storage/admin-demo-credentials.json` genera credenciales nuevas en el próximo inicio.

- `npm test` verifica reglas, límites entre capas, agenda y persistencia.
- `npm run build` compila el formulario React en `.mobile` y el panel Next.js en `.next`.
- `npm run test:panel` necesita una compilación previa, PowerShell 7.3 o posterior y Edge. Ejecuta un recorrido HTTPS con certificado, cuenta y bases cifradas temporales y cinco de demo en memoria. Node comprueba el certificado de prueba. Solo el contexto aislado de Edge de esa prueba admite el certificado autofirmado.

## Acceso profesional local

Después de compilar y antes de iniciar el servidor, ejecutar `npm run check:production`. Comprueba la presencia de la compilación, el controlador cifrado, la cuenta, la clave, el certificado local y las bases existentes. No valida la confianza del navegador ni la disponibilidad de una copia externa.

El panel avisa cinco minutos antes del vencimiento. En producción, las notas nuevas, la historia clínica y los datos personales de fichas existentes se guardan como borradores en la base cifrada después de 400 ms sin escribir. Esperá a ver «Borrador guardado». El alta inicial y las correcciones en edición no se recuperan automáticamente. Si se interrumpe el guardado de un alta, nota o PDF, reintentar sin modificar el contenido ni recargar la página. Si ya se recargó, revisar la ficha antes de repetir la operación.

1. Con el servidor detenido, ejecutar una sola vez `npm run auth:init` en una terminal privada interactiva. Guardar la contraseña generada en un gestor. El usuario predeterminado es `profesional`. Para elegir otro, usar `npm run auth:init -- tomas`. Las cuentas existentes usan `profesional` y conservan su contraseña. Cerrar la terminal. No compartir ni registrar la salida.
2. Configurar el certificado según la sección siguiente. Ejecutar `npm run build` y `npm start`. Abrir https://127.0.0.1:3000 e ingresar usuario y contraseña. Tras cinco intentos fallidos en un minuto, esperar antes de reintentar.
3. Solo hay una cuenta y una sesión activa. Una nueva sesión reemplaza a la anterior. Vence a las 24 horas aunque se esté trabajando. Reiniciar el proceso también invalida la sesión.
4. En **Mi perfil** guardá un correo profesional para recuperar el acceso y cambiar la contraseña cuando quieras. La recuperación por correo requiere `PULSO_SEND=yes`, `RESEND_API_KEY`, `SMTP_FROM` y `PULSO_URL` HTTPS en `.env`; el enlace vence en 30 minutos. Si el correo no está disponible, detener Pulso y ejecutar `npm run auth:reset` desde la cuenta administradora local. Para elegir el usuario, usar `npm run auth:reset -- tomas`. Guardar la contraseña nueva y reiniciar.

## HTTPS y claves

- El servidor de producción escucha solo en la interfaz local y exige HTTPS. Instalar el certificado PEM y su clave privada en `%USERPROFILE%\.pulso\localhost.crt` y `%USERPROFILE%\.pulso\localhost.key`. Usar un certificado confiable para el nombre o la IP utilizados. Para pruebas, `npm run tls:local` genera un par autofirmado válido 90 días para localhost y 127.0.0.1. No modifica la confianza del sistema y el navegador puede advertirlo.
- La inicialización crea `%USERPROFILE%\.pulso\master.key`. Guardar una copia protegida fuera del equipo y separada de las bases. Restringir mediante permisos del sistema el acceso a esa carpeta y a `storage`. Quien controla la cuenta del sistema operativo también puede leer la clave.
- `storage/access.json` cifra el usuario y el hash scrypt con AES-256-GCM. Las tres bases usan SQLite3 Multiple Ciphers con ChaCha20 y claves derivadas distintas. El restablecimiento de cuenta mantiene la clave maestra. Su pérdida impide recuperar las bases y las copias.
- No hay migración automática de bases anteriores sin cifrar. Si existen, conservarlas aparte y planificar una migración verificada antes de iniciar. No mezclar bases de versiones distintas. Si solo existe una cuenta anterior sin bases, `npm run auth:reset` sustituye sus credenciales y crea la cuenta cifrada.

## Auditoría y recuperación

- `npm run audit:recent` muestra los últimos 50 eventos en UTC. Se registran actor, operación, código de registro cuando corresponde y estado HTTP. El estado 0 representa el inicio de la operación. `GET /profiles` devuelve resúmenes. Al pedir una ficha individual por `POST /profiles`, el servidor local registra su código al finalizar la solicitud. La misma ruta también atiende paginación y consultas de duplicados. Volver a una ficha ya cargada puede reutilizarla sin otra solicitud. El sondeo automático también registra lecturas de agenda. La auditoría queda en una base local cifrada, sin garantía de inmutabilidad externa.
- Al iniciar y cada 24 horas mientras corre el servidor se copian las tres bases a `storage/backups`. La operación síncrona puede pausar el servicio. Se comprueba la integridad de SQLite y se genera un código HMAC del conjunto. Una carpeta `.partial` no es una copia terminada. Revisar errores de consola, espacio y antigüedad. No hay purga automática.
- Para una copia manual detener el servidor y ejecutar `npm run backup -- "D:\CopiasPulso"` con el destino correspondiente. Conservar una copia externa. Las copias incluyen agenda, identidad, fichas, adjuntos y auditoría. No incluyen cuenta, certificados ni clave maestra.
- Ensayar `npm run restore -- "<carpeta de una copia>" "<directorio nuevo>"` con la clave original disponible. Se verifica el HMAC y cada base antes de publicar el directorio nuevo. La operación no reemplaza datos en uso. Para recuperar el servicio, detenerlo, preservar la carpeta actual, reconciliar cambios posteriores y colocar el conjunto restaurado completo en `storage/production`. Mantener la cuenta original o crear una con la misma clave maestra. Verificar acceso, ficha, PDF, agenda y auditoría antes de reabrir.

## Operaciones del MVP

- En Evoluciones, seleccionar **Corregir evolución**, cambiar el texto e indicar el motivo. Se muestra la última versión y se conservan la original y las anteriores en **Ver historial**. La fecha de sesión y la secuencia no cambian.
- En Datos personales, seleccionar **Archivar paciente**. Resolver primero cualquier cita en curso o futura. Para volver a acceder, usar **Pacientes → Archivados → Reactivar ficha**. Los datos y las citas pasadas se conservan.
- En Pacientes, **Con borrador** permite encontrar fichas con ediciones pendientes. La confirmación de una nota elimina su borrador. El botón Guardar cambios confirma el formulario correspondiente. Evitar trabajar sobre la misma ficha en dos pestañas.

## Docker Compose para el piloto local

Usar Docker Desktop con contenedores Linux. Desde la raíz, instalar las dependencias con Node 24 y `npm ci --ignore-scripts`. Ejecutar `npm run auth:init` en una terminal privada si todavía no hay cuenta y configurar el certificado según la sección HTTPS. En Windows, `npm run tls:local` sirve para pruebas si todavía no hay certificado. El puerto de Compose predeterminado es 3443 y puede cambiarse con PULSO_PORT.

```powershell
docker compose up -d --build --wait
docker compose ps
docker compose logs --tail 30 pulso
```

Abrir https://127.0.0.1:3443. El puerto se publica únicamente en la máquina anfitriona. La imagen se ejecuta sin privilegios y comprueba HTTPS. La cuenta y la carpeta de claves se montan en solo lectura desde `storage/access.json` y la carpeta personal `.pulso`. Se pueden indicar otras ubicaciones con `PULSO_ACCOUNT_FILE` y `PULSO_KEYS_DIR`. Tras reemplazar archivos de acceso, recrear el contenedor con `docker compose up -d --force-recreate --wait`.

**Los volúmenes de Docker son independientes de las bases locales.** La primera ejecución arranca vacía. Los volúmenes `data` y `backups` persisten al ejecutar `docker compose down`. No usar la opción de eliminar volúmenes con datos que se quieran conservar. Para sacar copias fuera del contenedor, ejecutar `docker compose exec pulso npm run backup` y luego `docker compose cp pulso:/app/storage/backups/. ../copias-pulso` hacia un directorio privado externo al repositorio. Conservar la clave maestra por separado.

Prueba opcional después de `docker compose build`, con puerto 13443 libre y PowerShell 7.3 o posterior: `node tests/docker.cjs`. Crea un proyecto temporal con cuenta y certificado de prueba, comprueba la persistencia después de reiniciar y retira únicamente sus propios volúmenes.

## Separación de entornos

- `npm run dev` inicia la demo con el servicio local en 4872 y las bases existentes en `storage/sqlite`. Los ejemplos y las instrucciones de seguimiento de este documento corresponden a este modo.
- `npm run build` y luego `npm start` inician el modo de producción local con la API en el mismo proceso del panel y bases independientes en `storage/production`. La primera apertura está vacía. No copiar las bases de demo a este directorio. Los siguientes inicios conservan las altas propias.
- En producción quedan deshabilitados la agenda de ejemplo, el dictado simulado, la comparación ficticia, la cola de revisión, los seguimientos, el formulario móvil y el programador de correo. El panel sigue accesible únicamente en la máquina local. El modo de producción exige autenticación para acceder al panel y a la API.
- Usar los comandos del proyecto para iniciar el panel y el servicio juntos. Reservar `PULSO_TEST` para el ejecutor de pruebas, ya que activa almacenamiento temporal.

## Arquitectura

- `src/app` conecta el panel Next.js, los datos de demostración y el cliente HTTP. La ruta principal es `/`. La vista de ejemplo independiente está en `/agenda-demo`.
- `src/mobile` monta el formulario React por separado. Los enlaces conservan la ruta `/patient.html` y el token en el fragmento. Reiniciar el modo de desarrollo para recompilar los cambios del formulario.
- `src/presentation` agrupa los componentes de panel, pacientes, agenda, seguimientos, relaciones y formulario móvil. Los estilos del panel están en `panel/panel.css` y los del cuestionario en `mobile/mobile.css`.
- `src/domain` contiene reglas de revisión, calendario, cuestionario, mediciones y relaciones. No accede al navegador ni a la base de datos.
- `src/application` coordina la carga de fichas, el registro de notas, los cambios de agenda y los recordatorios mediante funciones inyectadas.
- `src/infrastructure` contiene HTTP, SQLite, MongoDB, correo y datos ficticios. La demo local persiste en `storage/sqlite` y la producción local en `storage/production`.
- `scripts/pulso.cjs` inicia el panel y el servicio local. En la demo, la interfaz de red del paciente solo sirve el formulario, sus recursos y las operaciones de consulta y envío del token.

La carpeta `legacy` se conserva como archivo histórico. La aplicación, la compilación y las pruebas funcionan sin ella. No iniciar el servidor histórico junto al actual.

El [modelo MongoDB v1](mongodb.md) incluye el diagrama, las reglas de migración y las instrucciones para ejecutar `npm run test:mongo`. SQLite sigue activo.

## Una consulta de punta a punta

1. Antes de recibir al paciente, cotejar hora y código con la agenda del centro. En PAC-014 comparar la última medición con la del 8 de diciembre. El PHQ-9 pasó de 8 a 13 y la IS de 0,73 a 0,52. Abrir valores para revisar fechas. La pregunta útil es qué cambió en la rutina desde la sesión pasada.
2. Durante la sesión, usar el acuerdo anterior como punto de partida. Si resulta pertinente, abrir la fuente de la secuencia. El relato de un día queda documentado como tal. Evitar atribuirle fuerza estadística.
3. Al salir, abrir Nueva nota. Probar el dictado de ejemplo o escribir una nota inventada. Revisar el texto, agregar opcionalmente dos eventos en orden, confirmar y copiar. Verificar el destino antes de pegar. El mapa solo incorpora secuencias explícitas. La confirmación conserva el texto literal.
4. Entre consultas, revisar la cola. PAC-037 ilustra pérdida de cobertura. Marcar revisado retira el aviso de la cola durante la demo. No implica resolver el motivo. En producción registrar autor, fecha y mediciones revisadas, y reabrir ante cambios nuevos.
5. Si hay una interrupción, cerrar el cuadro y volver desde la agenda. Se conserva el texto mientras la página permanezca abierta. Los campos opcionales del mapa deben completarse al confirmar.

## Decisiones para probar

- La agenda es la navegación principal. La cola es secundaria para evitar que un puntaje ordene toda la jornada. Los avisos de ejemplo comparan dos semanas y muestran aumentos de al menos cuatro puntos, caídas de IS de al menos 0,15 o falta de la última IS. Son parámetros ficticios de interfaz, sin validación clínica. No usar como triaje.
- Dos gráficos alineados permiten comparar fechas sin superponer escalas. En el piloto mostrar cobertura, zona horaria, ventana, dispositivo y método. Separar IV del ritmo de actividad y despertares nocturnos. Incorporarlos cuando haya definiciones, cobertura suficiente y controles de calidad.
- Para el paciente, usar un enlace individual con vencimiento, explicación de quién consulta los datos y cuándo, opción de omitir y comprobante de recepción. Evitar pedir datos ya disponibles. Sin promesas de atención inmediata. Antes de habilitar cuestionarios definir responsables, tiempos y circuito de respuesta ante contenido urgente, incluso fuera de horario. Un total aislado no permite revisar respuestas individuales.
- Para el centro, definir asignaciones por profesional y suplencias temporales. Administración gestiona agenda y permisos sin acceso rutinario a evoluciones.

## Propuestas históricas para evaluar

La arquitectura vigente usa Next.js con SQLite local o MongoDB en Cloud. Las ideas de esta sección quedan como alternativas para evaluar.

Un servicio FastAPI y PostgreSQL. Separar el directorio de identidad y el repositorio clínico con credenciales y permisos independientes. Directorio con centro, código aleatorio opaco, nombre y contacto. Clínica con centro, código, sesiones, observaciones, fuentes, versiones de notas y eventos. El único vínculo individual es el código. Los identificadores breves de la demo son de exhibición. Aplicar aislamiento por centro y asignación en cada consulta. Probar accesos cruzados denegados. Evitar texto clínico en logs y analítica.

Dictado del profesional tras la sesión, con alternativa escrita siempre disponible. Transcripción es-UY en entorno aprobado, eliminación del audio conforme a política definida y control de identificadores en texto. Extracción estructurada con campos relato, intervención, acuerdo, evidencia literal, temporalidad y negación. Dejar vacíos los campos sin evidencia. Rechazar propuestas sin fragmento de origen. Probar con «niega cansancio», «su hermana duerme mal» y «quizás cambie de turno». Mostrar propuestas editables y guardar solo las aceptadas. Versionar correcciones. Un fallo de transcripción nunca debe bloquear la escritura manual.

Antes de datos reales, validar finalidad y clasificación con MSP y asesoría local, base jurídica, información a pacientes, retención, derechos, encargados y transferencias. Implementar autenticación fuerte, cifrado, auditoría de accesos y exportaciones, copias y restauración probada, manejo de incidentes y caducidad de sesión. Revisar el riesgo del portapapeles compartido. La seudonimización conserva riesgo de reidentificación.

## Prueba de usabilidad con casos ficticios

Observar a cinco profesionales sin guiarlos. Medir desde abrir la ficha hasta explicar qué cambió, desde abrir nota hasta confirmar y copiar (objetivo de 45 segundos), errores de paciente, correcciones y abandonos. Interrumpir una nota con un cambio de ficha. Pedir que interpreten la semana sin registro y la flecha del mapa. Cualquier confusión de paciente, ausencia interpretada como cero o asociación interpretada como causa requiere revisar la interfaz antes del piloto.

## Prueba conectada desde el celular

Iniciar el panel en el puerto 3000. En la ficha, elegir Generar QR y escanear desde la misma Wi-Fi privada. Si el celular no conecta, verificar la red y probar el enlace en la computadora. PULSO_IP permite elegir otra interfaz IPv4 privada si no se detecta la correcta. Cerrar el proceso de Node al terminar.

El servidor conserva las respuestas en SQLite. La ficha consulta cada 1,5 segundos y muestra cada respuesta con su fecha en la trayectoria. Generar un QR reemplaza el anterior para ese código. Los nuevos QR no vencen por tiempo. Cualquier persona con el enlace puede contestar una vez. Sin autenticación profesional ni HTTPS. No enviar datos personales ni usar para atención.

Texto de demostración adaptado a partir de https://uwhatc.uw.edu/wp-content/uploads/2022/07/PHQ9_Spanish-for-the-USA.pdf (Spitzer, Williams, Kroenke y colaboradores). Validar versión, lenguaje y administración móvil antes de cualquier uso clínico. Se destacan respuestas distintas de cero en el ítem 9 de cualquiera de los envíos del caso. Sin guardia, notificaciones externas ni registro permanente de revisión. Consultar https://www.va.gov/painmanagement/docs/cbt-cp_therapist_manual.pdf (p. 46).



## Seguimientos por correo

Abrir la pestaña Seguimientos en el panel conectado. Programar permite fijar el primer envío en hora uruguaya y repetir cada 7, 14 o 28 días. Enviar ahora y programar establece la recurrencia desde ese instante. Para suspender, desmarcar Programación activa y guardar. En simulación usar prueba@example.invalid y abrir la invitación del historial. Los QR son independientes de las invitaciones por correo. Cada respuesta agrega una observación. Los puntos están espaciados por orden de registro y la base ficticia de 2026 sigue visible.

El servidor revisa vencimientos cada 10 segundos mientras está encendido. Al reiniciar recupera un envío omitido por plan y salta ciclos atrasados. El enlace dura 72 h. Hay un recordatorio opcional tras 24 h sin respuesta. Un fallo queda visible en el historial. Ante Verificar envío, confirmar en el proveedor antes de reprogramar. Pendiente indica aceptación SMTP, no entrega garantizada. No se procesan rebotes. Solo ejecutar una instancia.

### Configuración para pruebas externas con datos ficticios

1. Copiar .env.example a .env. Usar una cuenta SMTP de pruebas con usuario, contraseña de aplicación, remitente autorizado y puerto 465 (TLS) o 587 (STARTTLS). No compartir secretos por chat ni guardar .env en Git.
2. Configurar PULSO_URL con el origen HTTPS del formulario, sin barra final. El proxy debe preservar Host y Origin y apuntar exclusivamente al servicio de pacientes en 127.0.0.1:4874. Nunca publicar los puertos 3000 ni 4872. Comprobar que /patient.html abre y /results y /tracking no están disponibles desde fuera.
3. Para habilitar correo poner PULSO_SEND=yes, reiniciar el servidor y verificar el indicador SMTP en Seguimientos. Los planes simulados no se activan para correo real hasta editarlos, confirmar destino y guardar. El correo no contiene puntajes ni códigos clínicos.
4. directorio.sqlite almacena destinos y seguimientos.sqlite almacena planes, enlaces y respuestas con códigos. Archivos locales sin cifrar. Restringir acceso y usar exclusivamente casos de prueba. Sin autenticación profesional ni control de permisos de producción. No subir estas bases a Git. migrate.cjs fue una utilidad puntual para recuperar datos del antiguo servidor en memoria.

Pruebas con `npm test` y `npm run test:panel`. La prueba móvil usa almacenamiento transitorio y transporte simulado.

## Fichas individuales

El directorio muestra hasta 10 pacientes por página. Tarjetas y Lista conservan la página al alternar. Buscar por nombre o código y cambiar de filtro vuelve a la primera página. Los contadores incluyen todas las coincidencias. Al seleccionar un paciente se descarga su ficha y aparece una lista lateral con paginación independiente.

En Pacientes elegí Nuevo paciente. Solo es obligatorio el nombre. Crear y escribir nota abre la captura sin salir de la ficha. Cada alta recibe un código opaco y no hereda datos de ejemplo. En la demo, Historia clínica y Datos personales conservan borradores durante la navegación, pero es necesario guardar antes de recargar. Las notas confirmadas quedan en evoluciones. Los archivos PDF de hasta 5 MB se descargan como adjuntos y no se analizan ni anonimizan automáticamente. Usar solo contenido ficticio. La agenda y las fechas de los casos base continúan simuladas.

El servidor guarda identidad y contactos en directorio.sqlite. Guarda historia, notas, PDF, secuencias y respuestas en seguimientos.sqlite. Modificar el correo desde Datos personales pausa el plan y cancela invitaciones pendientes por email. Revisar y confirmar la nueva dirección desde Seguimiento. Prueba de integración en Edge con `npm run test:panel`. El panel de demo carece de autenticación y los archivos locales carecen de cifrado. No usar con pacientes reales.

## Agenda

Una agenda local para un profesional en hora de Uruguay. Desde cualquier sección de la ficha, Agendar sesión ya identifica al paciente. Desde Agenda, seleccionar el día y elegir el paciente. La vista semanal indica la cantidad de citas por jornada. El servidor agrega las seis consultas ficticias del 22 de diciembre de 2026 al inicializar la agenda por primera vez.

La duración predeterminada es de 50 minutos, editable de 10 a 240 minutos dentro del mismo día. Las sugerencias ofrecen hasta seis opciones en intervalos de media hora entre las 8 y las 20, comprobando toda la serie. Se pueden escribir otros horarios. Repetición cada 1, 2 o 4 semanas, de 2 a 52 sesiones incluida la primera. Si hay un conflicto se rechaza la operación completa.

Reagendar una sola sesión la separa del grupo. Esta y las siguientes mueve las fechas restantes del grupo conservando los intervalos y las excepciones anteriores. Cancelar deja libre el horario y mantiene el registro en SQLite. Deshacer se ofrece durante 12 segundos y verifica disponibilidad. Los cambios no envían mensajes ni modifican los seguimientos PHQ-9. Las reservas no equivalen a asistencia confirmada. Pruebas con `npm test` y `npm run test:panel`.



