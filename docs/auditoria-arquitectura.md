# Auditoría de arquitectura de Pulso

Base revisada en Windows con Node 24.12.0, HEAD `753ce8b` más los cambios locales de multitenencia, incluidas las pruebas de aislamiento y migración aún sin versionar. [Plan de trabajo](plan-clean-architecture.md).

## Dictamen

Conviene conservar las capas actuales. El costo principal está en trasladar decisiones de negocio que hoy se ejecutan entre lecturas y escrituras, sin perder transacciones ni cambiar permisos. La agenda ya ofrece un patrón útil. El primer cambio estructural propuesto es una lectura de contacto. Archivar fichas y enviar correos requieren pruebas de fallos antes de extraerlos.

## Alcance y método

Se procesaron con esbuild los 125 archivos JS, JSX, MJS y CJS de los cuatro árboles. Se rastrearon importaciones relativas literales, incluidos require e import dinámico literal, y se revisaron manualmente los flujos principales. La tabla cuenta líneas físicas, incluidos blancos. No mide complejidad.

| Árbol | Archivos | Líneas |
|---|---:|---:|
| src | 64 | 9015 |
| scripts | 13 | 645 |
| tests | 26 | 2767 |
| legacy | 22 | 1466 |

No se detectaron ciclos ni rutas relativas sin resolver en ese grafo. El análisis textual puede omitir dependencias calculadas, paquetes externos, entradas automáticas de Next, procesos y recursos cargados en ejecución. Las páginas y el punto de entrada móvil pueden carecer de importadores legítimamente. No hay fundamento para borrar módulos por ese dato. La revisión no incluye una inspección manual línea por línea, una auditoría de seguridad, datos reales, pruebas de carga ni despliegues.

| Origen en src | Otras capas importadas directamente |
|---|---|
| domain | Ninguna |
| application | domain |
| presentation | application, domain |
| infrastructure | application, domain |
| app | application, presentation, infrastructure |
| mobile | presentation, infrastructure |

La dirección general es correcta. `tests/architecture.test.mjs:6–29` ya bloquea varios acoplamientos mediante expresiones regulares. No cubre, por ejemplo, una importación de application desde domain, el paquete mongodb directo ni ciclos. También puede señalar texto en comentarios.

## Comportamiento por entorno

| Entrada | Responsabilidades observadas | Restricción que debe sobrevivir |
|---|---|---|
| Next cloud, `src/app/page.jsx` y `[...path]/route.js` | Sesión, encuestas públicas, cron, equipo, archivos y operaciones clínicas | Resolver la identidad en servidor. El encabezado del profesional sirve para comparar con la sesión. |
| Next admin, `admin/api/route.js` y `mongodb/admin.mjs:41–156` | Sesión administrativa, planes, suscripciones, altas, bajas y auditoría | Mantener separadas cuenta y cookie administrativas. Conservar la transacción de gestión. |
| Local, `scripts/pulso.cjs:72–135` y `http/server.cjs:29–98` | Arranque, TLS, SQLite, auditoría y copias | Fuera de demo la lista de rutas admite agenda, fichas, archivos y salud. Compartir código no debe habilitar seguimiento local. |
| Demo y móvil | El servidor programa tick en demo. `scripts/mobile.cjs` compila la entrada independiente. `app/encuesta/page.jsx` reutiliza Questionnaire en Next. | Probar ambos puntos de entrada, cambio de fragmento, envío único y enlaces vencidos. |
| Operaciones | `vault.cjs` y `operations.cjs` manejan almacenamiento local, copias y restauración. `mongodb-init.mjs` usa model/install y `web-schema.mjs` usa web-model. | Mantener separados ambos procedimientos de esquema. No deducir que son intercambiables. |
| Histórico | No se encontraron importaciones activas hacia legacy desde src o scripts. Docker copia src y scripts. | Mantener el histórico fuera del alcance de migración hasta revisar también consumidores externos. |

## Hallazgos priorizados

Las prioridades indican el orden de intervención. Salvo la reproducción de borradores, los escenarios de fallo describen riesgos del flujo observado.

### Alta · Borrador y archivo

En `application/consultation.mjs:12–50`, flush captura el error, informa al usuario y elimina la tarea. El archivo espera las promesas pero no recibe el fracaso. `presentation/panel/Panel.jsx:230–250` cierra la ficha al recibir éxito. Reproducción aislada con consultation en modo cloud, una función request simulada que rechaza draft y acepta archive, y una nota pendiente. Se observó «Sin guardar», seguido de la petición archive y respuesta exitosa. No prueba pérdida de datos persistidos. También hay que cubrir el fallo ya ocurrido antes de pulsar archivar. Recomiendo conservar el texto y bloquear el archivo hasta reintentar o descartar expresamente.

### Alta · Escritura y auditoría tienen resultados independientes

`app/[...path]/route.js`, funciones dispatch y handle, espera el resultado clínico y luego inserta en web_audit. Si la inserción falla tras el commit, el cliente puede recibir 503 por una operación ya aplicada. Los recibos de `mongodb/charts.mjs:86–105,224–227` y `sqlite/profiles.cjs:205 en adelante` protegen algunas acciones. El cliente reutiliza requestId para crear, anotar, adjuntar y corregir. No generalizar esa garantía a invitaciones o correos. Probar el fallo entre ambos pasos. Decidir por operación si el evento debe confirmarse junto con la escritura o registrarse de forma diferida con garantía de persistencia.

### Alta · Contexto clínico y transacciones

`mongodb/cloud.mjs:120–143` revalida identidad, cuenta y habilitación. `workspace.mjs` delimita colecciones, fija tenantId y professionalId y restringe actualizaciones. Crear un workspace valida el formato del alcance, mientras enabled comprueba habilitación. Preservar ambas responsabilidades. La encuesta pública obtiene el alcance desde la invitación y comprueba ficha y habilitación antes de la actualización condicional (`delivery.mjs:69–115`). El cron recorre profesionales. No introducir un repositorio global que reciba identificadores de alcance del cliente.

`charts.mjs:111–132` comprueba sesiones en curso y futuras, pausa el plan, cancela enlaces y cambia la versión de agenda al archivar. Extraer la decisión pura y mantener el conjunto dentro de atomic. Probar archivo concurrente con reserva y rollback a mitad de la operación.

### Alta · Entrega externa y recuperación

`mongodb/delivery.mjs:260–342` combina consulta de elegibilidad, correo, plantilla, Resend y persistencia. Si la comprobación previa falla, devuelve Cancelado sin escribirlo en esa rama. Si la fila sigue en Enviando, puede quedar pendiente de conciliación. Otra operación podría haberla cancelado o reemplazado. Verificar con suspensión entre reserva y envío. Conservar el filtro condicional, la clave de idempotencia y Verificar envío ante resultado incierto. Nunca repetir el correo dentro de una transacción reintentable.

### Media · Diferencias entre motores

* Agenda. `application/planSessions.cjs:1–24` ya acepta repositorio, generador de ID y reloj. Mongo carga filas y reemplaza el documento completo (`charts.mjs:12–61`). Medir tamaño y latencia con agendas extensas antes de cambiar el esquema.
* Seguimiento. `application/reminders.cjs` y `delivery.mjs:314–342` calculan el próximo vencimiento con la misma fórmula. Difieren el bloqueo local, la reserva transaccional y los estados de entrega incierta. Compartir el cálculo y probar por separado la coordinación.
* Planes. `domain/followup.cjs` acepta confirmación por valor verdadero, Mongo exige el booleano true adicionalmente. `sqlite/store.cjs:99–123` usa el validador común y escribe contactos y planes en pasos separados. Mongo también cancela al cambiar de modalidad de envío. Documentar las diferencias y probar interrupciones. La ruta local de planes está limitada a demo.
* Errores. El servidor local devuelve 409 para agenda de ficha archivada. En cloud la falta de ficha activa devuelve un resultado vacío traducido a 422. El panel interpreta 422 al archivar como conflicto de sesiones. Separar causas internas y preservar inicialmente los códigos de cada transporte.

### Media · Cliente y mantenimiento

`app/Workspace.jsx` ya inyecta request. `consultation.mjs` concentra temporizadores, mensajes, reintentos y combinación de resultados. `Panel.jsx:47–205` coordina vencimiento de sesión, navegación y sondeo. `Tracking.jsx:434–470` interpreta fechas y valida planes mientras `domain/calendar.mjs:1–25` ya modela fechas de Uruguay. Mover primero el cálculo de fechas a funciones probables con reloj fijo. Mantener textos, eventos de ventana y redirecciones en el cliente. El administrador usa fetch propio en `Console.jsx:67`, con sesión distinta.

### Baja · Empaquetado

La línea RUN mkdir del Dockerfile incluye un argumento literal `+` antes de &&. Crearía un directorio adicional en /app. Corregir en un cambio aislado y verificar la imagen. No se construyó Docker durante esta revisión.

## Línea de base ejecutada

| Ejecución | Resultado |
|---|---|
| npm test | 23 de 23 y los dos programas de integración SQLite de agenda y almacenamiento correctos |
| node --test tests/integration/*.test.mjs | 16 aprobadas. La restante se interrumpió al iniciar Edge en el entorno restringido |
| npm run test:cloud | La prueba interrumpida pasó fuera del entorno restringido, con Mongo temporal y Edge |
| npm run test:panel | Pasaron los seis escenarios de producción local aislada, directorio, agenda, ficha, relaciones y móvil |

Se usó la compilación Next existente para las pruebas de navegador. No se regeneró el build, por lo que esas pruebas no certifican que el artefacto incluya todos los cambios locales recientes. Las pruebas directas de módulos sí cargan archivos del árbol actual. No se midió cobertura porcentual.
