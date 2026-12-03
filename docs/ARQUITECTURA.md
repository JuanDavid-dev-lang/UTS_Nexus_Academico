# Arquitectura de UTS Nexus Académico

Vista de conjunto del sistema tal como está hoy: qué piezas hay, cómo se
comunican y qué principios las ordenan. Para el árbol de carpetas ver
[`ESTRUCTURA.md`](ESTRUCTURA.md). Las reglas finas, con sus razones, están en
[`CLAUDE.md`](../CLAUDE.md).

---

## 1. Principio rector

**El backend calcula; los clientes muestran.** Notas, asistencia, riesgo,
promedios de grupo y el semestre vigente se deciden en el servidor. Un cliente
que calcula por su cuenta acaba enseñando otra cifra que el de al lado, y nadie
sabe cuál miente.

De ahí salen los demás principios:

1. **Lógica de negocio pura y probada** en `backend/src/domains/`, sin I/O.
2. **Una sola pipeline de agregación** (`computeAcademicRecords()`) para panel,
   riesgo, notificaciones y reportes.
3. **El alcance se decide en el servidor**: quién ve qué no depende de lo que
   pida el cliente.
4. **Proponer no es escribir**: todo lo que se importa (foto, PDF, Excel) se
   revisa antes de guardarse.
5. **Los fallos silenciosos se fijan con pruebas**: alcance, mapa de
   invalidación, orden del enrutador móvil, escape de fórmulas.

---

## 2. Diagrama de contexto

```mermaid
flowchart LR
  subgraph Clientes
    D[Escritorio<br/>Tauri 2 + React 19<br/>Windows · Linux · macOS]
    W[Web<br/>mismo código, Vercel]
    M[Móvil<br/>Flutter<br/>Android · iOS planificada]
  end

  subgraph Servidor
    API[Backend<br/>Node + Express + TS<br/>REST + Socket.io]
    ML[Servicio ML<br/>FastAPI + scikit-learn<br/>riesgo + visión]
  end

  DB[(MongoDB Atlas)]
  UP[(Firestore de UniPlanner)]
  FCM[FCM<br/>push Android]
  SMTP[Correo SMTP]
  GH[GitHub Releases<br/>actualizaciones]

  D -- HTTPS / WSS --> API
  W -- HTTPS / WSS --> API
  M -- HTTPS / WSS --> API
  API --> DB
  API -- X-ML-Secret --> ML
  API -- REST firmado --> UP
  API --> FCM
  API --> SMTP
  D -. updater firmado .-> GH
  M -. APK por procesador .-> GH
```

| Pieza | Dónde corre en producción |
|---|---|
| Backend | `nexusback.ciaiuts.com` (systemd + túnel de Cloudflare). Ver [`DESPLIEGUE_PRODUCCION.md`](DESPLIEGUE_PRODUCCION.md). |
| Base de datos | MongoDB Atlas. |
| Web | Vercel, `utsnexusweb.ciaiuts.com`. Redespliegue en cada push a `main`. |
| Servicio ML | Junto al backend, en `127.0.0.1:8100`. |
| Escritorio y móvil | Equipos de los usuarios; se actualizan desde GitHub Releases. |

---

## 3. Backend

### 3.1 Capas

Tres capas, no cuatro. No se usa Clean Architecture completa a propósito: lo
que protege —el dominio— ya está aislado y probado.

```
domains/   lógica pura (grading, attendance, risk, scope, periods, ...)
   ▲         sin Mongo, sin Express; probada con Vitest
modules/   una carpeta por capacidad
   │         X.routes.ts    HTTP: validar, autorizar, delegar, responder
   │         X.service.ts   orquestación y acceso a datos
   │         X.renderer.ts  formato de salida (PDF, Excel)
shared/    infraestructura transversal (db, socket, notify, cachés, errores)
models/    esquemas Mongoose
```

Regla verificable: **un `*.routes.ts` no importa un modelo**. La fija
`tests/molde-rutas.test.ts`.

### 3.2 Ciclo de una petición

```mermaid
flowchart TD
  A[Petición] --> B[helmet · cors · compression · json 2 MB · morgan]
  B --> L{¿/auth/login?}
  L -- sí --> LL[limiteLogin<br/>solo cuenta fallos]
  L -- no --> C
  LL --> C[apiRouter /api/v1]
  C --> I[identificar<br/>JWT → req.user]
  I --> U[registrarPeticionDeUso<br/>acumulador en memoria]
  U --> WC[restringirCanalWeb<br/>403 SOLO_EN_APP]
  WC --> RL[limiteGeneral · limiteEscritura]
  RL --> RO[bloquearSoloLectura<br/>secretaría]
  RO --> SC[cargarAlcance<br/>req.alcance]
  SC --> R[Router del módulo<br/>zod + requireRole]
  R --> S[Servicio<br/>consulta acotada]
  S --> E[errorHandler<br/>Zod 400 · dup 409 · Cast 404 · JWT 401 · Mongo caído 503]
```

### 3.3 Alcance: quién ve qué

| Rol | Se acota por |
|---|---|
| `ADMIN` | Nada: ve todo. |
| `COORDINATOR` | Programas asignados, dentro de su institución. |
| `SECRETARY` | Igual que coordinación, **solo lectura** (corte por método HTTP). |
| `PROFESSOR` | Matrícula: sus materias, grupos y estudiantes. |
| `STUDENT` | Lo suyo. |

La lógica vive en `domains/scope/` (`construirAlcance`, `filtroDeListado`,
`program-scope`, `role-access`). **El ámbito del rol se aplica después de lo que
pide la URL**, nunca al revés.

### 3.4 Tareas periódicas

`shared/scheduler.ts` arranca el escaneo de riesgo, los patrones de
inasistencia, los recordatorios de clase, el reparto de avisos programados, la
verificación de enlaces de UniPlanner, el lector de marcas QR y el volcado del
registro de uso. Cada tarea corre en **una sola instancia a la vez** gracias a un
turno en `ejecuciones_tareas` (`shared/turno-tarea.ts`). `JOBS_ENABLED=0` las
apaga en una réplica.

### 3.5 Tiempo real

- Un solo evento, `sync:update {entity, action, id}`, que dice «esta caché
  caducó». Cada cliente traduce `entity` a lo que invalida.
- `notification:new` aparte, con el contenido del aviso.
- Salas `user:<id>` y `role:<ROL>`; nunca difusión global. Lo personal sale por
  `emitSoloAUsuario`.
- Tras una reconexión, los clientes vuelven a pedir lo que hay en pantalla.

---

## 4. Clientes

### 4.1 Escritorio y web (`desktop/`)

```
domain/          esquemas Zod, reglas puras, puertos   (sin React)
infrastructure/  adaptadores HTTP de los puertos, disco (IndexedDB)
core/            api, auth, offline, realtime, platform, telemetry
features/        una carpeta por pantalla o capacidad
shared/          design system: ui, layouts, hooks, lib
state/           Zustand: sesión, tema, conectividad, cola de envíos
src-tauri/       Rust: llavero, archivos, bandeja, entorno de Linux
```

- **Estado de servidor**: TanStack Query (`staleTime` 30 s). **Estado de
  cliente**: Zustand.
- **Tokens** en el llavero del sistema vía comandos de Rust. En la web, en
  `sessionStorage`.
- **Web**: mismo código compilado con `build:web`. El servidor recorta lo que no
  aplica por el canal de la sesión (`canal: 'web'`), no por un permiso.

### 4.2 Móvil (`flutter_app/`)

```
core/      network (Dio), auth, sync (bandeja de salida), notifications,
           storage, theme, widgets, home_widget, navigation
features/  <capacidad>/ con su pantalla, providers y data/ (repositorio)
```

- Estado con **Riverpod**; ningún provider es `autoDispose` a propósito.
- Navegación con **go_router** y `StatefulShellRoute.indexedStack` (cinco
  destinos).
- Recordatorios de clase como **alarmas locales**; alertas como **push FCM**.

### 4.3 Modo sin conexión (los dos clientes)

```mermaid
sequenceDiagram
  participant P as Pantalla
  participant C as Cola de envíos (disco)
  participant S as Servidor
  P->>C: guardar nota / pasar lista
  alt hay servidor y cola vacía
    C->>S: POST (con capturadoEn)
    S-->>C: 200
    C-->>P: enviada
  else sin servidor
    C-->>P: en cola (insignia «Pendiente»)
    Note over C: reintento al volver la red,<br/>foco, socket conectado, latido
    C->>S: POST idempotente por clave natural
    S-->>C: 200 / 409 / 4xx
    C-->>P: invalidar cachés o marcar «Con error»
  end
```

- **Leer**: caché persistida 7 días por usuario.
- **Escribir**: cola en disco, una entrada por clave natural (la misma nota
  sustituye a la pendiente).
- **Nunca se descarta nada en silencio**: una entrada rechazada se queda a la
  vista hasta que el docente la reintenta o la descarta.
- El servidor tolera la repetición: `POST /grades` y `/attendance` escriben por
  clave natural.

---

## 5. Servicio de ML (`ml_service/`)

| Endpoint | Hace |
|---|---|
| `/predict`, `/train` | Riesgo académico con explicación SHAP; un candidato solo se promueve si gana en recall. |
| `/vision/attendance-sheet` | Planilla de asistencia fotografiada. |
| `/vision/roster` | Listado de estudiantes (PDF con texto o foto). |
| `/vision/grades` | Planilla de notas. |
| `/vision/schedule` | Horario. |
| `/rubri/intent` | Clasificador de intenciones del asistente Rubri. |
| `/metrics`, `/rubri/metrics` | Métricas del modelo y del clasificador. |
| `/health` | Sonda pública (sin secreto). |

- Autenticado con `ML_SHARED_SECRET` (`X-ML-Secret`). Se niega a arrancar fuera
  de la loopback sin secreto.
- Si el servicio cae, el backend usa el motor de reglas y lo declara en
  `source: 'rules'`.

---

## 6. Integraciones

| Integración | Dirección | Notas |
|---|---|---|
| **UniPlanner** (Firestore) | Nexus escribe en el buzón del estudiante y lee marcas QR | REST firmado con `jsonwebtoken`; ninguna credencial del estudiante cruza. Ver [`UNIPLANNER.md`](UNIPLANNER.md). |
| **FCM** | Servidor → Android | Alertas y cambios. Apagado sin credenciales. |
| **SMTP** | Servidor → correo | Recuperación de contraseña, avisos de versión. |
| **GitHub Releases** | Clientes ← releases | Escritorio con firma minisign; móvil APK por procesador. |
| **Academusoft** | Archivos del docente → Nexus | Reporte «Ver Calificaciones» y horario en PDF, leídos por columnas. |

---

## 7. Seguridad, en resumen

- JWT de acceso corto y **refresh con rotación** (RTR); reutilizar uno rotado
  revoca toda la familia. Sesión de 15 días sin uso, **atada al equipo**
  (`deviceId`).
- Límites de tasa por usuario (o por IP sin sesión), con cupo aparte para lotes
  y login que solo cuenta fallos.
- Topes de texto y paginación desde `shared/validation.ts`; subidas filtradas
  por **firma real** del archivo.
- Auditoría saneada **al escribir**; celdas de Excel escapadas contra fórmulas.
- Detalle y razones: [`AUDITORIA_SEGURIDAD.md`](AUDITORIA_SEGURIDAD.md).

---

## 8. Decisiones de arquitectura

| Decisión | Alternativa descartada | Por qué |
|---|---|---|
| Backend único que calcula | Cálculo en cada cliente | Una cifra, una fuente. |
| Tauri en vez de Electron | Electron, PySide6 | ~8 MB frente a ~120 MB; WebView del sistema. |
| MongoDB Atlas | PostgreSQL | Dominio documental ya en producción; compatibilidad. |
| REST + Socket.io | gRPC | El móvil y la web consumen lo mismo; un solo contrato. |
| Un evento `sync:update` | Una familia de eventos por entidad | Un oyente, un mapa de invalidación probado. |
| `bulkWrite` + `auditBatch` | Bucle de `findOneAndUpdate` | Una planilla eran quince mil idas y vueltas. |
| Firestore por REST | `firebase-admin` | Mismo camino que FCM; sin dependencia pesada. |
| Turno por tarea en la base | Variable del proceso | Varias instancias no repiten avisos. |
| Tres capas en el backend | Clean Architecture completa | El dominio ya está aislado; el resto serían cien archivos sin pregunta que responder. |
