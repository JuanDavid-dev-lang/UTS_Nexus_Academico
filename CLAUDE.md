# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es este repositorio

Plataforma académica de la Universitaria Tecnológica de Santander (UTS; antes Unidades Tecnológicas de Santander): notas, asistencia, riesgo académico y reportes. Un backend central (Node/TypeScript), una base de datos (MongoDB Atlas) y tres clientes que solo muestran datos. Documentación y commits en español.

**Regla de oro: ningún cliente recalcula notas, asistencia ni riesgo. Todo lo calcula el backend.** Si un cambio parece requerir lógica de cálculo en un cliente, está mal planteado — la lógica va en `backend/src/domains/`.

## Comandos

### Backend (`backend/`)
```bash
npm run dev              # tsx watch, puerto 4000
npm run build            # tsc
npm start                # servidor compilado
npm run seed             # sembrar/resetear datos de demo (credenciales demo en docs/GUIA_DE_INSTALACION.md)
npm run smoke            # smoke test — requiere el servidor arriba y sembrado
npm run test:e2e         # suite E2E completa sobre una base aislada (mongod local)
npm run test:e2e:qr      # asistencia por QR: servicio real + mongod local + Firestore simulado
npm run migrate:v3       # migración v3 — simula; con -- --aplicar escribe
npm run migrate:fechas-asistencia   # une la asistencia duplicada por fecha — simula; -- --aplicar escribe
npm run migrate:nombres-estudiantes # nombres de estudiante en mayúsculas y solo letras — simula; -- --aplicar escribe
npm run migrate:indices            # repara índices que la base tiene distintos al modelo (TTL de sesiones, únicos) — simula; -- --aplicar escribe
npm run check:env        # valida .env sin imprimir secretos
npm run check:docentes-sin-ficha  # solo lectura: cuentas PROFESSOR sin ficha
npm test                 # Vitest — dominio puro (tests/)
npm run lint             # eslint
```
`npm test` cubre `src/domains/` (grading, attendance, risk): funciones puras, sin base de datos ni servidor. Fija las reglas académicas —30/60/10, 33/33/34, aprobación en 3.0, asistencia ponderada por minutos— así que un cambio de pesos rompe una prueba en vez de cambiar notas en silencio. `npm run smoke` sigue siendo la verificación end-to-end y necesita el servidor arriba.

### Backend en Docker (desde la raíz)
```bash
docker compose -f docker-compose.local.yml up -d --build              # backend + MongoDB propio
docker compose -f docker-compose.local.yml exec api node dist/scripts/seed.js
docker compose -f docker-compose.local.yml --profile ml up -d --build # + servicio de ML
docker compose up -d --build                                          # backend contra la base de backend/.env
```
**`docker-compose.local.yml` es la pila de pruebas y no toca producción**: su base es el contenedor `mongo` (en `127.0.0.1:27018`, porque el 27017 suele tener un `mongod` del equipo) y el propio compose apaga FCM, UniPlanner y SMTP por encima del archivo de entorno. Los secretos van en `backend/.env.docker` (plantilla `backend/.env.docker.example`). `docker-compose.yml` lee `backend/.env` tal cual: con el de desarrollo es **Atlas y las integraciones reales**, y el programador de tareas del contenedor escanea y avisa sobre esos datos. La sonda de salud de la imagen mira el campo `db` de `/health`, no el código HTTP: `/health` responde 200 aunque la base no conecte.

### Escritorio v2 (`desktop/` — Tauri 2 + React 19)
```bash
npm run dev              # UI en navegador (puerto 5183), NO requiere Rust
npm run desktop:dev      # ventana nativa con HMR (requiere Rust + VS Build Tools)
npm run desktop:build    # empaqueta para el sistema donde se ejecuta:
                         #   Windows → .exe + instaladores NSIS/MSI
                         #   Linux   → .AppImage + .deb + .rpm
                         #   macOS   → usa ./abrir_escritorio_mac.command (ver «Escritorio en macOS»)
npm test                 # Vitest (tests en tests/unit/)
npx vitest run tests/unit/errors.test.ts   # un solo archivo de test
npm run typecheck        # tsc --noEmit
npm run lint
```

### Móvil (`flutter_app/`)
```bash
flutter pub get
flutter run              # emulador Android resuelve la API en http://10.0.2.2:4000
flutter test
```
**La versión de Flutter de CI y de la publicación está fijada en
`flutter_app/.flutter-version`** (hoy 3.47.8), que leen `verificar.yml` y
`release.yml`. Con `channel: stable` a secas, la 3.50 cambió el analizador
—marcó `package:flutter/material.dart` como obsoleto— y dejó en rojo PR que no
tocaban el móvil. Subir Flutter es editar ese archivo en un commit propio, con
`flutter analyze` y `flutter test` pasando en esa versión.

### Servicio ML (`ml_service/` — FastAPI + scikit-learn)
```bash
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --port 8100   # 127.0.0.1 por defecto
.venv\Scripts\python.exe -m pytest tests/
```
Escuchar fuera de `127.0.0.1` exige `ML_SHARED_SECRET` (ver `.env.example`): el
servicio se niega a arrancar sin él, porque `/train` promueve el modelo de
riesgo y `/vision/*` acepta archivos.

### Versión
```bash
node .github/scripts/subir-version.mjs patch     # o: minor | major | 1.4.2
node .github/scripts/subir-version.mjs --check   # ¿los cuatro archivos coinciden?
node .github/scripts/comprobar-version.mjs v1.0.1
```

### Arranque completo
`iniciar.ps1` (Windows) / `iniciar.sh` — instala, compila, siembra, levanta el backend y corre el smoke test. Lanzadores por app: `abrir_escritorio.bat` (Windows), `abrir_escritorio.sh` (Linux), `abrir_escritorio_mac.command` (macOS, doble clic en Finder), `abrir_android.bat`.

## Arquitectura

### Backend — Clean Architecture
- `src/domains/` — lógica de negocio **pura, sin I/O** (grading, attendance, risk). Funciones inmutables y testeables.
- `src/modules/` — capa HTTP Express por capacidad (auth, grades, attendance, enrollment, analytics, notifications, reports).
- `src/models/` — esquemas Mongoose.
- `src/shared/` — infraestructura transversal:
  - `academic.service.ts` → `computeAcademicRecords()`: **única pipeline de agregación** usada por dashboard, riesgos, notificaciones y reportes. No duplicar cálculos fuera de ella.
  - `professor-scope.ts` → toda query se filtra por `EnrollmentModel.professorId`; un docente nunca ve datos de otro. Cualquier endpoint nuevo debe respetar este scoping.
  - `socket.ts` → Socket.io con JWT en el handshake; eventos solo a salas `user:<id>` y `role:<ROL>`, nunca broadcast global.
  - `scheduler.ts` → escaneo periódico de riesgo (`RISK_SCAN_INTERVAL_MIN`).
  - `error.ts` → **traduce el error a HTTP**. `ZodError` → 400 con el campo que falla, clave duplicada de Mongo → 409, `CastError` de ObjectId → 404, error de `jsonwebtoken` (`TokenExpiredError`, `JsonWebTokenError`, `NotBeforeError`) → 401. Los 5xx se registran pero nunca devuelven detalle interno. No lanzar un `Error` pelado esperando un 400: sin `statusCode` cae a 500, y los clientes reintentan solos los 5xx.

### El molde de un módulo del backend

Tres capas, no cuatro. `domains/` (puro, con tests) → `modules/<capacidad>/` → `shared/`. Dentro de un módulo, cada archivo tiene un papel fijo:

| Archivo | Hace |
|---|---|
| `X.routes.ts` | HTTP: validar, autorizar, delegar, responder |
| `X.service.ts` | orquestación y acceso a datos |
| `X.renderer.ts` | formato de salida cuando lo hay (PDF, Excel) |

**Regla: un `.routes.ts` no importa un Modelo.** Si necesita datos, se los pide a su servicio. Es verificable con un grep y no es orden por el orden: mientras HTTP, negocio y Mongoose viven en el mismo handler, la única forma de probar el alcance de un docente es levantar servidor y base — es decir, no se prueba. Desde noviembre de 2026 **todos** los módulos la cumplen y `tests/molde-rutas.test.ts` la fija: un import de `../../models/` en un `*.routes.ts` hace fallar `npm test`. El alcance (`getProfessorScope`, `req.alcance`, `filtroDeListado`) se sigue decidiendo en la ruta; el servicio recibe el filtro ya acotado.

No se usa Clean Architecture completa a propósito. Lo que Clean protege —el dominio— ya está aislado en `domains/` y fijado por tests; añadir entidades, casos de uso y puertos por encima serían un centenar de archivos que no responden ninguna pregunta que hoy no se pueda responder.

### Puente con UniPlanner (`modules/uniplanner/`)

UniPlanner es la app del estudiante; Nexus escribe en su buzón y **no hay
ninguna ruta que traiga datos suyos**, y esa ausencia es la garantía. Lo único
que vuelve es la marca de un QR de asistencia, con cuatro campos fijos y leída
de Firestore por el servidor (ver «Asistencia por QR» más abajo).

Tres cosas que no son negociables:

- **Informa, nunca aplica.** Un aviso de faltas abre la pantalla de asistencia
  del estudiante y **no le marca ninguna**. Una nota se guarda en su simulador
  solo cuando él lo confirma.
- **El cliente dice a quién, el servidor decide qué.** Ninguna ruta acepta la
  nota ni las faltas en el cuerpo: salen de `computeAcademicRecords()`. Si el
  número viniera del cliente, esto sería «escribir en la app de otra persona».
- **`domains/uniplanner/link-id.ts` normaliza igual que UniPlanner.** El nombre
  del documento de enlace se deriva de (institución, código), así que si una
  parte normaliza y la otra no, el enlace existe, es válido y no se encuentra:
  no llega ni un aviso y no hay ningún error. La clave de institución es la del
  perfil (`Institucion.institutionId`, con guiones y hasta 40) y una prueba fija
  que **todo id que emite el panel lo acepta UniPlanner**: los dos patrones
  fueron incompatibles y eso dejaba sin enlazar a la segunda universidad que
  compartiera sigla.

Se habla con Firestore por **REST**, no con `firebase-admin`: mismo camino que
`shared/push.ts` con FCM, firmando la aserción con `jsonwebtoken`. Sin las
credenciales el canal es un no-op declarado y la lista de clase sigue igual.

Detalle completo en `docs/UNIPLANNER.md`.

`shared/uniplanner.ts` es un índice: el cliente REST y el token cacheado (una
sola instancia) viven en `uniplanner-cliente.ts`, y los enlaces, el buzón y lo
del QR en `uniplanner-enlaces.ts`, `uniplanner-buzon.ts` y `uniplanner-qr.ts`.
Lo mismo `modules/attendance-qr/attendance-qr.service.ts`, que reexporta lo
público de `-sesion`, `-confirmacion`, `-cierre` y `-lector` (estado compartido
en `attendance-qr-comun.ts`). Se importa siempre por el índice.

### Asistencia por QR (`modules/attendance-qr/`)

El docente proyecta un QR desde la pantalla de asistencia del escritorio; el
estudiante lo escanea en UniPlanner, ve sus datos como los tiene la universidad
(nombre, documento tapado, materia, grupo) y **confirma**. El docente no toca
nada. La lista de siempre no cambia: quien no tiene la app se marca a mano.

- **No hay ruta para el estudiante.** UniPlanner crea
  `attendance_sessions/{sesion}/checkins/{uid}` en su Firestore y el lector del
  servidor (`startAttendanceQrReader`, cada 3 s) lo trae. Nexus no se expone a
  internet por esto y **ninguna credencial de UniPlanner cruza**: el token de
  Firebase de un estudiante abre todo su Firestore, no tiene por qué salir de su
  teléfono. Sin sesiones abiertas no se llama a Firestore.
- **La identidad no la dice el teléfono.** La marca solo lleva el texto del QR.
  Al abrir, se leen los enlaces de los matriculados y queda un mapa
  `uid → estudiante`; la marca se resuelve con la cuenta que la creó. Un
  estudiante con varias materias tiene un solo enlace y aparece en el mapa de
  cada una de sus clases, y en el de ninguna más.
- **Qué decide si vale** vive en `domains/attendance/qr-session.ts`, puro y con
  pruebas: firma HMAC con un secreto por sesión que nunca sale del servidor
  (materia, grupo y hora son predecibles), ventana de 15 s medida con la hora de
  Firestore (una foto reenviada caduca), una marca por cuenta, ninguna cuenta
  por dos matrículas del grupo, ningún teléfono por dos cuentas. Un compañero
  escaneando en vivo por videollamada **no se puede parar**: lo ve el docente.
- **Dos pasos.** Una marca válida no escribe nada: Nexus contesta en ella con
  una vista previa (`stage: 'preview'`) y solo al leer `confirmedAt` escribe.
  La vigencia del QR se mide al escanear (`createdAt`), así que leer la
  vista previa no lo hace vencer; confirmar solo exige la lista abierta. Lo
  sin confirmar al cerrar queda `SIN_CONFIRMAR`.
- **Una vez por día.** Quien ya tiene asistencia presente de esa materia ese día
  —otra lista, o marcado a mano— recibe `YA_REGISTRADA` sin vista previa y sin
  escribir. Quien estaba ausente sí puede quedar presente en otra lista.
- **Al confirmar** se escribe solo `present: true` y `origen: 'QR'`: el retraso o
  la observación que el docente ya hubiera puesto se conservan. `lateMinutes`
  no se deduce del escaneo. **Al cerrar**, ausente a quien no confirmó y no
  tenía marca de ese día, con `$setOnInsert`: lo manual no se pisa.
- **El bloqueo lo hace valer Nexus, no solo Firestore** (`vinculos_qr_semestre`,
  `models/qr-binding.model.ts`). Las reglas de UniPlanner dejan borrar un enlace
  fijo junto con el perfil —darse de baja— y el perfil se puede recrear, así que
  `lockedUntil` solo no impedía enlazarse al código de un compañero. La primera
  asistencia confirmada ata cuenta y estudiante en el periodo (índices únicos
  por los dos lados) y lo que lo contradiga es `CUENTA_CAMBIADA`. Lo sueltan
  «desbloquear», «liberar» y «asignar» en Vínculos; `lockedUntil` se **borra**,
  no se deja en `null` (las reglas lo leerían como imborrable). Un documento que
  tiene otra cuenta se **asigna** a su dueño reescribiendo el enlace, no se
  libera borrándolo: borrado, la cuenta anterior podía volver a reclamarlo
  primero.
- **Lo que el docente marca a mano durante la lista manda** sobre la
  confirmación que llegue después (`DECIDIDA_POR_DOCENTE`); pasados
  `MAX_INTENTOS` se contesta `DEMASIADOS_INTENTOS` una vez en vez de dejar la
  marca esperando.
- **El QR es de un grupo y el grupo se pide siempre** (`groupId` obligatorio):
  una materia de la UTS (PIS701) tiene varios grupos (A194, A193, B212) y la
  etiqueta del grupo es lo que el estudiante ve al confirmar. Una lista abierta
  por grupo y docente (índice único parcial), con los matriculados de ese grupo
  y de ese docente.
- **La lista de marcas se escribe con `revision`** (control optimista) y solo si
  cambió: una pasada vacía, cada 3 s, no escribe en la base.
- **El enlace queda fijo** (`lockedUntil` en `institution_links`) **hasta el
  último día del semestre** de la clase: el que pone la administración en
  Periodos (`AcademicPeriod.endsOn`, del acuerdo del Consejo Académico) o, sin
  él, el de `domains/periods/period-calendar.ts` (30 jun / 20 dic, que cubren
  el calendario UTS con margen). Es lo que impide cambiar el documento por el
  de un compañero, marcar por él y volver al propio; en vacaciones se libera.
  Se escribe una vez por estudiante y semestre, no en cada clase.
- **El enlace se verifica solo** (`modules/uniplanner/verificacion.service.ts`,
  puro en `domains/uniplanner/link-verification.ts`): el estudiante manda
  universidad, documento (solo dígitos) y nombre completo (solo letras, en
  mayúsculas), y Nexus lo verifica cuando casan con un estudiante matriculado en
  esa universidad con ese nombre —todas las palabras, en cualquier orden, sin
  tildes—. Scheduler cada minuto por cursor sobre `verificationRequestedAt`
  (solo lo nuevo) y re-comprobación al matricular, al importar fichas y al
  corregir el nombre en la ficha. **La universidad sale de la matrícula**: un
  estudiante registrado sin matricular no tiene ninguna y queda `not_matched`
  hasta que lo matriculan. Un solo estado de fallo (`not_matched`) para no
  revelar qué documentos existen; el motivo (`motivoSinCoincidencia`) solo lo
  ven la institución en «Vínculos» y la auditoría. Al quedar verificado —solo o a mano— le llega
  un aviso `notice` a su buzón, con id fijo por enlace
  (`idDelAvisoDeVerificacion`): el cursor y una matrícula pueden verificarlo a
  la vez y el aviso es uno. **Comprueba datos, no identidad**: quien conozca el
  nombre y el documento de un compañero puede escribirlos; por eso siguen las
  demás capas.
- **El enlace lo gestiona la institución, no el docente** (pantalla «Vínculos
  UniPlanner», `modules/uniplanner/vinculos.service.ts`): es uno por estudiante
  con su universidad y vale para todas sus materias, así que verificarlo,
  desbloquearlo o liberarlo lo hacen ADMIN y coordinación —secretaría solo
  consulta—, acotados a su institución y su alcance. El estudiante pide
  revisión desde su app (`link_requests/{uid}`: se equivocó de código, o su
  código lo tiene otra cuenta) y el scheduler avisa cada 5 min a ADMIN y a la
  coordinación de esa universidad.
- **UniPlanner tiene su mitad**: escáner con acceso rápido en el inicio, reglas
  de `attendance_sessions`/`checkins`, `lockedUntil` intocable y un enlace por
  cuenta. El contrato está en `docs/UNIPLANNER.md` §8, y un QR de referencia
  copiado en las pruebas de los dos repositorios fija que el formato no diverja.

### Fecha de una clase (`domains/attendance/class-date.ts`)

`Asistencia.date` es **siempre el mediodía del campus** del día de la clase.
Antes cada escritor mandaba el día a su manera —el escritorio mediodía local,
el móvil medianoche sin zona que el servidor leía en la suya, la planilla
`AAAA-MM-DD` como medianoche UTC—, y el índice único es (estudiante, materia,
`date`): dos instantes para el mismo día eran dos clases, el porcentaje contaba
el día dos veces y ningún cliente lo delataba, porque todos pintan
`slice(0, 10)`. Toda ruta que escriba asistencia valida con
`campoFechaDeClase` (`shared/class-date.ts`); una fecha ambigua
(`13/09/2026`) es un 400, no una adivinanza. **Lo anterior se migra con
`npm run migrate:fechas-asistencia`** (`planearMigracionDeFechas`, puro y con
pruebas): en cada clase duplicada se queda el registro vivo modificado más
recientemente, los demás se respaldan en `asistencias_respaldo_fechas` y se
borran, y el que queda recibe la fecha canónica. Es idempotente; en la base de
producción había 15 clases duplicadas de 59 registros (septiembre de 2026).
Hay que volver a pasarla tras desplegar el backend nuevo, por lo que el
servidor viejo haya escrito mientras tanto.

### Quién ve qué (`domains/scope/`)

La garantía de que un docente no ve los estudiantes de otro es **lógica pura y probada**, no código repartido por las rutas. Dos funciones importan:

- `construirAlcance()` — materias, grupos y estudiantes de un docente. La matrícula manda; las listas `studentIds[]` legadas **suman**, nunca sustituyen.
- `filtroDeListado()` — **el ámbito del rol se aplica DESPUÉS de lo que pide la URL.** Escrito al revés, un estudiante recuperaba las notas de otro con `?studentId=` y la respuesta era un 200 con una lista impecable. Ese fallo estuvo vivo en `GET /grades` y no en `GET /attendance`, con el mismo código y dos líneas intercambiadas — por eso vive en una función y no copiado en cada ruta.

El mismo patrón en reportes: `filtrosDeConsulta()` fuerza el `teacherId` del docente **siempre**, no solo cuando la petición no trae uno.

### Documento del estudiante y grupos

- **`Estudiante.fullName` se guarda en mayúsculas y solo con letras**
  (`campo.nombrePersona`): los signos de las planillas (coma, guion,
  apóstrofo) se quitan y un número es un 400. UniPlanner guarda el nombre del
  enlace igual. Lo anterior se normaliza con `npm run
  migrate:nombres-estudiantes` (simula; `-- --aplicar` escribe, con respaldo en
  `estudiantes_respaldo_nombres`). Aplicada en la base de producción el
  13 de septiembre de 2026: 23 nombres, ninguno con números ni símbolos. Es
  idempotente.
- **`Estudiante.code` es el número de documento de identidad, solo dígitos (4 a
  15).** `campo.documento` (`shared/validation.ts`) quita los puntos, espacios y
  guiones con que se escribe una cédula y rechaza cualquier letra o símbolo; lo
  usan el alta, el lote y la matrícula masiva, y los formularios de los dos
  clientes no dejan teclear otra cosa. UniPlanner exige lo mismo en su enlace
  (cliente y reglas). Con letras, la misma persona podía existir dos veces
  (`1098765432` y `CC1098765432`) y el enlace, solo numérico, no encontraba a
  ninguna.
- **El grupo no es la materia.** `PIS701` es Ingeniería del Software y `A194`
  uno de sus grupos. El primer grupo nacía con el código de la materia como
  nombre; ahora se pide al crear la materia (escritorio y móvil), `POST|PATCH
  /groups` lo normaliza a mayúsculas y **rechaza** un nombre igual al código de
  la materia, y la lista de estudiantes deja crear más grupos y renombrar los que
  quedaron mal (con un aviso sobre ellos).
- **El móvil también matricula** (`features/subjects/agregar_estudiantes_sheet.dart`):
  «Agregar estudiantes» en la pantalla de la materia —barra superior y estado
  vacío; no para secretaría—. Se elige el grupo (o se crea uno) y se busca en
  el directorio (`POST /enrollments`) o se pega una lista de documento y
  nombre (`POST /enrollments/bulk`). Antes el móvil creaba materia y grupo pero
  no tenía forma de meter a nadie: su «Importar lista» del directorio da de
  alta **sin grupo**. `parseRoster(exigirPrograma: false)` es el modo de
  matrícula, y los dos modos validan el nombre con la regla del servidor para
  que un número en un nombre sea un error de su línea y no un 400 del lote.
- **Asistencia y notas se ven por grupo.** Asistencia (escritorio y móvil) exige
  elegir el grupo cuando la materia tiene varios y solo carga a sus
  matriculados; Notas filtra el consolidado por grupo. El consolidado filtra por
  la **matrícula** del grupo y no por `Nota.groupId`, que casi siempre está vacío
  porque las notas se capturan por materia.
- **`POST /attendance/bulk` exige matrícula en la materia (y en el grupo, si
  viene)**, de una consulta y con el mismo respaldo legado que la ruta unitaria.
  El móvil mandaba la lista de *todos* los estudiantes del docente, y cada uno
  quedaba con asistencia en una materia que no cursa.

### Panel de una materia (Materias)

Tocar una materia abre **todo lo que se hace con ella** en una ventana:
`components/panel-de-materia.tsx` en el escritorio (diálogo ancho) y
`features/subjects/panel_de_materia.dart` en el móvil (hoja inferior). Las
cifras (estudiantes, grupos, promedio, aprobados, reprobados) son las del
`resumen` del consolidado: aquí no se calcula nada. Solo se ofrece lo que el rol
puede usar y, en la web, lo que la web tiene (`can` + `rutaEnWeb`).

- **Pasar lista y Notas abren con la materia y el periodo ya elegidos.** En el
  escritorio, por la URL (`?materia=&periodo=`), que las dos pantallas leen al
  montarse. En el móvil las pantallas viven en su rama del `indexedStack` y no
  se reconstruyen al entrar, así que la petición va por `materiaPedidaProvider`
  con su `destino`: con las dos ramas vivas, cada pantalla toma solo la suya y
  la suelta.
- El móvil no tiene exportar, editar ni eliminar en la hoja; exportar está en
  Reportes.

### Alcance de estudiantes
- `GET /students` acepta `subjectId`, `groupId`, `period` y `q`. Para un docente los filtros se **intersectan** con su alcance, no lo reemplazan: pedir una materia ajena devuelve lista vacía, nunca los datos de otro.
- `GET /students/search` es el directorio global (identidad mínima: cédula, nombre, programa) y existe para poder matricular a alguien que aún no es tuyo. Exige 3 caracteres y tope de 50. **No devuelve notas, asistencia ni riesgo** — si algún día hace falta más campo, revisa primero si no estás filtrando el expediente de un estudiante ajeno.
- Los endpoints por id (`GET /students/:id`, `PATCH /students/:id`) comprueban el alcance con `professorOwnsStudent()`. Filtrar solo el listado deja la ficha accesible a quien copie un id.
- **`POST /students/bulk` también comprueba el alcance**, y no es redundante con lo anterior: su upsert casa por **cédula**, no por id, así que era la puerta de atrás del `PATCH`. Bastaba mandar la cédula de cualquiera —y las entrega `GET /students/search`, que es el directorio global— para reescribirle nombre, programa y correo. `particionarLotePorAlcance()` (`domains/scope/`, puro y con pruebas) separa lo que crea de lo que modifica: **crear a quien no existe se permite siempre** (es el trabajo de la ruta), modificar a quien ya existe solo dentro del alcance. Las filas rechazadas vuelven en la respuesta; descartarlas en silencio sería una pérdida de datos con buena presentación.

### Roles y alcance

Cinco roles: `ADMIN`, `COORDINATOR`, `SECRETARY`, `PROFESSOR`, `STUDENT`
(`shared/types.ts`). Un docente se acota por **matrícula**; coordinación y
secretaría por **programa académico**; ADMIN no se acota.

- **El alcance por programa vive en `domains/scope/program-scope.ts`** (puro, con
  pruebas) y se carga una vez por petición en `middlewares/scope.ts`, que deja
  `req.alcance`. Es global sobre `apiRouter`: una ruta que se olvidara de pedirlo
  consultaría sin acotar y devolvería datos de otra carrera con un 200.
- **Sin programas asignados el alcance es la institución entera.** Es lo que
  estas cuentas veían antes de que el alcance existiera; cerrarlo a «nada» habría
  dejado a las ya creadas mirando pantallas vacías tras actualizar. Se restringe
  asignando programas desde `PATCH /usuarios/:id`, que queda en la auditoría.
- **Coordinación se asigna por área, no por título.** Una carrera de las UTS es
  una cadena propedéutica —el ciclo tecnológico continúa en el profesional sobre
  la misma línea—, así que `AREAS` en `domains/catalog/uts.ts` agrupa los dos y
  la pantalla marca la carrera entera con una casilla. **Se guardan los ids de
  programa, no el área**: el área es cómo se elige, no cómo se guarda, así el
  motor de alcance no cambia y una adscripción a un solo ciclo sigue siendo
  representable (la interfaz la marca como «a medias»). Una prueba fija que
  ningún programa del catálogo se quede sin área: uno huérfano no daría error,
  sería una carrera que nadie puede coordinar.
- **El programa de una materia manda; el del docente es respaldo.**
  `Materia.programa` es el dato declarado; si falta —datos previos al campo— se
  deduce de `Profesor.programas`. La API marca lo deducido (`programaDeducido`) y
  el escritorio lo pinta con un asterisco: un dato aproximado que se lee como
  declarado acaba en un acta.
- **Secretaría = coordinación sin escritura.** No se implementa repitiendo el rol
  en las sesenta llamadas de `requireRole`: `domains/scope/role-access.ts` decide
  las dos cosas —`rolesEfectivos()` la hace valer como coordinación **solo en
  lectura**, y `bloquearSoloLectura` (global, en `routes/index.ts`) corta
  cualquier `POST`/`PATCH`/`PUT`/`DELETE` que no esté en una lista corta de
  excepciones (sesión, bandeja propia, telemetría, sugerencia propia). El corte
  es por método, no por ruta: marcar cuáles escriben deja fuera la que se añada
  mañana, y una ruta de escritura sin marcar no falla, concede.
- Exportar es **leer**: los exportables son `GET` a propósito, para que secretaría
  pueda descargarlos.
- **Todo lo que coordinación y secretaría leen o escriben pasa por `req.alcance`**,
  no solo los listados principales. La auditoría de roles encontró que agenda
  (horarios, eventos —incluidos los recordatorios personales de los docentes— y
  actividades), `GET /schedules`, actividades, casos de inasistencia, seguimiento
  de riesgo, `GET /ml/risk`, el asistente (`/ai/*`), el consolidado de reportes,
  `/reports/summary`, la fotografía del cierre, el historial del estudiante, la
  cola de registro y los avisos de UniPlanner respondían con datos de **todas
  las universidades**. Ahora cada uno acota por `subjectIds`/`studentIds` del
  alcance o por `institutionId`, y lo de fuera responde 404 o lista vacía. En
  escritura: matrículas, grupos y actividades se comprueban contra `groupIds` /
  `subjectIds`; los eventos de agenda los edita **solo su autor** (o ADMIN);
  coordinación solo cambia `programa` de una materia y solo hacia uno de sus
  programas; anotar un seguimiento ya no cambia el `teacherId` del caso (queda
  en `interventionBy`).
- **Lo global es de ADMIN.** Cerrar un periodo (el mismo `2026-2` para todas las
  universidades), reentrenar el modelo (`POST /ml/train`, uno para todas) y la
  bandeja completa de sugerencias. Coordinación consulta el periodo y el acta de
  sus carreras, ve sus propias sugerencias y lee los avisos vigentes para sus
  programas.
- **Lo personal es de su dueño.** Las notificaciones —su contenido por socket
  (`emitSoloAUsuario`), su bandeja y su sincronización— son de quien las recibe
  en todos los roles, ADMIN incluido: la copia a las salas administrativas que
  hace `emitToUser` es para invalidar cachés, no para leer la campana de otro.
- **Secretaría se nombra en las pocas escrituras que su lista blanca deja
  pasar** (`POST /feedback`, `POST /ai/chat|quick`): `rolesEfectivos` solo la
  hace valer como coordinación al **leer**, así que sin nombrarla en
  `requireRole` la excepción de `role-access.ts` terminaba en 403. En los
  clientes, `analytics.intervene` separa ver el riesgo de anotar sobre él, y el
  escritorio protege cada ruta con la misma capacidad que el menú
  (`app/require-capability.tsx`).

`GET /coordinacion/*` (materias con su docente, docentes, grupos, resumen y
`export.xlsx`) es una sola pipeline —`coordination.service.ts`— rebanada tres
veces: calcular cada corte por separado garantizaba que el promedio de una
materia acabara sin coincidir con el del docente que la dicta. Los números salen
de `computeAcademicRecords()`; aquí no se calcula ninguna nota.

`POST|GET|PATCH|DELETE /usuarios` es **solo ADMIN**: quien asigna programas decide
alcances, y un rol no puede mover su propio techo. Nadie se quita a sí mismo el
rol de administración —es lo que impide dejar la instalación sin nadie que pueda
deshacerlo. El alta va por `POST /usuarios` y **no** por `/auth/register`:
aquella ruta firma los tokens de la cuenta recién creada —nació para el primer
administrador—, así que crear personal desde ahí dejaba las credenciales de otra
persona en la sesión de quien la crea. El formulario vive en el escritorio, en
Configuración → «Cuentas del personal»; la gestión continua, en Personal.

### Cuentas, sesión y recuperación
- **`POST /auth/register` es solo para ADMIN.** Acepta `role: 'ADMIN'` y la ficha de docente nace `APROBADO`, así que abierto era un generador público de administradores que además saltaba entero el diseño de `/registro`. Quien se da de alta por su cuenta pasa por `/registro`: interruptor de la administración, estado `PENDIENTE` y revisión humana.
- **`POST /auth/refresh` rota el token** (RTR): cada canje quema el anterior sobre la misma sesión. Reutilizar uno ya rotado revoca **toda** la familia de sesiones del usuario, que es la única señal disponible de que alguien copió un token.
- **Una sesión dura 15 días sin uso y queda atada al equipo** (`domains/session/session-policy.ts`, con pruebas). Cada renovación empieza otros 15, y el escritorio renueva una vez al día mientras está abierto, así que solo caduca quien cierra la aplicación y no vuelve en dos semanas. El escritorio manda `deviceId` —aleatorio, generado una vez y guardado en el almacén del sistema (`core/auth/device-id.ts`), **no se borra al cerrar sesión**— en `/login`, `/refresh` y `/password`; el servidor guarda su hash en `Sesion.deviceIdHash` y solo deja rotar esa sesión al mismo equipo, dentro del mismo `findOneAndUpdate`. Un refresh token presentado desde otro equipo (o sin `deviceId`) **revoca esa sesión** y responde 401. El móvil también manda `deviceId` (`core/auth/device_id.dart`: 16 bytes aleatorios en el almacén seguro, clave `device_id`, **no se borra al cerrar sesión**) en `/login`, `/refresh` y `/password`. Las sesiones sin `deviceIdHash` —las anteriores— siguen como antes y quedan atadas al primer equipo que las renueva con identificador. `REFRESH_TOKEN_TTL` baja a `15d` por defecto; la caducidad que manda es `Sesion.expiresAt`.
- **«Mantener la sesión iniciada»** (casilla del acceso del escritorio, marcada por defecto y recordada en `localStorage`): desmarcada, `tokenService.set(..., { persistir: false })` deja los tokens solo en memoria y borra los guardados, y las renovaciones conservan esa elección. Es para la sala común: cerrar la ventana termina la sesión.
- **Solo el servidor termina una sesión; no contestar no la termina.** El refresco del escritorio distingue `rejected` (el servidor dijo que no: se borra) de `unreachable` (sin conexión, 5xx o 429: se conserva y la petición falla como `network`). Al arrancar, un `/auth/me` sin respuesta deja la sesión en `unreachable` —pantalla que reintenta sola cada 15 s— en vez de borrarla. Antes cualquier fallo al arrancar borraba los tokens, y abrir la app con el servidor apagado o aún despertando acababa siempre en el inicio de sesión.
- **El código de recuperación se envía por correo, nunca en la respuesta.** Solo vuelve en `devCode` con `ALLOW_DEV_RECOVERY_CODE=1`, fuera de producción y sin `SMTP_HOST`: las tres condiciones a la vez. Devolverlo siempre convierte `/recovery/request` en una toma de cuenta de un solo paso, porque basta conocer un correo del directorio. Antes bastaban las dos últimas condiciones, es decir, **se deducía de dos ausencias**: un despliegue que olvidara `NODE_ENV` y no tuviera SMTP lo devolvía sin que nadie lo hubiera decidido. Deducir un permiso a partir de lo que falta es lo contrario de conceder un permiso.
- **`POST /auth/password` cambia la contraseña propia y lo puede hacer cualquier rol** (incluida secretaría: escribe sobre su cuenta y sobre nada más, por eso está en la lista blanca de `role-access.ts`). Exige la actual —con solo el token, un equipo desbloqueado sería una toma de cuenta en dos clics—, **revoca todas las sesiones** y devuelve un par nuevo: sin eso, cambiarse la contraseña echaba al propio usuario al inicio de sesión y se leía como una avería. Está en Configuración de los dos clientes.
- Las contraseñas van acotadas a 128 caracteres en todas las rutas: bcrypt solo mira 72 bytes, y sin tope `bcrypt.compare` con una cadena de megabytes ocupa el único hilo del proceso.

- **«Mantener la sesión iniciada» también en el móvil** (casilla del acceso, marcada por defecto y recordada en `mantener_sesion`). Desmarcada, `login(..., mantener: false)` no guarda tokens ni usuario y borra lo guardado; las renovaciones y el cambio de contraseña respetan la elección. La bandeja de salida va siempre a disco.
- **Renovación diaria en el móvil** (`core/auth/keep_alive.dart`, misma regla que el escritorio): al entrar y al volver a primer plano, si el refresh token tiene más de un día, se renueva por el mismo vuelo único que el 401 (`renewAccessToken`). Una sesión mantenida no caduca por abrir la app poco.

### Listados: carga progresiva en los dos clientes

El backend paginaba desde hace tiempo y **casi nadie se lo pedía**: las pantallas
llamaban sin `page` ni `limit` y recibían el tope por defecto entero — mil
documentos completos en Estudiantes, en cada montaje. El render nunca fue el
problema (`DataTable` está virtualizada, el móvil usa `ListView.builder`); lo
caro son los mil documentos saliendo de Atlas y cruzando el wifi del aula.

- **Escritorio**: `useListadoPaginado` (`shared/hooks/`) sobre `useInfiniteQuery`.
  Para una tabla, `DataTable` con `{...propsDeTabla}`; para una lista de
  tarjetas, `CargarMasAlLlegar` (`shared/ui/`), que es un centinela con
  `IntersectionObserver` — en `DataTable` no vale, porque el disparo tiene que
  salir de su virtualizador. La marca de «esto acaba de llegar» la comparten los
  dos con `useTandaNueva`. Página de 50.
- **Móvil**: `PaginaDe<T>`, un `AsyncNotifier` que acumula, y `ListaProgresiva` +
  `ElementoQueEntra` (`core/widgets/`). Página de 30.
- **Paginan**: estudiantes, auditoría, personal, docentes y sugerencias en
  escritorio; directorio y supervisión en móvil.

**Acotar por institución.** `GET /usuarios` y `GET /professors` aceptan
`?institutionId=` (slug o `_id`), y las tres pantallas administrativas —personal
y docentes en escritorio, supervisión en móvil— llevan su selector. Sin él, un
ADMIN veía las cuentas de todas las universidades mezcladas y encontrar a
alguien de una concreta pasaba por acertar su nombre, que con paginación es
peor. Dos detalles: el slug **se resuelve antes de filtrar**, para que uno
desconocido dé 404 y no una lista vacía que se lee como «esa universidad no
tiene a nadie»; y el selector **solo aparece con más de una institución**,
porque con una sola es un desplegable que no filtra nada.
- Los dos tamaños están elegidos para que la **primera** pantalla se llene de una
  vez; bajarlos haría que la primera ya necesitara dos viajes.

Cuatro cosas que hay que conservar:

- **Paginar exige mover la búsqueda al servidor.** Las pantallas filtraban en
  memoria, y eso solo funciona mientras lo descargado sea *todo*: con páginas, el
  estudiante de la quinta deja de existir para la búsqueda y **nada lo indica**.
  Por eso `GET /students?q=` cubre ahora también `email` y `program`, y
  `GET /professors?q=` resuelve las cuentas que casan por correo o `fullName`
  —viven en Usuario, no en la ficha— y las suma al `$or`.
- **El disparo del escritorio sale del virtualizador**, no de un centinela: un
  nodo extra dentro del contenedor virtual descuadra el alto total. Ocho filas de
  margen — con el umbral en el final exacto la lista se para en seco y se siente
  como un fallo.
- **La animación de entrada no toca `transform` en el escritorio**: el
  virtualizador ya lo usa para posicionar. La fila solo aparece y el
  desplazamiento lo hacen sus celdas. Y se limpia con un temporizador, porque una
  fila que sale de pantalla y vuelve **se remonta**: sin eso, cada viaje del
  cursor volvería a animar lo mismo.
- **El notifier del móvil no pasa por `AsyncLoading` al buscar.** Con
  `AsyncLoading` la pantalla pinta el esqueleto sobre todo el `Column` —incluido
  el buscador—, y al desmontarse el campo se lleva el texto escrito y el foco.

Es un `AsyncNotifier` y no un `FutureProvider.family` sobre el término: una
familia sin `autoDispose` deja una instancia viva por cada texto que alguien
escriba, y con `autoDispose` se perdería el acumulado al cambiar de pestaña.

**Al añadir un listado paginado, regístralo en el mapa de invalidación de los dos
clientes.** El directorio paginado es otro provider que el que ya estaba: sin esa
línea el evento `sync:update` llega, no encuentra nada que invalidar y la
pantalla se queda con la lista vieja.

### Listados: paginación y campos acotados
`shared/validation.ts` es la fuente única de los topes de texto (`nombre`, `linea`, `nota`, `parrafo`, `correo`, `url`) y de la paginación. Un `z.string()` sin `.max()` es una puerta abierta: el cuerpo admite 2 MB y lo que entra **se guarda**, así que después viaja en cada listado que lo incluya.

`paginacionCon(porDefecto)` añade `page` y `limit` a un listado y devuelve `{items, total, page, limit, hasMore}`. Dos reglas:
- **`items` se queda en la raíz.** Los clientes que ya leían `data.items` siguen funcionando; cambiar la forma habría obligado a publicar los tres a la vez.
- **El valor por defecto de cada endpoint es el tope que ya devolvía** (1000 en estudiantes, notas y asistencia; 2000 en matrículas; 200 o 100 en el resto). Bajarlo a un número redondo habría dejado a los móviles ya instalados pidiendo la lista de siempre y recibiendo la décima parte, sin ningún error: la toma de asistencia perdería a medio salón y nadie sabría por qué. La paginación se pide; no se impone.

### Límites de tasa (`middlewares/rate-limit.ts`)

Tres capas que se acumulan, **todas contando por usuario cuando hay sesión y por
IP cuando no**: `limiteGeneral` (600/15 min), `limiteEscritura` (120/15 min,
solo métodos que modifican) y `limiteLotes` (20/15 min, las cuatro rutas masivas,
los tres escáneres y los tres avisos de UniPlanner que reparten a una lista). Login aparte, y **contando solo los
intentos fallidos**: por IP (30/15 min, el freno a una máquina probando
contraseñas) y además por correo normalizado (10/15 min, el freno a repartir
los intentos contra una cuenta entre muchas direcciones). Por correo *solo* no
vale —quien prueba contraseñas todavía no es nadie y bastaría variar el correo
para estrenar cupo—, y contar también los correctos bloqueaba a un campus
entero detrás de una NAT antes de la primera clase: el undécimo docente recibía
«Demasiados intentos» sin haberse equivocado. La E2E lo demostraba sola, con
nueve fallos por 429 a partir del décimo escenario.

- **Van en `routes/index.ts`, después de `identificar`.** En `app.ts` corren
  antes de saber quién llama, así que un `keyGenerator` por usuario allí caería
  siempre en la IP y el arreglo parecería hecho sin estarlo. Un campus entero
  sale a internet por una sola dirección: contar por IP dejaba a una facultad
  compartiendo el cupo de quien más pidiera, y a un script con las 250 para él.
- **Abrir, renovar y cerrar sesión no gastan el cupo de escritura**
  (`RUTAS_DE_SESION`): llegan sin sesión y contaban por IP, así que detrás de
  la NAT del campus unas 120 renovaciones agotaban el cupo de todos.
- **Cerrar sesión en el móvil es rápido y no deja nada colgado**
  (`AuthController.logout`). Lo local —tokens guardados, caché de lectura,
  socket, precarga, estado de sincronización— se suelta en paralelo y la
  pantalla vuelve al acceso en milisegundos; la baja del push y
  `POST /auth/logout` siguen en segundo plano con **3 s de tope en total**. El
  push se da de baja **antes** de soltar los tokens: desde `app.dart` salía ya
  sin sesión y el teléfono seguía recibiendo las alertas del docente anterior.
  Un segundo `logout` espera al primero, y un contador impide que ese segundo
  plano borre los tokens de quien entre durante esos 3 s. La bandeja de salida
  no se borra. Al entrar con otra cuenta (y al salir), `app.dart` invalida los
  providers académicos (`_invalidarDatosAcademicos`): no dependen de la sesión,
  y el docente siguiente veía las materias del anterior.
- **Registro, cambio de contraseña y recuperación no castigan a un campus
  entero.** El registro frena los errores en 10 y las solicitudes buenas en 60
  por IP; `/auth/password` cuenta por cuenta; `/recovery/reset` solo cuenta
  fallos. `npm run check:docentes-sin-ficha` (solo lectura) lista cuentas
  PROFESSOR sin ficha, que de antes del arreglo del registro podían entrar sin
  aprobación.
- **El corte de escritura es por método**, con `skip: req => esLectura(...)`, no
  ruta por ruta: marcar cuáles escriben deja fuera la que se añada mañana, y una
  ruta de escritura sin marcar no falla — concede.
- **No sustituyen a los topes por petición.** Son dos defensas distintas: cuánto
  cabe en una petición y cuántas peticiones caben en una ventana.

### Escrituras sin conexión (lado servidor)

Los clientes guardan notas y asistencia sin red y reenvían **las mismas peticiones** después (`POST /grades`, `DELETE /grades/:id`, `POST /attendance`, `POST /attendance/bulk`). El servidor tiene que tolerar la repetición:

- **`POST /grades` es idempotente por clave** (estudiante, materia, periodo, corte, componente, etiqueta). El upsert **revive** una nota borrada (`deletedAt: null`, `status: 'ACTIVE'`); antes devolvía 201 y la nota seguía borrada. `/grades/bulk` hace lo mismo. La puerta de cortes solo cuenta notas vivas, igual que `before`.
- **`codigo` en el error, mensaje intacto.** `shared/error.ts` añade `codigo` al cuerpo cuando el error lo trae (solo en 4xx): `{ ok: false, codigo: 'PERIODO_BLOQUEADO' | 'CORTE_BLOQUEADO' | 'DUPLICADO', message }`. Se suman a `SOLO_EN_APP`. El cliente decide por `codigo`, nunca por el texto. Los clientes tratan los 409 como terminales, salvo `CORTE_BLOQUEADO`, que su cola aplaza detrás de las demás entradas (una nota del corte 1 puede estar todavía en cola), y `DUPLICADO`, que el escritorio reintenta dos veces.
- **`capturadoEn`** (ISO 8601 con zona, opcional) en las tres escrituras. **Solo se audita** (`Auditoria.capturadoEn`); no resuelve conflictos ni se compara con nada. Se **acota** a [ahora − 60 días, ahora + 1 min] en vez de rechazarse: un reloj mal puesto no debe convertir una nota capturada en un fallo terminal. Un formato que no es fecha sí es 400.
- **Gracia de rotación del refresh token** (`GRACIA_ROTACION_MS` = 30 s, `domains/session/session-policy.ts`). Si llega el token **inmediatamente anterior** de la misma sesión, rotado hace ≤ 30 s y desde el mismo equipo (la atadura `deviceIdHash` se sigue exigiendo), se entrega un par nuevo para esa sesión en vez de revocarlas todas: es el reintento de una respuesta de refresh perdida por el wifi. Coste asumido: quien copió el token anterior también obtiene una rotación dentro de esos 30 s. Fuera de la ventana el reuso sigue revocando **todas** las sesiones. `Sesion.rotatedAt` marca la rotación y la gracia no se prolonga encadenando reintentos.
- **Límites de tasa: sin excepciones por cabecera.** Un 429 lleva `Retry-After` (segundos) y `RateLimit-*` estándar (`standardHeaders: true` en express-rate-limit 7); la cola del cliente espera ese valor. Cupo de escritura: 120 por usuario y 15 min.

### Escrituras masivas
`POST` de `/grades/bulk`, `/attendance/scan/confirm`, `/students/bulk` y `/enrollments/bulk` usan `bulkWrite()` y `auditBatch()`. **No volver al bucle de `findOneAndUpdate`**: una planilla llena de notas (500 filas × 10 columnas) eran unas quince mil idas y vueltas encadenadas a Atlas, es decir minutos de petición colgada sobre una ventana que el docente ya había cerrado.

Dos trampas al escribir uno nuevo:
- **`bulkWrite` no castea los ids.** `find()` los convierte a partir del esquema; la agregación y `bulkWrite` no. Un `studentId` en texto no casa con el ObjectId guardado, así que el filtro no encuentra nada y el upsert **crea un duplicado** en vez de actualizar.
- **La auditoría también es una escritura por registro.** Agrupar solo el upsert deja el bucle donde estaba; `auditBatch()` la reduce a un `insertMany`.
- **Un tope por lista no acota un producto.** En `/attendance/scan/confirm` las escrituras son (filas × fechas), y las tres listas estaban sin `.max()`: 200 filas por 1 900 fechas caben en los 2 MB del cuerpo y son 380 000 upserts más otros tantos de auditoría **en una petición**. `TOPE_CELDAS` (5 000, en `shared/validation.ts`) acota el producto además de cada lado, porque 500 filas y 60 fechas pasan sus topes propios y juntas dan 30 000.
- **El alcance se comprueba antes de escribir, y de una sola consulta.** Un lote cuyo filtro es un dato del cuerpo —la cédula, el código de materia— no hereda ninguna de las comprobaciones que hace la ruta unitaria equivalente. Resolverlo fila a fila devolvería el bucle que `bulkWrite` vino a quitar: `estudiantesPorCodigo()` lo hace en una consulta y la decisión la toma una función pura.

### Importación de listados
Un listado de estudiantes se puede pegar como texto, subir como CSV o **leer de un PDF o una foto**. Los dos últimos pasan por `POST /enrollments/import/scan`, que reenvía el archivo a `/vision/roster` del servicio ML y devuelve una **propuesta con confianza por fila** — nunca escribe. La escritura sigue siendo `POST /enrollments/bulk` con lo que el docente ya revisó, y en el escritorio la lectura cae en el mismo cuadro de texto que la lista pegada a mano para que pase por la misma revisión.

Un PDF con capa de texto se lee tal cual (confianza 1.0, sin reconocimiento que pueda fallar); uno escaneado pide que lo manden como foto en vez de adivinar. **Separar proponer de escribir no es ceremonia**: una cédula mal reconocida no da error, crea un estudiante que no existe y lo matricula, y eso se descubre semanas después cuando alguien no aparece en el consolidado.

**Un listado importado crea expedientes; no reescribe los que ya existen.** En `POST /enrollments/bulk` todo lo identitario —nombre, correo, programa— va en `$setOnInsert`, y la respuesta separa `creados` de `reutilizados`. El `$set` que había antes tenía dos problemas en uno: la cédula es la clave del upsert y el directorio global la entrega a cualquier docente, así que metiendo cédulas ajenas en el listado de un grupo propio se renombraba a estudiantes de otras carreras; y el caso honesto es peor, porque un nombre mal leído sobre una cédula correcta **no da error, renombra en silencio a una persona real** y eso aparece en un acta. Corregir el nombre de alguien que ya existe se hace por su ficha, que comprueba el alcance y queda en la auditoría.

Los tres escáneres (`/enrollments/import/scan`, `/grades/import/scan`, `/attendance/scan`) **filtran el tipo de archivo por firma real**, no por el `mimetype` ni por la extensión que manda el cliente: los tipos aceptados viven en `shared/uploads.ts` y lo que pasa el filtro va a `opencv`, `pypdf` y `rapidocr`, que son parsers nativos. También es de ahí de donde sale si el archivo es una hoja de cálculo (se interpreta en el backend) o una imagen (va al servicio de visión): antes esa decisión la tomaba el nombre del archivo.

**El móvil también lee archivos y fotos** (`features/students/leer_listado.dart`, lógica pura en `roster_scan.dart`). En «Agregar estudiantes» de la materia: «Archivo» (`file_selector`, paquete oficial de Flutter, sin permisos nuevos) y «Foto» o galería (`image_picker`, 2400 px y calidad 85). Un CSV/TSV/TXT se lee en el teléfono; un XLSX, XLS, PDF o una foto van a `POST /enrollments/import/scan` con el `mimetype` de `ENTRADA_DE_ESCANER` (el multer filtra por él antes de leer el cuerpo). La propuesta cae como texto en el mismo cuadro de la lista pegada y se revisa en el acto con `parseRoster`; las filas con confianza < 0.7 se nombran en el resumen, no dentro de la línea. Solo «Matricular N» escribe. Sin conexión, PDF y foto se desactivan y lo dice (el CSV sigue). El directorio solo abre CSV: el escáner exige grupo. La subida reintenta una vez tras un 401 con un `FormData` nuevo, porque el interceptor no puede repetir un cuerpo ya consumido.

### Importación de calificaciones
Mismo contrato de dos pasos que el listado y el escáner de asistencia: `POST /grades/import/scan` **propone** (Excel lo interpreta el backend con exceljs; PDF/foto van a `/vision/grades` del servicio ML) y `POST /grades/bulk` **escribe** tras la revisión en tabla del escritorio (`grades-import-dialog.tsx`). El corte y el componente se eligen una vez por lote; cada columna lleva su `label`, y como el `label` es parte de la clave única de Nota, repetirlo **sobrescribe** — por eso la respuesta separa `creadas` de `actualizadas` y el cliente lo avisa. La lógica pura (interpretar la matriz, cruzar con matrícula reutilizando el algoritmo de `sheet-match`) vive en `domains/grading/import-notas.ts`; el clamp 0–5 nunca recorta en silencio: una nota fuera de rango se marca para revisión (un «45» suele ser un 4.5 sin punto). Solo escritorio: el texto pegado y el CSV se parsean en cliente (`desktop/src/domain/grades/parse-grades.ts`).

**El reporte «Ver Calificaciones» de Academusoft se importa tal cual.** Es el PDF que el docente ya exporta del sistema institucional: una fila por estudiante y, por corte, tres columnas cuyo encabezado es el peso (10 % autoevaluación, 60 % parciales, 30 % trabajos). `shared/pdf-text.ts` saca la capa de texto con posiciones (`unpdf`, pdf.js: JavaScript, sin parser nativo; tope de 40 páginas y cualquier fallo devuelve `null`) y `domains/grading/academusoft.ts` (puro, con pruebas en `tests/academusoft.test.ts`) lo lee **por columnas, no por el orden del texto**: la cédula ajusta en dos líneas bajo «CC -» y la de la última fila de una página se imprime **arriba de la siguiente**, y una celda vacía leída en orden correría las notas a la columna de al lado. Se lee en el backend y no en el servicio de visión: el texto es exacto y no depende de que el servicio esté arriba. Solo se proponen las columnas con alguna nota (un corte sin calificar sale con guiones); SN, PE, NP y AN no son notas y se avisan; «Def. Pond» no se lee porque la nota la calcula Nexus. Si la materia o el grupo del reporte no casan con el grupo elegido **se avisa, no se bloquea**. La propuesta trae `columnasDetalle` (corte y componente de cada columna) y el escritorio deja de pedirlos: escribe con `POST /grades/bulk` en la forma `columnas: [{corte, componentType, label}]`, que acepta varios cortes en **una** petición —en nueve gastaría casi la mitad del cupo de lotes— y es excluyente con la forma de un corte por lote (las dos a la vez son un 400). Todas las columnas comparten una etiqueta (`Academusoft` por defecto), así que volver a importar el reporte actualiza en vez de duplicar. El acceso a datos de la importación vive en `modules/grades/grade-import.service.ts`; la ruta ya no importa modelos.

### Reportes: catálogo de columnas, plantilla y vista previa
`modules/reports/report-columns.ts` es la **única fuente de filas** de PDF, Excel y vista previa (`GET /reports/preview/attendance`): los tres consumen el mismo catálogo, así que no pueden divergir. La plantilla (`report-template.ts`, clave `report_template` en `ConfigModel`) parametriza membrete, logo, colores del documento y columnas visibles por tipo; la edita ADMIN desde la página de reportes del escritorio y una selección sin la cédula cae al catálogo completo. Los colores de la plantilla son contenido del documento, no UI — no pasan por los tokens del design system.

**Diseño de las actas** (`pdf.renderer.ts`, `excel.renderer.ts`; la maquetación pura en `report-layout.ts` y la ficha e indicadores en `report-summary.ts`, las dos con pruebas). El PDF lleva membrete (franja verde UTS con filete lima, logo, institución, título), una ficha con periodo, materia, grupo y fecha de generación **en la hora del campus**, indicadores de cabecera, la tabla, firmas de docente y coordinación y «Página N de M» en cada hoja; las páginas siguientes repiten una cabecera corrida y el encabezado de la tabla. Tres reglas que no hay que deshacer:
- **Nada se corta.** Las celdas ajustan el texto en varias líneas y la fila crece; antes medían 20 pt fijos con `ellipsis` y truncaban nombres y cédulas sin que el acta lo delatara. Los anchos se reparten según el contenido (`repartirAnchos`: mínimo = palabra más larga, preferido = texto completo) y `pdfWidth` es el ancho **natural**, que decide la orientación: lo que no cabe en vertical va en horizontal (`orientacionPara`).
- **La ficha nombra con los diccionarios de las propias filas**, no con el id de la URL: un reporte vacío no nombra el filtro. Resolverlo aparte dejaría leer el nombre de una materia o un estudiante ajenos pasando su id.
- **Los indicadores cuentan, no calculan**: el estado sale de `computeAcademicRecords()` y la asistencia de `calcularAsistencia()` (ponderada por minutos). Las notas atómicas no llevan promedio: con pesos 30/60/10 no sería la nota de nadie.

La tipografía es Inter, empaquetada en `backend/assets/fonts` (si falta, Helvetica). Las cifras tabulares solo van en columnas numéricas: en Inter también ensanchan el guion. El Excel lleva el mismo membrete encima de la tabla (`prepararHoja` / `cerrarHoja`, también en el export de coordinación), anchos medidos con el contenido, cebra, formatos numéricos, filtro, fila congelada y ajustes de impresión (A4, a lo ancho, encabezado repetido, pie con la paginación). Los colores por defecto de la plantilla son el verde institucional `#144D37`; los de la primera versión (menta y petróleo), guardados tal cual por el editor, se leen como «sin elegir». El texto sobre el color de la plantilla se elige por contraste (`textoSobre`). El consolidado lleva cada corte en su columna (`c1`–`c3`); una plantilla guardada con la antigua `cortes` recibe las tres.

**Toda celda de Excel sale por `agregarFila()`, nunca por `ws.addRow()` directamente.** Excel y LibreOffice ejecutan cualquier celda que empiece por `=`, `+`, `-`, `@`, tabulador o retorno de carro, y las columnas de estos informes son texto que escribe gente: el nombre de un estudiante llega por importación de listado o por OCR de una foto, y la observación de una asistencia son 500 caracteres libres. Quien abre el acta es coordinación o secretaría, así que **el que ejecuta no es el que escribió**. `celdaSegura()` antepone un apóstrofo —el escape que Excel entiende, invisible al abrir— y deja los números intactos, porque un `-2` numérico es una nota y convertirlo a texto rompería las sumas de la hoja. `shared/sanitize.ts` no cubría esto: sanea lo que se **guarda**, no lo que **sale** hacia un archivo.

### Buzón de sugerencias (`/feedback`)
El personal escribe (escritorio y móvil, secretaría incluida), ADMIN revisa y cambia el estado; al resolver/descartar se avisa al autor vía `crearNotificacion()` con `dedupeKey`. No confundir con `risk-feedback` (realimentación del modelo ML). La bandeja completa es solo de ADMIN; los demás roles —coordinación incluida— ven solo lo suyo.

### Avisos programados (`/avisos`)
ADMIN publica ahora o **programa** con fecha y hora, con caducidad opcional posterior a la publicación (validada en el formulario, `domain/announcements/programacion.ts`, y en el servidor contra lo que quedará guardado, `domains/announcements/announcement-status.ts`). Un programado no se reparte al crearlo —adelantaría su contenido—: lo recoge `repartirAvisosPendientes` cuando llega su fecha. **El estado lo dice el servidor** (`estado`: `PROGRAMADO` | `VIGENTE` | `CADUCADO`), igual que en las actividades: un cliente con la hora mal puesta enseñaría «Programado» un aviso que ya se está leyendo. Solo ADMIN ve programados y caducados; para el resto el listado sigue filtrando por fechas, y un programado no cuenta en «sin leer». `PATCH /avisos/:id` cambia la fecha de salida **solo mientras está programado**: moverla en uno publicado es 409 `AVISO_PUBLICADO`, porque lo escondería a quien lo está leyendo y su notificación ya salió. Adelantar un programado a «ahora» lo reparte en el acto, con la misma marca condicional sobre `notificadoEn` que el programador, así que nunca se reparte dos veces. Cancelar es eliminarlo, y el `PATCH` queda en la auditoría. El móvil no redacta avisos; los programados salen con su marca y abrirlos no los marca como leídos.

### Perfiles institucionales (`/instituciones`)

Las universidades **no están en el código**: son documentos de `instituciones`
(`models/institution.model.ts`) que ADMIN crea desde la pantalla «Perfiles
institucionales» (`/instituciones`) del escritorio, y el selector de `/registro` las lee de
`GET /registro/catalogo` (`instituciones`, solo las activas). Añadir una no
toca ningún cliente ni exige redesplegar.

- `domains/institutions/institution-profile.ts` es la lógica pura, con pruebas:
  `normalizarNombre()` (sin tildes, minúsculas, sin puntuación) decide qué es un
  duplicado; `buscarCoincidencias()` distingue `exacta` (nombre, sigla o alias
  ya usados: bloquea con 409) de `posible` (parecido: solo advierte);
  `validarConfiguracionAcademica()` exige pesos en (0,1] que sumen 1 y una
  escala coherente.
- `institutionId` es un slug estable e **inmutable** (`uts`, `uis`, `udes`…), **generado por el servidor** desde la sigla (`unab`, `unab-2`… si ya existe): es
  lo que usará UniPlanner. `_id` es el vínculo interno desde `Profesor.institutionId`.
- **Solo UTS nace con configuración**, y se deriva de `RUBRICA`
  (`configuracionDesdeRubrica()`), no se copia: una prueba fija que coinciden.
  UIS, UDES y las nuevas nacen con `configuracionAcademica: null` hasta que un
  administrador las configure. No inventar ponderados.
- `shared/institutions-bootstrap.ts` corre en cada arranque (y en el seed y la
  E2E): crea los tres perfiles **solo si faltan** —lo editado manda— y vincula
  a UTS a los docentes sin institución y sin solicitud (antes de los perfiles
  todas las cuentas eran UTS).
- El registro acepta `institutionId` (activa) **o** `institucionSolicitada`
  (texto libre). Si el texto coincide exactamente con nombre, sigla o alias de
  una activa se vincula solo; si no, queda en `GET /instituciones/solicitudes`
  y ADMIN la asocia a una existente o crea el perfil desde ahí. Sin ninguno de
  los dos se asume UTS: un móvil anterior a esta capacidad no manda el campo.
- Borrar es lógico y solo sin docentes vinculados (409 si los hay: lo que
  corresponde es desactivar). Una desactivada no se ofrece en el registro ni
  acepta `institutionId` a mano, pero conserva docentes e historial.
- **Toda cuenta que no sea ADMIN pertenece a una institución** (`Usuario.institutionId`,
  la misma que `Profesor.institutionId` para docentes; se escriben juntas). ADMIN va
  sin ella y ve todas. El alcance de coordinación y secretaría
  (`domains/scope/program-scope.ts`, `institutionId` en `AlcanceDePrograma`) solo
  deja entrar materias dictadas por docentes de su institución, tengan o no
  programas asignados; sin programas y con institución el alcance es «su
  institución entera», no total. Se asigna desde Personal (`POST|PATCH /usuarios`,
  obligatoria salvo ADMIN) y el arranque vincula a UTS a las cuentas anteriores.
- Un docente **nunca** edita su institución ni la configuración: `PATCH
  /professors/me` no acepta el campo y todo `/instituciones` de escritura es
  ADMIN. Coordinación y secretaría solo leen.
- El motor de calificación sigue aplicando `RUBRICA` para todos; la
  configuración por institución se guarda y valida, pero **todavía no
  parametriza `domains/grading`**. Hacerlo es un cambio aparte (tipos
  `CorteNumero = 1|2|3` y clientes que pintan tres cortes).

### Directores de trabajo de grado
`esDirectorTrabajoGrado` en `Profesor` lo activa ADMIN/COORDINATOR desde la pantalla Docentes del escritorio (`PATCH /professors/:id`; nunca editable por `/me`). El middleware `requireDirector` consulta la ficha —no el token—, así que activar el flag surte efecto sin cerrar sesión. Los formatos oficiales (`/trabajos-grado/formatos`) se guardan en `backend/formatos/`, **fuera** de `uploads/` que es estático y público: se descargan solo por la ruta autenticada. El gate del menú en los dos clientes lee el flag del perfil (`sidebar.tsx` / `esDirectorProvider`).

### Ciclo de vida del periodo académico

`AcademicPeriod` da estado a lo que antes era solo la cadena `'2026-1'`:
`OPEN` → `CLOSING` → `CLOSED`. Con `CLOSING` o `CLOSED`, **notas, asistencia y
matrículas responden 409** (`shared/period-guard.ts`, con caché de 10 s para no
consultar el estado 500 veces en una importación). Horarios, actividades y
avisos siguen editables: no forman parte del acta, así que bloquearlos
impediría corregir datos sin proteger nada. La lista está en
`domains/periods/period-lifecycle.ts` y la fijan pruebas.

**Cerrar, abortar, reabrir y fijar el último día son solo de ADMIN.** El
periodo es global —`2026-2` es un documento para todas las universidades—, así
que cerrarlo bloquea las notas de los docentes de todas ellas; una coordinación
no puede tomar esa decisión por las demás. Coordinación y secretaría abren la
pantalla para consultar el estado y el acta de sus carreras.

`CLOSING` existe porque el cierre puede interrumpirse: marcarlo cerrado desde
el principio dejaría un periodo cerrado con la fotografía a medias, y no
bloquear nada dejaría notas fuera del acta sin que nadie lo notara. El cierre
es idempotente y reanudable; **nunca queda `CLOSED` con la fotografía
incompleta**.

La fotografía es **un documento por (estudiante, materia, periodo)**, no uno
por periodo: uno solo superaría los 16 MB de MongoDB el día del cierre. Lo que
guarda ya viene de `computeAcademicRecords()`; aquí no se recalcula nada.
Reabrir **no borra** la fotografía anterior: anota autor, fecha, motivo y
versión en `reopenings[]`.

**Qué semestre corre lo decide el servidor** (`GET /periods/current`, cualquier sesión, también la web). Antes cada cliente lo deducía del mes de su reloj, y un equipo con la fecha mal puesta, o un semestre alargado hasta julio, bastaban para que escritorio y teléfono abrieran en semestres distintos: la lista simplemente salía vacía. ADMIN pone `startsOn` y `endsOn` en cada periodo (`PATCH /periods/:period`, que lo crea si no existe, así que el siguiente se prepara antes de empezar; un inicio posterior al fin es 400). La regla es pura y probada (`domains/periods/period-current.ts`) y mide el día en el campus: un periodo configurado cuyo rango contiene hoy; si no, el de calendario (enero–junio `-1`, julio–diciembre `-2`); en el hueco entre semestres, el siguiente que ya tiene inicio; si no, el de calendario. `origen` dice cuál de las dos fuentes decidió, y la pantalla de Periodos lo enseña. Un periodo creado de antemano no adelanta el actual. En los clientes, **lo que el docente elige en el selector manda**: se guarda la elección y el periodo en uso se deriva (`usePeriodoSeleccionado` en el escritorio, `selectedPeriodProvider` = `periodoEnUso(elegido, periodoVigenteProvider)` en el móvil). Copiar la respuesta a un estado la pisaría si llegara tarde. Sin respuesta ni caché se cae al mes del reloj (`currentPeriod()`), que es mejor que no abrir. La consulta se persiste sin conexión (raíz `periods`, clave `current`; `periodo.actual` en el móvil), la precarga de los dos la pide antes de precargar materias, y `sync:update` de `period` la invalida. El selector añade el vigente a sus opciones aunque el calendario local no lo tenga (`opcionesDePeriodo`). **No vuelvas a llamar a `currentPeriod()` en una pantalla**: es solo el respaldo.

### Estado de una actividad: `LATE` no se persiste

Lo guardado es `OPEN` o `CLOSED` —una decisión de una persona— y el `estado`
que devuelve la API lo deriva `domains/activities/activity-status.ts`
comparando `dueAt` con el reloj del servidor. Persistirlo obligaría a un
proceso que recorriera todas las actividades cada minuto, y cualquier fallo
suyo dejaría vencidas presentándose como abiertas sin que nada lo delatara. Los
clientes **no** comparan fechas: un equipo con la hora mal puesta mostraría
vencida una entrega que no lo está.

**Pantalla de actividades del escritorio** (`features/activities/`): una línea
de tiempo con lo urgente arriba (vencidas, hoy, mañana, próximos 7 días, más
adelante, cerradas) y, al lado, el mes con las entregas y lo que trae la agenda
ese día (`calendario-actividades.tsx`, misma consulta `useAgendaRange` que la
Agenda; las entregas salen de la lista de actividades para no contarlas dos
veces). El reparto lo hace `domain/activities/linea-de-tiempo.ts`, puro y con
pruebas: «Vencidas» sale **solo** del `estado` del servidor; el reloj local
decide únicamente si una abierta va en «hoy» o en «mañana», que es
presentación. Una entrega abierta en la Agenda lleva a «Ver en actividades»
(`/actividades?item=<id>`), que la resalta en la lista.

### Saneado de auditoría y telemetría

`shared/sanitize.ts` es el punto único, y se aplica **al escribir** dentro de
`auditChange`/`auditBatch`, no al leer: sanear solo al leer dejaría las
contraseñas guardadas en la colección. Elimina por nombre de campo y enmascara
por patrón (correos, JWT, cadenas de conexión, cédulas) dentro de cadenas
libres. `calcularDiff()` registra solo lo que cambió.

La lectura (`/audit`) es **solo ADMIN**: contiene los cambios de todo el mundo,
y abrirla a coordinación la convertiría en una forma de vigilar al personal.

### Patrones de inasistencia

`domains/attendance/patterns.ts` es puro y tiene pruebas. Los umbrales viven en
`UMBRALES_PATRON`, en un solo sitio: **no se replican en los clientes**, que
solo llevan el título legible. Dos reglas que las pruebas fijan: se mira la
racha **final** (una racha de marzo que terminó no es un problema en mayo) y
con 3 o más consecutivas no se emite además el patrón de 2.

`lateMinutes` en Asistencia es opcional con defecto 0 y **no se infiere**: un
listado escaneado no trae la hora de llegada, y un retraso inventado abriría
casos sobre estudiantes puntuales.

Un `CasoAsistencia` es único por (estudiante, materia, periodo, patrón), sin
fecha: el hecho seguido es el problema, no el día. Que el patrón desaparezca lo
pasa a `RESUELTO`; **no lo borra**.

### Excusas de inasistencia (`domains/attendance/excusa.ts`)

La excusa de una falta la registra **quien recibe el soporte** —el docente de
la materia, coordinación o ADMIN—, no el estudiante: `PUT|DELETE
/attendance/:id/excusa` (`modules/attendance/attendance-excuse.*`), con motivo
(`MEDICA`, `CALAMIDAD`, `INSTITUCIONAL`, `LABORAL`, `OTRA`, que exige detalle) y
detalle. Registrarla ya es aceptarla: no hay estado pendiente. No pasa por
UniPlanner.

- **Una falta justificada no cuenta.** `calcularAsistencia()` la saca del
  numerador y del denominador (`clasesJustificadas` aparte), así que no baja el
  porcentaje, no suma al cupo de faltas ni al riesgo, y `detectarPatrones()` la
  quita antes de mirar rachas. Todo lo que calcula asistencia pasa la marca:
  `computeAcademicRecords`, patrones, `/attendance/summary/:id` (que tenía su
  propia fórmula y ahora usa la del dominio), asistente, reportes (columna
  «Justificada», indicador «Justificadas») e historial del estudiante.
- Solo se justifica una **falta ya guardada** (un registro presente es 409
  `NO_JUSTIFICABLE`); respeta alcance (fuera de él, 404) y periodo cerrado. Pasar
  lista de nuevo no borra la excusa: las escrituras de la lista no tocan el campo.
- Escritorio: botón «Excusa» en la fila de una falta guardada (Asistencia), con
  capacidad `attendance.excuse` (docente, coordinación, ADMIN). Móvil: mantener
  pulsada la fila ausente del día o tocar la falta en el historial
  (`features/attendance/excusa_sheet.dart`). Requiere conexión en los dos.

### Alerta temprana por corte (`domains/risk/alerta-corte.ts`)

Un **corte completo** (sus tres componentes con nota) por debajo de 3.0 avisa
al docente una vez —`dedupeKey` `corte-bajo:<est>:<mat>:<periodo>:<corte>`—
sugiriendo abrir un seguimiento de tutoría. Corre dentro del escaneo de riesgo
(`generateRiskNotifications`, sin una segunda agregación) y solo sobre el
semestre más reciente, para no avisar de semestres cerrados al desplegar. Un
corte a medio calificar no cuenta: llevaría ceros y avisaría de un 0.9 que no
existe. `GET /analytics/risks` devuelve `cortesBajos` e incluye al estudiante
**aunque su riesgo sea BAJO** (un buen segundo corte tapa en el promedio el
primero), porque esa lista es adonde lleva el aviso y desde ella se abre el
seguimiento, que propone la tutoría. `AcademicRecord.cortesCompletos` es lo
que lo hace posible. El móvil traduce los enlaces del escritorio de las
notificaciones (`rutaMovilDe`: `/riesgo` → panel, `/estudiantes` → `/students`).

### Cifras de cabecera: las calcula el servidor

El promedio del grupo, los aprobados y reprobados y el porcentaje de
asistencia junto a cada nombre se calculaban en los clientes, cada uno a su
manera: el escritorio contaba clases en vez de minutos y promediaba como cero
a quien aún no tenía notas; el móvil no. La misma materia daba dos cifras
según la pantalla. Ahora:

- **`GET /grades/consolidado` devuelve `resumen`** (`resumirGrupo` en
  `domains/grading`, con pruebas): `estudiantes`, `conNotas`, `promedio`
  (entre quienes tienen notas; `null` si nadie), `aprobados`, `reprobados`
  (solo entre quienes tienen notas) y `completos`. `items` sigue en la raíz.
- **`GET /attendance/resumen?subjectId&period[&groupId]`** devuelve el
  resultado de `calcularAsistencia()` por estudiante (`items`) y del conjunto
  (`total`), con `resumirPorEstudiante` (`domains/attendance`, con pruebas).
  Con `groupId` se acota a la matrícula del grupo, como el consolidado.
- **`pesoRelativo` lo manda siempre el servidor**; el escritorio ya no lo
  deduce. Sin él (servidor anterior) se pinta como promedio simple.
- Los clientes **pintan**, no calculan: con un servidor anterior que no manda
  estas cifras enseñan «—». El escritorio cuelga el resumen de asistencia de
  `attendance.all` (lo invalida `sync:update`) y lo precarga; el móvil lee el
  consolidado por `consolidatedProvider`, que comparten Notas y la ficha de la
  materia (una sola petición), y lo guarda entero en caché (`consolidado.v2.*`).

### Panel y riesgo: un semestre (`modules/analytics/analytics.service.ts`)

`GET /analytics/dashboard` y `GET /analytics/risks` agregan **un semestre**,
no la historia entera: `?period=AAAA-N` si viene; si no, el vigente (la regla
de `GET /periods/current`); y si el vigente aún no tiene datos, el más
reciente que sí tenga (`soloDelPeriodoMasReciente`, con pruebas), para que
entre semestres la pantalla no abra en ceros. Antes las dos rutas llamaban a
`computeAcademicRecords()` sin periodo —para ADMIN, la base completa en cada
carga— y `/risks` descartaba en memoria lo que no era el último semestre. Los
escaneos del scheduler (riesgo y patrones de inasistencia) se acotan igual al
semestre vigente. Los totales de estudiantes y materias del panel siguen
siendo los del alcance.

### Caché del panel e índices compuestos

- **`shared/academic-cache.ts`** guarda 30 s el resultado de
  `computeAcademicRecords()` para `/analytics/dashboard` y `/analytics/risks`
  (vía `registrosDelPeriodo`). Guarda la promesa: dos peticiones iguales a la
  vez comparten una agregación. Se vacía entera con cualquier `sync:update` de
  `grade`, `attendance`, `enrollment`, `gradeStructure`, `period`, `student`,
  `subject` o `group` (`alEmitirSync` en `shared/socket.ts`), así que en la
  instancia que recibe la escritura nadie ve un dato viejo; con varias
  instancias, las demás tardan como mucho el TTL. **El resultado es compartido:
  no se muta** (se copia antes de `sort`). La pieza genérica es
  `shared/ttl-cache.ts`, con pruebas.
- **Índices compuestos** en `notas` y `asistencias` (`teacherId+period`,
  `subjectId+period[+date]`) y en `matriculas` (`professorId+period`,
  `subjectId+period`, `groupId+period`). No son únicos: `autoIndex` los crea al
  arrancar sin chocar con datos existentes.

### Centro de salud

`GET /system/health` (ADMIN/COORDINATOR) frente a `/health`, que sigue siendo
la sonda pública y mínima. Cuatro estados —desactivado, configurado, saludable,
con error— porque «rojo o verde» dejaría en rojo permanente lo que nadie quiso
activar. Las comprobaciones remotas van en paralelo y con tiempo de espera
corto: encadenadas, el panel tardaría más cuanto peor estuviera el sistema.

Las tareas se leen de `ejecuciones_tareas` (`shared/job-run.ts`), no de una
variable del proceso: con dos instancias, la que atiende la consulta no tiene
por qué ser la que ejecutó la tarea.

### Uso de la aplicación (`/uso`, `domains/usage/`)

ADMIN ve cuánto se usa la aplicación y quién la usa más. Es **estadística
interna**: no se publica, y cada persona fue avisada al entrar. Detalle en
`docs/USO_Y_PRIVACIDAD.md`.

- **No hay una escritura por petición.** `registrarPeticionDeUso`, justo detrás
  de `identificar`, suma a un acumulador en memoria (una entrada por persona y
  día del campus) y `volcarUso()` lo vuelca cada 60 s con **un** `bulkWrite` de
  upserts (`$inc`, `$addToSet`, `$min`, `$max`). Escribir en cada petición habría
  duplicado las escrituras de toda la API para guardar una estadística. Lo que
  se arriesga es, como mucho, un minuto si el proceso muere de golpe: el
  apagado ordenado (`SIGTERM`/`SIGINT` en `server.ts`) vuelca antes de salir, y
  un volcado fallido devuelve sus entradas al acumulador.
- **Minutos activos = franjas de 5 minutos con actividad**, guardadas como
  número de franja con `$addToSet` y no como contador: dos instancias, o el
  escritorio y el móvil a la vez, no cuentan dos veces el mismo rato. El ranking
  ordena por minutos, luego días, luego peticiones; las peticiones solas
  premian a quien tiene más pantallas abiertas.
- **El cliente se deduce, no se declara**: `web` por el canal del token;
  dentro de `app`, móvil por el `User-Agent` de `dart:io` y escritorio por el
  `Origin` de Tauri (`clienteDePeticion`, con pruebas).
- `uso_diario` no guarda rutas, pantallas ni contenido. TTL de **400 días**
  sobre `ultimaActividad`.
- `GET /uso/resumen | /uso/ranking | /uso/export.xlsx` son **solo ADMIN**, por
  lo mismo que la auditoría: abrirlo a coordinación lo convertiría en una forma
  de vigilar al personal. Escritorio: «Uso de la aplicación» (`usage.read`).
  Móvil: «Uso de la app» en «Más», `roles: ['ADMIN']`, rama al final de
  `rutasDeRama`.
- **Aviso de uso y privacidad.** `Usuario.avisoUsoVistoEn` y `avisoUsoVersion`;
  `/auth/login` y `/auth/me` devuelven `avisoUsoPendiente`. El registro lo
  muestra con su casilla y lo guarda al aceptar (`aceptaAvisoUso`, opcional
  para el servidor: un móvil anterior no lo manda); las cuentas existentes ven
  un diálogo una vez y «Entendido» llama a `POST /auth/aviso-uso`, que está en
  la lista blanca de secretaría y fuera del cupo de escritura. Sin conexión no
  se enseña y nunca bloquea. El texto vive en los dos clientes y en el
  documento; el servidor solo guarda la versión, y **subir
  `AVISO_USO_VERSION` (backend y los dos clientes, en el mismo commit) lo
  vuelve a enseñar a todos**.

### Contingencia del backend: varias instancias y base caída

- **Cada tarea periódica corre en una sola instancia a la vez**
  (`shared/turno-tarea.ts`, con pruebas, y `ejecutarTarea` en
  `shared/job-run.ts`). Cada proceso arranca todas las tareas, y el 13 de
  noviembre de 2026 tres hosts (`server1`, `servidor2` y un contenedor docker
  contra Atlas) ejecutaban los mismos recordatorios y avisos. Ahora el
  documento de `ejecuciones_tareas` lleva un turno (`leaseHolder`,
  `leaseUntil`): una instancia lo reclama con un `findOneAndUpdate` + `upsert`
  y lo renueva en cada pasada; si lo tiene otra, el índice único de `job`
  rechaza el upsert (E11000) y esa instancia se salta la pasada. El turno es
  **pegajoso** —dura dos intervalos y medio, mínimo 3 min— para que dos
  instancias no se alternen; si la que lo tiene muere, otra lo toma al vencer.
  Si la base falla al reclamarlo se ejecuta igual, como antes. La instancia se
  identifica por su **host, no por su pid**: con el pid, el proceso nuevo de un
  despliegue encontraba vigente el turno del anterior y se saltaba las tareas
  dos intervalos y medio. Al apagarse (`SIGTERM`/`SIGINT`) suelta sus turnos
  (`liberarTurnos`). `JOBS_ENABLED=0` apaga las tareas en una instancia
  (contenedor de pruebas, réplica).
- **Una notificación se considera nueva solo si el upsert la insertó**
  (`includeResultMetadata` en `crearNotificacion`): deducirlo del `findOne`
  previo dejaba a dos instancias mandar el mismo push.
- **La base caída es 503 con `Retry-After`, no 500** (`esFalloDeConexionConLaBase`
  en `shared/error.ts`, código `BASE_NO_DISPONIBLE`). Con el 500, la cola del
  escritorio contaba cada fallo contra esa nota y la marcaba `fallida` a los
  ocho; ahora `clasificarFallo` trata 502/503/504/52x y `BASE_NO_DISPONIBLE`
  como «sin servidor»: espera sin gastar intentos.
- **La conexión inicial a Atlas se reintenta** (`shared/db.ts`, 5 s → 60 s).
  Mongoose reconecta una conexión que existió, no la primera: un arranque con
  Atlas caído dejaba el proceso vivo —systemd no lo reinicia— y sin base. Los
  perfiles institucionales iniciales se aseguran cuando la conexión llega, no
  solo tras el primer intento (`server.ts`).
- Lo que la revisión de estructura dejó pendiente (respaldo de Atlas, rollback
  del despliegue, deriva de índices en `/system/health`, CI incompleto, versión
  mínima de cliente) está priorizado en `docs/REVISION_ESTRUCTURA.md`.

### Telemetría de clientes

Un documento **por firma**, no por ocurrencia. La firma la calcula el servidor;
si la calculara el cliente, dos versiones agruparían distinto el mismo defecto.
El usuario sale de la sesión, nunca del cuerpo. Los dos clientes deduplican
antes de enviar y **un fallo al reportar no se reporta**: reintentar convierte
un error en un bucle.

### Historial del estudiante

`GET /students/:id/historial` une seis colecciones **en el backend**. El cliente
no cruza nada: si lo hiciera, escritorio y móvil contarían dos historias
distintas del mismo estudiante. Distingue el hecho académico del evento técnico
—la auditoría vive en su panel— y el orden desempata por `id` para que la
paginación sea estable.

### Modelo de datos
`Estudiante` existe globalmente por cédula. `Matrícula` lo vincula a un grupo de una materia en un semestre (`2026-1`/`2026-2`). Nota atómica por (estudiante, materia, corte, componente). Asistencia registra minutos reales por clase.

### Motor de calificaciones (canónico, en `domains/grading`)
- Corte = Trabajos 30% + Parciales 60% + Autoevaluación 10%.
- Final = C1×0.33 + C2×0.33 + C3×0.34; aprobado ≥ 3.0 (escala 0–5).
- Asistencia ponderada por minutos: `minutos presentes ÷ minutos totales`.
- El dashboard y el riesgo usan `calcularPromedioParcial()` (solo cortes calificados, pesos renormalizados) para evitar falsos positivos a mitad de semestre.
- **Dentro de un componente, cada nota tiene un peso relativo** (`Nota.weight`,
  por defecto 1). Un parcial teórico con 60 y uno práctico con 40 pesan 60 % y
  40 % de «Parciales»; con todos los pesos en 1 es el promedio simple de
  siempre, así que nada anterior cambia. Es relativo y no un porcentaje a
  propósito: 60/40, 6/4 y 3/2 son lo mismo, y añadir una nota no obliga a
  recuadrar las demás. `pesoDeNota()` trata un peso ausente, cero, negativo o
  `NaN` como 1 —no divide por cero ni descarta la nota—. El consolidado
  devuelve en cada nota `weight` y `pesoRelativo` (su fracción), y los dos
  clientes pintan «a×60% + b×40%» solo cuando los pesos difieren.

### Plantillas de corte (`domains/grading/plantilla-notas.ts`, `modules/grades/grade-templates.*`)

Un docente que siempre pone tres talleres, un parcial teórico al 60 % y uno
práctico al 40 % no lo teclea estudiante por estudiante: lo guarda una vez como
**plantilla** (`PlantillaNotas`, del docente, colección `plantillas_notas`) y
la **aplica** a una materia —y a un grupo, si quiere— en un periodo. Lo
aplicado es una **estructura** (`EstructuraNotas`, `estructuras_notas`, única
por materia + grupo + periodo; `groupId: null` vale para todos los grupos y la
de un grupo manda sobre la de la materia).

- **Aplicar copia, no enlaza.** Editar la plantilla después no cambia cómo se
  calificó a un grupo que ya la tenía puesta; `plantillaId` es solo el rastro.
- **La plantilla propone; no escribe ninguna nota.** El desglose del estudiante
  enseña «Faltan: Parcial teórico, Parcial práctico» y al tocar una rellena
  nombre y peso. Una nota fuera de la plantilla sigue valiendo.
- **El peso lo resuelve el servidor** (`resolverPeso`): el explícito del
  cuerpo manda; si no viene, el de la estructura del grupo del estudiante por
  etiqueta (sin distinguir mayúsculas); si no, 1. Por eso el móvil, que no pide
  peso, queda igual de bien ponderado que el escritorio. `/grades/bulk` acepta
  `weights[]` alineado con `labels[]` y resuelve igual.
- Rutas: `GET|POST|PATCH|DELETE /grades/plantillas`, `GET /grades/estructuras`
  (acotado al alcance), `GET /grades/estructuras/vigente`, `PUT|DELETE
  /grades/estructuras`. Montadas **antes** de `gradeRouter`: `/plantillas/:id`
  caería en su `PATCH /:id`. Solo ADMIN y el docente dueño de la materia y el
  grupo escriben; coordinación lee.
- Emiten `gradeTemplate` y `gradeStructure` por `sync:update`; la segunda tira
  también el consolidado en los dos clientes. Lo cubre `tests/plantilla-notas.test.ts`
  y la sección 4b de la E2E.
- Escritorio: botón «Plantillas» en Notas (`grade-templates-dialog.tsx`), la
  plantilla vigente se enseña junto a los filtros y el desglose lleva el campo
  «Peso» opcional. El móvil solo pinta los pesos; las plantillas se gestionan
  desde el escritorio.
- **Notas del escritorio es una planilla de colegio**
  (`grades/components/planilla-notas.tsx`): el grupo en orden de lista y
  numerado —también quien aún no tiene notas, sacado de la matrícula—, y por
  cada corte sus tres componentes y la nota del corte, con la definitiva al
  final; pestañas para ver la planilla completa o un solo corte. Es una
  `<table>` y no `DataTable` (encabezados de dos niveles y columnas fijas).
  Las cifras son las del consolidado; `domain/grades/planilla.ts` solo decide
  qué casilla lleva cada una, y rotula los porcentajes con los pesos que
  manda el servidor en vez de escribir 30/60/10. Un componente sin registros es
  «—», no un cero.

### Sincronización en tiempo real
El backend emite un evento único `sync:update` con payload `{entity, action, id}` — no una familia de eventos por entidad. El escritorio v2 mapea cada `entity` a las claves de caché de TanStack Query que invalida (`desktop/src/core/realtime/socket.ts`) y el móvil a sus providers de Riverpod (`flutter_app/lib/app.dart`). Al añadir una entidad o mutación nueva, emitir `sync:update` y registrar el mapeo de invalidación **en los dos clientes**.

Hay un segundo evento, `notification:new`, con el documento de la notificación. Va aparte a propósito: `sync:update` dice «esta caché caducó» y este dice «avísale». Mezclarlos obligaría a cada oyente a distinguirlos, y el que solo quiere invalidar acabaría mostrando avisos.

Los eventos salen por `emitToUser` (sala `user:<id>` + las salas administrativas: ADMIN, COORDINATOR y SECRETARY), no por el broadcast global. Lo personal —el contenido de una notificación— sale por `emitSoloAUsuario`, sin esa copia.

**La conexión del socket se cae y vuelve; el indicador no tiene que delatarlo.** Tres fallos que dejaban «Reconectando…» fijo o parpadeando:

- **Móvil, `socket_io_client` reutiliza el socket muerto.** `io.io()` guarda el Manager en caché y le pide el namespace `/`, que sigue ahí aunque el socket anterior se destruyera: tras volver de segundo plano o renovar el token se recibía un socket cerrado, con el token viejo, que nunca se abría. `realtime_service.dart` construye con `enableForceNew()`. Y en este cliente el rechazo del servidor llega como `error`, no como `connect_error`: se escuchan los dos.
- **El token va en una función** (`setAuthFn` en el móvil, `auth` como función en el escritorio): se lee en cada intento, así que la reconexión automática tras un corte manda el vigente. El escritorio además **renueva antes del handshake** si el access token caduca en menos de un minuto (15 min de vida y sin peticiones durante una suspensión: el reintento salía casi siempre caducado).
- **Un rechazo no lo reintenta socket.io.** Si la renovación no llegó al servidor (reiniciando, 502 del túnel) los dos clientes reintentan con retroceso (5–30 s). Antes la conexión quedaba muerta hasta reiniciar la app.

**Tras reconectar se vuelve a pedir lo que hay en pantalla.** Los `sync:update` emitidos mientras el socket estaba caído no se reciben; sin esto, una nota puesta en el escritorio durante un corte no aparecía en el teléfono hasta el siguiente evento de esa misma entidad. La primera conexión de la sesión no cuenta (coincide con la carga inicial); cada una de las siguientes invalida: el escritorio, `invalidateQueries({ refetchType: 'active' })` en `socket.ts`; el móvil, `_refrescarTrasReconexion()` en `app.dart` (providers no `autoDispose`: lo que nadie mira solo queda marcado).

Lo que se enseña: el móvil espera 3 s antes de pintar un problema del tiempo real (`IndicadorConexion`): volver de segundo plano pasa siempre por «conectando» durante el handshake. El escritorio no escucha `reconnect` del manager —se emite al abrir el transporte, antes de que el servidor acepte, y pintaba verde un instante antes del rechazo—, cuenta un corte de transporte como «reconectando» y solo dice «sin conexión» tras tres fallos seguidos, sin alternar en cada intento.

### Agenda académica
`GET /agenda` expande el horario semanal (`ScheduleModel`) a ocurrencias con fecha y las une con `EventoCalendario` y `Actividad`. **Ningún cliente calcula a qué hora es una clase**: si PC y Android lo hicieran por su cuenta, un equipo con la zona horaria mal puesta mostraría otra hora y el docente no sabría cuál de los dos miente.

`"10:00"` en un horario es una hora de pared del campus, no del reloj del servidor. El desfase entra por `CAMPUS_UTC_OFFSET_MIN` (Colombia: `-300`, sin DST) y todo lo que sale son instantes UTC absolutos más `campusOffsetMinutes` para que el cliente formatee. El motor puro está en `domains/agenda/`.

Las clases **no se copiaron** a una colección nueva: `horarios` sigue siendo la única fuente y `/schedules` el único sitio donde se escribe una franja. `eventos_calendario` guarda solo lo que no se repite cada semana (parciales, entregas, tutorías, recordatorios).

`id` de una ocurrencia = `class:<horarioId>:<AAAA-MM-DD>`. Es estable, y es lo que permite deduplicar recordatorios y que una notificación abra exactamente esa clase.

### Notificaciones
`shared/notify.ts` → `crearNotificacion()` es el **punto único**: comprueba preferencias, deduplica por `dedupeKey` (índice único parcial sobre `(userId, dedupeKey)`), guarda, emite por socket y solo entonces empuja al teléfono. No crear notificaciones con `NotificationModel.create()` directamente: se salta las tres cosas.

La clave de dedupe identifica el **hecho**, no el documento (`class:<horario>:<fecha>:<antelación>`). Sin ella, el escáner crea un aviso idéntico en cada pasada, que es la forma más rápida de enseñar a ignorar la campana.

Reparto de responsabilidades entre los dos mecanismos de aviso en Android:
- **Recordatorios de clase → alarmas locales** (`flutter_local_notifications`). Se conocen con días de antelación, funcionan con la app cerrada y sin red — que es la situación de un salón con el wifi caído.
- **Alertas de riesgo y cambios → push del servidor** (FCM HTTP v1, `shared/push.ts`, sin dependencias nuevas). El teléfono no puede saberlas por adelantado.

El dispositivo se registra con `localClassReminders: true` y el servidor deja de mandarle push de tipo `CLASS`: sin eso el docente recibe el mismo aviso dos veces.

Detalle completo en `docs/AGENDA_Y_NOTIFICACIONES.md`.

### Sincronización — entidades de la v3

Además de las anteriores, el backend emite `period`, `attendanceCase`,
`clientError` y `attendanceSession` (una marca del QR aceptada o rechazada: el
escritorio tira la sesión y no el código del QR, que va en otra raíz de caché
porque cambia por reloj; el móvil no tiene esa pantalla y la ignora a
propósito, para que cada escaneo no le recargue el panel), y `activity` ahora
invalida también su propia pantalla (antes
solo la agenda, así que crear una entrega desde el escritorio no la hacía
aparecer en el listado del teléfono).

`period` es la que más arrastra: cerrar un semestre bloquea notas, asistencia y
matrículas, así que tira esas tres cachés. Un formulario abierto que no se
entere manda el cambio y recibe un 409 que no espera. `period` tira también el semestre vigente (`['periods','current']` en el escritorio, `periodoVigenteProvider` en el móvil): cambiar las fechas de un semestre puede cambiar cuál corre hoy.

Las actividades salen por `emitToUser`, no por difusión: llevan el título de
una evaluación y la fecha de un parcial, y emitirlas a `role:PROFESSOR` las
mandaría a todos los docentes de la institución.

`desktop/tests/unit/sync-map.test.ts` fija que ninguna entidad emitida se quede
sin entrada en el mapa: ese fallo no rompe nada visiblemente —el evento llega,
no encuentra la entidad y sale por `if (!keys) return`— y ya pasó tres veces en
este proyecto.

### Navegación del móvil — cinco destinos

La barra inferior tiene **Inicio · Materias · Agenda · Asistente · Más**, y las
cuatro primeras son **las cuatro primeras ramas** de `rutasDeRama`, en ese
orden. No es casualidad: el botón «Más» ocupa la posición
`primaryDestinations.length`, así que si los principales no fueran las primeras
ramas ese cálculo señalaría a una pantalla real y tocar «Más» abriría cualquier
cosa. `test/router_test.dart` lo fija.

La agenda subió a la barra porque es la respuesta a «¿qué tengo ahora?» y se
abre a diario; la asistencia bajó a «Más» porque se entra a ella desde la clase
concreta. «Más» es una cuadrícula de tres columnas, no una columna de
`ListTile`: diez entradas en columna son unos 560 dp y no caben en ningún
teléfono, y un menú que hay que desplazar deja de ser un menú.

Los destinos secundarios declaran `roles`, así que el menú no ofrece entradas
que el backend va a rechazar con un 403.

### Modo sin conexión (móvil)

El docente abre la app sin servidor, consulta lo que ya había abierto y **anota
notas y asistencia**; todo sale solo al volver la red, con su estado a la vista.
Dos mitades que no se mezclan:

- **Leer: caché.** `OfflineCache` (`SharedPreferences`, prefijo `cache.`, 7 días,
  se borra al cerrar sesión) por `AcademicRepository._leerConCache` /
  `listaConCache`. **Toda lectura que el docente necesite sin red pasa por ahí**:
  la toma de asistencia llamaba a `ApiClient` a pelo y sin red se quedaba en el
  esqueleto para siempre. Sin servidor, el directorio paginado se sirve de la
  lista completa cacheada de `students()`. Asistente, reportes y escáneres siguen
  siendo `RequiereConexion`: no hay nada guardado que enseñar.
- **Escribir: bandeja de salida** (`core/sync/`). `AcademicRepository.saveGrade`,
  `deleteGrade` y `saveAttendanceClass` entran por `OutboxService.escribir`, que
  devuelve `enviada` o `encolada`. Con red y bandeja vacía se envía en el acto y
  un rechazo del servidor sube como error (el docente está mirando); si no hay
  red, el servidor falla (5xx, 429, tiempo) o hay turnos por delante, queda en
  disco y sale sola.
- **Cuando se toca.** Un cambio nuevo, volver a primer plano, el socket pasando a
  `connected`, iniciar sesión, cualquier lectura buena (`OfflineStatus`) y un
  reloj con espera 5 s → 5 min (o el `Retry-After` si es mayor). Antes de vaciar
  se hace un `GET /auth/me`: renueva el token por el vuelo único de `ApiClient`
  y evita gastar un intento de cada cambio contra un servidor caído.
- **Precarga** (`core/sync/precarga_service.dart`, plan puro en
  `precarga_plan.dart`): para que el docente no tenga que haber abierto cada
  pantalla con red antes de quedarse sin ella, tras iniciar sesión, al conectar
  el socket y tras vaciar la bandeja se calienta la caché por las mismas lecturas
  de los repositorios: materias y grupos, y por cada materia del periodo
  (tope 30) sus estudiantes (de la materia y de cada grupo, con las claves que
  usa la toma de asistencia), matrículas, consolidado, pendientes y asistencia;
  después estudiantes en general, periodos, panel, riesgos y agenda. **Solo
  rol PROFESSOR**, una pasada a la vez, **una petición en vuelo**, y como mucho
  una completa cada 30 min (una pasada que no llegó al servidor no cuenta).
  Es de mejor esfuerzo: corre dentro de `comoPrecarga`, y ahí los lectores de
  caché (`_leerConCache`, `listaConCache`, `mapaConCache`, agenda) **no marcan la
  app en línea y, si fallan, ni sirven lo guardado ni marcan «datos guardados»**:
  un fallo de la precarga no puede encender el indicador de sin conexión. Un lector
  de caché nuevo tiene que respetar `enPrecarga`.

- **Qué se dice cuando el servidor no contesta** (`core/network/mensajes_de_fallo.dart`). Con escrituras en la bandeja y sin red, tiempo de espera o un 5xx (502/503/504 incluidos), el mensaje es siempre «Hubo un problema en el servidor. Tus cambios quedan guardados en el teléfono y se subirán cuando se restablezca el servicio.»: en los avisos de nota y asistencia encolada, en la hoja del indicador (`explicacionDelIndicador`) y en el motivo de una entrada pendiente (`motivoDeEntrada`). Un 4xx rechazado conserva el mensaje del servidor; un 429 dice la espera.

Garantías, las que fijan `outbox_logic_test.dart` y `outbox_service_test.dart`:

- **Está en disco antes de enviarse** (`outbox.json` en documentos, escrito a
  temporal y renombrado) y **no caduca**. No vive bajo `cache.`: es la única
  copia de algo que el docente hizo, no una copia de lo que dice el servidor.
- **Una entrada por clave natural** (`encolar`): la misma nota (estudiante,
  materia, periodo, corte, componente, etiqueta) o la misma clase (materia,
  grupo, día) **sustituye** a la pendiente; borrar una nota que solo existía en
  el teléfono quita su subida y no envía nada. Lo `enviando` no se toca.
  Repetir una petición es seguro porque el servidor resuelve por esas mismas
  claves; por eso una entrada que quedó `enviando` al cerrar la app vuelve a
  `pendiente`. Los cuerpos llevan `capturadoEn` (solo auditoría en el servidor).
- **Uno a uno, en orden, y solo con la sesión de su dueño** (`userId`). Cerrar
  sesión **no** borra la bandeja (`confirmLogout` avisa de cuántos hay): queda a
  nombre de su cuenta, invisible para otro usuario del teléfono, y sale cuando
  vuelva a entrar con ella.
- **Clasificación** (`decidir`, puro): red, tiempo, 5xx y 429 → siguen
  pendientes; 401 → se pausa y se conserva todo; 404 al borrar → hecho;
  `CORTE_BLOQUEADO` → pasa al final de la cola **una vez** (una nota anterior
  puede completar el corte) y luego `fallida`; cualquier otro 4xx (`PERIODO_BLOQUEADO`,
  `DUPLICADO`, validación) → `fallida` con el mensaje del servidor. **Nunca se
  descarta nada en silencio:** una fallida se queda a la vista hasta que el
  docente la reintenta o la descarta (con confirmación).
- **Lo pendiente se ve, y no se calcula.** Las notas pendientes se superponen al
  desglose cacheado con su marca (`EstadoLocalNota`, `fusionarNotas`) y la
  asistencia pendiente manda sobre la fila cacheada del mismo día
  (`superponerAsistencia`), pero **los promedios siguen siendo del backend**: la
  hoja dice «el promedio se actualiza cuando salgan». Al vaciarse, la app
  invalida las mismas cachés que un `sync:update` de `grade`/`attendance`
  (`OutboxService.alSincronizar` → `app.dart`).
- **Visible, en una esquina y no en una franja** (`core/widgets/indicador_conexion.dart`).
  La franja de ancho completo que había encima de cada pantalla empujaba el
  contenido cada vez que el teléfono volvía de segundo plano. Ahora es un
  círculo de 32 dp junto al avatar, dentro de `SessionMenuButton` —así llega a
  todas las pantallas sin que cada una lo pida—, que **solo aparece cuando hay
  algo que contar**: reconectando (el icono gira), sin conexión, enviando,
  cambios pendientes o rechazados, con una burbuja que cuenta lo que espera
  salir (roja si algo se rechazó). Al volver la conexión pasa un instante a
  verde y se va. Tocarlo abre una hoja con la explicación, «Reintentar ahora»
  (`RealtimeService.reconectarAhora` + vaciar la bandeja) y el acceso a la
  lista (`outbox_sheet.dart`) con Reintentar y Descartar. Qué enseña lo decide
  `decidirIndicador`, puro y con pruebas en `test/indicador_conexion_test.dart`:
  un rechazo manda sobre todo y la conexión manda sobre la bandeja.
- **Arranque en frío sin red:** `SessionStorage` guarda el último `me`
  (almacén seguro, se borra con los tokens). Si `/auth/me` falla por red, tiempo,
  5xx o 429 y hay refresh token, se entra con ese usuario; solo un refresh
  **rechazado** manda al login.

Límites conocidos: borrar una nota que está *en vuelo* y aún no tiene id del
servidor no se puede deshacer desde la bandeja (llega y hay que borrarla); la
caché de lectura sigue caducando a los 7 días, aunque lo pendiente no.

### Widgets de Android (`core/home_widget/`)

Dos widgets de la pantalla de inicio, nativos (`AppWidgetProvider` +
RemoteViews, paquete `home_widget`), solo en Android: **«Horario»**, con las
próximas clases, y **«Acceso rápido»**, con botones a Notas, Asistencia,
Agenda y Materias.

- **Flutter serializa, Kotlin no calcula horas.** `features/agenda/widget_horario.dart`
  (puro, con pruebas) guarda las clases de los próximos 7 días ya formateadas
  en hora del campus cada vez que se recarga la agenda próxima
  (`_reprogramarRecordatorios` en `app.dart`, la misma consulta de las alarmas
  locales: no hay una segunda). `HorarioWidgetProvider` solo decide, en cada
  repintado de 30 minutos, qué filas ya terminaron y si su fecha es «Hoy» o
  «Mañana» comparando con la fecha **del campus**, nunca con la zona del
  teléfono. Si la app no se abre en una semana, el widget se queda sin clases.
- **Solo vistas que `RemoteViews` sabe inflar.** `FrameLayout`, `LinearLayout`, `TextView`, `ImageView` y pocas más; un `<View>` suelto no lo es. Los separadores del Horario eran `<View>` y el launcher pintaba «No se puede cargar el widget» desde la 1.8.1 (el log dice `Error inflating class android.view.View`): ahora son `ImageView` con fondo. Ni `flutter analyze` ni la compilación lo detectan; se comprueba añadiendo el widget en un emulador. La vista previa del selector es `widget_horario_preview.xml`, con tres clases de ejemplo, y el rango de horas se compacta (`rangoHorasWidget`: «7:00 – 9:00 a. m.», espacios no separables dentro de cada hora) porque la columna mide 96 dp.
- **Los toques abren `utsnexus://abrir/<ruta>`** y la ruta pasa por una lista
  blanca (`home_widget_links.dart`) antes de `router.go`: una URI no puede
  llevar a cualquier pantalla.
- **Al cerrar sesión se borran los datos del widget** (`HomeWidgetService.limpiar()`):
  la pantalla de inicio la ve cualquiera que tenga el teléfono en la mano.
- Los colores siguen el claro/oscuro **del sistema** (`values-night`), no la
  Apariencia elegida en la app: un widget nativo no puede leerla.

### Componentes compactos del móvil

`core/widgets/compact.dart` es el kit denso: `CompactHeader` (56 dp frente a
los 88 del `AppBar` con subtítulo), `AcademicRow` (56 frente a ~92),
`CompactStat`, `FilterBar`, `FilterChipCompact`, `CollapsibleSection`,
`showCompactSheet`, `StickySummaryBar`, `SkeletonRows`, `CompactEmpty`,
`CompactSectionHeader` e `InitialsAvatar`.

Existe porque convivían tres formas de pintar «un estudiante con su nota y su
estado» —notas, asistencia y riesgo— con tres altos y tres criterios distintos
sobre qué es un metadato. Ninguna era peor; el problema era que fueran tres.

`ui_kit.dart` sigue vivo para lo que no es lista: `AppCard`, `StatusPill`,
`RiskBadge`, `AppToast`, `StateView`, `SkeletonBox`.

**La densidad no se gana encogiendo lo que se toca**: 48 dp de objetivo táctil,
44 de mínimo absoluto. Detalle en DESIGN.md §7.2.

### Lavado de cara del móvil (septiembre de 2026)

Todo dentro de los tokens de DESIGN.md; ningún color en crudo. Lo que cambió
vive en las piezas compartidas para que las pantallas lo hereden:

- **Móvil sobrio (octubre de 2026): paridad con el escritorio.** Se quitaron
  los mismos tics: `AppCard` es `palette.surface` plano con filo de 1 px, sin
  degradado ni sombra (seleccionada, el tinte de marca manda; `elevated` solo
  pasa el filo a `borderStrong`); `AppGradients` ya no existe y las sombras
  (`AppShadows`) quedan para lo que flota —hojas, avisos, la barra de resumen,
  la hoja del recorrido— y para la pestaña activa del control segmentado. Los
  radios son `radiusCard` 12, `radiusInput` 8, `radiusChip` 6 (los chips de
  filtro) y `radiusLarge` 16 (hojas); el factor de «esquinas» de Apariencia
  los sigue escalando. **`BrandSurface`** es el primario liso (en oscuro,
  `primarySoft` con filo) y solo la usa la clase en curso. **`CompactStat` y
  `StatTile`** llevan la cifra tabular en w700 y el icono suelto y apagado,
  sin cuadro de color, franja de tono ni tracking negativo;
  **`CompactSectionHeader`** es un título `bodyStrong` a la izquierda, sin marca
  de acento, versalitas ni filete. Ninguna etiqueta va en versalitas
  (`toUpperCase` + `letterSpacing`): ni encima de un título, ni en una métrica,
  ni en las secciones de Ajustes. **No los reintroduzcas.**
  **`InitialsAvatar(cuadrado: true)`** es para lo que no es una persona (una
  materia); el círculo queda para la gente.
- **`StateView.empty` y `.error` llevan a Rubri** (tranquilo y triste);
  `rubri:` es opcional y sin él sigue el icono en su halo. **Ojo con
  `uiautomator dump`**: Rubri flota sin parar y la pantalla nunca está
  «idle», así que el volcado de accesibilidad falla en toda pantalla con Rubri.
- **Panel**: `SaludoPanel` (fecha en texto corriente, «Buenas tardes, Nombre» con
  el nombre en primario, Rubri a la derecha) y `AvisoDeAtencion` (solo si hay
  estudiantes en riesgo; un aviso con «0» sería ruido). La cabecera dice
  «Panel»: el saludo ya no cabe en 56 dp.
- **Acceso** (`login_page.dart`): sobrio y plano, como el del escritorio. Una
  banda de marca arriba —el primario liso a todo el ancho y bajo la barra de
  estado; en oscuro, `primarySoft` con filo inferior— con la baldosa del logo,
  Rubri a la derecha (feliz, y con la cara «sin conexión» si no se encuentra el
  servidor), el nombre y la frase alineados a la izquierda; debajo, el
  formulario en una tarjeta de superficie con filo sobre el fondo de página.
  **Nada se anima**: se fueron las nubes que respiraban (`CustomPainter`), la
  apertura de 800 ms con la caída del logo, el giro de Rubri y el resorte de la
  tarjeta, y la sombra del botón. Lo único que se mueve es Rubri con su propio
  vaivén, que `RubriDelAcceso` apaga con «reducir movimiento»; el easter egg del
  desmayo no cambió. Todo va en un `SingleChildScrollView` con alto mínimo el del
  viewport: el teclado lo resuelve el `Scaffold` y en 360×640 no hay `Column` a
  la que le falte alto. Conserva la barra de progreso de 3 dp con su alto
  reservado. `test/login_page_test.dart` lo fija a 360×640 con teclado en claro
  y oscuro, y el formulario sigue en el árbol semántico desde el primer
  fotograma.
- **Barra inferior**: indicador en píldora (`indicatorShape`), filo superior
  sin sombra. Sigue siendo un `NavigationBar`: el recorrido la mide
  por partes iguales. **Avatar de sesión** con un anillo fino del color del borde;
  **Ajustes** abre con `PerfilResumen` (nombre, correo, rol → perfil). Las
  celdas de «Más» llevan el icono siempre en tinta de marca.
- **Título de cabecera se queda en 16 px**: probado con h3 (24), «Mis materias»
  se truncaba a «Mis mate…» con el periodo y las acciones al lado en 360 dp.

Dos cosas del recorrido que se aprendieron probándolo en el emulador:
**el objetivo se acepta solo con dos lecturas iguales seguidas** (la hoja de
«Más» sube animada y la primera lectura de una celda daba un hueco fuera de
pantalla que nunca se corregía), y **tras cada `addPostFrameCallback` se pide
un fotograma** (`scheduleFrame`): con la pantalla quieta nadie lo pide y la
medición se paraba justo antes de la lectura estable. Y una del arranque:
`LocalNotificationsService.init()` **sale en cualquier plataforma que no sea
Android** — en Windows (`flutter run -d windows` para mirar la interfaz) la
inicialización del plugin no terminaba nunca y la app se quedaba con la
ventana oculta y sin error.

### Escritorio v2 — capas
`domain/` (esquemas Zod + puertos, sin React) → `infrastructure/` (adaptadores HTTP de los puertos) → `features/` (una pantalla por capacidad) → `shared/` (design system según `DESIGN.md`). Estado de servidor con TanStack Query, estado de cliente con Zustand. Tokens en `keyring` (Rust) vía `src-tauri/src/commands/`. `desktop_python/` (PySide6) está **muerto**: su lanzador se eliminó y no recibe cambios. No añadir nada ahí ni tomarlo como referencia.

### Modo sin conexión (escritorio)

Un docente sin internet abre la app, ve lo último que cargó, califica y pasa
lista; lo escrito se guarda en el equipo y sube solo al volver el servidor, con
estado visible. Solo escritorio de verdad: la web comparte el código pero no
deja datos en disco (ver abajo). El backend no cambia de contrato: escribe por
clave natural, así que reenviar es seguro.

- **Capas.** Reglas puras en `domain/offline/` (`outbox.ts` fusión y
  superposición, `clasificacion.ts` qué hacer con cada fallo,
  `conectividad.ts`, `persistencia.ts` qué se guarda, `precarga.ts` qué se trae
  por adelantado; todas con pruebas en `tests/unit/outbox*.test.ts`,
  `offline-reglas.test.ts`). Disco en `infrastructure/offline/` (IndexedDB vía
  `idb-keyval`, con memoria de respaldo). Efectos en `core/offline/`. Estado en
  `state/connectivity.store.ts` y `state/outbox.store.ts`. UI en
  `features/offline/` (insignia + lista de envíos, `ConConexion`).
- **Conectividad** (`core/offline/conectividad.ts`): «hay servidor» sale de
  hablar con él —cualquier respuesta HTTP, o el socket conectado—; «no» sale de
  un fallo de red o de `navigator.onLine === false`. Un `online` del navegador no
  prueba nada y solo dispara un sondeo de `/health` (espera 3→30 s). 502/503/504
  y 52x **no** cuentan como respuesta (los pone el proxy con el origen caído).
  El estado alimenta el `onlineManager` de TanStack: con consultas
  `networkMode: 'online'` las lecturas se **pausan** (la pantalla conserva sus
  datos, sin error ni aviso) y se reanudan solas. Las mutaciones van en
  `networkMode: 'always'`. `http-client.ts` avisa por `observarTransporte`.
- **Caché de lectura** (`core/offline/cache.ts`): `persistQueryClient*` con un
  persistidor propio por usuario (`cache:<userId>`), `maxAge` 7 días, sello =
  versión de la app, solo consultas `success` de las raíces de
  `domain/offline/persistencia.ts` (materias, grupos, estudiantes, matrículas,
  notas, plantillas, asistencia, periodos, perfil, panel, horarios; **no**
  búsquedas, administración, QR ni avisos). Esas raíces tienen `gcTime` de 7 días
  en memoria (`app/query-client.ts`) o se recogerían a los 5 min. Se restaura
  **antes** de pintar (`session.store.reconnect`). Se borra al cerrar sesión, al
  «Usar otra cuenta» y al perder la sesión.
- **Abrir sin servidor.** Si `/auth/me` no contesta (red/5xx) y hay un último
  usuario guardado, la sesión pasa a `authenticated` con `desdeCache: true` y la
  app trabaja con la caché; `UnreachableScreen` queda solo para «nada guardado».
  Al volver el servidor se revalida (`session.revalidar`); solo un refresh
  **rechazado** cierra la sesión. Los datos van en claro en el almacén de la app
  (los tokens, en el llavero): por eso solo lo anterior, 7 días y borrado al salir.
- **Web y sesiones sin «Mantener la sesión iniciada»: no se guarda nada en
  disco** (`puedePersistir()`): la web promete que cerrar la pestaña termina la
  sesión, y sin la casilla la persona dijo que el equipo es compartido. La cola
  de la web vive en memoria (aguanta cortes, no cerrar el navegador) y el diálogo
  de cerrar sesión lo dice. En escritorio la cola va **siempre** a disco: son
  notas aún no subidas.
- **Cola de envíos** (`core/offline/outbox.service.ts`, instancia en
  `outbox.ts`): TODA nota (`useSaveGrade`/`useDeleteGrade`) y marca de asistencia
  (`useMarkAttendance`) pasa por ella, con o sin conexión; con servidor el guardado
  espera la confirmación (hasta 10 s) y todo se ve como antes, sin él queda
  «en cola». Entradas `{id, userId, createdAt, kind, clave, method, path, body
  (con capturadoEn), estado pendiente|enviando|fallida, intentos, ultimoError}`
  por usuario (`cola:<userId>`), **nunca** se borran por cerrar o perder la
  sesión. Fusión (`encolar`): misma nota (alumno, materia, periodo, corte,
  componente, etiqueta) reemplaza; las marcas de una clase (materia|grupo|
  periodo|día) se funden en UN `POST /attendance/bulk` (el límite es 120
  escrituras/15 min por usuario; «marcar todos» es una llamada); borrar una nota
  que solo está en la cola la quita; una entrada `enviando` no se reescribe. El
  `bulk` también escribe `lateMinutes`/`notes`, por eso la pantalla pasa los del
  registro ya guardado.
- **Envío**: de una en una y en orden FIFO, para el usuario actual. Disparan
  volver la conexión, socket conectado, foco de la ventana, entrar, un latido de
  60 s y el vencimiento de cada espera. Antes de la tanda una sola renovación del
  token por el single-flight (`refreshAccessToken`). Clasificación
  (`clasificacion.ts`): red/timeout/429 → pendiente y se detiene la tanda
  (backoff 2 s→5 min, `Retry-After` manda); 5xx → pendiente y sigue (fallida tras
  8); 401 → pausa y conserva; 404 al borrar → éxito; 409 `CORTE_BLOQUEADO` →
  se aplaza y se reintenta si otra entrada subió, si no queda fallida;
  `DUPLICADO` → 2 reintentos; cualquier otro 4xx (`PERIODO_BLOQUEADO`…) →
  `fallida` **a la vista, nunca descartada**. Tras subir se invalidan
  `grades`, `attendance` y `analytics`. `AppError` lleva ahora `codigo` y
  `retryAfterMs`.
- **Superposición** (nunca recalcula): la asistencia pendiente manda sobre lo
  guardado con insignia «Pendiente»/«Con error»; en el desglose de notas las
  pendientes van en una lista aparte (sin entrar en promedios: eso es del
  servidor) y las del servidor con borrado en cola salen tachadas. `recientes`
  mantiene lo recién subido hasta que llega la lectura fresca (sin parpadeo).
- **UI**: la insignia de la barra superior ("3 sin enviar", "Enviando…", "2 con
  error") abre la lista con Reintentar/Descartar (confirma); el pill de estado
  dice «Sin conexión» aunque el socket diga otra cosa; cerrar sesión con
  pendientes confirma. Asistente y reportes se muestran como «Requiere
  conexión» (`ConConexion`, sin desmontar la pantalla) y los botones de
  exportar, importar y escanear se desactivan.
- **Precarga** (`core/offline/precarga.ts`, plan puro en
  `domain/offline/precarga.ts`): solo `PROFESSOR`, con servidor, tras entrar,
  conectarse el socket, volver la conexión o una subida, como máximo cada 30 min y
  nunca dos a la vez. `prefetchQuery` con las **mismas claves y funciones** de las
  pantallas (periodos, materias, grupos, estudiantes, panel; por materia del
  periodo actual: matriculados, consolidado y asistencia, y por grupo los dos
  primeros), 2 consultas a la vez, `meta.silencioso` (sin avisos). Las materias son
  las que el servidor ya acota al docente. **Si una pantalla cambia la clave de su
  consulta, hay que cambiarla también en `precarga.ts`**: no falla, deja de
  precargarse.

### Fallo del servidor: el mensaje no alarma (`domain/offline/aviso-servidor.ts`)

En los equipos de los clientes salía «sin conexión con el servidor» o
«verifica que esté encendido», y se leía como «el servidor se cayó y perdí lo
que hice». No es así: notas y asistencia pasan por la cola y suben solas.
`esFalloDelServidor()` decide cuándo aplica —sin respuesta, tiempo agotado o
5xx; **nunca** un 4xx, un 401 ni un 429, que son respuestas del servidor y se
enseñan tal cual— y el texto sale de un solo sitio, con pruebas en
`tests/unit/aviso-servidor.test.ts`:

- Escritura en cola (toast de `avisarGuardadoEnEquipo`, panel de envíos,
  «Requiere conexión», tooltip de la barra superior): «Hubo un problema en el
  servidor. Tus cambios quedan en local y se subirán cuando se restablezcan
  los servicios.» **En la web dice «en esta pestaña»** y pide no cerrarla: la
  cola vive en memoria y prometer el disco sería mentir (`dondeSeGuarda()`).
- Lectura con datos en pantalla: se siguen viendo y sale una nota discreta
  («Mostrando lo último guardado», como mucho una por minuto) en vez del toast
  de error. Sin datos, `ErrorState` lo dice sin rojo.
- Los mensajes genéricos de `errors.ts` (`network`, `timeout`, `server`) no
  prometen guardado en local: fuera de notas y asistencia nada pasa por la
  cola.

### Escritorio en Linux

El mismo código de `desktop/` produce el `.exe` de Windows y los tres paquetes
de Linux: **AppImage, `.deb` y `.rpm`**. Lo que cambia está en
`tauri.linux.conf.json` —Tauri fusiona `tauri.<plataforma>.conf.json` sobre la
configuración base—, así que Windows no se entera de nada de esto.

Cuatro cosas que hay ahí y que no son opcionales:

- **El `productName` de Linux va sin tilde** (`UTS Nexus Academico`). El nombre
  del paquete `.deb` se deriva de él y un nombre Debian válido es
  `[a-z0-9][a-z0-9+.-]+`. Cambiar el `productName` base no es alternativa: en
  Windows decide la carpeta de instalación, y renombrarla instalaría una segunda
  copia a quien ya la tiene. El título de la ventana sale de `app.windows[0].title`
  y conserva la tilde.
- **`bundle.targets` se declara entero** en el archivo de Linux. El merge de
  Tauri reemplaza arrays completos, no los concatena: añadir `rpm` solo al array
  base no lo activa.
- **Las dependencias del `.rpm` van por soname**
  (`libwebkit2gtk-4.1.so.0()(64bit)`), no por nombre de paquete. Fedora lo llama
  `webkit2gtk4.1` y openSUSE `libwebkit2gtk-4_1-0`; el soname es el mismo y es lo
  que `rpm` sabe resolver.
- **`uts-nexus.desktop.hbs`** lo comparten deb y rpm. Lleva `StartupWMClass`
  porque sin él GNOME y KDE no atan la ventana abierta a su lanzador: sale un
  segundo icono genérico en la barra y «anclar al panel» ancla el que no abre
  nada.

Y tres correcciones en Rust que solo Linux necesita. Ninguna falla de forma
visible, que es por lo que hay que conservarlas:

- **`entorno::preparar_render_grafico()`** (llamado desde `run()`, **antes** de
  que se inicialice GTK). Con el driver propietario de NVIDIA, WebKitGTK pinta
  la ventana en blanco por su renderizador DMABUF. Se detecta el driver
  (`/sys/module/nvidia`) en vez de apagarlo siempre, porque apagarlo cuesta la
  ruta acelerada a todos los demás. Una variable puesta a mano manda sobre la
  detección. **Esto sale del problema documentado de NVIDIA, no de un fallo
  reproducido aquí**: no hay ningún equipo con esa tarjeta a mano para
  comprobarlo, y conviene saberlo antes de dar por hecho que cubre un caso
  nuevo — de hecho no cubría el de la AppImage, que era otro (ver abajo).
- **`entorno::limpiar_para_hijo()`** en todo proceso que la app lance (`node`,
  `xdg-open`). Dentro de una AppImage, `AppRun` exporta `LD_LIBRARY_PATH` y
  compañía apuntando a las librerías empaquetadas; el hijo las hereda, carga la
  `libssl` de la imagen en vez de la suya y revienta con un error de símbolo que
  no menciona la palabra AppImage. Quien lo lea buscará el fallo en Node.
- **`almacen_linux`**, respaldo del llavero. En Linux el Secret Service
  (gnome-keyring, KWallet) es un paquete que puede no estar instalado, y sin él
  guardar la sesión falla: la aplicación no se puede usar. El orden es siempre
  llavero primero y archivo cifrado (`~/.local/state`, modo `0600`,
  XChaCha20-Poly1305 con clave derivada de la máquina) después; la lectura mira
  los dos sitios, así que instalar o quitar gnome-keyring no cierra la sesión.
  **Lo que protege está dicho en la app**: Configuración lo pregunta con
  `secure_store_backend()` y la tarjeta de Seguridad cuenta cuál de los dos está
  en uso. El respaldo protege menos que el llavero —su clave es derivable de la
  máquina, así que la defensa real es el `0600`— y esa pantalla existe
  precisamente para no afirmar cosas que no se han comprobado.

`reveal_in_file_manager` lanza `xdg-open` a mano en Linux en vez de dejárselo a
`opener`: `opener` no deja tocar el entorno del hijo, y ese es justo el problema.

### La AppImage se sanea después de construirla

**`desktop/scripts/sanear-appimage.mjs` corre encadenado a `npm run desktop:build`,
y no es opcional.** Sin él la AppImage abre con **la ventana en blanco**: el marco
se dibuja y dentro no hay nada.

Lo que pasa es que el empaquetador de Tauri mete dentro `libwayland-client.so.0`.
Esa librería habla el protocolo del compositor que ya está corriendo en la
máquina, así que tiene que ser **la del sistema**. La AppImage se construye en
Ubuntu 22.04 (wayland 1.20) y en un equipo con wayland 1.25 la suya tapa a la
del host; el EGL de Mesa no puede inicializar la plataforma wayland contra una
biblioteca de cliente más vieja, devuelve `EGL_BAD_PARAMETER`, y
`WebKitWebProcess` —que no tiene plan B— **aborta**. En el registro del sistema
queda el volcado; en pantalla, nada.

Tres cosas que conviene no volver a investigar desde cero:

- **No es la tarjeta gráfica.** Se reprodujo en una Intel HD 630 con Mesa,
  sin NVIDIA por ningún lado, así que la detección de NVIDIA de
  `preparar_render_grafico()` no lo tapa ni podía taparlo.
- **No lo arregla ninguna variable de entorno.** Se probaron las tres que
  siempre se citan —`WEBKIT_DISABLE_DMABUF_RENDERER`,
  `WEBKIT_DISABLE_COMPOSITING_MODE` y `LIBGL_ALWAYS_SOFTWARE`— y ninguna cambió
  nada. El aborto ocurre al crear el display EGL, antes de que esas opciones
  lleguen a importar.
- **No es una corazonada sobre qué quitar.** `libwayland-client.so.0` está en la
  **excludelist oficial de AppImage**, la lista de librerías que un paquete
  portable no debe llevar nunca, y es la única de las 165 empaquetadas que la
  incumple. El script conserva además una lista de `VIGILADAS` que **no borra**:
  si el empaquetador empezara a meter otra de esa lista, avisa en vez de que se
  descubra cuando alguien reporte una ventana en blanco.

El reempaquetado **no descarga ninguna herramienta**: reutiliza el runtime que
la propia AppImage ya lleva delante del squashfs (`--appimage-offset`) y vuelve
a comprimir con `mksquashfs`. Por eso el contenedor de CI instala
`squashfs-tools`, y por eso el script **falla** si no lo encuentra en vez de
dejar pasar la AppImage sin sanear: publicar una que abre en blanco es peor que
no publicar ninguna, y el síntoma no apunta a este paso por ningún lado.

El `.deb` y el `.rpm` **no tienen este problema y no se tocan**: usan el WebKit
y el wayland del propio sistema, así que no puede haber desajuste. Es una razón
más para no dejar solo la AppImage.

**Compilando en local sin la clave de firma no se sanea nada**, y conviene
saberlo antes de perder una tarde: `tauri build` termina en error porque hay
clave pública y no privada, el `&&` de `desktop:build` corta ahí, y la AppImage
que queda en `bundle/appimage/` es la sucia — abre con la ventana en blanco. No
es un fallo nuevo, es esa AppImage sin sanear. Se arregla con
`node scripts/sanear-appimage.mjs`, que es idempotente y se puede ejecutar
suelto. En la publicación no ocurre: allí la clave está.

### La AppImage se instala con `desktop/linux/instalar-uts-nexus.sh`

El `.deb` y el `.rpm` los instala el centro de software del sistema, con su
ventana y su botón de desinstalar. La AppImage **no se instala en ninguna
parte**: se descarga, se queda en Descargas, hay que acordarse de darle permiso
de ejecución y no aparece en el menú de aplicaciones. Quien no vive en un
terminal la abre una vez y no vuelve a encontrarla — y es el formato que se
ofrece por defecto en la página y en el actualizador.

El script es la ventana que le falta, y **es lo que enlaza la página de
descargas** en vez del archivo suelto: si no encuentra la aplicación en el
equipo, se baja la última publicada de GitHub Releases —con Dropbox de
respaldo si la API no responde— y la instala. Pedirle a alguien que además
busque y descargue un segundo archivo de 80 MB es la mitad de un instalador. Dibuja con **zenity**, cae a **kdialog**
en KDE y a preguntas escritas si no hay ninguno de los dos: un instalador que
no arranca porque falta un paquete de diálogos es peor que uno feo. Instala,
reinstala y desinstala; se adjunta a cada release junto a los tres paquetes.

Cuatro decisiones que conviene no deshacer:

- **Todo en el directorio del usuario**, sin `sudo`. Instalar en `/usr` pide la
  contraseña de administrador, y una AppImage no la necesita para nada. Va a
  `~/.local/share/uts-nexus-academico/`, con su `.desktop` en
  `~/.local/share/applications/` y un enlace en `~/.local/bin`.
- **El icono se saca de dentro de la propia AppImage**, no de un archivo
  aparte: así es siempre el de la versión que se está instalando. Si la
  extracción falla no se aborta nada — queda el icono genérico, que es un
  defecto de aspecto y no de funcionamiento. **`.DirIcon` es un enlace
  simbólico** (Tauri lo empaqueta como `.DirIcon -> UTS Nexus Academico.png`):
  extraer solo `.DirIcon` deja un enlace roto, y así se instaló sin icono hasta
  la 1.3.1. `extraer_icono()` extrae también el destino del enlace.
- **Los datos del usuario se preguntan aparte y por defecto se conservan.**
  Desinstalar para instalar una versión nueva y perder de paso la sesión
  guardada es una sorpresa cara. La sesión que esté en el llavero del sistema
  **se dice**, no se borra: un script no debería hurgar en gnome-keyring ni en
  KWallet.
- **Ninguna pregunta se lee de `/dev/tty` a secas.** Sin terminal de control
  —lanzado desde el gestor de archivos, o con la entrada redirigida— ese
  dispositivo no se puede abrir, `read` falla y con `set -u` la variable sin
  asignar mata el script. Eso abortaba la desinstalación **después** de haber
  borrado la aplicación. `leer_respuesta()` intenta abrirlo y cae a la entrada
  estándar.

### Inicio con Windows, bandeja y sesión mantenida

Configuración → «Inicio y sesión». Solo Windows para las dos primeras; la
tercera vale en todos los sistemas.

- **Iniciar con Windows** (`tauri-plugin-autostart`): Windows lanza la app con
  `--segundo-plano` y arranca **sin ventana**, directamente en la bandeja.
- **Seguir en segundo plano al cerrar** (activado por defecto, guardado en
  `sistema.json` de la carpeta de configuración): la ✕ oculta la ventana y la
  app sigue junto al reloj. La **primera vez en cada ejecución** sale un aviso
  nativo que explica cómo cerrarla del todo: clic derecho en el icono →
  «Salir». Qué hacer al cerrar lo decide `accion_al_cerrar`
  (`src-tauri/src/segundo_plano.rs`, con pruebas de `cargo test`).
- **Una sola instancia** (`tauri-plugin-single-instance`, **el primer plugin
  registrado**): con la app en la bandeja, abrirla otra vez desde el menú
  Inicio trae su ventana en vez de lanzar una segunda copia con otro icono y
  otro socket.
- **Por qué solo Windows**: en Linux la bandeja necesita
  `libayatana-appindicator`, que puede no estar instalado, y un icono que no
  aparece deja la app oculta sin forma de abrirla ni de salir. Fuera de Windows
  los comandos responden `disponible: false` y la tarjeta no ofrece nada.
- **Sesión siempre iniciada**: la sesión dura 15 días sin uso y cada renovación
  empieza otros 15, pero solo se renovaba cuando una petición recibía un 401.
  Una app que pasaba semanas en la bandeja dejaba caducar la sesión.
  `core/auth/keep-alive.ts` renueva una vez al día (se comprueba cada hora y al
  enfocar la ventana) por el **mismo single-flight** del cliente HTTP: una
  renovación en paralelo con la del 401 revocaría toda la familia de sesiones
  por la rotación. Qué toca renovar lo decide `domain/session/keep-alive.ts`.

- **Pantalla completa** (`core/platform/pantalla-completa.ts`): F11 (⌃⌘F
  en macOS) desde cualquier pantalla, un botón en la barra superior y otro en el acceso. En
  Tauri es `setFullscreen` de la ventana (permisos `allow-set-fullscreen` e
  `allow-is-fullscreen` en `capabilities/default.json`); en el navegador de
  desarrollo, la Fullscreen API. La elección se recuerda en el equipo y se
  aplica al arrancar, y el estado se relee al cambiar de tamaño: salir por otra
  vía no deja el botón diciendo lo contrario.
- **Los atajos se escriben como en cada sistema** (`core/platform/teclado.ts`).
  Se declaran una vez con `mod` (`'mod+shift+l'`) y `formatearAtajo()` los
  pinta `⇧⌘L` en macOS —símbolos juntos, en el orden de Apple ⌃⌥⇧⌘— y
  `Ctrl+Shift+L` en Windows y Linux; `useHotkeys` ya escuchaba ⌘ en Mac, lo que
  estaba mal era el texto. **No escribas «Ctrl» ni «F11» a mano en una
  pantalla.** En macOS F11 no llega a la aplicación (el sistema lo usa para
  «Mostrar escritorio»), así que la pantalla completa acepta además ⌃⌘F y
  `ATAJO_PANTALLA_COMPLETA` enseña el que toca. `tests/unit/teclado.test.ts`
  fija el formato.

### Versión web (`utsnexusweb.ciaiuts.com`)

El mismo cliente de `desktop/`, compilado para navegador con `npm run build:web`
(modo `web` de Vite: misma raíz, salida en `dist-web/`) y publicado en **Vercel**
con su propio dominio; el backend sigue donde estaba y **no la sirve**. Se
redespliega sola en cada push a `main` (`desktop/vercel.json`: `build:web`,
`dist-web`, y toda ruta reescrita a `index.html` — sin eso, recargar en `/notas`
da 404).

**Lo único que el servidor necesita** es el origen de la web en `CLIENT_ORIGIN`
(ver `deploy/.env.produccion.example`). Sin él, el navegador corta la petición
antes de enviarla y el inicio de sesión falla con «error de red» sin mencionar
CORS por ninguna parte. Las URL de vista previa de Vercel no están en esa lista
a propósito: se añade la que haga falta mientras se prueba.

**Qué ofrece.** Fuera de ADMIN, que lo ve todo: Materias, Estudiantes, Notas y
Asistencia (con **Exportar** Excel/PDF desde la propia pantalla y la lista por
QR), Riesgo, Sugerencias y Configuración. El Asistente IA sale en el menú como
invitación («funciona con machine learning; para usarlo completo, descarga la
aplicación»), y el resto —panel, agenda, actividades, avisos, reportes, trabajos
de grado, coordinación, importar por foto/PDF/XLSX— enseña «Esta función está en
la aplicación» con el botón a la página de descargas. La web entra por Materias.

**Dos lados, la misma lista.**
- Cliente: `domain/platform/web-access.ts` (`rutaEnWeb`, con pruebas) filtra el
  menú, la paleta de comandos y el recorrido guiado, y `features/web/guarda-web.tsx`
  es una ruta de layout entre `AppShell` y las pantallas que cambia las que
  faltan por su invitación. `useRecorteWeb()` esconde, en las pantallas que sí
  están, los botones de importar por archivo. `esWeb` = no es Tauri
  (`core/platform/tauri.ts`).
- Servidor: el canal de la sesión (`canal: 'app' | 'web'`) **lo decide el
  servidor por el `Origin`** al iniciar sesión (`canalDeOrigen`): los orígenes
  de Tauri y la ausencia de `Origin` (el móvil) son `app`, cualquier navegador
  es `web`. Viaja en los dos tokens y la renovación lo hereda.
  `restringirCanalWeb`, justo detrás de `identificar`, responde 403
  `codigo: 'SOLO_EN_APP'` a lo que marca `soloEnApp()`
  (`domains/scope/web-access.ts`, con pruebas): `/ai`, `/agenda`, `/schedules`,
  `/activities`, `/avisos`, `/trabajos-grado`, `/coordinacion`, los cuatro
  escaneos y todo `/reports` salvo `GET /reports/{pdf|excel}/{grades|attendance}`.
  **Es lista de lo que se corta, no de lo que pasa**, y no es un permiso: rol y
  alcance siguen decidiendo lo demás; una lista de permitidos dejaría una
  pantalla de la web respondiendo 403 el día que cambie una ruta.
- El cliente enseña el mensaje de ese 403 tal cual (`errors.ts`, como el del
  registro pendiente).

**Instalable como aplicación** (plugin `appInstalable` de `vite.config.ts`,
solo en modo `web`). Es la vía **gratuita** para el iPhone: la app nativa solo
se instala por la App Store o TestFlight, y las dos exigen la cuenta de pago de
Apple. En Safari, Compartir → «Añadir a pantalla de inicio» la deja con su
icono, a pantalla completa y sin la barra del navegador. Para eso la build web
publica `manifest.webmanifest`, `apple-touch-icon.png` (180 px, **opaco**:
Safari no lee los iconos del manifiesto) y los iconos de 192 y 512
—`desktop/pwa/`, generados desde `src-tauri/icons/ios/`—, y añade al `<head>`
las etiquetas `apple-mobile-web-app-*`. Sin ellas el icono era una captura de
la página y se abría dentro de Safari. La barra de estado va en `default`: con
`black-translucent` la página se dibuja debajo y la hora tapa la cabecera. El
`index.html` de Tauri no lleva nada de esto. Instalada, **sigue siendo la web**:
mismas funciones y misma sesión en `sessionStorage`, así que cerrarla desde el
selector de apps termina la sesión.

**La web en el teléfono** (instalada en el iPhone es la vía principal). Se
revisó con capturas a 390 px y cuatro piezas compartidas lo resuelven para
todas las pantallas —y para la ventana estrecha del escritorio—:
- **`DataTable` pasa a tarjetas por debajo de 640 px de hueco** (mide su
  contenedor, no la ventana): la primera columna es el título, la de acciones
  (`key` `actions`/`acciones` o encabezado vacío) va arriba a la derecha y el
  resto son pares etiqueta-valor en flujo. En filas, cuatro columnas en 360 px
  dejaban «J..», «20...» e «In...». El orden se elige con una lista.
- **`PageHeader`**: los botones bajan de línea (antes el tercero quedaba fuera
  de la pantalla) y el h1 es `text-h2` hasta `@2xl`.
- **`TopBar`** no repite el título de la pantalla: lo dice el h1 de
  `PageHeader` justo debajo, y repetido con su subtítulo cada pantalla se
  presentaba dos veces. En angosto: menú, buscar, estado y cuenta; el tema pasa
  al menú de la cuenta y la pantalla completa se oculta.
- **`AvisoWeb`** dice una frase corta en el teléfono; la larga ocupaba media
  pantalla. `PageContainer` deja `pb-24` para que Rubri no tape la última fila.
Una lista propia con botones (la de Asistencia) tiene que hacer `flex-wrap`:
sin eso el interruptor Presente/Ausente dejaba el nombre en cero píxeles.

**Despliegue nuevo con la pestaña abierta.** Cada pantalla es un trozo con
hash, y Vercel redespliega en cada push: una pestaña (o la web instalada en el
iPhone) que cargó el `index.html` anterior pide trozos que ya no existen. Dos
cosas lo cubren. `vercel.json` **no reescribe `/assets/`** a `index.html`: antes
un trozo perdido respondía 200 con el HTML y la cabecera `immutable` de un año,
y el navegador lo guardaba como si fuera el JavaScript. Y el cliente recarga
solo una vez (`core/platform/version-nueva.ts`, reglas puras en
`domain/platform/version-nueva.ts`, con freno de 60 s contra bucles) desde
`vite:preloadError`, `AppErrorBoundary` y el `errorElement` del enrutador
(`app/route-error.tsx`). **El enrutador necesita ese `errorElement`**: con
`createBrowserRouter`, un fallo dentro de una ruta lo atrapa React Router y
pintaba su página por defecto en inglés, sin pasar por `AppErrorBoundary` ni
por la telemetría.

**Varias pestañas con la misma sesión** (`core/auth/pestanas.ts`, solo web).
«Duplicar pestaña» copia el `sessionStorage`: dos pestañas con el mismo refresh
token, y la que renovaba tarde mandaba uno ya rotado, que el servidor trata como
robo y revoca todas las sesiones. La renovación va bajo un candado
(`navigator.locks`), la pestaña que rota publica el par nuevo por
`BroadcastChannel` y las que tenían el anterior lo adoptan; una que estuvo
congelada pregunta antes de renovar. Solo se adopta un par si el token anterior
es el propio.

**Sesión en la web**: sin casilla de recordar. Los tokens van a
`sessionStorage`, así que recargar no echa a nadie y cerrar la pestaña termina
la sesión. Guardarlos quince días exige un almacén que el navegador no tiene:
eso es de la aplicación, que usa el llavero del sistema. El servidor es el de
producción y Configuración no ofrece cambiarlo.

**En desarrollo**, `npm run dev` también es un navegador: fuera de ADMIN se ve
la versión recortada, y el backend la aplica igual (el `Origin` es
`localhost:5183`). Para la aplicación completa, `desktop:dev` o una cuenta ADMIN.

### Acceso del escritorio (`features/auth/login-page.tsx`)

Dos columnas: a la izquierda (solo en ancho, `lg`) una columna de marca en
**verde institucional plano** (`.surface-brand`) con el nombre, la frase y lo
que hace la aplicación en una lista con filo; a la derecha el formulario en una
tarjeta sobre el fondo de la aplicación. En estrecho la marca sube encima de la
tarjeta. Rubri se asoma sobre ella —feliz, triste tras un fallo, «sin
conexión» sin servidor— y la tarjeta **se sacude** ante un error: las dos cosas
son información y se quedan. Lo que se fue (octubre de 2026): las tres nubes
que respiraban, la trama de puntos, el anillo cónico girando, el paralaje, la
caída con resorte del logo y la etiqueta en versalitas sobre el título. La capa
visual vive en `components/escenario-acceso.tsx`; la lógica (sondeo del
servidor, salida de emergencia para cambiar la dirección) es la de siempre.
Dos detalles: la sacudida va con `useAnimate` sobre un `div` normal, porque un
`animate` propio en la tarjeta abre otro contexto de variantes y sus piezas se
quedaban invisibles; y el campo de contraseña oculta `::-ms-reveal`, el ojo
nativo de WebView2, que duplicaba el propio. «Reducir movimiento» (sistema o
Apariencia, `useSinMovimiento`) para la sacudida y la entrada. El acceso del
móvil (`login_page.dart`) ya es igual de plano (banda de marca y tarjeta, sin animación).

**Easter egg: Rubri se desmaya.** En el acceso de los dos clientes, quince toques seguidos sobre Rubri (sin pausas de más de 3 s) lo marean por fases y lo desmayan: cae de lado con la cara de ojos en espiral y un globo, y a los 5 s se levanta solo. No está señalado, no entra en el orden de tabulación y no toca el formulario; con «reducir movimiento» solo cambia la cara. Las reglas son puras y con pruebas en los dos (`desktop/src/domain/rubri/desmayo.ts`, `flutter_app/lib/features/auth/rubri_desmayo.dart`), y tienen que coincidir.

### WebKitGTK no es Chromium: dos cosas que en Linux se hacen a mano

- **`hover:` va sin media query** (`@custom-variant hover (&:hover)` en
  `globals.css`). Tailwind 4 envuelve cada `hover:` en `@media (hover: hover)`,
  y WebKitGTK no siempre dice que hay un puntero: en Linux no se aplicaba
  ningún hover, y los botones que solo aparecen al pasar el ratón —los de las
  tarjetas de Materias— no aparecían nunca. No lo quites pensando que sobra.
- **El menú de `NativeSelect` lo pinta la página** (`shared/ui/select-menu.tsx`).
  El nativo de WebKitGTK es una ventana de GTK aparte: sale claro en modo
  oscuro y en Wayland se queda flotando sobre otras aplicaciones al cambiar de
  ventana. El `<select>` real se queda —valor, `onChange`, `react-hook-form`—
  y solo se sustituye el menú, así que ninguna pantalla cambia. Solo en Linux
  (`usarMenuPropio`); en Windows el nativo va bien y se deja.

`StartupWMClass` tiene que seguir siendo `uts-nexus-academico`, el nombre del
binario: es lo mismo que fija `uts-nexus.desktop.hbs` y por lo mismo — sin él,
GNOME y KDE no atan la ventana abierta a su lanzador.

**Formatos y actualización no son lo mismo en Linux.** Una AppImage se reemplaza
a sí misma sin permisos; un `.deb` o un `.rpm` instalan en `/usr` y el sistema
pide la contraseña de administrador. `core/platform/paquete.ts` traduce el
formato instalado —que da `installed_package_format`, la misma función de Tauri
que usa el actualizador para elegir qué descargar— a ese aviso, y la tarjeta de
Actualizaciones lo enseña **antes** de pulsar. Avisar después no sirve: para
entonces el diálogo del sistema ya está en pantalla y la pregunta es si esto es
de fiar.

### Servicio ML
Sustituye los umbrales fijos de `domains/risk` por un modelo entrenado con explicación SHAP obligatoria. Arranca con modelo bootstrap derivado de las reglas; un candidato reentrenado solo se promueve **si gana en recall** (AUC desempata), salvo que sea el primer modelo con datos reales. Si el servicio cae, el backend usa el motor de reglas y lo declara en el campo `source` (`model` | `rules`). Config en `backend/.env`: `ML_BASE_URL=http://127.0.0.1:8100`, `ML_ENABLED=1`.

**El servicio se autentica con un secreto compartido** (`ML_SHARED_SECRET`, cabecera `X-ML-Secret`). No lo tenía: nueve endpoints abiertos, entre ellos `POST /train`, que reentrena y **promueve** el modelo —es decir, decide qué estudiantes salen marcados en rojo en las tres aplicaciones— y los cuatro `/vision/*`, que reciben archivos. Lo único que lo acotaba era que `uvicorn` sin `--host` escucha en `127.0.0.1`: una convención, no un cierre, y un `--host 0.0.0.0` en un `docker run` lo abría entero sin que nada lo advirtiera.

Ahora: sin secreto no exige nada mientras escuche solo en la loopback —para que un `git clone` arranque sin configurar— y **se niega a arrancar** si `ML_HOST` sale de ahí y no hay secreto. `/health` queda fuera: es la sonda con la que el backend decide si el servicio está vivo, y tiene que poder responder antes de compartir nada.

Del lado del backend, las nueve llamadas pasan por `shared/ml-client.ts` (`mlFetch`). Están repartidas en seis módulos, y añadir la cabecera en cada uno garantiza que la que se añada mañana se olvide — y una llamada sin cabecera no falla de forma visible: funciona en local, funciona en las pruebas, y solo se cae el día del despliegue.

## Rendimiento de los clientes

Cinco reglas que son fáciles de deshacer sin querer y caras de diagnosticar después, porque ninguna la detecta `flutter analyze` ni el `tsc`.

**`MediaQuery.sizeOf` / `viewInsetsOf`, nunca `MediaQuery.of`.** `of` suscribe al `MediaQueryData` entero, y el teclado anima `viewInsets` **fotograma a fotograma**: un `MediaQuery.of` para leer un ancho reconstruye ese widget sesenta veces por segundo mientras el teclado sube. Estaba en `app_scaffold.dart` —que envuelve todas las pantallas— y dentro de cada burbuja del chat, que es la pantalla donde el teclado más se abre.

**Cambiar de pestaña no debe rehacer la pestaña.** El móvil usa `StatefulShellRoute.indexedStack` (`app.dart`), con una rama por destino. `rutasDeRama` en `app_scaffold.dart` es el contrato: **la rama N atiende a `rutasDeRama[N]`**, y `test/router_test.dart` lo fija porque descuadrar el orden compila igual y manda cada pestaña a la pantalla equivocada. Para navegar entre pestañas se usa `goBranch`, no `context.go`: `go` reinicia la rama y `goBranch` vuelve donde se dejó.

**Un `setState` de página por pulsación de tecla es un error, no un detalle.** Reconstruye cabecera, filtros y lista, y además refiltra la lista completa: escribir nueve letras son nueve pasadas sobre mil registros, ocho de las cuales nadie ve. Los buscadores usan `DebouncedSearchField` (`core/widgets/`); lo que solo habilita un botón o pinta unas iniciales usa `ValueListenableBuilder` sobre el controlador. Y las listas largas van con `ListView.builder` o `SliverList.builder`: `ListView(children: [...])` construye **todos** sus hijos aunque se vean ocho.

**El socket se suelta al pasar a segundo plano.** `AppLifecycleListener` en la raíz (`app.dart`) llama a `RealtimeService.pausar()` / `reanudar()`. Sin eso, y con la reconexión sin acotar que trae `socket_io_client` por defecto —cada 5 s, para siempre—, un teléfono en el bolsillo con el wifi del campus caído intentaba abrir un socket doce veces por minuto **indefinidamente**. No adelanta ningún aviso: lo que tiene que llegar con la aplicación cerrada llega por push del servidor y por las alarmas locales, y el socket solo refresca lo que alguien está mirando. Las opciones ahora declaran `reconnectionDelayMax` de 30 s; el escritorio ya lo tenía en 10 s y además corre enchufado.

**Una imagen se descodifica al tamaño al que se dibuja, no al del archivo.** `Image.asset` sin `cacheWidth` guarda en la caché de Flutter el mapa de bits completo: un sprite de 384 px pintado a 40 dp ocupaba 512 KB, y el logo de 1024×1024 que había antes eran **4 MiB** para pintarse a 96 dp. Se pasa `cacheWidth`/`cacheHeight` con `MediaQuery.devicePixelRatioOf(context)` — que además es el accesor estrecho que pide la primera regla.

En el escritorio esto no aparece porque TanStack Query ya guarda el estado de servidor (`staleTime` 30 s, `gcTime` 5 min, `refetchOnWindowFocus: false` en `app/providers.tsx`), así que cambiar de pantalla no vuelve a consultar. En el móvil el equivalente es que **ningún provider de Riverpod es `autoDispose`**: los datos sobreviven al cambio de pestaña a propósito.

## Organización de los clientes

**Móvil.** `core/` tiene una casa por tema (`network`, `auth`, `notifications`, `storage`, `theme`, `widgets`, `data`) y **cada capacidad guarda lo suyo en `features/<X>/`**: su pantalla, sus `<X>_providers.dart` y su `data/` con el repositorio. Antes había tres sitios donde podía ir un modelo y dos donde podía ir un repositorio, así que no había forma de saber dónde poner nada nuevo.

**Escritorio.** `domain/schemas/` y `infrastructure/repositories/` tienen un archivo por capacidad. `academic.ts` y `academic.repository.ts` son solo índices de reexportación.

En los dos casos el índice existe para no romper los sitios que ya importaban de ahí. **Un índice de `export` no es un archivo central**: el problema nunca fue el import compartido, era que el código viviera todo junto y cualquier cambio de cualquier pantalla chocara en el mismo sitio.

## Idioma y tema

**La aplicación es solo en español.** No hay internacionalización: ni paquete, ni catálogo de cadenas, ni selector de idioma. Los textos están escritos en el código. Si algún día hace falta inglés, es un proyecto propio (extraer varios miles de cadenas de las tres aplicaciones), no un ajuste.

**El tema tiene tres modos en los dos clientes**: claro, oscuro y seguir al sistema. Dos detalles que no son opcionales:
- **El tercer modo tiene que ser alcanzable.** Un interruptor de dos posiciones deja la app clavada en cuanto se toca una vez, y el teléfono que cambia solo al anochecer deja de hacerlo sin explicación.
- **La preferencia se lee antes de dibujar** (`ThemeModeController.cargarInicial()` en `main()`, `initTheme()` antes de montar React). Leerla después deja el primer fotograma con el tema del sistema y lo cambia a continuación: quien eligió claro con el teléfono en oscuro ve un fogonazo.

### Apariencia: tonos, color propio, visión del color y estilo

Configuración → Apariencia deja a cada persona elegir, **en su equipo y sin
pasar por el servidor**, además del modo: uno de **cinco tonos** (Institucional
—verde y lima, el de siempre y el valor por defecto—, Océano, Amatista,
Orquídea, Grafito) o un **color propio**; una **visión del color** (sin ajuste,
deuteranopía, protanopía, tritanopía, acromatopsia); y el **estilo** (esquinas,
tamaño del texto, reducir movimiento).

- **Los colores los decide `domain/appearance/`, no la pantalla.**
  `palettes.ts` genera un tono a partir de una semilla y lo **ajusta hasta pasar
  AA** (texto, primario con su letra encima, acento, superficies del oscuro); el
  institucional no se genera: son los valores de `tokens.css` y una prueba fija
  que coinciden. Por eso un color propio cualquiera —amarillo puro, blanco— no
  deja texto ilegible: el botón usa una variante del color elegido y la pantalla
  lo dice. Los tonos generados **tiñen también los fondos** (página, tarjetas,
  bordes, texto) en los dos modos, con la saturación acotada.
- **Tono y visión del color son ejes separados.** El tono cambia marca e
  interacción; la visión reescribe solo los cuatro estados semánticos
  (`--success`… y sus `-soft`/`-border`), que son los que llevan significado. En
  rojo-verde van en azul/amarillo/naranja (Okabe-Ito), en tritanopía en verde
  azulado/naranja/rojo, y en acromatopsia además toda la interfaz pasa a grises
  (`filter` en `<body>`, no en `<html>`: ver el comentario en `globals.css`). La
  paleta `normal` es la de siempre; su rojo de peligro queda en 4.3:1 sobre su
  chip, que es anterior a esto.
- **El móvil replica el generador** (`flutter_app/lib/core/theme/appearance/`) y
  las dos pruebas fijan las mismas salidas de referencia
  (`desktop/tests/unit/appearance-palettes.test.ts`,
  `flutter_app/test/appearance_palettes_test.dart`). Todo se redondea a enteros
  para que JS y Dart den el mismo hex. **Cambiar el generador en uno exige
  cambiarlo en el otro en el mismo commit**: si no, la misma persona ve otro
  color en el teléfono y no falla nada.
- **Escritorio**: `state/theme.store.ts` escribe los colores como propiedades en
  línea sobre `<html>` (el color propio no se conoce de antemano, así que no
  caben como reglas) y el estilo como `data-esquinas`, `data-texto`,
  `data-movimiento` y `data-grises`, con sus reglas en `tokens.css`. Esquinas y
  texto **escalan la rampa entera**; la escala sigue teniendo cinco pasos. Lo
  guardado se sanea campo a campo con `normalizarApariencia()` (es
  `localStorage`, entrada no confiable). Los gráficos repintan con
  `useTheme(s => s.firma)`, que cambia con modo, tono, color propio y visión.
  `--gradient-surface` y `--gradient-brand` se siguen escribiendo (la muestra
  de cada tono los usa y una prueba fija los institucionales), pero
  `.surface-card` y `.surface-brand` **ya no los pintan**: las dos son color
  plano (`--surface` y `--primary`; en oscuro la marca es `--primary-soft`
  con su filo), así que siguen al tono sin degradado.
- **Móvil**: `AppPalette` es una `ThemeExtension` y `AppTheme.construir(prefs,
  brillo)` arma el tema entero desde el tono y la visión, así que
  `context.palette` y `SemanticTone.of` ya devuelven los colores elegidos. **No
  escribas `isDark ? AppColors.xDark : AppColors.x` en una pantalla**: da el
  color institucional aunque la persona haya elegido Océano, y no falla nada.
  Tres límites conocidos: las esquinas solo cambian lo que Flutter arma desde el
  tema (tarjetas, campos, botones, hojas, diálogos), no los `AppSpacing.radius*`
  usados a mano, que son `const`; «reducir movimiento» quita las transiciones
  de página (`pageTransitionsTheme`) pero no los `AnimatedContainer` con
  `AppMotion`, porque Flutter no propaga `disableAnimations` solo; y la
  acromatopsia es un `ColorFiltered` en el `builder` de `MaterialApp.router`.
  La lista de tonos son filas de ancho completo, no una cuadrícula de círculos:
  con seis tonos, en 360 dp los nombres se cortaban («Institucio…», «Color
  pro…») y la segunda fila quedaba coja. `test/appearance_section_test.dart`
  la pinta a 360 dp y falla si algo desborda. De paso, `AppCard` lleva ahora un
  `Material` transparente **dentro** de su decoración: un `ListTile` o un
  `InkWell` dentro de una tarjeta pintan su onda sobre el `Material` más
  cercano, y el `DecoratedBox` de la tarjeta la tapaba en toda la aplicación.
- **Los colores de un tono no se escriben en ninguna pantalla.** Una pantalla que
  pinte `#0B5D3B` a mano se queda verde con el tono Océano; usa los tokens.
- **La posición del menú** (`posicionMenu`: izquierda, derecha, arriba, abajo)
  es parte de la misma preferencia y solo del escritorio. `AppShell` pone el
  menú antes o después del contenido y cambia la dirección del contenedor:
  cuatro disposiciones son el mismo árbol con otra clase. `Sidebar` recibe
  `position` y de ahí salen el borde, el lado del tooltip y el indicador de
  activo; arriba y abajo es una barra horizontal (`--navbar-height`) que **se
  compacta sola a iconos cuando las etiquetas no caben** —un ADMIN en modo
  admin tiene 24 entradas— midiendo el ancho necesario solo mientras hay
  etiquetas. El cajón del modo estrecho es siempre vertical, y el botón de
  Rubri se aparta lo que mida el menú cuando está abajo o a la derecha. El
  tutorial no asume ningún lado: coloca la tarjeta donde haya más sitio.
- **El tutorial** (`features/tutorial/tour.tsx`) ilumina con **un solo `div`
  con una sombra de 200vmax** movido por un resorte de framer-motion. Antes era
  un velo a pantalla completa con `backdrop-blur` recortado por una máscara
  SVG, que obliga a desenfocar toda la ventana en cada fotograma y se notaba
  como un tirón en WebView2 y WebKitGTK. El elemento se espera con
  `requestAnimationFrame` hasta 1,2 s en vez de un temporizador fijo, el resize
  se mide una vez por fotograma, y «reducir movimiento» (del sistema o de
  Apariencia) deja todo en cero. Cada paso lleva su icono en `pasos.ts`; los de
  apertura y cierre llevan a Rubri. **En el móvil el recorrido también señala
  la pantalla real** (`features/tutorial/tour_overlay.dart`): un velo con un
  hueco (un solo `CustomPaint` con `Path.combine`) sobre la pestaña de la barra
  o la celda de «Más» de la que se habla, y la tarjeta encima o debajo según
  dónde esté el hueco. **Quién es el objetivo lo decide `AppScaffold`**, no el
  overlay: es quien sabe qué cuatro destinos están en la barra (el orden lo
  elige cada docente), cuáles viven en «Más» y cómo abrir esa hoja; cada paso
  lleva su `ruta` en `pasos` y se resuelve en el momento —casilla de la barra
  (el ancho repartido a partes iguales), celda de la hoja (con `GlobalKey`) o
  centrado—, y lo que el rol no ve se salta. Va en el `Overlay` raíz para
  quedar por encima de la hoja modal; el objetivo se mide tras pintar y se
  reintenta hasta ~1,2 s. Ajustes lo pide con `tourSolicitadoProvider` (un
  contador). En una tableta con riel no hay barra que señalar y se usa la
  página a pantalla completa de siempre (`tutorial_page.dart`, ahora con
  parallax atado al gesto). `test/tour_overlay_test.dart` y
  `test/tutorial_page_test.dart` usan `pump` con tiempo y no `pumpAndSettle`:
  Rubri y el anillo respiran sin parar.
- **La tarjeta «Servidor» de Configuración es solo de ADMIN** en los dos
  clientes (`server-card.tsx`; en el móvil, la sección plegada de Ajustes). A
  un docente o a coordinación no le sirve —el servidor lo fija la
  institución— y sí le puede dejar la aplicación apuntando a ninguna parte con
  un «error de red» que no dice por qué. La pantalla de inicio de sesión sigue
  ofreciéndola a quien la necesite antes de entrar.

## Sistema de diseño

`DESIGN.md` es la fuente de verdad y los tres clientes la implementan con la misma estructura: un archivo de tokens y cero colores o tamaños en crudo en las pantallas. Antes de escribir un color o un `fontSize` literal, comprueba que no exista ya el token.

| Concepto | Escritorio v2 | Móvil | |
|----------|---------------|-------|---|
| Tokens | `desktop/src/styles/tokens.css` | `AppColors` en `lib/core/theme/app_theme.dart` | — |
| Tipografía | utilidades `text-h1 … text-caption` | `AppType` | |
| Estado semántico | `--success`/`--success-soft`… | `SemanticKind` + `SemanticTone` | |

- **Declara el significado, no el color.** `StatusPill`, `StatTile` y `RiskBadge` (móvil) reciben un `SemanticKind` y resuelven el par (texto, fondo) contra el tema activo. Pasarles colores sueltos rompe el modo oscuro.
- **La escala tipográfica tiene cinco pasos** (36/30/24/16/13). Un tamaño fuera de ese ramp es un error, no una variante.
- **En modo oscuro los semánticos van aclarados** (`#4ADE80`, `#FBBF24`, `#F87171`, `#38BDF8`), no con los hex canónicos de §4: esos están calibrados para texto sobre blanco y sobre una tarjeta oscura caen por debajo del AA que exigen §4 regla 5 y §15.
- **El lima `#CAD225` es el acento en los dos modos** y nunca es color de texto ni fondo de superficie grande — solo badges, selección y la firma (§4 reglas 2 y 4). **El primario es verde en los dos**: `#0B5D3B` en claro y `#4CC38A` en el oscuro «verde noche» (diciembre de 2026), que sustituyó a la rampa oliva con primario lima porque se leía parda y teñía de amarillo cada elemento activo. Los valores del oscuro institucional viven en `tokens.css`, `palettes.ts`, `palettes.dart` y `AppColors` y se cambian juntos. En claro, cuando el acento tiene que *ser* texto se usa `--accent-strong` / `AppColors.accentStrong` (`#626D0F`), que es la misma rampa bajada hasta AA.
- **En el móvil, los colores del tema se leen con `context.palette`** (`AppPalette` en `app_theme.dart`), no con `isDark ? XDark : X` repetido en cada pantalla: cada copia de ese ternario es un sitio donde se puede olvidar el caso oscuro, y olvidarlo no da error, da texto gris sobre fondo oscuro.
- **`cn()` conoce la rampa tipográfica** (`shared/lib/cn.ts`, `extendTailwindMerge`). Sin eso tailwind-merge tomaba `text-body` por un color y borraba el anterior: todo botón primario perdía `text-on-primary` (etiqueta oscura sobre verde) y las etiquetas de formulario perdían su `text-caption`. `tests/unit/cn.test.ts` lo fija. Si se añade un paso a la rampa, va también ahí.
- **La superficie de marca (`surface-brand` / `BrandSurface`) es solo para lo que representa a la aplicación** — en el escritorio, hoy solo la columna de marca del acceso (el panel abre con una cabecera editorial, no con un bloque verde). Nunca detrás de una tabla o una lista. Es verde plano en el escritorio y en el móvil.
- **Escritorio sobrio (octubre de 2026).** La interfaz se leía «hecha por IA» y se quitaron los tics que lo delataban: degradados en tarjetas y marca, cristal con desenfoque (`.surface-glass` es ya superficie con filo), sombras en tarjetas y botones (el primario no lleva halo; las sombras quedan para lo que flota), esquinas de 18–26 px (ahora 12 en card, 8 en botón y campo, 6 en etiqueta), etiquetas en versalitas sobre los títulos, franjas de color en las métricas y en los avisos, iconos en cuadrados de color como estructura de tarjeta, cifras de datos en monoespaciada y rebotes. `PageHeader` es editorial: título semibold con filo inferior. `StatCard` conserva sus props (`index` ya no escalona). Una segunda pasada quitó los restos: versalitas en agenda, auditoría, ajustes, tutorial y menú lateral (los grupos del menú van en minúscula de frase), monoespaciada en datos (queda solo para lo que es código: URL, ids internos de la auditoría, hex, comandos), el destello de «IA» del asistente, tarjetas dentro de tarjetas en Riesgo, la franja de la próxima clase y de los avisos sin leer, los iconos en cuadro de notificaciones y del tutorial, y el título repetido en la barra superior. Un grupo se nombra con `etiquetaDeGrupo()` («Grupo A» no se vuelve «Grupo Grupo A») y la cuenta de un promedio con `formulaPromedio()` («(4.10 + 3.50) ÷ 2»), los dos en `shared/lib/format.ts`. **No los reintroduzcas sin una razón que no sea «queda más moderno».**
- **Pulido de diciembre de 2026.** Las cifras de las métricas van en tinta normal (`tone="quiet"` de `StatCard`) y solo toman color cuando hay algo que atender —reprobados o en riesgo mayores que cero—: seis cifras de seis colores apagaban el rojo. El panel ya no repite las tarjetas en gráficas: debajo va «Tu jornada» (próxima clase) y «Por calificar» (`GET /grades/pendientes`). Un conteo con su sustantivo se escribe con `contar()` (`shared/lib/format.ts`), nunca `${n} materias` a mano («1 materias»). El botón de Rubri se aparta al bajar por el contenido (`useOcultoAlBajar`) porque tapaba la última columna de las tablas; en un hueco estrecho los botones de `PageHeader` van en una fila deslizable con la acción principal primero.
- Inter va empaquetada en los dos clientes (`@fontsource/inter` en escritorio, `.ttf` en `flutter_app/assets/fonts/`). No la sustituyas por una carga remota: el CSP de Tauri no tiene `font-src` y la app móvil se usa sin red fiable.
- **Las Inter del móvil van recortadas a latín y hay que mantenerlas así.** Flutter
  **no** subconjunta fuentes de texto —`--tree-shake-icons` solo actúa sobre las
  de iconos—, así que un `.ttf` oficial viaja entero: 2 852 glifos por peso,
  con griego, cirílico y alfabeto fonético, para una aplicación que es solo en
  español. Eran 1,63 MB del APK; recortadas son 424 KB.
  `flutter_app/tool/subconjuntar_fuentes.py` lo hace y es idempotente, así que
  se pasa sin comprobar nada; `--check` avisa si alguien dejó caer una fuente
  completa. Conserva `tnum` a propósito: `FontFeature.tabularFigures()` se usa
  en las horas de la agenda y en las columnas de notas, y sin ella los dígitos
  cambian de ancho y una columna de promedios deja de estar alineada.
- **Los mapas de bits van en WebP, dimensionados a lo que se dibuja.** El logo
  era un PNG de 1024×1024 y 628 KB para pintarse a 96 dp; los cuatro sprites de
  Rubri eran PNG de ~190 KB cada uno, que es el formato equivocado para una
  ilustración con degradados (el PNG optimizado sale *más grande*). En WebP con
  calidad 92 el alfa se conserva exacto y el error de color es de ~2 sobre 255.
  Los cinco archivos pasaron de 1,39 MB a 114 KB **en cada cliente**.
- **Los cuatro sprites de Rubri van recortados, sin fondo ni sombra.** Tres
  llegaron de diseño opacos, con un fondo pastel: en modo claro no se nota y en
  oscuro eran un rectángulo pálido, mientras el cuarto —`neutral`, el único que
  venía recortado— se veía bien. Como el estado lo elige el backend y los cuatro
  salen del mismo componente, la incoherencia aparecía al cambiar de emoción.
  `tools/recortar_sprites.py` hace el recorte y **se niega a tocar una imagen
  que ya tenga transparencia**. Un sprite nuevo se mira sobre `#1A1A16` antes de
  commitearlo; sobre blanco este fallo es invisible.
- Los gráficos de escritorio leen los tokens en vivo y se repintan al cambiar de tema; no les pases colores fijos.

### Firma UTS (DESIGN.md §4.1)

El único detalle decorativo propio: un guion de marca y un punto lima
separados por un hueco, sacado del membrete de las actas. Vive en un solo
sitio por cliente —`.firma` / `--firma-*` (`globals.css`, `tokens.css`) y
`pintarFirma` / `FirmaMedidas` / `FirmaUts` (`core/theme/firma.dart`,
`core/widgets/firma_uts.dart`)— y **los números tienen que coincidir**; se
cambian en el mismo commit. Las pantallas no la ponen: la heredan de
`PageHeader` / `CompactHeader` (bajo el título), del indicador del menú
lateral y de la barra inferior (`IndicadorConFirma`, en el tema), de
`StateView` y de la marca del acceso. Es decoración —el estado activo lo
dicen el fondo y el texto—, va siempre oculta para el lector de pantalla y
sigue al tono de Apariencia porque solo nombra tokens. **No la pongas en
tarjetas, filas ni secciones**: si está en todas partes deja de firmar.
El indicador del menú lateral respeta «reducir movimiento» (salta sin el resorte).

## Variables de entorno — trampas conocidas

Leídas por `backend/src/shared/env.ts`. **Un nombre mal escrito no da error: cae en silencio al valor por defecto.** Verificar con `npm run check:env`.

- La variable es `JWT_ACCESS_SECRET`, **no** `JWT_SECRET`.
- `MONGODB_URI` es obligatoria; sin ella el backend arranca pero no conecta a la base.
- **`NODE_ENV` ya no es el interruptor de la seguridad.** Lo fue, y era un error de diseño: `validarProduccion()` empezaba con `if (!esProduccion) return`, o sea que el guardián que impide desplegar con los secretos de juguete **solo se activaba si ya estaba puesta la variable que él mismo tendría que verificar**. Un `pm2 start` sin `NODE_ENV` arrancaba sin un aviso con `JWT_ACCESS_SECRET='dev-access'`, que está escrito en este repositorio. Ahora los secretos de firma se validan **siempre que haya `MONGODB_URI` configurada** —la señal de que esto no es un clon recién hecho— y `NODE_ENV` solo decide lo que sí molestaría en local: CORS acotado y servidor de correo.
- **`TRUST_PROXY`** activa `trust proxy`, que es lo que hace que el límite de intentos de login vea la IP real y no la del proxy. Sin declarar sigue a `NODE_ENV`, que es lo que hacía antes. No la actives sin un proxy delante: cualquiera podría inventarse su `X-Forwarded-For` y estrenar cupo en cada petición.
- **El límite de intentos de login va siempre**, no solo en producción. Estaba dentro de un `if (esProduccion)` y esa es justo la condición que falta cuando alguien despliega sin declararla. Cuenta solo los intentos fallidos (30 por IP y 10 por correo cada quince minutos), así que no estorba a nadie desarrollando ni a un aula entera entrando a la vez.
- **`ALLOW_DEV_RECOVERY_CODE`** devuelve el código de recuperación en la respuesta de `/auth/recovery/request`. Apagada por defecto y con dos condiciones más encima (fuera de producción, sin SMTP). Nunca en un servidor al que llegue nadie más.
- **`ML_SHARED_SECRET`** tiene que valer lo mismo aquí y en el entorno del servicio de Python. Vacío solo mientras el servicio escuche en `127.0.0.1`.
- **`CLIENT_ORIGIN` no lleva los orígenes de la app de escritorio: los añade el backend.**
  Son tres y los fija Tauri, no el despliegue — `http://tauri.localhost` en Windows y
  Android, `tauri://localhost` en Linux, macOS e iOS. Estaban escritos a mano en
  `deploy/instalar.sh`, faltaba el de Linux, y **la versión de Linux no podía iniciar
  sesión** mientras la de Windows funcionaba contra el mismo servidor. Ese fallo no
  aparece en ningún registro: el navegador incrustado corta la petición antes de
  enviarla, así que el servidor no ve nada y la app enseña «error de red», que es lo
  mismo que enseña si el servidor está apagado. Viven en `ORIGENES_APP_ESCRITORIO`
  (`shared/env.ts`) y `tests/cors-origins.test.ts` fija que estén los tres. No abre
  nada: CORS protege al navegador de una página web, y ninguna página puede
  presentarse con esos orígenes.
- **`CLIENT_ORIGIN` lleva también el dominio de la web** (`https://utsnexusweb.ciaiuts.com`): la web vive en Vercel y llama a esta API desde otro dominio.
- `CLIENT_ORIGIN=*` para uso local. En producción es obligatoria y lleva el dominio del
  servidor; el de desarrollo del escritorio es `http://localhost:5183`. Si apunta a otro
  puerto, el login falla con un error de red que **no** menciona CORS.
- El backend escucha en todas las interfaces (`0.0.0.0`) — necesario para que el móvil se conecte desde el teléfono.
- `CAMPUS_UTC_OFFSET_MIN` (por defecto `-300`) es la zona del campus. Si el servidor corre en UTC y esto no se declara bien, **todas las clases y todos los recordatorios se desplazan varias horas sin ningún error visible**.
- **`JOBS_ENABLED=0`** apaga las tareas periódicas en esa instancia (un contenedor de pruebas o una réplica). Encendidas por defecto; con varias encendidas, el turno de `shared/turno-tarea.ts` evita que la misma tarea corra en dos a la vez.
- `CLASS_REMINDER_INTERVAL_MIN` va a `1` por defecto: un aviso de «empieza en 15 minutos» comprobado cada cuarto de hora no es un aviso. Con varias instancias, activarlo en una sola.
- **El push a Android está apagado por defecto.** Sin `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` y `FCM_PRIVATE_KEY` no se envía nada con la app cerrada y queda anotado en el log. Los recordatorios de clase siguen llegando: los programa el teléfono como alarmas locales.
- **El puente con UniPlanner está apagado por defecto.** Sin `UNIPLANNER_PROJECT_ID`, `UNIPLANNER_CLIENT_EMAIL` y `UNIPLANNER_PRIVATE_KEY` no se lee ningún enlace ni se escribe ningún aviso, y queda anotado en el log. **La clave de cada universidad no es una variable**: sale de `Institucion.institutionId`, que es el identificador que ese modelo ya declara como «el que usará UniPlanner»; en el entorno, el despliegue entero quedaría atado a una sola. `UNIPLANNER_SOLO_VERIFICADOS=1` limita avisos y marcas de QR a los enlaces verificados (solos o a mano). Con la verificación automática es viable; los enlaces anteriores, sin nombre, se quedan fuera hasta que la persona lo añada en su app.
- **Correo saliente y aviso de versiones están apagados por defecto.** Sin `SMTP_HOST` no se envía nada y queda anotado en el log; con `RELEASE_CHECK_INTERVAL_H=0` no se consulta GitHub. Las dos degradan en silencio a propósito: una instalación local no debería necesitar servidor de correo para arrancar. Para activarlos: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` y `RELEASE_CHECK_INTERVAL_H` (horas), `RELEASES_REPO`.

## Plataformas

**El registro está en `.github/scripts/plataformas.mjs`, y es el único sitio
donde se declara qué plataformas existen.** Para cada una: estado, cliente,
formatos, claves del manifiesto del actualizador, dónde declara su versión y
—para las que aún no salen— qué las bloquea. `node .github/scripts/plataformas.mjs`
imprime la matriz; CI la ejecuta en cada push.

| Plataforma | Estado | Formatos | Se actualiza con |
|---|---|---|---|
| Windows | soportada | NSIS, MSI | actualizador de Tauri |
| Linux | soportada | AppImage, deb, rpm | actualizador de Tauri |
| Android | soportada | APK | API de Releases + instalador del sistema |
| Web | soportada | — (Vercel) | despliegue continuo en cada push |
| macOS | soportada | app (universal), dmg | actualizador de Tauri |
| iOS | planificada | ipa | App Store (el actualizador propio no aplica) |

La web no se compila en la publicación: la despliega Vercel sola. Lo que hace el trabajo `web` de `release.yml` es **comprobar** que `utsnexusweb.ciaiuts.com/version.json` ya sirve la versión etiquetada —ese archivo lo escribe `build:web` desde `package.json`— y ponerse en rojo si a los veinte minutos no llegó. Sin eso, un despliegue fallido dejaba la web en la versión anterior sin que nada lo dijera.

iOS está **bloqueada por herramientas, no por código**. El proyecto ya tiene
`flutter_app/ios/` (ver «Móvil en iOS»); lo que falta es compilarlo y firmarlo,
que exige Xcode completo, y repartirlo, que exige el Apple Developer Program.

### Móvil en iOS

`flutter_app/ios/` salió de `flutter create --platforms=ios` con el mismo
identificador que Android, `co.edu.uts.nexus.academico`. Todavía no se ha
compilado: en este Mac solo hay Command Line Tools. Lo que ya está resuelto, y
por qué:

- **Recordatorios de clase**: `LocalNotificationsService` se inicia en Android
  **y en iOS** (en el resto de sistemas sigue saliendo antes, porque en Windows
  el plugin no termina de iniciarse). El permiso se pide al entrar a la sesión y
  no al abrir la app: en iOS una negativa no se vuelve a preguntar. **64 avisos
  programados es el tope de iOS** y coincide con `maxProgramados`: subirlo
  haría que el sistema descartara en silencio las clases más lejanas.
  `AppDelegate.swift` asigna el delegado de `UNUserNotificationCenter`; sin él,
  un aviso no se ve con la aplicación abierta.
- **Actualizaciones**: en iOS no se instala nada fuera de la App Store.
  `update_service` ya respondía «no hay» fuera de Android, y la tarjeta lo dice
  así en vez de «solo en Android».
- **Push**: necesita `GoogleService-Info.plist` y una clave de APNs, y la clave
  exige la cuenta de pago. Sin ellos `PushService` degrada como en Android.
- **`Info.plist`**: textos de permiso para cámara y fotos (`image_picker`) y red
  local (la búsqueda del servidor barre la subred y iOS pregunta antes), y
  `NSAllowsLocalNetworking` para servidores `http://` de la red del campus.
- **Icono**: el mismo de las demás, generado desde
  `desktop/src-tauri/icons/ios/` en RGB. La App Store rechaza el de 1024 con
  canal alfa, aunque sea opaco.

Pendiente, en este orden: Xcode (el 26 pide macOS Sequoia 15.6; el iMac Pro de
2017 la admite y es su último sistema), **CocoaPods**, porque
`flutter_local_notifications` 18 y `open_filex` aún no traen Swift Package
Manager, compilar y probar en un iPhone, y después el trabajo de CI y
TestFlight con la cuenta de pago. Flutter avisa de que retirará el soporte de
Mac Intel, así que este equipo sirve para empezar y no para siempre.

### Escritorio en macOS

El mismo `desktop/`, con lo propio en `tauri.macos.conf.json` (solo `app` y
`dmg`). Lo publica el trabajo `macos` de `release.yml` en `macos-latest`.

- **Un paquete universal** (`--target universal-apple-darwin`): los binarios
  arm64 y x86_64 en el mismo `.app`. Un solo `.app.tar.gz` responde a las
  cuatro claves del manifiesto (`darwin-{aarch64,x86_64}` con y sin `-app`),
  declaradas como `alias` en `plataformas.mjs`: faltar la de una arquitectura
  deja a esa mitad de los Mac en «ya tienes la última versión» sin un error.
  El trabajo comprueba con `lipo` que salen las dos.
- **Firma ad hoc** (`signingIdentity: "-"`), no de desarrollador. Sin ninguna
  firma, macOS mata el binario arm64 en Apple Silicon. Ad hoc no satisface a
  Gatekeeper: **la primera instalación** desde el `.dmg` descargado avisa de
  «desarrollador no identificado» y se abre desde Ajustes → Privacidad y
  seguridad → «Abrir igualmente». Las actualizaciones no pasan por ese aviso:
  lo que descarga el actualizador no lleva la cuarentena del navegador.
  Quitarlo del todo exige el Apple Developer Program y notarizar.
- **El `.dmg` sale sin AppleScript.** El script de Tauri le pide a Finder que
  coloque los iconos, y desde una terminal sin permiso de Automatización eso
  falla con un `error running bundle_dmg.sh` que no dice por qué. Con la
  variable `CI` definida el empaquetador pasa `--skip-jenkins` y se lo salta:
  GitHub la define sola y el lanzador local la exporta.
- **En local, `abrir_escritorio_mac.command`**, no `desktop:build`: compila con
  la clave del actualizador si la encuentra (`TAURI_SIGNING_PRIVATE_KEY` o
  `~/.tauri/uts-nexus-updater.key`) y sin sus archivos si no, en vez de fallar
  al firmar después de compilar todo. `abrir_escritorio.sh` le cede el paso en
  macOS. Con `universal` compila como la publicación.
- **Mac Intel: Homebrew ya no sirve para la cadena de herramientas.** No
  publica bottles de macOS x86_64, así que `brew install node` compila desde
  fuente, y el cask de Flutter es solo arm64. Node, Rust y Flutter van con sus
  instaladores oficiales. Flutter además avisa de que retirará el soporte de
  Mac Intel.
- **La bandeja y el inicio con el sistema siguen siendo solo de Windows**; en
  macOS la ✕ cierra la app, y Rust avisa de que `accion_al_cerrar` no se usa.

Añadir una plataforma es cambiar su `estado` en el registro, declarar sus
archivos de versión y sus claves de manifiesto, y añadir su trabajo al workflow.
Ningún script se toca: `subir-version.mjs`, `comprobar-version.mjs` y
`componer-manifiesto.mjs` leen todos de ahí.

## Actualizaciones automáticas

Los tres clientes se actualizan desde **GitHub Releases**; el proceso completo está en `docs/PUBLICAR_VERSION.md`.

- Escritorio: `tauri-plugin-updater` verifica la firma minisign contra `plugins.updater.pubkey` antes de instalar. La lógica vive en `desktop/src/core/platform/updater.ts` — como el resto de `core/platform`, es el único módulo que toca el plugin y degrada a "no hay nada" en el navegador. En Linux funciona con los tres formatos; el `.deb` y el `.rpm` piden autorización de administrador y la app lo avisa antes.
- Móvil: `flutter_app/lib/features/settings/data/update_service.dart` consulta la API de Releases, descarga el APK y se lo pasa al instalador de Android. Solo Android; en otras plataformas responde que no hay actualizaciones.
- **Un APK por procesador.** Cada publicación lleva `uts-nexus-academico-vX_arm64-v8a.apk` (~23 MB), `_armeabi-v7a.apk` y el universal `uts-nexus-academico-vX.apk` (arm + arm64, ~45 MB). El universal llevaba el motor de Flutter y la app tres veces y pesaba 67 MB; un teléfono solo usa una. Desde la 1.12.0 el móvil pide `Build.SUPPORTED_ABIS` al canal `uts.nexus/tarea` y `elegir_apk.dart` (con pruebas) toma el de su procesador, o el universal si no hay. **El universal no se quita**: las versiones anteriores toman el primer `.apk` de la lista, la API de GitHub ordena por nombre, y el sufijo va tras `_` para que el universal quede primero (`.` ordena antes que `_`); renombrar los APK con `-` daría el de 64 bits a un teléfono de 32. Es también el de Dropbox y el del espejo. Se compilan con `--target-platform` y no con `--split-per-abi`, que reescribe el versionCode por procesador y dejaría el universal sin poder instalarse encima.
- **`latest.json` tiene un dueño y no es `tauri-action`.** Lo compone el trabajo `manifiesto` de `release.yml` con `.github/scripts/componer-manifiesto.mjs`, a partir de los assets ya publicados. La razón es concreta: `tauri-action` **no fusiona** un manifiesto existente —borra el asset y sube el suyo, armado solo con lo que compiló ese trabajo—, así que con Windows y Linux en trabajos distintos el segundo dejaba al primero sin actualizaciones. Ese fallo no se ve: la release está completa y lo único que cambia es que el botón contesta «ya tienes la última versión» para siempre. El script falla si falta alguna clave, y su `--autoprueba` corre en CI.
- El actualizador busca `{os}-{arch}-{formato}` y cae a `{os}-{arch}`. Por eso el manifiesto lleva `linux-x86_64-appimage`, `-deb` y `-rpm`, y el alias corto `linux-x86_64` apunta a la **AppImage**: si el actualizador no logra averiguar cómo está instalada la app, lo que se le ofrezca tiene que funcionar en el sitio donde esté.
- **Publicar exige subir la versión y empujar una etiqueta `v*`.** Sin subirla el updater no ofrece nada. **No edites los archivos a mano**: `node .github/scripts/subir-version.mjs patch|minor|major|X.Y.Z` los actualiza todos, sube el `versionCode` y regenera los ficheros de bloqueo; `comprobar-version.mjs` lo verifica después y en CI. Ver la «Regla de subida de versión» más abajo.
- **Tras instalar, una sola app y la misma sesión.** Cuatro defectos que salían justo después de actualizar:
  - *Android, dos tarjetas en recientes.* El instalador abre en su propia tarea y el sistema detiene la versión vieja, cuya tarjeta quedaba como tarea muerta; «Abrir» creaba otra. `update_service.dart` llama, ya con el instalador en pantalla, al canal `uts.nexus/tarea` de `MainActivity.kt` (`finishAndRemoveTask`). Si se cancela la instalación, la app se abre de nuevo desde el icono con la sesión intacta. El aviso «Actualización disponible» de esa versión se retira al arrancar con ella instalada (`_retirarAvisoInstalado`).
  - *Escritorio, sesión perdida en cada arranque.* `device_id` no estaba en la lista blanca de `secure_store.rs`; el rechazo se tragaba y cada ejecución estrenaba identificador, así que el servidor veía otro equipo y revocaba la sesión al renovar.
  - *Windows, la app desaparecía.* El actualizador relanza con los argumentos de la ejecución anterior, `--segundo-plano` incluido si la había abierto Windows al iniciar sesión. `arrancar_oculta()` (`segundo_plano.rs`, con pruebas) abre la ventana cuando la versión cambió desde la última ejecución (`ultima-version.txt` en la carpeta de configuración). Y `installUpdate` separa descarga e instalación para retirar el icono de la bandeja entre las dos: el instalador mata el proceso y dejaba un icono fantasma.
- **Las notas de una versión se leen, no se pintan en crudo.** Son el Markdown de la etiqueta (títulos, `**`, viñetas, líneas cortadas a 78 columnas). `leerNotasVersion()` —`desktop/src/domain/updates/notas-version.ts` y `flutter_app/lib/core/widgets/notas_version.dart`, con pruebas que fijan las mismas salidas— las convierte en bloques (títulos de nivel 2 y 3, párrafos, viñetas con un nivel de anidado, listas numeradas y citas; los bloques de código, como texto) y cada bloque en tramos con su formato en línea (**negrita**, *cursiva*, `código`); un enlace se queda en su texto. El título de nivel 1 se omite porque repite la versión. Cambiar uno exige cambiar el otro. **Lo pinta la versión instalada**: la que muestra el aviso es la vieja, así que quien actualiza desde la 1.8.1 o anterior todavía ve el Markdown en crudo.
- La clave privada de firma **no está en el repositorio** y no debe estarlo: quien la tenga puede publicar actualizaciones falsas que las apps instaladas aceptarían como oficiales.

## Documentación de referencia

- `docs/DOCUMENTACION_TECNICA.md` — referencia técnica de entrada: stack, roles, modelo de datos y colecciones, API, configuración, calidad y publicación.
- `docs/ARQUITECTURA.md` — arquitectura vigente con diagramas (contexto, ciclo de una petición, clientes, sin conexión) y las decisiones con su alternativa descartada.
- `docs/ESTRUCTURA.md` — mapa de carpetas del repositorio y tabla de «dónde va algo nuevo».
- `docs/HISTORIA.md` — historia del proyecto por etapas y versiones, y las reglas que nacieron de un fallo concreto.
- `docs/GUIA_DE_INSTALACION.md` — instalar (usar, desarrollar, servidor propio), variables de entorno, cuentas de demo, comandos y solución de problemas. Salió del README, que ahora es una portada.
- `docs/API.md` — referencia rápida de endpoints, WebSocket, reportes, riesgo y Rubri. También salió del README.
- `docs/AGENDA_Y_NOTIFICACIONES.md` — agenda, recordatorios, push de Android, sincronización y qué hay que configurar.
- `docs/CIERRE_Y_ADMINISTRACION.md` — cierre de periodos, auditoría, centro de salud, patrones de inasistencia, telemetría, historial, migración v3 y suite E2E.
- `docs/PUBLICAR_VERSION.md` — publicar una versión, secretos de CI y manejo de las claves de firma.
- `docs/DESPLIEGUE_PRODUCCION.md` — el servidor real (`nexusback.ciaiuts.com`, Nodo 1, systemd + túnel de Cloudflare), cómo se despliega con `deploy/actualizar.sh` y qué lleva su `.env` (plantilla en `deploy/.env.produccion.example`).
- `docs/AUDITORIA_SEGURIDAD.md` — auditoría de entradas, formularios, subidas y sesión: qué falló, cómo se corrigió y **por qué existe cada defensa**. Léelo antes de quitar una comprobación que parezca redundante.
- `docs/AUDITORIA_RENDIMIENTO.md` — carga sobre la base: N+1, topes de escritura, límites de tasa y carga progresiva. De dónde salen los números (por qué 5 000 casillas, por qué el cupo va por usuario).
- `docs/AUDITORIA_RECURSOS.md` — lo que las aplicaciones gastan en el equipo donde se instalan: memoria, almacenamiento, batería. Por qué las fuentes van recortadas, por qué las imágenes son WebP y por qué el socket se suelta en segundo plano.
- `docs/UNIPLANNER.md` — puente con la app del estudiante: cómo se encuentra a alguien, qué se le puede mandar, el semáforo y por qué el riesgo de suplantación no se cierra desde aquí.
- `desktop/README.md` — guía completa del cliente de escritorio v2.
- `ml_service/README.md` — ciclo de entrenamiento, endpoints y variables del modelo.
- `docs/ARQUITECTURA_V2.md` — auditoría de la v1 y arquitectura de la v2.
- `DESIGN.md` — tokens de diseño, paleta, accesibilidad (fuente de los estilos del escritorio).
- `docs/USO_Y_PRIVACIDAD.md` — registro de uso de la aplicación: qué se guarda, cómo se cuentan los minutos, retención, quién lo ve y el texto del aviso de privacidad.
- `docs/PARIDAD_CLIENTES.md` — qué hace cada cliente por rol (escritorio, móvil, web), qué diferencia es deliberada y la lista priorizada de huecos.
- `docs/REVISION_ESTRUCTURA.md` — revisión de contingencia y actualizaciones (noviembre de 2026): tareas en varias instancias, base caída, respaldo, despliegue, CI y dependencias, con la lista priorizada de lo pendiente.
- Swagger interactivo en `http://localhost:4000/docs` con el servidor arriba.
---

# Reglas de trabajo

Las secciones anteriores describen **cómo está hecho** el sistema. Estas
describen **cómo se trabaja sobre él**: qué hay que ejecutar antes de dar algo
por terminado, dónde va una prueba nueva, y qué se rompe siempre que nadie
mira. Están adaptadas de las de UniPlanner, que es el otro proyecto de esta
misma persona; lo que allí eran reglas de Firestore y Flutter, aquí son de
MongoDB y de tres clientes.

## Estilo de respuesta — nivel «lite»

- Sin muletillas, sin rodeos, sin relleno conversacional.
- Se mantienen los artículos y las frases completas: no es telegrama.
- Explicaciones y código directos, profesionales y **técnicamente exactos al
  100 %**.

```
Normal: "Deberías envolver el objeto en useMemo, ya que se crea una referencia
         nueva en cada render."
Lite:   "Envuelve el objeto en useMemo. Se crea una referencia nueva en cada
         render."
```

## Regla de verificación

**Nada se da por terminado sin ejecutar lo que corresponda al código tocado.**
No es ceremonia: los tres clientes y el backend fallan de maneras que no se ven
leyendo el diff.

| Tocaste | Ejecuta, en este orden |
|---|---|
| `backend/` | `npm run lint` · `npx tsc -p tsconfig.json --noEmit` · `npm test` |
| `desktop/` | `npm run lint` · `npm run typecheck` · `npm test` |
| `desktop/src-tauri/` | lo anterior, **más** `cargo build --release` en `desktop/` y abrir el binario: el código de Linux va detrás de `#[cfg(target_os = "linux")]` y `tsc` no lo mira |
| `flutter_app/` | `flutter analyze` · `flutter test` |
| `ml_service/` | `.venv/bin/python -m pytest tests/` |
| `backend/.env` o variables nuevas | `npm run check:env` |

El objetivo es **0 errores**. Los avisos preexistentes (`no-console`,
`no-explicit-any`) no se arreglan de paso; los nuevos, sí.

`npm test` en el backend cubre `src/domains/`: funciones puras, sin base ni
servidor. `npm run smoke` sigue siendo la verificación de extremo a extremo y
necesita el servidor arriba y sembrado.

**Si cambias una variable de entorno**, actualiza en el mismo commit
`backend/.env.example`, la lista `KNOWN` de `check-env.mjs` y la tabla de
CLAUDE.md. Una clave que no esté en `KNOWN` salta como si fuera una errata, y un
aviso que siempre aparece deja de leerse.

## Regla de ubicación de las pruebas

Cada cliente tiene su carpeta y **una prueba va donde vive el código que
cubre**:

| Carpeta | Cubre |
|---|---|
| `backend/tests/` | `backend/src/domains/` y los módulos puros de `shared/` |
| `desktop/tests/unit/` | `desktop/src/domain/` y utilidades de `core/` |
| `flutter_app/test/` | `flutter_app/lib/` |

Las tres son planas a propósito: son de 15 a 30 archivos por cliente, y una
jerarquía sobre eso añade navegación sin añadir información. **El nombre es la
ubicación**: `professor-scope.test.ts` prueba `domains/scope/professor-scope.ts`,
`router_test.dart` prueba el enrutador. Una prueba cuyo nombre no diga qué cubre
está mal nombrada, no mal ubicada.

Una prueba que cruza dos módulos va con el que **posee el comportamiento que se
afirma**, no con el que solo lee. `student-follow-up-scope.test.ts` importa
cosas de seguimiento y afirma sobre el alcance, así que es del alcance.

**Antes de crear un archivo, mira si extender uno existente con un `describe`
nuevo.** Varios archivos pequeños afirmando lo mismo son más difíciles de
mantener que uno agrupado.

**Qué merece una prueba.** La lógica de dominio; lo que puede corromper o
perder datos (migraciones, escrituras masivas); los fallos que de verdad
ocurrieron; y las garantías que se rompen en silencio — el alcance de un
docente, el mapa de invalidación de `sync:update`, el orden de las ramas del
enrutador móvil, el escape de fórmulas de los exportables. Ninguna de esas
lanza una excepción al romperse: devuelven un 200 con los datos de otro, o una
pantalla en blanco.

**Qué no.** Pruebas que solo repiten una constante. Afirmar que una lista tiene
exactamente tres entradas falla en cada ajuste de diseño sin que nada esté roto.

## Regla de las hojas modales (móvil)

Tres defectos aparecen en toda hoja inferior que nadie vigila. `showCompactSheet`
(`core/widgets/compact.dart`) los tiene resueltos: **una hoja nueva pasa por
ahí**, y si de verdad necesita `showModalBottomSheet` a pelo, revisa los tres.

**1. `useSafeArea: true` va en la ruta.** Sin la bandera,
`showModalBottomSheet` envuelve la hoja en `MediaQuery.removePadding`, que
depende del `MediaQueryData` **entero**. El teclado anima `viewInsets` fotograma
a fotograma, así que cada uno de esos fotogramas invalida la construcción y
rehace el subárbol completo de la hoja. Y sin ella la hoja tampoco pinta bajo la
barra de estado.

**2. Nunca leas `MediaQuery.viewInsetsOf` en el `build` de un formulario.** Usa
`KeyboardInset` (`core/widgets/keyboard_inset.dart`), que lee el inset en su
propio `build` diminuto y recibe el contenido **ya construido**, de modo que el
framework se salta ese subárbol en vez de rehacerlo.

```dart
// Mal: apunta la dependencia al formulario entero.
Padding(
  padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
  child: /* el formulario */,
)

// Bien.
KeyboardInset(child: /* el formulario */)
KeyboardInset(extra: 16, child: /* una barra de acciones fija abajo */)
```

Vale igual para un pie fijo dentro de una pantalla más alta: se envuelve **el
pie**, no la pantalla.

**3. Una hoja alta tiene que poder encoger.** `useSafeArea` le cuesta a la hoja
el alto de la barra de estado, así que una `Column` cuyos hijos exijan un alto
fijo se desborda en una pantalla corta. La parte que crece va en `Flexible`, no
solo con un `maxHeight`.

`test/keyboard_inset_test.dart` fija el punto 2 contando reconstrucciones, no
píxeles: quitar `KeyboardInset` se ve idéntico en una captura y multiplica por
sesenta el trabajo por segundo.

## Regla de carga de la base de datos

MongoDB Atlas cobra por operación y por transferencia, y las dos se multiplican
por accidente. Aquí no aplica lo de `autoDispose` de UniPlanner — es al revés,
**ningún provider de Riverpod es `autoDispose` a propósito**, para que cambiar
de pestaña no vuelva a consultar. Lo que sí aplica es esto:

**1. Una escritura por lote, no un viaje por fila.** `/grades/bulk`,
`/attendance/scan/confirm`, `/students/bulk` y `/enrollments/bulk` usan
`bulkWrite()` y `auditBatch()`. Volver al bucle de `findOneAndUpdate` convierte
una planilla de 500 × 10 en quince mil idas y vueltas encadenadas a Atlas sobre
una ventana que el docente ya cerró. **La auditoría también es una escritura por
registro**: agrupar solo el upsert deja el bucle donde estaba.

**2. `bulkWrite` no castea los ids.** `find()` los convierte a partir del
esquema; la agregación y `bulkWrite`, no. Un `studentId` en texto no casa con el
ObjectId guardado, así que el filtro no encuentra nada y el upsert **crea un
duplicado** en vez de actualizar.

**3. Un filtro de lote se resuelve en una consulta, no en una por fila.**
`estudiantesPorCodigo()` existe por eso: comprobar el alcance fila a fila
habría devuelto la escritura masiva al bucle que `bulkWrite` vino a quitar.

**4. Todo listado se pagina.** `paginacionCon(porDefecto)` en
`shared/validation.ts`. El valor por defecto de un endpoint es **el tope que ya
devolvía**: bajarlo deja a los móviles ya instalados pidiendo la lista de
siempre y recibiendo la décima parte, sin ningún error.

**5. El conteo va en paralelo con la página**, no encadenado: son dos consultas
independientes y encadenarlas duplica la espera sin ninguna razón.

En los clientes el equivalente es que el estado de servidor ya está cacheado
—TanStack Query con `staleTime` 30 s en escritorio, providers no `autoDispose`
en móvil— así que **cambiar de pantalla no debe volver a consultar**. Si una
pantalla nueva consulta al montarse cada vez, está saltándose la caché.

## Regla de subida de versión

**Nunca edites la versión a mano. Ejecuta el script:**

```bash
node .github/scripts/subir-version.mjs patch      # o: minor | major | 1.4.2
node .github/scripts/subir-version.mjs --check    # ¿está todo alineado?
```

Actualiza los archivos que declaran la versión, sube el `versionCode` de
Android y regenera los dos ficheros de bloqueo. Después,
`comprobar-version.mjs` (que ya corría en CI) verifica que nada se quedó atrás.

**Cuáles son esos archivos lo dice `.github/scripts/plataformas.mjs`**, no cada
script por su cuenta. Hoy son estos cuatro:

| Archivo | Qué declara |
|---|---|
| `desktop/package.json` | versión del paquete de escritorio |
| `desktop/src-tauri/tauri.conf.json` | la que ve el updater de Tauri |
| `desktop/src-tauri/Cargo.toml` | la que declara el ejecutable |
| `flutter_app/pubspec.yaml` | versión visible **y** `+versionCode` |

**El `versionCode` de Android siempre sube, aunque el número visible baje.** Es
lo que compara el sistema para dejar instalar el APK encima del anterior;
bajarlo deja a los teléfonos ya instalados sin poder actualizar y sin ningún
error que lo explique.

Existía solo el verificador y no el que sube, y el historial dice cómo acaba
eso: `Cargo.toml` se quedó en 2.3.5 mientras el resto iba por 2.5.0 durante dos
publicaciones, y hay un commit entero dedicado a sincronizar los ficheros de
bloqueo a posteriori. Una release mal numerada no se corrige: se reemplaza.

**¿Añades un archivo que nombre la versión?** Va en `versionEn` del cliente que
corresponda, en `.github/scripts/plataformas.mjs`, y en ningún otro sitio.

Esa lista estuvo copiada en los dos scripts, y los dos avisaban por escrito de
que añadir un archivo a uno y no al otro deja el nuevo sin verificar o hace
fallar la publicación con la etiqueta ya empujada. Una advertencia repetida en
dos sitios es la confesión de que el dato tendría que estar en uno.

La **etapa** (`alfa`/`beta`/`estable`) vive aparte, en `desktop/src/core/version.ts`
y `flutter_app/lib/core/version.dart`, y las dos tienen que coincidir: el
workflow deriva de ahí el nombre de la release. Detalle en
`docs/PUBLICAR_VERSION.md`.

## Regla de integridad de la documentación

**La documentación se mantiene al día con la realidad, en el mismo commit.**

Cuando cambies lógica relevante, reorganices una pantalla, toques el modelo de
datos, la paginación o el comportamiento de una plataforma:

1. **Actualiza lo afectado en el momento**: `CLAUDE.md` y `AGENTS.md` (que son
   el mismo documento para dos herramientas y no pueden divergir), `README.md`,
   `DESIGN.md` y lo que corresponda de `docs/`.
2. **No dejes una descripción obsoleta como si fuera verdad.** Una afirmación
   sobre un archivo borrado, una arquitectura sustituida o un flujo que ya no
   existe es peor que no tener documentación: se lee con la misma confianza y
   manda al lector a un sitio que no está.
3. **Mantén los conteos.** Si el número de pruebas cambia de forma apreciable,
   actualiza la cifra donde esté escrita en vez de dejar una que ya no cuadra.

`AGENTS.md` y `CLAUDE.md` solo se diferencian en la primera línea y en el nombre
de la herramienta. Editar uno y no el otro es la forma más fácil de que las dos
herramientas trabajen con reglas distintas sobre el mismo repositorio.
