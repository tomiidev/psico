# Pulso · Modelo MongoDB v1

Este documento describe el esquema experimental multiprofesional. La [variante de Vercel](vercel.md) usa colecciones independientes con prefijo `web_` para un profesional. Las referencias a SQLite corresponden al servidor local.

**Estado**. Se puede instalar y probar el esquema. El panel y el formulario siguen leyendo y escribiendo en SQLite. El modelo contempla un consultorio, varios profesionales y una identidad de paciente compartida dentro del consultorio. La ficha y los seguimientos son propios de cada profesional. Esta decisión está pendiente de validación antes de habilitar cuentas compartidas.

## Relaciones

```mermaid
erDiagram
  PROFESSIONALS ||--|| CALENDARS : administra
  PROFESSIONALS ||--o{ CHARTS : atiende
  PATIENTS ||--o{ CHARTS : tiene
  CHARTS ||--o{ SESSIONS : agenda
  CALENDARS ||--o{ SESSIONS : contiene
  CHARTS ||--o{ NOTES : registra
  SESSIONS o|--o{ NOTES : contextualiza
  CHARTS ||--o{ DOCUMENTS : adjunta
  CHARTS ||--o| PLANS : programa
  CHARTS ||--o{ INVITATIONS : recibe
  PLANS o|--o{ INVITATIONS : genera
  QUESTIONNAIRES ||--o{ INVITATIONS : define
  CHARTS ||--o{ MEASUREMENTS : importa
  CHARTS ||--o{ REVIEWS : revisa
```

Las referencias son ObjectId. La clave lógica de cada ficha es el par `professionalId, patientId`. Todas las consultas clínicas deben comprobar la asignación y usar ambos identificadores. El código PAC es estable y visible. Las referencias del diagrama son responsabilidades del servicio, no claves foráneas automáticas.

## Colecciones y consultas

| Colección | Responsabilidad | Acceso previsto |
| --- | --- | --- |
| professionals | Nombre y zona horaria del profesional | Identificador interno |
| patients | Código, nombre, nombre normalizado, teléfono, nacimiento y correo | Código único y búsqueda por nombre. Se permiten homónimos |
| charts | Asignación, motivo, antecedentes, objetivos, próximo encuentro y versión | Una por par. Consultar asignaciones por paciente |
| notes | Texto literal, fecha de carga, fecha de sesión opcional, secuencia ordenada y referencia opcional a sesión | Evoluciones por fecha y secuencias por período |
| documents | PDF binario de hasta 5 MiB, título, número, fecha | Listar sin contenido. Descargar por par y número previa autorización |
| calendars | Versión y siguiente número de reserva | Uno por profesional |
| sessions | Una ocurrencia por documento, duración, serie opcional y cancelación reversible | Día, próximas consultas, serie y clave para deshacer |
| plans | Modo simulado o real, actividad, intervalo de 7, 14 o 28 días, recordatorio y próximo envío | Uno por par. Buscar activos por modo y vencimiento |
| questionnaires | Preguntas y opciones de cada versión | Código y versión únicos. Mantener las versiones históricas |
| invitations | QR o correo, vencimiento, estado, recordatorio y respuesta opcional embebida | Huella única, historial, pendientes y respuestas por fecha |
| measurements | Base ficticia, importaciones y mediciones de actividad | Serie temporal por paciente. Origen y fecha únicos para el par |
| reviews | Quién revisó, cuándo y hasta qué respuesta o medición | Última revisión del par e historial |

## Reglas de escritura y lectura

- **Fechas.** Guardar instantes como BSON Date en UTC. Para agenda, agrupar por día de Montevideo. Nacimiento y día de sesión son fechas civiles AAAA-MM-DD. Validar existencia de la fecha en la aplicación. Omitir campos opcionales ausentes.
- **Directorio.** Normalizar el nombre igual que el buscador actual. Preservar coincidencias parciales por código y nombre. La lista compacta, pestañas, filtros y borradores permanecen locales. El uso de reviews para conservar revisiones entre recargas sería un cambio respecto al piloto.
- **Notas y mapas.** Una nota confirmada admite dos eventos o ninguno. Se conservan los tres pasos de la secuencia de ejemplo. Usar sessionDay y, en su ausencia, el día local de createdAt. Derivar nodos, aristas, cronología, comparaciones y notas de origen con las reglas existentes. No duplicar las redes ni sus posiciones.
- **Agenda.** En una transacción, comprobar e incrementar la versión de calendars con una condición sobre la versión leída, reservar números, verificar solapamientos y aplicar todas las ocurrencias. Si falla una, abortar. El índice de hora por sí solo no impide superposiciones. Duración de 10 a 240 minutos. Hasta 52 sesiones por serie. Una excepción se separa de la serie y el cambio de las siguientes preserva los intervalos. Cancelar conserva la sesión y asigna una clave común al grupo. Deshacer vuelve a validar disponibilidad.
- **Contacto y correo.** Al cambiar el correo compartido, pausar los planes afectados y cancelar enlaces pendientes de correo en la misma transacción. Para enviar, reclamar el trabajo una sola vez, confirmar modo real y registrar el resultado. Los recordatorios se programan a las 24 horas. Evitar reenvíos automáticos ante un resultado incierto.
- **Enlaces.** En la aplicación web, los nuevos QR no vencen por tiempo y los enlaces por correo vencen en 72 horas. Invalidar el enlace previo de la misma clase al emitir otro. Conservar el historial aunque venza. Buscar por tokenHash. El campo opcional sealedToken reserva espacio para recuperar un enlace de simulación o recordatorio mediante cifrado gestionado fuera de la base. El cifrado y el ciclo de eliminación de esos secretos aún deben implementarse. Nunca guardar el token original en texto plano.
- **Respuestas.** [receiveResponse](../src/infrastructure/mongodb/responses.mjs) registra nueve valores enteros de 0 a 3 y el total en una actualización condicional del mismo documento. Solo se permite una respuesta vigente. Se eliminan el recordatorio pendiente y el token recuperable. La prueba de concurrencia verifica que un segundo intento sea rechazado.
- **Trayectorias.** Combinar los puntajes históricos de measurements con las respuestas de invitations en orden temporal. No duplicar puntajes recibidos. La estabilidad se guarda de 0 a 100 y se divide por 100 para mostrarla. Ausencia significa falta de medición. El cambio entre respuestas excluye los datos simulados de base. Una respuesta nueva reabre la revisión.
- **PDF.** El validador limita el tamaño. El servicio debe seguir comprobando la firma del archivo y la pertenencia a la ficha.

## Instalación y pruebas

Desde la raíz, con Node 24 y dependencias instaladas, ejecutar `npm run test:mongo`. Inicia un servidor MongoDB temporal en localhost, utiliza datos ficticios y lo detiene al finalizar. La primera ejecución puede descargar el binario.

Para inicializar una base de desarrollo elegida expresamente, definir `MONGODB_URI` y `MONGODB_DB` en .env.local según .env.example y ejecutar `npm run mongo:init`. El [instalador](../src/infrastructure/mongodb/install.mjs) crea las colecciones e índices y registra el cuestionario actual. Es repetible y rechaza validadores incompatibles. No borra colecciones ni importa pacientes. Un fallo puede dejar la instalación parcial. Revisar el error y repetir una vez resuelto.

## Migración posterior

1. Preparar un entorno de pruebas con soporte de transacciones. Mantener una copia consistente de las dos bases SQLite y establecer un profesional de origen.
2. Unificar los códigos del directorio ficticio, identity, contacts e historiales. Crear un mapa de códigos a ObjectId. Conservar los números de sesión y documento para las rutas actuales.
3. Importar historias, notas, archivos, series, cancelaciones y planes pausados. Convertir los milisegundos a Date. En sesiones canceladas sin instante histórico, documentar la fecha de importación como aproximación o ajustar el esquema antes de migrar.
4. Vincular cada respuesta con su invitación, validar el total y retirar los enlaces antiguos de forma coordinada. Para filas con expires=0 reconstruir la vigencia nominal desde la emisión y conservar el estado de revocación. No disparar correos durante la importación.
5. Conciliar cantidades, fechas, alertas, documentos y secuencias. Implementar los adaptadores asíncronos y repetir los recorridos de Edge antes de cambiar el motor activo.

La separación en colecciones no concede permisos. Antes de admitir información real quedan pendientes autenticación, autorización por ficha, protección de secretos, auditoría y política de conservación.

Referencias técnicas de MongoDB sobre [validación de esquemas](https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/) y [atomicidad de escrituras](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/).


## Validación de la web en Atlas

Para la versión de Vercel usá `npm run mongo:web` con `MONGODB_URI` y `MONGODB_DB` en `.env.local`. En Windows, si todavía no existe ese archivo, `.\scripts\atlas-check.ps1` permite configurarlo desde una terminal privada. Revisá el destino antes de ejecutar el comando.

El instalador aplica los validadores de `src/infrastructure/mongodb/web-model.mjs` a las ocho colecciones web_ y crea las que falten. Requiere permisos para listar, leer, crear y modificar colecciones. Primero comprueba los documentos existentes y se detiene ante datos o validadores incompatibles. La aplicación se hace por colección y puede repetirse si se interrumpe. Los índices siguen a cargo de la web al conectarse. No importa datos de SQLite. Volvé a ejecutar el comando al crear otra base. Para cambiar un validador ya instalado hace falta una migración explícita.
