# API de UTS Nexus Académico

Referencia rápida de la API REST, del WebSocket y de los cálculos que exponen.
Antes vivía en el README. Base de todas las rutas: `/api/v1`.

> **Swagger** (`/docs` con el servidor arriba) se genera de los comentarios
> `@openapi` de las rutas y no puede quedarse atrás, pero su cobertura es
> parcial. Esta tabla es el listado completo.

Convenciones:

- Errores: `{ ok: false, codigo?, message }`. Los clientes deciden por `codigo`
  (`PERIODO_BLOQUEADO`, `CORTE_BLOQUEADO`, `DUPLICADO`, `SOLO_EN_APP`,
  `BASE_NO_DISPONIBLE`…), nunca por el texto.
- Un 429 trae `Retry-After` y cabeceras `RateLimit-*`.
- La base caída es 503 con `Retry-After`, no 500.

## Endpoints REST

Esto es el listado completo. Swagger vive en `http://localhost:4000/docs` con el
servidor arriba y se genera de los comentarios `@openapi` de las rutas, así que
lo que muestra no puede quedarse atrás — pero **su cobertura es parcial**: están
anotados los módulos de la evolución v3 (periodos, actividades, auditoría,
salud, telemetría e historial) y el resto se irá anotando cuando se toquen. Los
endpoints que aún no aparecen ahí existen y funcionan; están en esta tabla.

Todos los endpoints requieren `Authorization: Bearer <token>` excepto `/auth/login`,
`/registro` y `/descargas`.

### Listados: paginación

Los listados aceptan `?page=` y `?limit=` y responden con metadatos:

```json
{ "ok": true, "items": [ … ], "total": 3120, "page": 1, "limit": 1000, "hasMore": true }
```

`items` va en la raíz y **cada endpoint conserva por defecto el tope que ya
devolvía**, así que un cliente antiguo que no pagine sigue recibiendo lo mismo
que antes. Sin `total` y `hasMore`, un listado truncado era indistinguible de
uno completo.

### Autenticación
| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/auth/login` | Login → devuelve `accessToken` + `refreshToken` |
| `POST` | `/auth/refresh` | Renueva el par **rotando** el refresh token: el anterior queda quemado. Guarda siempre el que devuelve |
| `POST` | `/auth/logout` | Revoca la sesión |
| `POST` | `/auth/register` | Alta de cuenta — **solo ADMIN** |
| `POST` | `/auth/recovery/request` | Envía el código de recuperación **por correo** |
| `POST` | `/auth/recovery/reset` | Cambia la contraseña con el código |
| `POST` | `/auth/password` | Cambia la contraseña propia. Cualquier rol; exige la actual y **cierra las demás sesiones**, devolviendo un par nuevo |
| `GET` | `/auth/me` | Usuario de la sesión |
| `POST` | `/registro` | Autorregistro de docente → queda `PENDIENTE` de revisión |

### Notas
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/grades` | Notas del docente (o propias si STUDENT) |
| `POST` | `/grades` | Crear nota `{corte, componentType, label, score}` |
| `PATCH` | `/grades/:id` | Actualizar nota |
| `DELETE` | `/grades/:id` | Eliminar nota |
| `GET` | `/grades/consolidado` | Nota final calculada por el backend (requiere `period`) |

### Asistencia
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/attendance` | Registros del docente (o propios si STUDENT) |
| `POST` | `/attendance` | Registrar clase `{date, duration, present, studentId, …}` |
| `GET` | `/attendance/summary/:studentId` | Resumen con % ponderado por minutos |

### Matrículas
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/enrollments` | Estudiantes matriculados del docente |
| `POST` | `/enrollments` | Matricular un estudiante en un grupo |
| `POST` | `/enrollments/bulk` | Importar lista CSV (cédula, nombres) y matricular |
| `DELETE` | `/enrollments/:id` | Baja suave (estado WITHDRAWN) |

### Analítica
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/analytics/dashboard` | Métricas globales calculadas en tiempo real |
| `GET` | `/analytics/risks` | Top-50 estudiantes en riesgo con motivos |

### Notificaciones
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/notifications` | Notificaciones del usuario autenticado |
| `POST` | `/notifications/risks/scan` | Disparar escaneo de riesgo manual |
| `PATCH` | `/notifications/:id/read` | Marcar como leída |

### UniPlanner (app del estudiante)

Aquí solo se escribe hacia allá. Ninguna ruta acepta la nota ni las faltas en
el cuerpo — el servidor las lee de su propia base. Lo único que vuelve es la
marca del QR de asistencia, y no entra por ninguna ruta (ver la sección
siguiente). Apagado si no hay credenciales. Ver [`docs/UNIPLANNER.md`](UNIPLANNER.md).

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/uniplanner/estado` | Si el puente está configurado |
| `GET` | `/uniplanner/enlaces` | Quién de una materia tiene la app, y su semáforo de faltas |
| `POST` | `/uniplanner/avisos/inasistencia` | Avisar de faltas: a quien se nombre, o a los que estén en riesgo |
| `POST` | `/uniplanner/avisos/nota` | Publicar la nota de un corte, con su escala |
| `POST` | `/uniplanner/avisos/carga` | Mandar el horario del semestre (ADMIN/COORDINATOR) |
| `POST` | `/uniplanner/avisos/entrega` | Mandar un trabajo con su fecha límite |

### Asistencia por QR

El docente abre la clase de hoy y proyecta el QR; los estudiantes lo escanean
desde UniPlanner, confirman sus datos y quedan presentes. **No hay ruta para el estudiante**:
su marca llega por Firestore y la lee el servidor cada 3 s. Solo ADMIN y
PROFESSOR, y un docente solo ve sus sesiones. Ver
[`docs/UNIPLANNER.md` §8](UNIPLANNER.md#8-asistencia-por-qr).

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/asistencia-qr/sesiones?subjectId=` | La sesión abierta de una materia, para retomarla |
| `POST` | `/asistencia-qr/sesiones` | Abrir la clase de hoy de un grupo `{subjectId, groupId, minutos, marcarAusentes}` (`groupId` obligatorio); si ya hay una abierta, la devuelve |
| `GET` | `/asistencia-qr/sesiones/:id` | Quién marcó, quién falta y qué se rechazó y por qué |
| `GET` | `/asistencia-qr/sesiones/:id/qr` | El QR vigente y cuándo pedir el siguiente |
| `POST` | `/asistencia-qr/sesiones/:id/cerrar` | Cerrar: ausentes a quien no marcó y no tenía marca de hoy |
| `GET` | `/uniplanner/vinculos?institucion=&filtro=&q=` | Enlaces de UniPlanner de una universidad, o búsqueda de un estudiante (ADMIN, coordinación, secretaría) |
| `POST` | `/uniplanner/vinculos/:linkId/acciones` | Verificar, retirar verificación, quitar bloqueo o liberar un código (ADMIN, coordinación) |
| `GET` | `/uniplanner/solicitudes?institucion=` | Solicitudes de revisión que mandan los estudiantes desde UniPlanner |
| `POST` | `/uniplanner/solicitudes/:uid/resolucion` | Desbloquear, liberar, asignar el documento a su dueño o rechazar, con nota para el estudiante |
| `PATCH` | `/periods/:period` | Último día del semestre `{endsOn: 'AAAA-MM-DD' \| null}`: hasta ahí queda fijo el enlace de quien marca por QR |

### Reportes
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/reports/summary` | Resumen agregado para el panel de reportes, acotado al alcance de quien pregunta |
| `GET` | `/reports/pdf/consolidado` | PDF con nota final, estado y % asistencia |
| `GET` | `/reports/pdf/grades` | PDF de notas por corte y componente |
| `GET` | `/reports/pdf/attendance` | PDF de registros de asistencia |
| `GET` | `/reports/pdf/combined` | PDF notas + asistencia |
| `GET` | `/reports/excel/consolidado` | Excel consolidado (Cédula, Estudiante, C1, C2, C3, Nota final, Estado, Asistencia, Semestre) |
| `GET` | `/reports/excel/grades` | Excel de notas |
| `GET` | `/reports/excel/attendance` | Excel de asistencia |
| `GET` | `/reports/excel/combined` | Excel notas + asistencia |

### Asistente de IA
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/ai/status` | Estado de Ollama: activo, modelo cargado, URL |
| `POST` | `/ai/chat` | Rubri: intención interna, contexto académico acotado y respuesta local |
| `POST` | `/ai/predict` | Nota necesaria para aprobar + escenarios por estudiante |

### Agenda y horario
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/agenda` | Clases, evaluaciones y eventos con horas absolutas + `campusOffsetMinutes` |
| `GET` | `/schedules` · `POST` | Franjas semanales — **único sitio donde se escribe una clase** |

### Importación en dos pasos
| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/enrollments/import/scan` | **Propone** un listado XLSX, PDF o foto, con confianza por fila |
| `POST` | `/grades/import/scan` | **Propone** notas leídas de Excel, PDF o foto |
| `POST` | `/attendance/scan` | **Propone** una planilla de asistencia fotografiada |
| `POST` | `/grades/bulk` · `/attendance/scan/confirm` | **Escriben** lo que el docente ya revisó |

Escanear nunca escribe. Una cédula mal reconocida no da error: crea un
estudiante que no existe y lo matricula, y eso se descubre semanas después.
CSV/TSV se interpreta en el escritorio y pasa por la misma previsualización.
El formato binario `.xls` legado no se procesa: debe guardarse como `.xlsx` o
`.csv`; intentar tratarlo como OOXML sería aceptar resultados corruptos.

### Actividades académicas
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/activities` | Listado paginado y filtrable (materia, grupo, periodo, estado, fechas) |
| `GET` | `/activities/:id` | Detalle. Comprueba el alcance por documento, no solo al listar |
| `POST` | `/activities` | Crear. El `teacherId` de un docente se fuerza al de su sesión |
| `PATCH` | `/activities/:id` | Editar título, descripción, fecha, peso o adjunto |
| `POST` | `/activities/:id/cierre` | Cerrar. Lo puede hacer el docente dueño |
| `POST` | `/activities/:id/reapertura` | Reabrir. **Solo ADMIN/COORDINATOR** |
| `DELETE` | `/activities/:id` | Eliminación lógica |
| `POST` | `/activities/avisos/scan` | Pasada manual del escáner de vencimientos |

**`LATE` no se persiste.** El estado guardado es `OPEN` o `CLOSED` —una decisión
de una persona— y el `estado` que devuelve la API se deriva comparando `dueAt`
con el reloj del servidor. Guardarlo obligaría a un proceso que recorriera todas
las actividades cada minuto, y cualquier fallo suyo dejaría vencidas
presentándose como abiertas sin que nadie lo notara.

### Periodos académicos y cierre oficial
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/periods` | Todos: los registrados y los que solo existen por sus datos |
| `GET` | `/periods/current` | Semestre vigente según las fechas del ADMIN (o el calendario), para cualquier sesión |
| `PATCH` | `/periods/:period` | Fija `startsOn`/`endsOn`; crea el periodo si no existe (ADMIN) |
| `GET` | `/periods/:period` | Estado, progreso del cierre y resumen de la fotografía |
| `POST` | `/periods/:period/cierre` | Inicia o **retoma** el cierre (**solo ADMIN**: el periodo es global) |
| `POST` | `/periods/:period/cierre/abortar` | Devuelve a `OPEN` un cierre atascado (ADMIN) |
| `POST` | `/periods/:period/reapertura` | Reabre con motivo obligatorio (**solo ADMIN**) |
| `GET` | `/periods/:period/fotografia` | Consolidado congelado, paginado y acotado al alcance del rol |
| `GET` | `/periods/:period/fotografia/resumen` | Contadores de la fotografía (sin STUDENT) |

Con el periodo en `CLOSING` o `CLOSED`, **notas, asistencia y matrículas
responden 409** con un mensaje que explica el estado. Horarios, actividades,
avisos y eventos del calendario siguen editables: no forman parte del acta, y
bloquearlos impediría corregir datos sin proteger nada.

### Casos de inasistencia
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/attendance/casos` | Casos abiertos por patrón, acotados al docente |
| `POST` | `/attendance/casos/:id/intervencion` | Registrar seguimiento |
| `POST` | `/attendance/patrones/scan` | Pasada manual del escáner (ADMIN/COORDINATOR) |

### Historial del estudiante
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/students/:id/historial` | Línea de tiempo unida y ordenada por el backend |

Une matrículas, notas, ausencias y retrasos, alertas de riesgo, intervenciones,
patrones de inasistencia, actividades y cierres de periodo. **El cliente no
cruza colecciones**: si lo hiciera, el escritorio y el móvil contarían dos
historias distintas del mismo estudiante.

### Coordinación y personal
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/coordinacion/programas` | Carreras que esta cuenta puede mirar |
| `GET` | `/coordinacion/resumen` | Cifras por programa: materias, grupos, docentes, promedio, riesgo |
| `GET` | `/coordinacion/materias` | Materias del alcance, **cada una con su docente** |
| `GET` | `/coordinacion/docentes` | Docentes del alcance, con las materias que dictan en él |
| `GET` | `/coordinacion/grupos` | Grupos abiertos en el alcance |
| `GET` | `/coordinacion/export.xlsx` | Un libro con las tres hojas |
| `GET` | `/usuarios` · `/usuarios/roles` | Personal y catálogo de roles (**solo ADMIN**) |
| `POST` | `/usuarios` | Alta de una cuenta con su rol y sus carreras (**solo ADMIN**) |
| `PATCH` | `/usuarios/:id` | Cambiar rol, nombre o carreras (**solo ADMIN**) |
| `DELETE` | `/usuarios/:id` | Baja lógica: la cuenta pierde el acceso, su historial se conserva |

Todo `/coordinacion` es lectura, así que secretaría entra a lo mismo. El alta va
por `POST /usuarios` y no por `/auth/register`: esa ruta firma los tokens de la
cuenta recién creada, y crear personal desde ahí dejaba credenciales de otra
persona en la sesión de quien la crea.

### Administración
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/audit` · `/audit/:id` · `/audit/catalogo` | Registro de auditoría (**solo ADMIN**) |
| `GET` | `/system/health` | Estado profundo: integraciones y tareas (ADMIN/COORDINATOR) |
| `POST` | `/telemetry/errores` | Alta de un error de cliente (cualquier sesión) |
| `GET` | `/telemetry/errores` | Listado de defectos (ADMIN/COORDINATOR) |
| `PATCH` | `/telemetry/errores/:id` | Marcar resuelto o ignorado (ADMIN) |
| `POST` | `/telemetry/errores/purga` | Purga según `TELEMETRY_RETENTION_DAYS` (ADMIN) |

`/health` (sin `/api/v1`) sigue siendo la sonda pública y mínima. El estado
profundo va autenticado: contar qué integraciones hay configuradas sin sesión
sería regalar el mapa de la instalación.

### Otros
| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/students` · `/subjects` · `/groups` | Catálogo académico del docente |
| `GET` | `/students/search` | Directorio global — identidad mínima, sin notas ni riesgo |
| `GET` | `/avisos` | Avisos institucionales por sede, facultad y programa; ADMIN ve también los programados |
| `POST` · `PATCH` | `/avisos` · `/avisos/:id` | Publicar ahora o programar con fecha, hora y caducidad (ADMIN) |
| `GET` | `/uso/resumen` · `/uso/ranking` · `/uso/export.xlsx` | Estadística interna de uso de la aplicación (**solo ADMIN**) |
| `POST` | `/auth/aviso-uso` | Marca visto el aviso de uso y privacidad de la propia cuenta |
| `POST` | `/feedback` | Buzón de sugerencias y reportes de error |
| `GET` | `/trabajos-grado/formatos` | Formatos oficiales — solo directores de trabajo de grado |
| `GET` | `/professors` · `PATCH /professors/:id` | Gestión de docentes (ADMIN) |
| `POST` | `/uploads/image` | Subida de imagen — solo JPG, PNG, WebP o GIF verificados |
| `GET` | `/health` | Sonda: estado del servidor **y** de la base de datos |

---

## WebSocket en tiempo real

El servidor emite eventos a **salas privadas por usuario** (`user:<id>`), nunca en broadcast global.

**Conexión (requiere JWT en el handshake):**
```javascript
// Escritorio v2 / Flutter / JS
const socket = io("http://localhost:4000", {
  transports: ["websocket"],
  auth: { token: accessToken },
});
```

Al conectar, el servidor une al cliente a dos salas: `user:<id>` y `role:<ROL>`.
Los roles `ADMIN` y `COORDINATOR` además reciben los eventos dirigidos a otros
usuarios.

**Eventos emitidos:**

| Evento | Payload | Cuándo |
|--------|---------|--------|
| `sync:ready` | `{ ok: true }` | Al completar el handshake |
| `sync:update` | `{ entity, action, id }` | Ante cualquier cambio de datos |
| `sync:pong` | `{ ts }` | Respuesta a `sync:ping` |

`sync:update` es un **evento único** con el detalle en el payload, no una familia
de eventos por entidad:

| Campo | Valores |
|-------|---------|
| `entity` | `student` · `subject` · `group` · `grade` · `attendance` · `attendanceSession` · `attendanceCase` · `enrollment` · `notification` · `schedule` · `activity` · `professor` · `period` · `gradeTemplate` · `gradeStructure` · `clientError`, entre otras |
| `action` | `create` · `update` · `delete` · `bulk` · `read` · `risk` · `reorder` |
| `id` | Identificador del registro afectado |

Los dos clientes mapean cada `entity` a lo que invalidan —el escritorio en
`desktop/src/core/realtime/socket.ts`, el móvil en `flutter_app/lib/app.dart`—,
así que solo se refresca la pantalla afectada. `desktop/tests/unit/sync-map.test.ts`
fija que ninguna entidad emitida se quede sin entrada.

Hay un segundo evento, `notification:new`, con el documento de la notificación:
`sync:update` dice «esta caché caducó» y este dice «avísale».

---

## Reportes y exportaciones

- **PDF paginados**: encabezado repetido en cada página nueva, texto legible (color de relleno siempre reseteado), márgenes correctos.
- **Excel**: encabezado con fila fija (`freeze`), filtros automáticos, anchos de columna ajustados.
- Todos los reportes soportan filtros por `period`, `subjectId`, `groupId`, `studentId`.

---

## Riesgo académico

El backend evalúa riesgo combinando **rendimiento parcial + asistencia**:

| Nivel | Condición |
|-------|-----------|
| 🔴 **ALTO** | Puntaje ≥ 60 · ó · asistencia < 60% · ó · promedio < 2.0 |
| 🟡 **MEDIO** | Puntaje ≥ 30 · ó · asistencia < 70% · ó · promedio < 3.0 |
| 🟢 **BAJO** | Ninguna de las anteriores |

> El riesgo usa `calcularPromedioParcial()` — solo los cortes ya calificados, con pesos renormalizados — para evitar que un buen estudiante aparezca en riesgo a mitad de semestre por cortes aún no dictados.

**Activación automática:** `RISK_SCAN_INTERVAL_MIN=30` en `.env`
**Activación manual:** botón «Escanear riesgo» en la app de escritorio (pantallas
*Riesgo* y *Notificaciones*) o `POST /notifications/risks/scan`

En la app de escritorio v2, cada alerta muestra siempre el **motivo** junto al
nivel —nunca solo un color—, porque de esa insignia depende que un docente
decida intervenir con un estudiante.

Las notificaciones son **idempotentes** (sin duplicados) y se envían al docente y al propio estudiante por WebSocket.

---

## Rubri — asistente interno

Rubri integra tres capas separadas: interfaz emocional, clasificador NLP interno
y servicios autorizados del backend. El clasificador FastAPI/scikit-learn recibe
el mensaje y devuelve `intent`, `confidence`, alternativas y latencia. No toca
la base de datos. El backend aplica JWT, rol, alcance del docente, umbral de
confianza y lista blanca de navegación antes de devolver cualquier acción.

El dataset inicial contiene 179 expresiones españolas para 11 intenciones. La
evaluación estratificada reproducible de `rubri-intents-v3` obtuvo accuracy
0.8000, precisión macro 0.8561, recall macro 0.8000 y F1 macro 0.7946. Ollama
puede redactar respuestas más naturales dentro de la infraestructura, pero no
es obligatorio para clasificar ni para mantener operativa la plataforma.

Los detalles de privacidad, entrenamiento, endpoints, estados visuales y cómo
agregar intenciones están en [`docs/RUBRI.md`](RUBRI.md).
