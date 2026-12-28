# Pulso | Plan de salida a producción

**Estado actual — solo datos ficticios.** La primera entrega propuesta permite a un profesional gestionar su jornada y registrar consultas. La segunda habilita cuestionarios y correo cuando exista un circuito de revisión probado. Si el seguimiento es indispensable desde el primer día, ambas entregas deben aprobarse antes de abrir.

## Punto de partida

- Ya existen altas, fichas, notas, PDF, agenda recurrente, enlaces móviles y recordatorios. Conviene cerrar los recorridos existentes antes de ampliar el producto.
- **Paso 1 implementado y probado localmente.** La demo conserva sus ejemplos en desarrollo. El modo de producción carga bases independientes sin ejemplos y restringe las operaciones disponibles. Ver [separación de entornos](README.md#separación-de-entornos).
- **Pasos 2 y 3 implementados en local.** Contraseña y TOTP, sesión compartida con la API, HTTPS, cifrado de cuenta y bases, auditoría de solicitudes y copias cifradas con restauración a un directorio nuevo. Ver [operación y recuperación](README.md#auditoría-y-recuperación).
- **Pendiente antes del piloto.** Configurar certificado confiable y custodia de claves en destino, supervisar errores y espacio, definir retención y copia externa, validar trazabilidad por ficha y ensayar recuperación con tiempos medidos. Las pruebas locales usan datos sintéticos. No publicar directamente.
- **Pasos 4 y 5 · recorrido del MVP probado en Edge.** Alta, historia, evolución con pérdida de respuesta y reintento, PDF, reserva y recuperación tras recargar en el modo de producción con datos temporales. Las pruebas de demo cubren cambios de agenda y cancelación. Se implementaron correcciones con motivo e historial, archivo reversible y recuperación de borradores. El recorrido de Edge se verificó también con un ancho de 375 px. Queda validar una jornada con el profesional en los dispositivos de destino.
- **Docker Compose verificado localmente.** La imagen pulso:mvp conservó los datos y revocó la sesión al reiniciar con credenciales temporales. Ver [arranque del piloto](README.md#docker-compose-para-el-piloto-local).
- Antes de arrancar en el equipo del piloto, ejecutar `npm run check:production`. El MVP mantiene fuera de alcance seguimientos, migración a MongoDB y nuevas visualizaciones.
- El repositorio aún no tiene un primer commit. Antes de cambiar funcionalidades, revisar archivos, excluir datos y secretos, y guardar una versión reproducible.

## Entrega 1 · Consultorio privado

Supuesto de planificación para un profesional, una instancia Node 24 con disco persistente y SQLite, en horario de Uruguay. Confirmar alojamiento y requisitos de privacidad antes de contratar infraestructura. Si se necesitan varias instancias o consultorios, revisar aislamiento y persistencia antes de implementar. MongoDB queda fuera de esta entrega.

| Orden | Trabajo y responsable propuesto | Prueba de aceptación |
| --- | --- | --- |
| 1 | Desarrollo · Separar demo y producción en página, servidor, datos iniciales y rutas. Desactivar dictado simulado, seguimiento, formulario público y correo en servidor e interfaz. | Instalación limpia sin pacientes ni citas. La agenda abre en la fecha local actual. Reiniciar no crea ejemplos. Las rutas desactivadas no aceptan solicitudes directas. |
| 2 | Desarrollo · Incorporar acceso profesional, recuperación, segundo factor, vencimiento y cierre de sesión. Autorizar en servidor cada lectura, cambio y descarga. | Sin sesión o después de cerrar, no se pueden consultar fichas, resultados, agenda ni PDF, ni modificar registros. Probar también acceso directo a la API. |
| 3 | Desarrollo y operaciones · Configurar HTTPS, acceso privado al servicio interno, secretos separados, almacenamiento y copias cifrados. Auditar usuario, acción, registro y fecha sin copiar texto clínico ni tokens a los logs. | Verificar configuración en preproducción. Una consulta, edición y descarga dejan trazabilidad. Revisar que los registros técnicos no contengan datos clínicos. |
| 4 | Desarrollo y profesional · Cerrar alta, edición, historia, evolución y adjuntos. Avisar antes de perder borradores, manejar fallos de guardado y definir correcciones de notas confirmadas. | Crear dos fichas, alternarlas, interrumpir un guardado y reintentar. Tras recargar, cada nota y PDF pertenece a su ficha, sin duplicados. Rechazar archivos inválidos o mayores de 5 MB. |
| 5 | Desarrollo y profesional · Validar agenda diaria y semanal con pacientes nuevos, series, excepciones, conflictos, cancelación y deshacer. | Crear una serie, mover una cita y luego las siguientes. Un conflicto no altera la serie. Reiniciar y verificar horarios, excepciones y vínculo con la ficha. |
| 6 | Operaciones · Automatizar copias consistentes de directorio y seguimientos, incluir agenda y adjuntos, monitorizar disponibilidad, errores, espacio y fallos de copia. | Restaurar en entorno aislado y abrir una ficha con nota, PDF y cita. Medir tiempo de recuperación y antigüedad de los datos. Obtener aprobación de ambos límites antes del piloto. |

**Decisión de apertura.** El profesional valida con datos ficticios una jornada completa, desde la reserva hasta la consulta posterior de la evolución. El responsable de privacidad documenta jurisdicción aplicable, base para el tratamiento, información al paciente, conservación, eliminación, proveedores y respuesta a incidentes. No ingresar datos reales hasta aprobar estos puntos, los seis anteriores y el ensayo de despliegue.

## Entrega 2 · Seguimiento entre sesiones

Mantener desactivada hasta completar todos los puntos. Probar primero con destinatarios controlados y transporte simulado.

1. **Revisión clínica.** El profesional valida instrumento, versión, lenguaje, indicadores, umbrales y tratamiento del ítem 9. Define responsable, suplente, frecuencia de revisión, conducta ante avisos y mensaje al paciente sobre horarios y límites de atención. Documentar qué sucede fuera de horario.
2. **Cola persistente.** Guardar autor, fecha y mediciones revisadas. Verificar que al reiniciar se conserva la revisión, que una respuesta nueva vuelve a abrir el caso y que una revisión antigua no oculta una respuesta simultánea. Diferenciar revisión de resolución.
3. **Formulario móvil.** Publicar únicamente formulario, recursos y operaciones necesarias. Validar vencimiento, revocación, uso único, límites de solicitudes y respuestas completas. Probar dos envíos simultáneos, conexión interrumpida y enlace vencido. Confirmar una sola respuesta guardada.
4. **Correo.** Configurar dominio, URL pública y SMTP. Validar destinatario, pausa, reactivación, cambio de dirección, reintentos y reinicio del proceso. Comprobar que el cambio invalida invitaciones previas por correo y que un fallo no genera duplicados. Mantener `PULSO_SEND=no` hasta aprobar el envío controlado.
5. **Aceptación conjunta.** Programar seguimiento, recibir enlace en un teléfono, responder, verificar ficha y cola, marcar revisión y recibir una medición nueva. Repetir con fallo de correo. El profesional debe poder detectar el fallo y actuar. Registrar evidencia sin datos identificables.

## Ensayo y despliegue de cada entrega

- [ ] Desde la versión etiquetada, ejecutar `npm ci`, `npm test`, `npm run build` y `npm run test:panel` con Edge. Revisar las integraciones sueltas en `tests/integration` e incorporar las vigentes a la ejecución automática. Añadir pruebas para los criterios anteriores.
- [ ] Iniciar con `npm start` en preproducción y configuración equivalente a la final. Probar desde el dominio previsto, incluyendo móvil cuando corresponda. Registrar versión, resultado, responsable y evidencia de cada prueba.
- [ ] Ensayar actualización y reversión con una copia ficticia. Verificar compatibilidad del esquema con la versión previa. Antes de publicar, hacer copia y comprobar que se puede leer.
- [ ] Abrir primero a un profesional. Revisar al cierre de la primera jornada y durante la primera semana errores, guardados, citas, copias y envíos habilitados.
- [ ] Si aparece acceso indebido, cruce de fichas, pérdida de datos o envíos erróneos, suspender la función afectada, detener envíos y preservar evidencia. Aislar el sistema si el alcance es incierto. Volver a la versión previa compatible o reconciliar escrituras posteriores antes de restaurar. Repetir las pruebas afectadas antes de reabrir.

## Secuencia y estimación inicial

Para una persona de desarrollo con apoyo clínico y operativo disponible, reservar **3 a 5 semanas para la entrega 1** y **2 a 3 adicionales para la entrega 2**. Es una estimación preliminar que excluye esperas externas y migraciones de historias previas. Reestimar tras elegir alojamiento, proveedor de identidad y alcance clínico.

Empezar por la versión base, la instalación vacía y el acceso profesional. En paralelo, acordar privacidad y recuperación. Después validar ficha y agenda, ensayar restauración y abrir el piloto. Dejar para después del piloto la migración opcional a MongoDB, nuevas visualizaciones y dictado real. Ocultar mapas o indicadores que todavía dependan de ejemplos o carezcan de validación.
