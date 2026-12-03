# Guía de instalación y configuración

Cómo instalar UTS Nexus Académico para usarlo, para desarrollarlo o en un
servidor propio, y cómo configurarlo. Antes vivía en el README; se trasladó aquí
para que el README sea una portada.

- [A. Usar la plataforma](#a-usar-la-plataforma-sin-instalar-el-repositorio)
- [B. Desarrollo local](#b-desarrollo-local-windows)
- [C. Servidor propio](#c-servidor-propio)
- [Variables de entorno](#variables-de-entorno)
- [Credenciales de demo](#credenciales-de-demo)
- [Comandos útiles](#comandos-útiles)
- [Solución de problemas](#solución-de-problemas)

Hay **un servidor en producción funcionando** (`https://nexusback.ciaiuts.com`,
con la base en MongoDB Atlas) y las aplicaciones vienen apuntando a él de
fábrica. Eso cambia qué instalación te toca:

| Quiero… | Qué instalo | Sección |
|---|---|---|
| **Usar** la plataforma como docente, coordinación o secretaría | Solo la app, o la web | [A](#a-usar-la-plataforma-sin-instalar-el-repositorio) |
| **Desarrollar** o revisar el código | Node, y opcionalmente Rust / Flutter / Python | [B](#b-desarrollo-local-windows) |
| **Levantar mi propio servidor** | Linux con systemd, o Docker | [C](#c-servidor-propio) |

> No hace falta clonar el repositorio para usar la plataforma, y no hace falta
> levantar un servidor para desarrollar los clientes: apuntan al de producción
> mientras no se les diga otra cosa.

---

## A. Usar la plataforma (sin instalar el repositorio)

**En el navegador:** [utsnexusweb.ciaiuts.com](https://utsnexusweb.ciaiuts.com).
En el iPhone, Compartir → «Añadir a pantalla de inicio» la deja instalada como
una app.

**Como aplicación:**

1. Entra a la **página de descargas** ([utsnexus.github.io](https://utsnexus.github.io))
   o al [último Release](https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico/releases/latest).
2. Descarga el archivo de tu sistema:

   | Sistema | Archivo | Cómo se instala |
   |---|---|---|
   | Windows | `…-setup.exe` | Doble clic. |
   | macOS (Intel y Apple Silicon) | `….dmg` | Arrastra a Aplicaciones. La primera vez: Ajustes → Privacidad y seguridad → «Abrir igualmente». |
   | Debian, Ubuntu, Mint | `….deb` | `sudo apt install ./UTS*.deb` |
   | Fedora, openSUSE, RHEL, Rocky | `….rpm` | `sudo dnf install ./UTS*.rpm` |
   | Cualquier otra distribución | `instalar-uts-nexus.sh` o `….AppImage` | El script instala la AppImage en tu carpeta, con icono en el menú. |
   | Android | `…_arm64-v8a.apk` (o el universal) | El teléfono pedirá permiso para instalar desde el navegador; esa autorización la exige el sistema, no la app. |

3. Abre e inicia sesión. **No hay que escribir ninguna dirección de servidor.**

A partir de ahí las apps **se actualizan solas** desde GitHub Releases:
`Configuración → Actualizaciones` en el escritorio y `Ajustes → Actualizaciones`
en el móvil. El escritorio verifica la firma antes de instalar; el móvil elige
el APK de su procesador y lo entrega al instalador de Android.

### Linux: qué formato elegir, y dos cosas que conviene saber

**El `.deb` y el `.rpm` son unos pocos megabytes; la AppImage es bastante más
grande.** No es descuido: los paquetes nativos usan el WebKit que ya tiene el
sistema, y la AppImage lo lleva dentro. Eso es exactamente lo que la hace
funcionar en cualquier distribución.

Si tu distribución está en la tabla, el paquete nativo es mejor: pesa menos,
aparece en el menú de aplicaciones sin hacer nada y lo gestiona tu gestor de
paquetes. La AppImage es la respuesta a «mi distribución no está ahí».

- **Actualizar un `.deb` o un `.rpm` pide la contraseña de administrador**,
  porque instalan en `/usr`. La AppImage no la pide: se reemplaza a sí misma.
  La app avisa de esto en la pantalla de Actualizaciones antes de empezar.
- **La AppImage necesita FUSE 2**, que varias distribuciones ya no instalan por
  omisión. Si al ejecutarla dice `libfuse.so.2`:

  ```bash
  sudo apt install libfuse2t64     # Ubuntu 24.04+ (en 22.04: libfuse2)
  sudo dnf install fuse            # Fedora
  ```

  Y si no puedes instalar nada, se ejecuta igual sin FUSE:
  `./UTS*.AppImage --appimage-extract-and-run`. En ese modo la actualización
  automática no puede reemplazar el archivo —no hay uno solo que reemplazar— y
  la app lo dice en vez de fallar en silencio.

> **¿Ventana en blanco al abrir?** No debería pasar: la causa —una librería de
> wayland que la AppImage se llevaba dentro y tapaba a la del sistema— está
> corregida desde la 1.1.0. Si te ocurre con una AppImage anterior, descarga la
> última. Con tarjeta NVIDIA y driver propietario hay un caso distinto que la
> app detecta y evita sola; si aun así pasa, arráncala con
> `WEBKIT_DISABLE_COMPOSITING_MODE=1 uts-nexus-academico`.

> **¿Un aviso de que no hay llavero del sistema?** Este equipo no tiene
> gnome-keyring ni KWallet, así que la sesión se guarda cifrada en un archivo
> privado de tu carpeta personal. La app funciona igual; instalar
> `gnome-keyring` mejora la protección.

> El archivo que baja la página de descargas lleva en el nombre una versión
> anterior a la que trae dentro: el enlace de Dropbox apunta a un archivo fijo
> que el workflow sobrescribe en cada publicación. Es lo esperado — está
> explicado en [`PUBLICAR_VERSION.md`](PUBLICAR_VERSION.md) §1.3.

**¿A qué servidor se conectan?** A `https://nexusback.ciaiuts.com`, escrito en
`desktop/src/core/config/env.ts` y en `flutter_app/lib/core/config.dart`. ADMIN
puede cambiarlo sin recompilar: en el escritorio, `Configuración → Servidor`; en
el móvil, `Ajustes → Servidor`, que además **barre la red local** preguntando por
`/health` para encontrar un backend propio sin que nadie escriba una IP. La
pantalla de inicio de sesión también lo ofrece antes de entrar.

---

## B. Desarrollo local (Windows)

Solo el backend es obligatorio: cada pieza que falte degrada a algo utilizable,
y aquí se dice a qué.

### B.1 Requisitos

| Pieza | Versión | Hace falta para | Si no está |
|---|---|---|---|
| **Node.js** | **24** (npm 11) | El backend | Con npm 10 el `install` falla con «Missing: yaml»: el lockfile lo mantiene npm 11 |
| **MongoDB Atlas** | cualquier clúster | Guardar los datos | El backend arranca, no conecta, y todo sale vacío |
| Rust + VS Build Tools | estable | Compilar el `.exe` del escritorio | `npm run dev` abre la interfaz en el navegador, sin funciones nativas |
| Flutter SDK | la de `flutter_app/.flutter-version` | La app móvil | — |
| Python | 3.12 | `ml_service/`: riesgo con modelo y lectura de PDF y fotos | El backend usa el motor de reglas y lo declara en el campo `source` |
| Ollama | `llama3.1:8b` | El asistente conversacional | El asistente responde con el respaldo del servicio de ML |
| `mongod` local | 6+ | `npm run test:e2e` | Las demás pruebas no tocan la base |
| Docker | cualquiera | La pila local aislada (`docker-compose.local.yml`) | Se trabaja contra Atlas |

La base **es Atlas, no un Mongo local**: Atlas ya hace copias y replicación
mejor de lo que las haría una instancia suelta. El Mongo en contenedor de
`docker-compose.local.yml` es solo para probar en local sin tocar Atlas.

### B.2 Backend

```powershell
git clone https://github.com/JuanDavid-dev-lang/UTS_Nexus_Academico.git
cd UTS_Nexus_Academico
copy backend\.env.example backend\.env
```

Edita `backend/.env` y define como mínimo:

```ini
MONGODB_URI=mongodb+srv://<usuario>:<clave>@<cluster>.mongodb.net/uts_nexus
JWT_ACCESS_SECRET=<cadena larga y aleatoria>
JWT_REFRESH_SECRET=<otra distinta>
CLIENT_ORIGIN=*
# Contraseña fija de las cuentas de demostración. Sin ella el seed genera una
# al azar y la imprime UNA vez: cómodo en un servidor, incómodo aquí.
SEED_PASSWORD=<la que quieras>
```

Comprueba que no haya erratas —**un nombre mal escrito no da error: cae al valor
por defecto**— y arranca:

```powershell
cd backend; npm run check:env; cd ..
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

`iniciar.ps1` verifica Node, copia el `.env` si falta, instala dependencias,
compila TypeScript, siembra los datos de demo, levanta el servidor en una
ventana minimizada y corre el smoke test. Dos banderas para el día a día:

| Bandera | Para qué |
|---|---|
| `-SinSeed` | Arrancar sin volver a sembrar: conserva lo que ya hay en la base |
| `-SoloSmoke` | Probar contra un servidor que ya está arriba |

En Linux, macOS o Git Bash: `chmod +x iniciar.sh && ./iniciar.sh`.

| Qué | Producción | Local |
|---|---|---|
| API | `https://nexusback.ciaiuts.com/api/v1` | `http://localhost:4000/api/v1` |
| Swagger interactivo | `https://nexusback.ciaiuts.com/docs` | `http://localhost:4000/docs` |
| Sonda de salud | `https://nexusback.ciaiuts.com/health` | `http://localhost:4000/health` |

El backend escucha en `0.0.0.0`, no en `127.0.0.1`: es lo que permite que un
teléfono de la misma red lo alcance.

### B.3 Escritorio

```powershell
cd desktop
npm install
npm run dev            # interfaz en http://localhost:5183, sin Rust
```

`npm run dev` apunta al servidor de producción mientras no se le diga otra cosa.
Para trabajar contra el backend local, crea `desktop/.env.local`:

```ini
VITE_SERVER_URL=http://127.0.0.1:4000
```

`npm run dev` es un navegador: fuera de ADMIN se ve la **versión web
recortada**, y el backend la aplica igual. Para la aplicación completa,
`desktop:dev` o una cuenta ADMIN.

Con Rust instalado hay dos modos más:

```powershell
npm run desktop:dev      # ventana nativa con recarga en caliente
npm run desktop:build    # .exe + instaladores NSIS y MSI
```

Requisitos de compilación, solo la primera vez:

```powershell
winget install Rustlang.Rustup
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override `
  "--wait --passive --norestart --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.22621 --includeRecommended"
```

Lo compilado queda en `desktop/src-tauri/target/release/`, y depende del sistema
donde se compile: **Tauri no compila cruzado**.

| Artefacto | Sistema | Para qué |
|-----------|---------|----------|
| `bundle/nsis/…_x64-setup.exe` | Windows | Instalación normal (recomendado) |
| `bundle/msi/…_x64_en-US.msi` | Windows | Despliegue por política de dominio |
| `bundle/appimage/….AppImage` | Linux | Cualquier distribución, sin instalar |
| `bundle/deb/….deb` | Linux | Debian, Ubuntu, Mint |
| `bundle/rpm/….rpm` | Linux | Fedora, openSUSE, RHEL, Rocky |
| `bundle/macos/….app`, `bundle/dmg/….dmg` | macOS | Con `abrir_escritorio_mac.command` |
| `uts-nexus-academico` / `.exe` | todos | Ejecutar sin instalar (portable) |

**Para compilar en Linux** hacen falta las bibliotecas de desarrollo de WebKitGTK
y GTK:

```bash
# Debian, Ubuntu, Mint
sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev \
                 librsvg2-dev libxdo-dev libssl-dev libdbus-1-dev \
                 patchelf desktop-file-utils squashfs-tools build-essential

# Fedora
sudo dnf install webkit2gtk4.1-devel gtk3-devel libappindicator-gtk3-devel \
                 librsvg2-devel libxdo-devel openssl-devel dbus-devel \
                 patchelf desktop-file-utils squashfs-tools gcc gcc-c++ make

# Arch
sudo pacman -S webkit2gtk-4.1 gtk3 libappindicator-gtk3 librsvg xdotool \
               openssl dbus patchelf squashfs-tools base-devel
```

Dos de esas no son evidentes. `libdbus-1-dev` / `dbus-devel` lo pide `keyring`,
que en Linux habla con el llavero del sistema por D-Bus; sin él la compilación
falla con un mensaje que no nombra a `keyring`. Y `squashfs-tools` lo pide el
saneado de la AppImage — sin ese paso la AppImage compila y firma sin un solo
error, y **abre con la ventana en blanco**.

> **Lo que se publica se compila contra glibc 2.35** (contenedor `ubuntu:22.04`
> en CI): así el binario arranca en Debian 12, RHEL 9 y Mint 21. Compilando en
> un sistema más nuevo deja de arrancar en esas distribuciones, con un error que
> no menciona glibc. Para uso local da igual; para publicar, no.

Los lanzadores —`abrir_escritorio.bat` (Windows), `abrir_escritorio.sh` (Linux)
y `abrir_escritorio_mac.command` (macOS, doble clic en Finder)— abren el
ejecutable si existe, lo compilan si no, y **recompilan si el código cambió**:
abrir un binario viejo no da ningún error, solo enseña una versión anterior.

> Guía completa del cliente: [`desktop/README.md`](../desktop/README.md)

### B.4 Móvil

```bash
cd flutter_app
flutter pub get
flutter run
```

- **Emulador de Android**: el `localhost` del PC es `10.0.2.2` para el emulador,
  y el descubrimiento lo prueba solo.
- **Teléfono físico en la misma red**: `Ajustes → Servidor → Buscar` barre la
  subred —254 sondas en paralelo, unos 2 s— y se queda con quien responda
  `/health` como este backend. Si el router aísla los clientes inalámbricos,
  escribe `http://IP_DEL_PC:4000` a mano.
- `abrir_android.bat` hace lo mismo con un menú: abrir en Android Studio,
  ejecutar o generar el APK.

> Guía visual paso a paso: [`COMO_ABRIR.md`](COMO_ABRIR.md)

### B.5 Servicio de ML (opcional)

```powershell
cd ml_service
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --port 8100
```

Con `ML_ENABLED=1` y `ML_BASE_URL=http://127.0.0.1:8100` en `backend/.env`, el
riesgo pasa a calcularlo el modelo entrenado y se habilita la lectura de
listados en PDF y foto. **Si el servicio está caído no se rompe nada**: el
backend vuelve al motor de reglas y lo dice en el campo `source`.

### B.6 Asistente conversacional (opcional)

```powershell
ollama pull llama3.1:8b
```

Con Ollama en `http://localhost:11434` y `AI_ENABLED=1`, el asistente usa el
modelo local; sin él responde con el respaldo del servicio de ML.

---

## C. Servidor propio

### C.1 Como en producción (systemd + túnel)

Producción corre el backend como servicio **systemd** (`nexus-backend.service`,
usuario de sistema `nexus`, `Restart=always`) en `/srv/proyectos/nexus-backend`,
escuchando solo en `127.0.0.1:4000` y publicado por un **túnel de Cloudflare**.

```bash
./deploy/instalar.sh       # una vez: usuario, carpeta, plantilla .env y servicio
./deploy/actualizar.sh     # cada despliegue: sincroniza, compila, reinicia, comprueba /health
```

El `.env` del servidor se edita a mano (plantilla `deploy/.env.produccion.example`)
y `actualizar.sh` nunca lo sobrescribe. Lo que cambia respecto a uno local
—`NODE_ENV`, `HOST`, `TRUST_PROXY`, `CLIENT_ORIGIN`, `SMTP_*`— y por qué, está
en [`DESPLIEGUE_PRODUCCION.md`](DESPLIEGUE_PRODUCCION.md).

### C.2 Con Docker

```bash
docker compose up -d --build     # backend contra la base de backend/.env
```

`docker-compose.yml` lee `backend/.env` tal cual: con el de desarrollo es
**Atlas y las integraciones reales**, y el programador de tareas del contenedor
escanea y avisa sobre esos datos. Para probar sin tocar nada real, usa la pila
local aislada (ver [Comandos útiles](#comandos-útiles)).

> ⚠️ **El release de GitHub no actualiza el servidor.** Publicar una versión
> compila y sube los clientes; el servidor se queda donde estaba. Si la versión
> tocó `backend/`, las apps ya actualizadas pedirán rutas que el servidor
> todavía no tiene.

---

## Variables de entorno

Nombres exactos leídos por `backend/src/shared/env.ts`. Un nombre mal escrito no
da error: el backend cae silenciosamente al valor por defecto.

```env
# backend/.env

# Obligatoria. Sin ella el backend arranca pero no conecta a la base.
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/uts_nexus

# Secretos JWT. OJO: la variable es JWT_ACCESS_SECRET, no JWT_SECRET.
JWT_ACCESS_SECRET=tu_secreto_super_seguro
JWT_REFRESH_SECRET=otro_secreto_diferente
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=15d

PORT=4000

# Origen permitido por CORS. Para uso local con la app de escritorio, usa *.
CLIENT_ORIGIN=*

# 1 cuando hay un proxy inverso delante (Caddy, Nginx, un túnel). Activa
# `trust proxy`, que hace que el límite de intentos de login vea la IP real.
# NO la actives sin proxy delante: cualquiera podría inventarse su
# X-Forwarded-For y estrenar cupo en cada petición.
TRUST_PROXY=

# Devuelve el código de recuperación EN LA RESPUESTA de /auth/recovery/request,
# y solo además fuera de producción y sin SMTP configurado. Nunca en un servidor
# al que llegue nadie más.
ALLOW_DEV_RECOVERY_CODE=0

# Zona del campus (Colombia: -300). Mal puesta, todas las clases se desplazan.
CAMPUS_UTC_OFFSET_MIN=-300

# Tareas periódicas
JOBS_ENABLED=1                       # 0 apaga las tareas en esta instancia
RISK_SCAN_INTERVAL_MIN=30            # 0 = sin escaneo de riesgo
CLASS_REMINDER_INTERVAL_MIN=1
ACTIVITY_DUE_INTERVAL_MIN=15
ATTENDANCE_PATTERN_INTERVAL_MIN=0    # con varias instancias, actívalo en UNA
TELEMETRY_RETENTION_DAYS=90

# Base aislada para la suite E2E. Nunca un mongodb+srv: la suite borra la base.
E2E_MONGODB_URI=mongodb://127.0.0.1:27017

# Servicio de ML
ML_BASE_URL=http://127.0.0.1:8100
ML_ENABLED=1
ML_SHARED_SECRET=                    # obligatorio si el servicio sale de 127.0.0.1

# Asistente de IA local (Ollama)
AI_ENABLED=1
AI_BASE_URL=http://localhost:11434
AI_MODEL=llama3.1:8b
```

| Variable | Por defecto si falta | Consecuencia de omitirla |
|----------|---------------------|--------------------------|
| `MONGODB_URI` | `''` | **El backend no conecta a la base de datos** |
| `JWT_ACCESS_SECRET` | `dev-access` | Tokens firmados con un secreto público conocido (con `MONGODB_URI` puesta, el arranque lo rechaza) |
| `JWT_REFRESH_SECRET` | `dev-refresh` | Ídem para los refresh tokens |
| `CLIENT_ORIGIN` | `*` | Ninguna en local; obligatoria en producción |
| `RISK_SCAN_INTERVAL_MIN` | `0` | Sin escaneo automático de riesgo |
| `JOBS_ENABLED` | `1` | Las tareas corren; con varias instancias, un turno en la base evita duplicados |
| `ACTIVITY_DUE_INTERVAL_MIN` | `15` | Sin avisos de vencimiento de actividades |
| `ATTENDANCE_PATTERN_INTERVAL_MIN` | `0` | Sin detección de patrones de inasistencia |
| `TELEMETRY_RETENTION_DAYS` | `90` | Los errores resueltos no se purgan nunca |
| `FCM_*` | vacías | Sin push a Android (los recordatorios de clase siguen: son alarmas locales) |
| `UNIPLANNER_*` | vacías | Puente con UniPlanner apagado |
| `SMTP_*` | vacías | Sin correo; en producción el servidor no arranca sin `SMTP_HOST` |

`npm run check:env` avisa de cualquier variable que el backend no lea: casi
siempre es una errata en el nombre. Las trampas conocidas de cada variable están
en [`CLAUDE.md`](../CLAUDE.md), «Variables de entorno».

> ### CORS y la app de escritorio
>
> La app empaquetada **no se sirve desde `localhost`**, y su origen **cambia
> según el sistema**: `http://tauri.localhost` en Windows y Android,
> `tauri://localhost` en Linux, macOS e iOS. Esos orígenes **no hay que
> declararlos**: los añade el backend siempre (`ORIGENES_APP_ESCRITORIO`). Sí hay
> que declarar el de la web (`https://utsnexusweb.ciaiuts.com`).
>
> Si `CLIENT_ORIGIN` apunta a un puerto concreto equivocado, el login falla con
> un error de red que **no** dice «CORS». Para uso local, deja `CLIENT_ORIGIN=*`.
>
> ### El backend sí es visible en tu red local
>
> Sin `HOST`, Node escucha en **todas** las interfaces. Es lo que permite que el
> móvil se conecte desde el teléfono, y también que cualquiera en la misma Wi-Fi
> alcance la API. Todos los endpoints exigen JWT y `/health` no revela nada, pero
> no lo uses en una red pública sin cortafuegos. CORS solo lo aplican los
> navegadores: la autenticación es lo que protege la API.

---

## Credenciales de demo

Disponibles tras `npm run seed`. La contraseña sale de `SEED_PASSWORD`; sin esa
variable el seed genera una al azar y la muestra una sola vez al terminar.

| Rol | Email |
|-----|-------|
| Administrador | `admin@uts.edu.co` |
| Coordinación | `coordinador@uts.edu.co` |
| Secretaría | `secretaria@uts.edu.co` |
| Docente | `docente@uts.edu.co` |
| Estudiante | `estudiante@uts.edu.co` |

Coordinación y secretaría se siembran con dos programas asignados (Ingeniería de
Sistemas y Tecnología en Desarrollo de Sistemas Informáticos): ven solo los
grupos, docentes y estudiantes de esas dos carreras. Secretaría, además, no
puede modificar nada.

---

## Comandos útiles

```bash
# Desde /backend  (Node 24)
npm run check:env        # Verifica el .env sin imprimir secretos
npm run dev              # Servidor con recarga automática
npm run build            # Compilar TypeScript
npm start                # Servidor compilado
npm run seed             # Sembrar / resetear datos de demo
npm run smoke            # Smoke test (servidor arriba y sembrado)
npm test                 # Pruebas del dominio puro (Vitest)
npm run test:e2e         # Suite E2E sobre una base aislada
npm run test:e2e:qr      # E2E de la asistencia por QR (Firestore simulado)
npm run lint             # ESLint
npm run migrate:v3                   # simula; -- --aplicar escribe
npm run migrate:fechas-asistencia    # une asistencia duplicada por fecha
npm run migrate:nombres-estudiantes  # nombres en mayúsculas y solo letras
npm run migrate:indices              # repara índices distintos al modelo
npm run check:docentes-sin-ficha     # solo lectura

# Desde /desktop
npm run dev              # Interfaz en el navegador (no requiere Rust)
npm run desktop:dev      # Ventana nativa con recarga en caliente
npm run desktop:build    # Empaqueta para el sistema donde se ejecuta
npm run build:web        # Versión web (dist-web/)
npm run typecheck        # Tipos
npm run lint             # ESLint
npm test                 # Vitest

# Desde /flutter_app
flutter pub get
flutter run
flutter analyze
flutter test

# Desde /ml_service
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8100
.venv/bin/python -m pytest tests/

# Versión (nunca a mano)
node .github/scripts/subir-version.mjs patch     # o minor | major | X.Y.Z
node .github/scripts/subir-version.mjs --check

# Docker — pila local aislada (MongoDB propio, sin Atlas ni integraciones)
cp backend/.env.docker.example backend/.env.docker   # y rellenar los secretos
docker compose -f docker-compose.local.yml up -d --build
docker compose -f docker-compose.local.yml exec api node dist/scripts/seed.js
docker compose -f docker-compose.local.yml --profile ml up -d --build   # con ML
```

---

## Solución de problemas

| Síntoma | Causa habitual | Solución |
|---|---|---|
| Backend inicia pero no hay datos | `MONGODB_URI` ausente o inaccesible | `npm run check:env` y revisa la allowlist de Atlas |
| Login de escritorio da «error de red» | CORS | En local `CLIENT_ORIGIN=*`; en producción declara los orígenes exactos (el de la web incluido) |
| Móvil no encuentra servidor | Aislamiento Wi-Fi o cortafuegos | Permite el puerto 4000 y escribe `http://IP_DEL_PC:4000` |
| Horarios corridos cinco horas | Zona del campus mal puesta | `CAMPUS_UTC_OFFSET_MIN=-300` para Colombia |
| Rubri aparece sin conexión | FastAPI u Ollama detenido | Inicia FastAPI en 8100; Ollama es opcional para el clasificador |
| El modelo de Ollama no está listo | Modelo no descargado | `ollama pull llama3.1:8b` o cambia `AI_MODEL` |
| `.xls` no abre | Formato binario legado | Guárdalo como `.xlsx` o `.csv` |
| Push no llega con la app cerrada | FCM no configurado | Define `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` y `FCM_PRIVATE_KEY` |
| Recuperación no envía correo | SMTP apagado | Configura las variables SMTP; en desarrollo sin SMTP revisa `devCode` |
| Coordinación ve toda la institución | Cuenta sin carreras asignadas | Asígnalas en **Personal**: sin ninguna, el alcance es la institución completa a propósito |
| Coordinación no ve una materia suya | La materia no declara programa | Márcaselo en Materias; mientras tanto se deduce del docente y se marca con `*` |
| «Tu perfil es de consulta» al guardar | La cuenta es de secretaría | Es lo esperado: secretaría ve y exporta, no modifica |
| La app no ofrece la versión nueva | No se subió el número | `node .github/scripts/subir-version.mjs patch` y empujar la etiqueta — [`PUBLICAR_VERSION.md`](PUBLICAR_VERSION.md) §3.1 |
| Solo una plataforma deja de actualizar | Su clave falta en `latest.json` | Lo detecta `componer-manifiesto.mjs`; si ya pasó, republica la etiqueta |
| La AppImage no abre: `libfuse.so.2` | La distribución no instala FUSE 2 | `sudo apt install libfuse2t64` / `sudo dnf install fuse`, o `--appimage-extract-and-run` |
| Ventana en blanco con la AppImage | `libwayland-client.so.0` empaquetada | Corregido desde la 1.1.0 (`sanear-appimage.mjs`); descarga la última |
| Ventana en blanco con NVIDIA propietario | WebKitGTK y su renderizador DMABUF | La app lo evita sola; si persiste, `WEBKIT_DISABLE_COMPOSITING_MODE=1` |
| Las apps actualizadas fallan contra el servidor | El release no actualiza el servidor | `./deploy/actualizar.sh` |
| `npm install` falla con «Missing: yaml» | Node 22 (npm 10) | Usa Node 24 |
