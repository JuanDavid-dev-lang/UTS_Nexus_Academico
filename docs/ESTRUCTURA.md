# Estructura del repositorio

Mapa de carpetas de UTS Nexus Académico: qué hay en cada una, quién la usa y
dónde va algo nuevo. Para cómo encajan las piezas ver
[`ARQUITECTURA.md`](ARQUITECTURA.md).

---

## 1. Raíz

```
UTS_Nexus_Academico/
├── backend/            API central (Node + Express + TypeScript + Mongoose)
├── desktop/            Escritorio (Tauri 2 + React 19) y versión web
├── flutter_app/        App móvil (Flutter)
├── ml_service/         Servicio de ML y visión (FastAPI + scikit-learn)
├── deploy/             Instalación y actualización del servidor de producción
├── docs/               Documentación técnica, operativa e histórica
├── tools/              Utilidades sueltas (sprites, documento a PDF)
├── assets/             Logo original
├── desktop_python/     Escritorio v1 en PySide6 — MUERTO, no tocar
├── .github/
│   ├── workflows/      verificar.yml (cada push), release.yml, sync-dropbox.yml
│   └── scripts/        plataformas.mjs, subir-version.mjs, comprobar-version.mjs,
│                       componer-manifiesto.mjs, subir-a-dropbox.sh
├── docker-compose.yml          backend contra la base de backend/.env
├── docker-compose.local.yml    backend + MongoDB propio (pila de pruebas)
├── iniciar.ps1 / iniciar.sh    arranque completo de desarrollo
├── abrir_escritorio.{bat,sh}, abrir_escritorio_mac.command, abrir_android.bat
├── CLAUDE.md / AGENTS.md       guía para agentes (mismo contenido)
├── DESIGN.md                   sistema de diseño
└── README.md                   visión general e instalación
```

---

## 2. Backend (`backend/`)

```
backend/
├── src/
│   ├── server.ts           arranque: conexión, socket, scheduler, apagado ordenado
│   ├── app.ts              Express: helmet, cors, json, swagger, apiRouter, errores
│   ├── routes/index.ts     monta middlewares globales y los routers en /api/v1
│   ├── middlewares/        auth (identificar, requireRole), scope, rate-limit,
│   │                       usage, director
│   ├── domains/            LÓGICA PURA, con pruebas
│   ├── modules/            capa HTTP + servicios, una carpeta por capacidad
│   ├── models/             esquemas Mongoose (33 colecciones)
│   ├── shared/             infraestructura transversal
│   └── scripts/            seed, smoke, e2e, migraciones, comprobaciones
├── tests/                  Vitest: dominio y módulos puros de shared/
├── assets/fonts/           Inter para los PDF
└── formatos/               formatos de trabajo de grado; se crea al subir (fuera de uploads/, no versionado)
```

### 2.1 `domains/` — reglas de negocio

| Carpeta | Contiene |
|---|---|
| `grading/` | Motor 30/60/10 y 33/33/34, pesos por nota, plantillas, resumen de grupo, importación de notas y de Academusoft |
| `attendance/` | Asistencia por minutos, excusas, patrones, fecha de clase, sesión QR |
| `risk/` | Riesgo académico, alerta temprana por corte |
| `scope/` | Alcance por docente, por programa, por rol y por canal web |
| `periods/` | Ciclo de vida del periodo, semestre vigente, calendario |
| `session/` | Política de sesión, rotación y gracia del refresh |
| `agenda/` | Expansión del horario semanal a ocurrencias |
| `activities/`, `announcements/` | Estado derivado de actividades y avisos |
| `enrollment/`, `institutions/`, `catalog/` | Matrícula, perfiles institucionales, catálogo UTS |
| `uniplanner/` | Id de enlace y verificación de datos |
| `usage/` | Registro de uso: franjas, ranking, cliente |

### 2.2 `modules/` — capacidades HTTP

Cada carpeta sigue el molde `X.routes.ts` → `X.service.ts` → (`X.renderer.ts`).

| Grupo | Módulos |
|---|---|
| Académico | `grades`, `attendance`, `attendance-qr`, `enrollment`, `subjects`, `groups`, `students`, `timeline`, `periods`, `schedules`, `agenda`, `activities` |
| Análisis | `analytics`, `ml`, `ai`, `reports`, `coordination` |
| Personas y acceso | `auth`, `registration`, `users`, `professors`, `institutions`, `thesis` |
| Comunicación | `notifications`, `announcements`, `feedback`, `uniplanner` |
| Operación | `audit`, `health`, `telemetry`, `usage`, `settings`, `downloads`, `uploads` |

### 2.3 `shared/` — piezas clave

| Archivo | Papel |
|---|---|
| `academic.service.ts` | `computeAcademicRecords()`: la única agregación académica |
| `academic-cache.ts`, `ttl-cache.ts` | Caché de 30 s del panel y el riesgo |
| `socket.ts` | Socket.io con JWT, salas y `sync:update` |
| `notify.ts` | `crearNotificacion()`: punto único de avisos |
| `scheduler.ts`, `job-run.ts`, `turno-tarea.ts` | Tareas periódicas con turno |
| `error.ts` | Traducción de errores a HTTP |
| `validation.ts` | Topes de texto, paginación, `TOPE_CELDAS` |
| `env.ts` | Variables de entorno y validación de producción |
| `audit.ts`, `sanitize.ts` | Auditoría saneada al escribir |
| `excel.ts`, `pdf-text.ts`, `uploads.ts` | Exportables, lectura de PDF, firma de archivos |
| `uniplanner-*.ts` | Cliente REST de Firestore, enlaces, buzón, QR |
| `push.ts`, `mailer.ts`, `ml-client.ts` | FCM, SMTP, servicio ML |

---

## 3. Escritorio y web (`desktop/`)

```
desktop/
├── src/
│   ├── main.tsx            arranque: tema antes de pintar, montaje
│   ├── app/                enrutador, providers, query-client, guardas de ruta
│   ├── domain/             esquemas Zod y reglas puras (sin React)
│   ├── infrastructure/     repositorios HTTP y almacenamiento sin conexión
│   ├── core/               api, auth, config, offline, platform, realtime, telemetry
│   ├── features/           una carpeta por pantalla (≈30)
│   ├── shared/             ui/, layouts/, hooks/, lib/ (design system)
│   ├── state/              stores de Zustand
│   └── styles/             tokens.css, globals.css
├── src-tauri/
│   ├── src/                lib.rs, segundo_plano.rs, entorno.rs, almacen_linux.rs
│   │   └── commands/       secure_store, backend, files
│   ├── tauri.conf.json     + tauri.linux.conf.json, tauri.macos.conf.json
│   └── icons/
├── tests/unit/             Vitest
├── scripts/                sanear-appimage.mjs, comprobar-actualizado.ps1
├── linux/                  instalar-uts-nexus.sh (instalador de la AppImage)
├── pwa/                    iconos de la web instalable (el manifiesto lo genera Vite)
└── vercel.json             despliegue de la web
```

Pantallas en `features/`: `activities`, `admin`, `agenda`, `announcements`,
`assistant`, `attendance`, `audit`, `auth`, `coordination`, `dashboard`,
`feedback`, `grades`, `institutions`, `notifications`, `offline`, `periods`,
`professors`, `reports`, `risk`, `settings`, `staff`, `students`, `subjects`,
`system`, `thesis`, `tutorial`, `uniplanner`, `updates`, `usage`, `web`.

---

## 4. Móvil (`flutter_app/`)

```
flutter_app/
├── lib/
│   ├── main.dart           arranque: tema y apariencia antes de dibujar
│   ├── app.dart            enrutador, ciclo de vida, mapa de invalidación
│   ├── core/
│   │   ├── network/        ApiClient (Dio), mensajes de fallo
│   │   ├── auth/           sesión, deviceId, renovación diaria
│   │   ├── sync/           bandeja de salida y precarga
│   │   ├── notifications/  alarmas locales y push
│   │   ├── storage/        caché sin conexión
│   │   ├── theme/          AppTheme, AppPalette, apariencia, firma
│   │   ├── widgets/        kit compacto, ui_kit, indicador de conexión
│   │   ├── home_widget/    widgets de Android
│   │   ├── navigation/, admin/, data/, telemetry/
│   └── features/<capacidad>/   pantalla + <x>_providers.dart + data/
├── test/                   flutter test
├── android/, ios/          proyectos nativos (MainActivity.kt, widgets, AppDelegate)
├── assets/                 fuentes Inter recortadas, sprites WebP de Rubri
├── tool/                   subconjuntar_fuentes.py
└── .flutter-version        versión fijada para CI
```

Capacidades en `features/`: `activities`, `admin`, `agenda`, `ai`,
`announcements`, `attendance`, `auth`, `dashboard`, `feedback`, `grades`,
`notifications`, `profile`, `reports`, `schedule`, `settings`, `students`,
`subjects`, `thesis`, `tutorial`, `usage`.

---

## 5. Servicio ML (`ml_service/`)

```
ml_service/
├── app/
│   ├── main.py             FastAPI: rutas y arranque
│   ├── security.py         secreto compartido y negativa a arrancar sin él
│   ├── model.py            entrenamiento, promoción y SHAP
│   ├── bootstrap.py        modelo inicial derivado de las reglas
│   ├── features.py, schemas.py
│   ├── rubri_intents.py    clasificador de intenciones del asistente
│   └── vision/             sheet, roster, grades, schedule
├── data/rubri_intents.json
├── tests/                  pytest
└── Dockerfile, requirements.txt
```

---

## 6. Documentación (`docs/`)

| Tipo | Documentos |
|---|---|
| Visión técnica | `DOCUMENTACION_TECNICA.md`, `ARQUITECTURA.md`, `ESTRUCTURA.md`, `HISTORIA.md` |
| Uso e instalación | `GUIA_DE_INSTALACION.md`, `COMO_ABRIR.md`, `FUNCIONAMIENTO.md` |
| Referencia | `API.md` |
| Funcionalidad | `AGENDA_Y_NOTIFICACIONES.md`, `CIERRE_Y_ADMINISTRACION.md`, `UNIPLANNER.md`, `RUBRI.md`, `USO_Y_PRIVACIDAD.md`, `PARIDAD_CLIENTES.md` |
| Operación | `PUBLICAR_VERSION.md`, `DESPLIEGUE_PRODUCCION.md` |
| Auditorías | `AUDITORIA_SEGURIDAD.md`, `AUDITORIA_RENDIMIENTO.md`, `AUDITORIA_RECURSOS.md`, `REVISION_ESTRUCTURA.md` |
| Histórico | `ARQUITECTURA_V2.md`, `REFACTOR.md` |
| PDF | `pdf/`: los seis documentos técnicos (NEX-DOC-01 a 06) y el volumen completo (NEX-DOC-00), generados con `python tools/docs-a-pdf.py` |

---

## 7. ¿Dónde va algo nuevo?

| Quiero añadir… | Va en |
|---|---|
| Una regla de cálculo (nota, asistencia, riesgo) | `backend/src/domains/<área>/` con su prueba en `backend/tests/` |
| Un endpoint | `backend/src/modules/<capacidad>/X.routes.ts` + `X.service.ts`; montarlo en `routes/index.ts` |
| Una colección | `backend/src/models/` |
| Una variable de entorno | `shared/env.ts`, `backend/.env.example`, `KNOWN` de `check-env.mjs` y la tabla de `CLAUDE.md` |
| Una entidad que se sincroniza | emitir `sync:update` y registrarla en `desktop/src/core/realtime/socket.ts` **y** `flutter_app/lib/app.dart` |
| Una pantalla de escritorio | `desktop/src/features/<x>/`; esquemas en `domain/schemas/`, repositorio en `infrastructure/repositories/` |
| Una pantalla móvil | `flutter_app/lib/features/<x>/` con sus providers y `data/` |
| Un color o tamaño | primero buscar el token en `tokens.css` / `AppColors`; si no existe, añadirlo a `DESIGN.md` |
| Un archivo que nombra la versión | `versionEn` en `.github/scripts/plataformas.mjs` |
| Una plataforma | su entrada en `plataformas.mjs` y su trabajo en `release.yml` |
