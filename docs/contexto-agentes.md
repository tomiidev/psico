# Pulso · mapa de trabajo para agentes

Pulso es un panel de consultorio en español de Uruguay. El profesional gestiona pacientes, agenda, evoluciones y seguimiento. El paciente accede al formulario móvil mediante un enlace. Para preparar el entorno consultá la [guía operativa](README.md). Las reglas de Next.js instaladas en este proyecto están en [AGENTS.md](../AGENTS.md).

## Cómo retomar el trabajo

1. Revisá `git status --short` y el diff de los archivos que vas a tocar. Los documentos de auditoría describen momentos concretos. Contrastá sus conclusiones con el código y el [plan de arquitectura](plan-clean-architecture.md).
2. Usá Node.js 24. Si faltan dependencias, ejecutá `npm ci` desde la raíz. Para la demo iniciá `npm run dev` y abrí [el panel local](http://127.0.0.1:3000). Si ya está activo, comprobá el proceso antes de iniciar otro.
3. Identificá el entorno. No copies bases entre modos ni uses credenciales o datos reales para probar. El directorio `legacy/` se conserva como referencia histórica.

| Entorno | Entrada y persistencia | Particularidades |
| --- | --- | --- |
| Demo local | `scripts/pulso.cjs dev`, API independiente en 4872, SQLite en `storage/sqlite` | Sin autenticación. Seis casos simulados más las altas locales. Borradores de edición y revisiones en memoria del navegador. |
| Producción local | `npm run build` y `npm start`, API en el proceso del panel, SQLite en `storage/production` | HTTPS, cuenta profesional y bases cifradas. Sin seguimiento móvil. Ver [preparación y recuperación](README.md). |
| Cloud | `src/app/[...path]/route.js` y `src/infrastructure/mongodb/` | Mantener el ámbito del consultorio y del profesional mediante `workspace.mjs`. Ver [consultorios](multitenant.md) y [despliegue](vercel.md). |

## Dónde modificar cada flujo

Las rutas de esta tabla parten de `src/`.

| Flujo | Archivos principales |
| --- | --- |
| Inicio, sesión y navegación | `app/page.jsx`, `app/Workspace.jsx`, `presentation/panel/Panel.jsx`, `usePanelSession.js` y `usePanelPolling.js` en esa misma carpeta |
| Directorio y sidebar | `presentation/patients/Directory.jsx` comparte `usePatientPage` y `PageControls`. Estilos en `presentation/panel/panel.css`. |
| Ficha y evoluciones | `presentation/patients/Sheet.jsx`, `Notes.jsx`, `Summary.jsx`. Escritura en `application/updateProfile.cjs`, `localChart.cjs` y `changeChart.mjs`. |
| Lecturas y paginación | `application/consultation.mjs`, `application/sidebar.mjs`, `application/resultSummary.mjs`. Búsqueda sin distinción de tildes ni mayúsculas en `domain/patient.mjs`. |
| API local | `infrastructure/http/server.cjs`, `infrastructure/sqlite/profiles.cjs` y `store.cjs`. Revisar también las rutas permitidas en `scripts/pulso.cjs` desde la raíz. |
| API Cloud | `app/[...path]/route.js` delega en `infrastructure/mongodb/charts.mjs` y `delivery.mjs`. Conservar control de sesión, aislamiento y auditoría. |
| Agenda y seguimiento | `presentation/agenda/Calendar.jsx`, `presentation/tracking/Tracking.jsx`, `application/agendaSnapshot.cjs` y `domain/clinical.mjs`. |

## Contrato actual de pacientes

El cliente usa `infrastructure/http/client.mjs`. Sin cuerpo envía GET y con cuerpo envía POST. **Las lecturas de fichas usan el plural `/profiles` y las modificaciones usan el singular `/profile`.**

| Solicitud | Uso |
| --- | --- |
| `GET /profiles` | Índice de todos los pacientes con nombre, código e indicadores de archivo, notas y borradores. Se comparte con la agenda y otras vistas. |
| `POST /profiles` con `{"group":0,"query":"","page":2}` | Directorio. Devuelve `ids`, `page`, `pages` y `counts`. Los índices 0 a 3 representan activos, por revisar, con borrador y archivados. La interfaz muestra los filtros disponibles en cada modo. |
| `POST /profiles` con `{"query":"","page":1,"review":false}` | Sidebar. Al omitir `group` se usa la paginación lateral. La demo envía los identificadores pendientes y con borrador cuando corresponde. |
| `POST /profiles` con `{"id":"PAC-014"}` | Ficha individual. El código del ejemplo pertenece a la demo. El panel conserva en memoria las fichas abiertas mientras siga montado. |
| `POST /profiles` con `duplicates` y un `id` opcional | Comprobación de coincidencias al guardar datos personales. |
| `GET /results` y `POST /results` con `id` | En demo y Cloud, el GET entrega los dos últimos puntajes y los indicadores de revisión. El POST trae el historial de respuestas del paciente solicitado. |

**Alcance de la paginación.** El servidor busca, filtra y recorta a 10 identificadores por página. La interfaz los cruza con el índice inicial. El servidor todavía procesa el conjunto de resúmenes en memoria y el navegador conserva el índice completo. Si se necesita escalar, medir esas dos cargas por separado antes de cambiar las consultas. Preservar la búsqueda global, los contadores y la disponibilidad de nombres en agenda.

## Verificación para el próximo cambio

- Para una comprobación rápida ejecutá `node --test tests/sidebar.test.mjs tests/lazyProfiles.test.mjs tests/architecture.test.mjs`. Para la suite local ejecutá `npm test`.
- Para probar en Edge ejecutá `npm run build` y después `npm run test:panel`. Se necesita PowerShell 7.3 o posterior. Las pruebas usan bases temporales. Si cambia Cloud, revisá los requisitos de [Vercel](vercel.md) y ejecutá `npm run test:isolation` y `npm run test:cloud` en un entorno de pruebas.
- La demo de este equipo llegó a **40 activos** con seis casos originales y 34 altas ficticias, 21 completas y 13 parciales. Es un estado local persistido. Una instalación limpia y las pruebas en memoria pueden tener otra cantidad. No volver a insertar esos registros automáticamente.
- Con 40 activos, recorrer cuatro páginas sin repetir códigos. Alternar Tarjetas y Lista en la segunda página, buscar un nombre de la cuarta y limpiar la búsqueda. Comprobar filtros y contadores. Abrir una ficha desde el directorio y otra desde la barra lateral. Verificar en la pestaña Red que el inicio no solicita fichas individuales y que una selección nueva pide solo su código. Probar también «Continuar nota».

## Si el panel aparece vacío

Si la lista y la ficha fallan juntas, inspeccioná los estados HTTP de los dos tipos de `POST /profiles`. Durante el desarrollo, Next.js puede actualizar React mientras el proceso Node de la API sigue ejecutando código anterior. Si ambos pedidos devuelven 400 después de cambiar el contrato, verificá el proceso de la demo en 4872. Guardá primero cualquier edición pendiente, reiniciá la demo con `npm run dev` y volvé a cargar la página. Un aviso de React por cambio de longitud de dependencias de `useEffect` puede aparecer tras una edición en caliente. Si persiste tras recargar, revisá el hook y mantené constante el orden y la cantidad de dependencias.
