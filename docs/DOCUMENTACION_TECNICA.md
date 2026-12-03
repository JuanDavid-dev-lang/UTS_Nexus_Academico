# Documentación técnica de UTS Nexus Académico

Referencia técnica de entrada: qué es el sistema, con qué está hecho, cómo se
modelan los datos, cómo se construye, se prueba, se publica y se despliega. Cada
sección enlaza al documento que la desarrolla.

| Si buscas… | Lee |
|---|---|
| Cómo encajan las piezas | [`ARQUITECTURA.md`](ARQUITECTURA.md) |
| Dónde está cada cosa en el repositorio | [`ESTRUCTURA.md`](ESTRUCTURA.md) |
| Cómo se llegó hasta aquí | [`HISTORIA.md`](HISTORIA.md) |
| Las reglas finas y sus razones | [`CLAUDE.md`](../CLAUDE.md) |
| Cómo instalar y configurar | [`GUIA_DE_INSTALACION.md`](GUIA_DE_INSTALACION.md) |
| Cada endpoint | [`API.md`](API.md) |
| Todo en PDF | `docs/pdf/` (se regenera con `python tools/docs-a-pdf.py`) |
| Cómo se usa | [`FUNCIONAMIENTO.md`](FUNCIONAMIENTO.md), [`COMO_ABRIR.md`](COMO_ABRIR.md) |

---

## 1. Qué es

Plataforma académica de la **Universitaria Tecnológica de Santander (UTS)** —antes Unidades Tecnológicas
de Santander— para
docentes, coordinación, secretaría y administración: notas, asistencia, riesgo
académico, agenda, avisos y reportes oficiales. Un backend central, una base de
datos y tres clientes —escritorio, web y móvil— que solo muestran lo que el
backend calcula. Se integra con **UniPlanner**, la app del estudiante, para
avisos y asistencia por QR.

Licencia: PolyForm Noncommercial (ver [`LICENSE`](../LICENSE)).

---

## 2. Stack

| Parte | Tecnologías principales |
|---|---|
| Backend | Node 24, TypeScript, Express 4, Mongoose 8, Zod, Socket.io 4, jsonwebtoken, bcryptjs, exceljs, pdfkit, unpdf, multer, nodemailer, helmet, express-rate-limit, Swagger |
| Base de datos | MongoDB Atlas |
| Escritorio / web | Tauri 2 (Rust), React 19, TypeScript, Vite, Tailwind 4, Radix UI, TanStack Query y Virtual, Zustand, React Router 7, ECharts, Framer Motion, socket.io-client, idb-keyval |
| Móvil | Flutter (versión fijada en `.flutter-version`), Riverpod, go_router, Dio, socket_io_client, flutter_local_notifications, flutter_secure_storage, shared_preferences, home_widget |
| ML y visión | Python, FastAPI, scikit-learn, SHAP, OpenCV, pypdf, RapidOCR |
| Calidad | ESLint, Vitest, flutter analyze / test, pytest, cargo |
| CI / publicación | GitHub Actions, GitHub Releases, Dropbox (espejo), Vercel (web) |
| Infraestructura | systemd + túnel de Cloudflare, Docker Compose (pila local) |

---

## 3. Componentes

| Componente | Carpeta | Puerto en desarrollo | Arranque |
|---|---|---|---|
| Backend | `backend/` | 4000 | `npm run dev` |
| Escritorio (navegador) | `desktop/` | 5183 | `npm run dev` |
| Escritorio (ventana nativa) | `desktop/` | — | `npm run desktop:dev` |
| Móvil | `flutter_app/` | — | `flutter run` (emulador: API en `10.0.2.2:4000`) |
| Servicio ML | `ml_service/` | 8100 | `uvicorn app.main:app --port 8100` |
| Swagger | backend | 4000 | `http://localhost:4000/docs` |

Arranque completo de desarrollo: `iniciar.ps1` / `iniciar.sh` (instala, compila,
siembra, levanta el backend y corre el smoke test).

---

## 4. Roles

| Rol | Alcance | Clientes |
|---|---|---|
| `ADMIN` | Todo | Escritorio, web, móvil |
| `COORDINATOR` | Sus programas dentro de su institución | Escritorio, web, móvil |
| `SECRETARY` | Igual que coordinación, solo lectura | Escritorio, web, móvil |
| `PROFESSOR` | Sus matrículas | Escritorio, web, móvil |
| `STUDENT` | Lo suyo | (vía UniPlanner) |

Lo que cada cliente ofrece por rol: [`PARIDAD_CLIENTES.md`](PARIDAD_CLIENTES.md).

---

## 5. Modelo académico

### 5.1 Reglas de cálculo (`backend/src/domains/grading`, `attendance`, `risk`)

| Regla | Valor |
|---|---|
| Nota de un corte | Trabajos 30 % + Parciales 60 % + Autoevaluación 10 % |
| Nota final | C1 × 0.33 + C2 × 0.33 + C3 × 0.34 |
| Escala y aprobación | 0 – 5; aprueba con ≥ 3.0 |
| Peso dentro de un componente | Relativo por nota (`Nota.weight`, por defecto 1) |
| Asistencia | minutos presentes ÷ minutos totales; una falta justificada no cuenta |
| Promedio parcial (panel, riesgo) | Solo cortes calificados, pesos renormalizados |
| Alerta temprana | Corte completo por debajo de 3.0 |

Las pruebas de `backend/tests/` fijan estas reglas: cambiar un peso rompe una
prueba en vez de cambiar notas en silencio.

### 5.2 Colecciones principales

| Modelo | Colección | Qué guarda |
|---|---|---|
| `Usuario` | `usuarios` | Cuenta, rol, institución, programas |
| `Profesor` | `profesores` | Ficha docente, estado de aprobación, director de trabajo de grado |
| `Estudiante` | `estudiantes` | Global por documento (solo dígitos); nombre en mayúsculas |
| `Institucion` | `instituciones` | Perfil, slug estable, configuración académica |
| `Materia`, `Grupo` | `materias`, `grupos` | Materia con programa; grupos con nombre propio (distinto del código) |
| `Matricula` | `matriculas` | Estudiante, grupo, materia, periodo y docente |
| `Nota` | `notas` | Atómica por (estudiante, materia, periodo, corte, componente, etiqueta) |
| `Asistencia` | `asistencias` | Por clase, con minutos, excusa y origen (manual o QR) |
| `PeriodoAcademico`, `FotografiaAcademica` | `periodos_academicos`, `fotografias_academicas` | Estado del semestre y fotografía del cierre |
| `PlantillaNotas`, `EstructuraNotas` | `plantillas_notas`, `estructuras_notas` | Plantillas de corte y su aplicación |
| `Horario`, `EventoCalendario`, `Actividad` | `horarios`, `eventos_calendario`, `actividades` | Agenda y entregas |
| `Notificacion`, `PreferenciaNotificacion`, `Aviso`, `Dispositivo` | `notificaciones`, `preferencias_notificacion`, `avisos`, `dispositivos` | Campana, avisos y push |
| `Sesion` | `sesiones` | Refresh tokens con rotación y equipo atado |
| `SesionAsistencia`, `VinculoQrSemestre` | `sesiones_asistencia`, `vinculos_qr_semestre` | Asistencia por QR |
| `CasoAsistencia` | `casos_asistencia` | Patrones de inasistencia seguidos |
| `Prediccion`, `RiesgoRealimentacion` | `predicciones`, `riesgo_realimentacion` | Salida del modelo y su realimentación |
| `Auditoria`, `EjecucionTarea`, `UsoDiario`, `ErrorCliente` | `auditoria`, `ejecuciones_tareas`, `uso_diario`, `errores_cliente` | Operación |
| `Configuracion`, `FeedbackApp`, `FormatoTrabajoGrado` | `configuraciones`, `feedback_app`, `formatos_trabajo_grado` | Plantilla de reportes, sugerencias, formatos |

La lista completa está en `backend/src/models/` (33 modelos).

---

## 6. API

- Base: `/api/v1`. Listado completo en [`API.md`](API.md); referencia
  interactiva en Swagger (`/docs`).
- Respuestas de error: `{ ok: false, codigo?, message }`. Códigos de negocio:
  `PERIODO_BLOQUEADO`, `CORTE_BLOQUEADO`, `DUPLICADO`, `SOLO_EN_APP`,
  `BASE_NO_DISPONIBLE`, `AVISO_PUBLICADO`, `NO_JUSTIFICABLE`.
- Listados paginados: `?page=&limit=` → `{ items, total, page, limit, hasMore }`.
- Escrituras repetibles por clave natural (`POST /grades`, `/attendance`,
  `/attendance/bulk`); `capturadoEn` opcional, solo para auditoría.

| Prefijo | Capacidad |
|---|---|
| `/auth`, `/registro`, `/usuarios`, `/professors`, `/instituciones` | Sesión, alta, personal, docentes, perfiles institucionales |
| `/students`, `/subjects`, `/groups`, `/enrollments` | Directorio, materias, grupos, matrículas |
| `/grades` | Notas, consolidado, pendientes, plantillas, estructuras, importación |
| `/attendance` | Asistencia, resumen, escaneo, patrones, excusas |
| `/asistencia-qr` | Sesiones de asistencia por QR (proyectar, cerrar, marcas) |
| `/uniplanner` | Avisos al estudiante y vínculos de enlace |
| `/periods` | Semestre vigente, cierre, reapertura |
| `/analytics`, `/ml`, `/ai` | Panel, riesgo, modelo, asistente |
| `/reports`, `/coordinacion` | Actas PDF/Excel, vista previa, consolidado por carrera |
| `/schedules`, `/agenda`, `/activities` | Horario, agenda, entregas |
| `/notifications`, `/avisos`, `/feedback` | Campana, avisos programados, sugerencias |
| `/trabajos-grado` | Formatos para directores |
| `/audit`, `/system/health`, `/telemetry`, `/uso` | Operación (ADMIN) |
| `/configurations`, `/descargas`, `/uploads` | Configuración, enlaces de descarga, archivos |

---

## 7. Tiempo real y sin conexión

- **Socket.io** con JWT en el handshake. Evento `sync:update {entity, action,
  id}` para invalidar cachés y `notification:new` para avisar.
- Los dos clientes trabajan **sin servidor**: caché de lectura de 7 días y una
  **cola de envíos en disco** para notas y asistencia que sube sola al volver.
  Detalle en [`ARQUITECTURA.md`](ARQUITECTURA.md) §4.3 y en `CLAUDE.md`.

---

## 8. Configuración

Variables leídas por `backend/src/shared/env.ts`. Plantillas:
`backend/.env.example` (desarrollo), `deploy/.env.produccion.example`
(producción), `backend/.env.docker.example` (pila local). Comprobar siempre con
`npm run check:env`: **un nombre mal escrito no da error, cae al valor por
defecto**.

| Grupo | Variables |
|---|---|
| Base y firma | `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `REFRESH_TOKEN_TTL` |
| Red | `PORT`, `CLIENT_ORIGIN`, `TRUST_PROXY`, `NODE_ENV` |
| Campus y tareas | `CAMPUS_UTC_OFFSET_MIN`, `JOBS_ENABLED`, `RISK_SCAN_INTERVAL_MIN`, `CLASS_REMINDER_INTERVAL_MIN` |
| ML | `ML_BASE_URL`, `ML_ENABLED`, `ML_SHARED_SECRET` |
| Push | `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` |
| UniPlanner | `UNIPLANNER_PROJECT_ID`, `UNIPLANNER_CLIENT_EMAIL`, `UNIPLANNER_PRIVATE_KEY`, `UNIPLANNER_SOLO_VERIFICADOS` |
| Correo | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` |
| Versiones | `RELEASE_CHECK_INTERVAL_H`, `RELEASES_REPO` |
| Solo desarrollo | `ALLOW_DEV_RECOVERY_CODE` |

Las trampas conocidas de cada una están en `CLAUDE.md`, «Variables de entorno».

---

## 9. Calidad

| Parte | Verificación antes de dar algo por terminado |
|---|---|
| Backend | `npm run lint` · `npx tsc -p tsconfig.json --noEmit` · `npm test` |
| Escritorio | `npm run lint` · `npm run typecheck` · `npm test` |
| Rust (Tauri) | lo anterior + `cargo build --release` |
| Móvil | `flutter analyze` · `flutter test` |
| ML | `python -m pytest tests/` |

De extremo a extremo:

- `npm run smoke`: necesita el servidor arriba y sembrado.
- `npm run test:e2e`: suite completa sobre un `mongod` local aislado.
- `npm run test:e2e:qr`: asistencia por QR con Firestore simulado.

`verificar.yml` corre las verificaciones en cada push. Las pruebas van donde vive
el código que cubren: `backend/tests/`, `desktop/tests/unit/` y
`flutter_app/test/`.

---

## 10. Publicación y actualizaciones

1. `node .github/scripts/subir-version.mjs patch|minor|major` — nunca a mano.
2. Commit y etiqueta `v*`.
3. `release.yml` compila Windows (NSIS, MSI), Linux (AppImage saneada, deb, rpm),
   macOS (universal, dmg) y Android (un APK por procesador más el universal).
   `componer-manifiesto.mjs` arma `latest.json` y comprueba que la web ya sirva
   la versión.

| Cliente | Se actualiza con |
|---|---|
| Escritorio | `tauri-plugin-updater` con firma minisign |
| Móvil | Consulta GitHub Releases y elige el APK de su procesador |
| Web | Vercel la redespliega en cada push |

El registro de plataformas es `.github/scripts/plataformas.mjs`. Guía completa:
[`PUBLICAR_VERSION.md`](PUBLICAR_VERSION.md).

> ⚠️ **Publicar una versión no actualiza el servidor.** Si la versión tocó
> `backend/`, hay que desplegarlo con `deploy/actualizar.sh`. Ver
> [`DESPLIEGUE_PRODUCCION.md`](DESPLIEGUE_PRODUCCION.md).

---

## 11. Operación

| Tarea | Cómo |
|---|---|
| Desplegar el backend | `deploy/actualizar.sh` en el servidor |
| Pila local aislada | `docker compose -f docker-compose.local.yml up -d --build` |
| Sembrar datos de demo | `npm run seed` |
| Migraciones | `npm run migrate:*` (simulan; `-- --aplicar` escribe, con respaldo) |
| Salud | `/health` (sonda pública) y `GET /system/health` (panel de ADMIN) |
| Cierre de semestre | Pantalla Periodos (ADMIN). Ver [`CIERRE_Y_ADMINISTRACION.md`](CIERRE_Y_ADMINISTRACION.md) |
| Uso de la app | `/uso` (ADMIN). Ver [`USO_Y_PRIVACIDAD.md`](USO_Y_PRIVACIDAD.md) |

Pendientes de contingencia (respaldo de Atlas, rollback, CI incompleto):
[`REVISION_ESTRUCTURA.md`](REVISION_ESTRUCTURA.md).

---

## 12. Glosario

| Término | Significado |
|---|---|
| **Corte** | Cada uno de los tres tramos del semestre (C1, C2, C3) |
| **Componente** | Trabajos, Parciales o Autoevaluación dentro de un corte |
| **Alcance** | Conjunto de materias, grupos y estudiantes que un rol puede ver |
| **Periodo** | Semestre (`2026-1`, `2026-2`) con estado `OPEN` / `CLOSING` / `CLOSED` |
| **Fotografía** | Registro inmutable del cierre, uno por (estudiante, materia, periodo) |
| **Bandeja / cola de envíos** | Escrituras guardadas en el equipo a la espera de servidor |
| **Enlace** | Vínculo entre una cuenta de UniPlanner y un estudiante de Nexus |
| **Rubri** | Mascota y asistente de la plataforma |
| **Academusoft** | Sistema académico institucional de la UTS, del que se importan reportes |
| **Canal** | `app` o `web`, decidido por el servidor según el `Origin` |
