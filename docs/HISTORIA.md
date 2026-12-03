# Historia de UTS Nexus Académico

Cómo llegó la plataforma a ser lo que es hoy: de dónde salió, qué decisiones la
cambiaron de forma y en qué orden aparecieron sus piezas. Las fechas salen del
historial de git (`git log --reverse`); las razones, de los mensajes de commit y
de los documentos históricos de `docs/`.

> **Nota sobre el nombre.** La institución se llamaba *Unidades Tecnológicas de
> Santander*; hoy es la **Universitaria Tecnológica de Santander** (misma sigla,
> UTS). Los commits y documentos antiguos usan el nombre anterior.

> Este documento cuenta el **porqué** y el **cuándo**. El **cómo está hoy** vive
> en [`ARQUITECTURA.md`](ARQUITECTURA.md), [`ESTRUCTURA.md`](ESTRUCTURA.md) y
> [`DOCUMENTACION_TECNICA.md`](DOCUMENTACION_TECNICA.md).

---

## En una línea por etapa

| Etapa | Fechas (2026) | Qué cambió |
|---|---|---|
| 0. Antecedente | antes del 27 jul | Una primera versión con el escritorio en Python (PySide6) que calculaba las notas en el propio cliente. |
| 1. Refundación | 27–30 jul | Backend único como fuente de verdad, escritorio reescrito en Tauri + React, servicio de ML. |
| 2. Producto en aula | ago (v2.1 – v2.9) | Escaneo de planillas, actualizaciones firmadas, registro docente, agenda, cierre de periodos, Rubri. |
| 3. Institución | ago – sep (v2.10 – v2.16) | Roles de coordinación y secretaría, recuperación de cuenta, seguimiento de riesgo. |
| 4. Versión estable | 1 – 7 sep (v1.0 – v1.2) | Reinicio de la numeración, perfiles institucionales, auditorías de seguridad y rendimiento, Linux. |
| 5. Ecosistema | sep (v1.3 – v1.8) | UniPlanner y asistencia por QR, servidor propio, apariencia, web, macOS, iOS, Docker. |
| 6. Madurez | oct – dic (v1.9 – v1.11) | Modo sin conexión, interfaz sobria, Academusoft, excusas, semestre global, cifras del servidor. |

---

## 0. Antecedente: la v1 en Python

Antes de este repositorio existía una primera versión con el cliente de
escritorio escrito en **PySide6**. Funcionaba, pero tenía el defecto que marcó
todo lo que vino después: **el cálculo 30/60/10 vivía en el escritorio**. El
móvil no lo tenía, así que la misma materia podía dar dos promedios según dónde
se mirara.

La auditoría de esa versión está en [`ARQUITECTURA_V2.md`](ARQUITECTURA_V2.md) y
el plan de migración en [`REFACTOR.md`](REFACTOR.md). Los dos se conservan como
documentos históricos.

---

## 1. Refundación (27 – 30 de julio)

El primer commit del repositorio se llama literalmente *«Refactor completo: UTS
Nexus Académico (backend + escritorio + móvil)»*. En cuatro días quedó fijada la
forma que el sistema conserva hasta hoy:

- **27 jul** — Backend Node/TypeScript como **única fuente de verdad**, con la
  lógica académica en `domains/` (grading, attendance, risk). Lanzadores de doble
  clic para PC y Android. Primer asistente con IA local (Ollama). `DESIGN.md` y
  la paleta institucional verde/lima en los clientes. Resumen de ponencia para el
  evento de Docencia Universitaria de la UIS.
- **28 jul** — **El escritorio se reescribe en Tauri 2 + React 19** con
  arquitectura hexagonal (la versión PySide6 queda sin lanzador en
  `desktop_python/`). El móvil gana descubrimiento automático del servidor y un
  cliente HTTP resiliente. Nace el **servicio de ML** (FastAPI + scikit-learn)
  para predecir riesgo con explicación.
- **30 jul** — Primera guía del repositorio para agentes (`CLAUDE.md`) y los tres
  clientes conformados a `DESIGN.md`.

La regla que se escribió entonces sigue siendo la regla de oro: *ningún cliente
recalcula notas, asistencia ni riesgo*.

---

## 2. Producto en aula (agosto, v2.1 – v2.9)

Agosto fue el mes en que la plataforma pasó de demo a herramienta de clase. La
numeración de esta etapa empezó en **2.x** porque se pensaba como la «segunda
versión» del producto.

- **2 ago (v2.1 – v2.3)**
  - Alcance de estudiantes por asignatura y directorio global de búsqueda.
  - **Actualizaciones automáticas firmadas** en escritorio y móvil desde GitHub
    Releases.
  - **Lectura de planillas de asistencia fotografiadas** con revisión
    obligatoria; varios arreglos que solo aparecieron con planillas reales
    (sombras, arrugas).
  - Licencia: primero MIT, el mismo día cambiada a **PolyForm Noncommercial**.
  - Primer despliegue en **AWS** con TLS y secretos exigidos.
  - **Autorregistro de docentes**, avisos institucionales y tutorial guiado.
- **3 – 7 ago (v2.3.x)** — Instaladores en un repositorio público aparte y espejo
  en Dropbox. Red de pruebas del motor de calificaciones. Pasar lista deja de ser
  cuarenta peticiones. El móvil empieza a funcionar sin red (lectura). Importar
  estudiantes desde PDF o foto.
- **11 ago (v2.4)** — **Agenda académica**: clases, recordatorios en el teléfono
  y sincronización entre PC y Android. CI verifica las tres partes en cada push.
- **15 ago (v2.5)** — Buzón de sugerencias, plantilla de reportes, vista previa
  de asistencia, importación de notas y directores de trabajo de grado.
- **17 ago** — Refactorización general de arquitectura, esquemas y servicios;
  aparece la rama `develop`.
- **19 ago (v2.8 – v2.9)**
  - **Rubri**, la mascota y asistente.
  - **Cierre de periodos**, auditoría, centro de salud y telemetría de clientes.
  - Rediseño visual de los dos clientes.
  - Respaldo ML del asistente y modo sin conexión ampliado.
  - Paso a **beta**.
- **20 ago (v2.9.x)** — Matrículas por grupo, cortes capturados en orden, logo en
  los reportes, **seguimiento de estudiantes en riesgo** e importación del
  horario desde el PDF de Academusoft.

---

## 3. La institución entra (agosto – septiembre, v2.10 – v2.16)

- **22 – 23 ago (v2.10 – v2.12)** — Recuperación segura de contraseña por
  correo, expediente académico, calendario institucional, avisos programados y
  notificaciones al publicar un aviso.
- **24 – 25 ago (v2.13 – v2.14)** — **Roles por programa**: coordinación por
  carrera, secretaría de solo lectura y cambio de contraseña propia.
  Coordinación se asigna por área (la cadena propedéutica), no título por título.
- **25 ago** — Pre-release **0.1.0** y **2.15.0**: el actualizador aprende a
  instalar lo publicado aunque el número baje.
- **1 sep (v2.16)** — Registro docente renovado.

---

## 4. Versión estable (1 – 7 de septiembre, v1.0 – v1.2)

El **1 de septiembre** la etapa pasó a **estable** y la numeración se reinició en
**1.0.0**: los `2.x` habían sido la fase de construcción y la primera versión
publicada para uso real merecía ser la uno. Desde entonces la versión la sube un
script (`.github/scripts/subir-version.mjs`), nunca a mano.

- **1 sep** — Aislamiento estricto de materias, grupos y estudiantes por
  docente. Modo normal / modo admin con supervisión de cuentas.
- **4 sep** — **Perfiles institucionales dinámicos**: las universidades dejan de
  estar en el código (UTS, UIS, UDES y las que cree ADMIN).
- **6 sep (v1.0.1 – v1.1.0)** — Tres auditorías en un día:
  - [seguridad](AUDITORIA_SEGURIDAD.md): alcance de los lotes, subidas y
    servicio de ML;
  - [rendimiento](AUDITORIA_RENDIMIENTO.md): escrituras acotadas, límites de
    tasa y paginación;
  - [recursos](AUDITORIA_RECURSOS.md): fuentes recortadas, imágenes WebP y
    socket suelto en segundo plano.

  Además, **escritorio para Linux** (AppImage, deb, rpm) con actualización
  in-app.
- **6 – 7 sep (v1.2)** — Primer **puente con UniPlanner**, la app del
  estudiante. Instalador con ventana para la AppImage.

---

## 5. Ecosistema (septiembre, v1.3 – v1.8)

- **13 sep (v1.3.0)** — **Asistencia por QR** confirmada desde UniPlanner,
  verificación automática de enlaces y calendario institucional.
- **15 sep (v1.3.3 – v1.4)** — El login solo cuenta los fallos. **El servidor
  sale de AWS** y pasa a infraestructura propia.
- **17 sep (v1.5)** — **Apariencia**: tonos de interfaz, color propio, ajustes
  para daltonismo y estilo, en los dos clientes.
- **19 sep (v1.5.1)** — Servidor de producción definitivo:
  **`nexusback.ciaiuts.com`**, con migración automática del endpoint en los
  clientes instalados.
- **22 sep (v1.6)**
  - Pesos por nota dentro de un componente y **plantillas de corte**.
  - Sesión de 15 días atada al equipo.
  - **Versión web** en Vercel (`utsnexusweb.ciaiuts.com`).
- **23 sep (v1.7)** — **Escritorio para macOS** (paquete universal), la web
  instalable en el iPhone y proyecto iOS para el móvil.
- **26 – 27 sep (v1.8)** — Backend en **Docker** con pila local aislada. Actas
  PDF y Excel institucionales sin datos cortados. El móvil matricula. Widgets de
  Android.

---

## 6. Madurez (octubre – diciembre, v1.9 – v1.11)

- **5 oct (v1.9)**
  - **Modo sin conexión** completo: bandeja de salida en escritorio y móvil.
  - Reconexión estable del tiempo real.
  - **Interfaz sobria**: se quitan degradados, cristal y versalitas.
  - El easter egg del desmayo de Rubri.
- **6 oct** — Notas de versión en Markdown e indicador de conexión en una
  esquina.
- **19 oct (v1.9.2)** — Importar el reporte **«Ver Calificaciones» de
  Academusoft** tal cual.
- **27 oct (v1.10)** — **Excusas de inasistencia** y **alerta temprana por
  corte**.
- **30 oct (v1.10.1)** — Actividades en línea de tiempo con calendario y Notas
  como planilla de colegio.
- **21 nov** — Reparación de índices de la base y versión de Flutter fijada en
  CI.
- **25 nov** — Semestre global decidido por el servidor, avisos programados con
  estado, **registro de uso de la app**, importación de listados en el móvil y
  contingencia con varias instancias (turnos de tareas, 503 con la base caída).
- **30 nov (v1.11)**
  - **Las cifras de cabecera las calcula el servidor** (resumen del grupo y
    asistencia por estudiante).
  - Caché del panel e índices compuestos.
  - **Ninguna ruta importa un modelo** (el molde de módulo, fijado por una
    prueba).
  - Modo oscuro «verde noche».
- **1 dic (v1.11.1)** — **Un APK por procesador**: de 67 MB a 23 MB.

---

## Lo que se aprendió por el camino

Varias reglas del proyecto nacieron de un fallo concreto. Las más
representativas:

| Regla | Fallo que la originó |
|---|---|
| Ningún cliente calcula | La v1 daba dos promedios distintos para la misma materia. |
| El alcance del rol se aplica **después** de los filtros de la URL | `GET /grades?studentId=` devolvía las notas de otro estudiante con un 200. |
| `latest.json` lo compone un script propio | `tauri-action` borraba el manifiesto de la otra plataforma y una mitad de los equipos dejaba de actualizar sin error. |
| La AppImage se sanea | `libwayland-client` empaquetada dejaba la ventana en blanco en equipos con Wayland nuevo. |
| Los orígenes de Tauri los añade el backend | La versión de Linux no podía iniciar sesión y el error decía solo «error de red». |
| Fecha de clase = mediodía del campus | Cada cliente mandaba el día a su manera y la misma clase contaba dos veces. |
| Un turno por tarea periódica | Tres hosts mandaban los mismos recordatorios a la vez. |

El detalle de cada una está en [`CLAUDE.md`](../CLAUDE.md) y en las auditorías
de `docs/`.

---

## Cifras actuales (diciembre de 2026)

- 280 commits; 58 etiquetas publicadas.
- Código fuente:

  | Parte | Archivos | Líneas |
  |---|---|---|
  | Backend | 231 | ~42 000 |
  | Escritorio | 317 | ~46 000 |
  | Móvil | 161 | ~36 000 |
  | Servicio ML | — | ~2 500 |

- Archivos de prueba:

  | Parte | Archivos |
  |---|---|
  | Backend | 54 |
  | Escritorio | 44 |
  | Móvil | 45 |
  | Servicio ML | 8 |

- Plataformas: Windows, Linux, macOS, Android y web; iOS planificada.
