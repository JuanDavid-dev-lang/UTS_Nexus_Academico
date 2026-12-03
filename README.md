<div align="center">

<img src="desktop/src-tauri/icons/128x128@2x.png" alt="Logo de UTS Nexus Académico" width="120" />

# UTS Nexus Académico

### Notas, asistencia y riesgo académico en una sola plataforma

**Universitaria Tecnológica de Santander · Grupo CIAI**

[![Versión](https://img.shields.io/github/v/release/JuanDavid-dev-lang/UTS_Nexus_Academico?label=versi%C3%B3n&color=0B5D3B)](https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico/releases/latest)
[![Verificar](https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico/actions/workflows/verificar.yml/badge.svg)](https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico/actions/workflows/verificar.yml)
[![Licencia](https://img.shields.io/badge/licencia-PolyForm%20Noncommercial-CAD225)](LICENSE)

![Windows](https://img.shields.io/badge/Windows-0078D4?logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-000000?logo=apple&logoColor=white)
![Linux](https://img.shields.io/badge/Linux-FCC624?logo=linux&logoColor=black)
![Android](https://img.shields.io/badge/Android-34A853?logo=android&logoColor=white)
![Web](https://img.shields.io/badge/Web-4CC38A?logo=googlechrome&logoColor=white)

[**Descargar**](https://utsnexus.github.io) ·
[**Abrir en el navegador**](https://utsnexusweb.ciaiuts.com) ·
[**Documentación técnica**](docs/DOCUMENTACION_TECNICA.md) ·
[**Arquitectura**](docs/ARQUITECTURA.md) ·
[**Historia**](docs/HISTORIA.md)

</div>

---

UTS Nexus Académico reúne en un solo lugar el trabajo académico de un semestre:
**calificar, pasar lista, detectar a tiempo a quien se está quedando atrás y
entregar las actas oficiales**. Docencia, coordinación, secretaría y
administración trabajan desde el escritorio, el navegador o el teléfono. Un
servidor central calcula todas las cifras, así que en todas partes se ven las
mismas.

> [!IMPORTANT]
> **Regla de oro:** ningún cliente recalcula notas, asistencia ni riesgo. Todo lo
> calcula el backend; las aplicaciones solo lo muestran.

## Contenido

- [Qué hace](#qué-hace)
- [Plataformas](#plataformas)
- [Cómo funciona](#cómo-funciona)
- [Motor de calificaciones](#motor-de-calificaciones)
- [Roles](#roles)
- [Rubri](#rubri)
- [Inicio rápido](#inicio-rápido)
- [Tecnología](#tecnología)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Calidad](#calidad)
- [Seguridad](#seguridad)
- [Documentación](#documentación)
- [Contribuir](#contribuir)
- [Licencia](#licencia)

---

## Qué hace

<table>
<tr>
<td width="33%" valign="top">

**📝 Notas**

Planilla por cortes con trabajos, parciales y autoevaluación. Plantillas de
corte con pesos por nota. Importación desde Excel, foto o el reporte «Ver
Calificaciones» de Academusoft.

</td>
<td width="33%" valign="top">

**✅ Asistencia**

Lista por grupo ponderada por minutos reales. Asistencia por **QR** confirmada
desde UniPlanner, planillas fotografiadas, excusas y patrones de inasistencia.

</td>
<td width="33%" valign="top">

**📈 Riesgo académico**

Modelo de ML con explicación de cada alerta, alerta temprana por corte y
seguimiento de los estudiantes con episodios de acompañamiento.

</td>
</tr>
<tr>
<td valign="top">

**📄 Actas y reportes**

PDF y Excel institucionales con membrete, firmas y paginación. Consolidado por
carrera para coordinación. Fotografía inmutable al cerrar el semestre.

</td>
<td valign="top">

**📅 Agenda y avisos**

Horario semanal, eventos, entregas y recordatorios en el teléfono. Avisos
institucionales programados y notificaciones push.

</td>
<td valign="top">

**📶 Sin conexión**

Se califica y se pasa lista sin internet. Lo escrito queda en el equipo y sube
solo al volver la red, con su estado siempre a la vista.

</td>
</tr>
</table>

---

## Plataformas

| | Plataforma | Formato | Se actualiza |
|---|---|---|---|
| 🖥️ | **Windows** | Instalador NSIS o MSI | Sola, con firma verificada |
| 🍎 | **macOS** | `.dmg` universal (Intel y Apple Silicon) | Sola, con firma verificada |
| 🐧 | **Linux** | AppImage, `.deb`, `.rpm` | Sola, con firma verificada |
| 🤖 | **Android** | APK por procesador (~23 MB) | Desde la app |
| 🌐 | **Web** | [utsnexusweb.ciaiuts.com](https://utsnexusweb.ciaiuts.com), instalable en el iPhone | En cada despliegue |
| 📱 | iOS | Proyecto listo, pendiente de compilar | — |

Todas apuntan de fábrica al servidor de producción: se instalan y se inicia
sesión, sin configurar nada. Instrucciones por sistema en la
[guía de instalación](docs/GUIA_DE_INSTALACION.md#a-usar-la-plataforma-sin-instalar-el-repositorio).

---

## Cómo funciona

```mermaid
flowchart LR
  subgraph Clientes
    D["🖥️ Escritorio<br/>Tauri 2 + React 19"]
    W["🌐 Web<br/>mismo código"]
    M["📱 Móvil<br/>Flutter"]
  end
  API["⚙️ Backend<br/>Node + TypeScript<br/>REST + Socket.io"]
  DB[("🍃 MongoDB Atlas")]
  ML["🧠 Servicio ML<br/>FastAPI + scikit-learn"]
  UP[("🎓 UniPlanner<br/>app del estudiante")]

  D <--> API
  W <--> API
  M <--> API
  API --> DB
  API --> ML
  API <--> UP
```

- **Un backend** calcula notas, asistencia, riesgo y el semestre vigente, y
  decide qué puede ver cada persona.
- **Tres clientes** muestran esos datos y se mantienen al día en **tiempo real**:
  una nota puesta en el PC aparece en el teléfono sin recargar.
- **El servicio de ML** predice el riesgo con explicación y lee fotos y PDF. Si
  se cae, el backend vuelve a las reglas y lo dice.
- **UniPlanner**, la app del estudiante, recibe avisos de faltas y notas y
  confirma la asistencia por QR.

La arquitectura completa, con el recorrido de una petición y el modo sin
conexión, está en [**docs/ARQUITECTURA.md**](docs/ARQUITECTURA.md).

---

## Motor de calificaciones

<table>
<tr>
<th>Nota de un corte</th>
<th>Nota final</th>
<th>Asistencia</th>
</tr>
<tr>
<td valign="top">

| Componente | Peso |
|---|---|
| Trabajos | 30 % |
| Parciales | 60 % |
| Autoevaluación | 10 % |

</td>
<td valign="top">

| Corte | Peso |
|---|---|
| Corte 1 | 33 % |
| Corte 2 | 33 % |
| Corte 3 | 34 % |

</td>
<td valign="top">

```
minutos presentes
─────────────────
 minutos totales
```

Una clase de 3 h pesa el doble que una de 1 h 30.

</td>
</tr>
</table>

**Escala 0 – 5, aprueba con 3.0.** Dentro de un componente cada nota puede tener
su peso (un parcial teórico al 60 % y uno práctico al 40 %). Una falta
justificada no cuenta. El panel y el riesgo usan solo los cortes ya calificados,
para no marcar a nadie en rojo a mitad de semestre por un corte que aún no se
dicta.

| Riesgo | Cuándo |
|---|---|
| 🔴 **Alto** | Puntaje ≥ 60, asistencia < 60 % o promedio < 2.0 |
| 🟡 **Medio** | Puntaje ≥ 30, asistencia < 70 % o promedio < 3.0 |
| 🟢 **Bajo** | Ninguna de las anteriores |

Estas reglas viven en `backend/src/domains/` y las fijan pruebas: cambiar un peso
rompe una prueba en vez de cambiar notas en silencio.

---

## Roles

| Rol | Ve | Escribe |
|---|---|---|
| 🛡️ **Administración** | Todas las universidades | Todo: personal, periodos, avisos, modelo, auditoría |
| 🧭 **Coordinación** | Las carreras que tiene asignadas en su universidad | Dentro de ellas |
| 🗂️ **Secretaría** | Lo mismo que su coordinación | Nada: consulta y exporta |
| 👩‍🏫 **Docente** | Sus materias, grupos y estudiantes | Notas, asistencia y QR de lo suyo |
| 🎓 **Estudiante** | Su propio expediente | — |

Nada cruza de una universidad a otra ni de un docente a otro. El alcance se
decide en el servidor, nunca en el cliente. Detalle por cliente en
[`docs/PARIDAD_CLIENTES.md`](docs/PARIDAD_CLIENTES.md).

---

## Rubri

<table>
<tr>
<td align="center"><img src="flutter_app/assets/rubri/neutral.webp" width="80" alt="Rubri tranquilo" /><br/><sub>tranquilo</sub></td>
<td align="center"><img src="flutter_app/assets/rubri/happy.webp" width="80" alt="Rubri feliz" /><br/><sub>feliz</sub></td>
<td align="center"><img src="flutter_app/assets/rubri/sad.webp" width="80" alt="Rubri triste" /><br/><sub>triste</sub></td>
<td align="center"><img src="flutter_app/assets/rubri/offline.webp" width="80" alt="Rubri sin conexión" /><br/><sub>sin conexión</sub></td>
<td>

**Rubri** es la mascota y el asistente de la plataforma. Entiende preguntas en
español con un clasificador propio y responde respetando el alcance de quien
pregunta. No toca la base de datos ni entrena con datos reales. Más en
[`docs/RUBRI.md`](docs/RUBRI.md).

</td>
</tr>
</table>

---

## Inicio rápido

**Usar la plataforma:** descárgala desde [utsnexus.github.io](https://utsnexus.github.io)
o ábrela en [utsnexusweb.ciaiuts.com](https://utsnexusweb.ciaiuts.com).

**Desarrollar** (Node 24 y un clúster de MongoDB Atlas):

```powershell
git clone https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico.git
cd UTS_Nexus_Academico
copy backend\.env.example backend\.env      # MONGODB_URI, JWT_*, SEED_PASSWORD
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

`iniciar.ps1` instala, compila, siembra los datos de demo, levanta el backend en
`http://localhost:4000` y corre el smoke test. En Linux o macOS: `./iniciar.sh`.

| Parte | Comando | Dirección |
|---|---|---|
| Backend | `cd backend && npm run dev` | `localhost:4000` · Swagger en `/docs` |
| Escritorio (navegador) | `cd desktop && npm run dev` | `localhost:5183` |
| Escritorio (ventana nativa) | `cd desktop && npm run desktop:dev` | requiere Rust |
| Móvil | `cd flutter_app && flutter run` | emulador: `10.0.2.2:4000` |
| Servicio ML | `cd ml_service && uvicorn app.main:app --port 8100` | `localhost:8100` |

Requisitos, variables de entorno, servidor propio, cuentas de demo y solución de
problemas: [**docs/GUIA_DE_INSTALACION.md**](docs/GUIA_DE_INSTALACION.md).

---

## Tecnología

| Parte | Tecnologías |
|---|---|
| **Backend** | ![Node](https://img.shields.io/badge/Node-24-339933?logo=node.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white) ![Socket.io](https://img.shields.io/badge/Socket.io-010101?logo=socket.io&logoColor=white) · Mongoose, Zod, PDFKit, ExcelJS |
| **Base de datos** | ![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-47A248?logo=mongodb&logoColor=white) |
| **Escritorio y web** | ![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white) ![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black) ![Tailwind](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white) ![Rust](https://img.shields.io/badge/Rust-000000?logo=rust&logoColor=white) · TanStack Query, Zustand, Radix UI, ECharts |
| **Móvil** | ![Flutter](https://img.shields.io/badge/Flutter-02569B?logo=flutter&logoColor=white) ![Dart](https://img.shields.io/badge/Dart-0175C2?logo=dart&logoColor=white) · Riverpod, go_router, Dio |
| **ML y visión** | ![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?logo=scikitlearn&logoColor=white) · SHAP, OpenCV, RapidOCR |
| **Entrega** | ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?logo=githubactions&logoColor=white) ![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white) ![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?logo=cloudflare&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white) |

---

## Estructura del repositorio

```
UTS_Nexus_Academico/
├── backend/          ⚙️  API central: domains/ (reglas puras) · modules/ · models/ · shared/
├── desktop/          🖥️  Escritorio Tauri + React, y la versión web
├── flutter_app/      📱  App móvil Flutter
├── ml_service/       🧠  Riesgo con ML y lectura de fotos y PDF
├── deploy/           🚀  Instalación y actualización del servidor
├── docs/             📚  Documentación técnica, operativa e histórica
└── .github/          🔁  CI, publicación y registro de plataformas
```

Mapa completo y «¿dónde va algo nuevo?» en [**docs/ESTRUCTURA.md**](docs/ESTRUCTURA.md).

---

## Calidad

| Parte | Pruebas | Verificación |
|---|---:|---|
| Backend | **693** | `npm run lint` · `tsc --noEmit` · `npm test` |
| Escritorio y web | **354** | `npm run lint` · `npm run typecheck` · `npm test` |
| Móvil | **373** | `flutter analyze` · `flutter test` |
| Servicio ML | **77** | `pytest` |
| De extremo a extremo | E2E + QR | `npm run test:e2e` · `npm run test:e2e:qr` · `npm run smoke` |

Las pruebas fijan lo que se rompe sin avisar: el alcance de un docente, el mapa
de invalidación del tiempo real, el orden de la navegación móvil, el escape de
fórmulas en los Excel. El workflow **Verificar** corre todo en cada push.

---

## Seguridad

- Sesiones con **rotación de refresh token** y atadas al equipo: reutilizar un
  token robado revoca todas las sesiones.
- **Alcance decidido en el servidor**, también en las escrituras masivas y en los
  endpoints por id.
- **Lo importado se revisa antes de escribirse**; los archivos se aceptan por su
  firma real, no por su extensión.
- Límites de tasa por usuario y login que solo cuenta los intentos fallidos.
- Auditoría saneada al escribir y Excel protegidos contra fórmulas.
- Servicio de ML con secreto compartido; secretos nunca en el repositorio.

Qué falló, cómo se corrigió y **por qué existe cada defensa**:
[`docs/AUDITORIA_SEGURIDAD.md`](docs/AUDITORIA_SEGURIDAD.md). Léelo antes de
quitar una comprobación que parezca redundante.

---

## Documentación

<table>
<tr>
<td valign="top" width="50%">

**🧭 Empezar**
- [Documentación técnica](docs/DOCUMENTACION_TECNICA.md) — la puerta de entrada
- [Arquitectura](docs/ARQUITECTURA.md) — piezas, diagramas y decisiones
- [Estructura](docs/ESTRUCTURA.md) — mapa de carpetas
- [Historia](docs/HISTORIA.md) — de la v1 en Python a hoy
- [Guía de instalación](docs/GUIA_DE_INSTALACION.md) — instalar y configurar
- [API](docs/API.md) — endpoints, WebSocket y cálculos
- [Cómo abrir cada app](docs/COMO_ABRIR.md) · [Funcionamiento](docs/FUNCIONAMIENTO.md)
- 📄 [**Todo en PDF**](docs/pdf/NEX-DOC-00_Documentacion_completa.pdf) — volumen institucional de 55 páginas ([uno por documento](docs/pdf/))

**🛠️ Para el código**
- [`CLAUDE.md`](CLAUDE.md) — reglas vigentes y trampas conocidas
- [`DESIGN.md`](DESIGN.md) — sistema de diseño
- [Escritorio](desktop/README.md) · [Móvil](flutter_app/README.md) · [ML](ml_service/README.md)

</td>
<td valign="top" width="50%">

**⚙️ Operación**
- [Publicar una versión](docs/PUBLICAR_VERSION.md)
- [Despliegue en producción](docs/DESPLIEGUE_PRODUCCION.md)
- [Agenda y notificaciones](docs/AGENDA_Y_NOTIFICACIONES.md)
- [Cierre y administración](docs/CIERRE_Y_ADMINISTRACION.md)
- [UniPlanner](docs/UNIPLANNER.md) · [Rubri](docs/RUBRI.md)
- [Uso y privacidad](docs/USO_Y_PRIVACIDAD.md) · [Paridad de clientes](docs/PARIDAD_CLIENTES.md)

**🔍 Auditorías**
- [Seguridad](docs/AUDITORIA_SEGURIDAD.md) · [Rendimiento](docs/AUDITORIA_RENDIMIENTO.md) · [Recursos](docs/AUDITORIA_RECURSOS.md)
- [Revisión de estructura](docs/REVISION_ESTRUCTURA.md)

**📎 Histórico**
- [Arquitectura v2](docs/ARQUITECTURA_V2.md) · [Refactor](docs/REFACTOR.md)

</td>
</tr>
</table>

---

## Contribuir

1. Crea una rama corta que diga qué resuelve.
2. La lógica académica va en `backend/src/domains/`; ningún cliente recalcula.
3. Una ruta valida, autoriza, delega y responde: el acceso a modelos es del
   servicio del módulo.
4. Colores y tamaños salen de los tokens de `DESIGN.md`.
5. Añade pruebas para reglas, permisos, importaciones y contratos.
6. Ejecuta lint, tipos y pruebas de lo que tocaste.
7. Documenta en el mismo commit lo que cambie; la versión se sube con
   `node .github/scripts/subir-version.mjs`, nunca a mano.

Commits y documentación en español. No se aceptan cambios que abran el registro
administrativo, debiliten el alcance de los docentes, dupliquen estudiantes o
hagan opcional la revisión de una importación.

---

## Licencia

**PolyForm Noncommercial 1.0.0** — ver [`LICENSE`](LICENSE). Los derechos son de
la **Universitaria Tecnológica de Santander**; el desarrollo, del **Grupo CIAI**.

- ✅ **Se permite** usar, copiar, modificar y redistribuir para fines **no
  comerciales**: docencia, estudio, investigación e instituciones educativas,
  públicas o sin ánimo de lucro.
- ❌ **No se permite** venderlo, cobrar por él, ofrecerlo como servicio de pago ni
  incorporarlo a un producto comercial sin autorización de la UTS.
- ℹ️ Es *source-available*, no código abierto según la OSI: restringe el uso
  comercial.

Se entrega **sin garantía**. Los cálculos siguen el reglamento de la UTS, pero
la responsabilidad sobre las notas reportadas es de cada docente y de la
institución.

---

<div align="center">

<img src="desktop/src-tauri/icons/128x128.png" alt="" width="48" />

**Universitaria Tecnológica de Santander** · Bucaramanga, Colombia

<sub>Un backend · una base de datos · tres clientes · las mismas cifras en todas partes</sub>

</div>
