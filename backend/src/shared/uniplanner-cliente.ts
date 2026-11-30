/**
 * Cliente REST de Firestore para el puente con UniPlanner: configuración,
 * token de cuenta de servicio, codificación de valores y las llamadas
 * genéricas (escribir campos, consultar, leer y borrar documentos).
 *
 * **Aquí vive el único estado del módulo** (el token cacheado y su vuelo en
 * curso): los demás archivos `uniplanner-*.ts` lo usan y no guardan el suyo.
 *
 * **Sin dependencias nuevas.** UniPlanner vive en Firestore, y en vez de
 * arrastrar `firebase-admin` entero para dos llamadas, se firma la aserción de
 * la cuenta de servicio con `jsonwebtoken` —que ya está aquí por el login—, se
 * cambia por un access token en el endpoint OAuth de Google y se habla con la
 * API REST de Firestore. Es exactamente lo que hace `push.ts` con FCM.
 *
 * Un access token de cuenta de servicio **no pasa por las reglas de seguridad**
 * de Firestore: son para los SDK de cliente.
 *
 * Si no está configurado, todo es un no-op declarado: `configurado()` devuelve
 * `false`. Configuración en `backend/.env` — ver `docs/UNIPLANNER.md`.
 */
import jwt from 'jsonwebtoken';
import { env } from './env.js';

export const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const SCOPE = 'https://www.googleapis.com/auth/datastore';

/** Colección de nivel superior donde UniPlanner guarda los enlaces. */
export const COLECCION_ENLACES = 'institution_links';
/** Subcolección del buzón dentro de `users/{uid}`. */
export const COLECCION_BUZON = 'institutional_inbox';
/** Sesiones de asistencia por QR que Nexus publica. */
export const COLECCION_SESIONES = 'attendance_sessions';
/** Marcas de los estudiantes, dentro de cada sesión: `{sesion}/checkins/{uid}`. */
export const COLECCION_MARCAS = 'checkins';
/** Campo del enlace que dice hasta cuándo no se puede soltar. */
export const CAMPO_BLOQUEO = 'lockedUntil';

let avisadoSinConfigurar = false;

export function configurado(): boolean {
  return Boolean(
    env.UNIPLANNER_PROJECT_ID && env.UNIPLANNER_CLIENT_EMAIL && env.UNIPLANNER_PRIVATE_KEY,
  );
}

export function avisarUnaVez(): void {
  if (avisadoSinConfigurar) return;
  console.info(
    '[uniplanner] sin configurar: no se leen enlaces ni se escriben avisos en la app del estudiante.',
  );
  avisadoSinConfigurar = true;
}

// ── Token de acceso, cacheado ────────────────────────────────────────────────
let tokenCache: { valor: string; expiraEn: number } | null = null;
let tokenEnVuelo: Promise<string | null> | null = null;

async function pedirAccessToken(): Promise<string | null> {
  const ahora = Math.floor(Date.now() / 1000);

  let assertion: string;
  try {
    assertion = jwt.sign(
      {
        iss: env.UNIPLANNER_CLIENT_EMAIL,
        scope: SCOPE,
        aud: OAUTH_TOKEN_URL,
        iat: ahora,
        exp: ahora + 3600,
      },
      env.UNIPLANNER_PRIVATE_KEY,
      { algorithm: 'RS256' },
    );
  } catch (err) {
    // Clave mal pegada (los `\n` sin escapar es el caso habitual).
    console.error(
      '[uniplanner] no se pudo firmar la aserción:',
      err instanceof Error ? err.message : err,
    );
    return null;
  }

  try {
    const respuesta = await fetch(OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!respuesta.ok) {
      console.error(
        `[uniplanner] OAuth respondió ${respuesta.status}: ${await respuesta.text().catch(() => '')}`,
      );
      return null;
    }

    const datos = (await respuesta.json()) as { access_token?: string; expires_in?: number };
    if (!datos.access_token) return null;

    // Se renueva 5 min antes de caducar: una petición que sale justo en el
    // límite llegaría con el token ya muerto.
    tokenCache = {
      valor: datos.access_token,
      expiraEn: Date.now() + Math.max(60, (datos.expires_in ?? 3600) - 300) * 1000,
    };
    return datos.access_token;
  } catch (err) {
    console.error(
      '[uniplanner] no se pudo obtener el token:',
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}

export async function accessToken(): Promise<string | null> {
  if (tokenCache && tokenCache.expiraEn > Date.now()) return tokenCache.valor;
  // Un solo vuelo: cuarenta estudiantes de una lista no deben pedir cuarenta
  // tokens.
  tokenEnVuelo ??= pedirAccessToken().finally(() => {
    tokenEnVuelo = null;
  });
  return tokenEnVuelo;
}

// ── Codificación de valores de Firestore ─────────────────────────────────────
//
// La API REST no acepta JSON a secas: cada valor va etiquetado con su tipo.
// Es la parte aburrida de no usar el SDK, y la única.

export type ValorFirestore = Record<string, unknown>;

export function aValor(valor: unknown): ValorFirestore {
  if (valor === null || valor === undefined) return { nullValue: null };
  if (valor instanceof Date) return { timestampValue: valor.toISOString() };
  if (typeof valor === 'boolean') return { booleanValue: valor };
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) return { nullValue: null };
    // Un entero va como entero: en la app se lee con `is num`, así que las dos
    // formas valen, pero un `integerValue` no arrastra el error de coma
    // flotante de escribir 3 como 3.0000000000000004.
    return Number.isInteger(valor)
      ? { integerValue: String(valor) }
      : { doubleValue: valor };
  }
  if (typeof valor === 'string') return { stringValue: valor };
  if (Array.isArray(valor)) {
    return { arrayValue: { values: valor.map(aValor) } };
  }
  if (typeof valor === 'object') {
    return { mapValue: { fields: aCampos(valor as Record<string, unknown>) } };
  }
  return { stringValue: String(valor) };
}

export function aCampos(objeto: Record<string, unknown>): Record<string, ValorFirestore> {
  const campos: Record<string, ValorFirestore> = {};
  for (const [clave, valor] of Object.entries(objeto)) {
    // `undefined` se omite en vez de escribirse como null: un campo ausente y
    // un campo a null se leen distinto en la app.
    if (valor === undefined) continue;
    campos[clave] = aValor(valor);
  }
  return campos;
}

export function texto(campos: Record<string, ValorFirestore> | undefined, clave: string): string {
  const valor = campos?.[clave] as { stringValue?: unknown } | undefined;
  return typeof valor?.stringValue === 'string' ? valor.stringValue : '';
}

export function fecha(campos: Record<string, ValorFirestore> | undefined, clave: string): Date | null {
  const valor = campos?.[clave] as { timestampValue?: unknown } | undefined;
  if (typeof valor?.timestampValue !== 'string') return null;
  const instante = new Date(valor.timestampValue);
  return Number.isNaN(instante.getTime()) ? null : instante;
}

export function booleano(campos: Record<string, ValorFirestore> | undefined, clave: string): boolean {
  const valor = campos?.[clave] as { booleanValue?: unknown } | undefined;
  return valor?.booleanValue === true;
}

// ── Llamadas ─────────────────────────────────────────────────────────────────

export function raizDocumentos(): string {
  return `projects/${env.UNIPLANNER_PROJECT_ID}/databases/(default)/documents`;
}

export function urlBase(): string {
  return `https://firestore.googleapis.com/v1/${raizDocumentos()}`;
}

/**
 * Escribe los campos dados de un documento, sin tocar los demás.
 *
 * Con `soloSiExiste`, un documento que ya no está no se crea: contestar a una
 * marca que el estudiante borró, o fijar un enlace que se deshizo, dejaría un
 * documento huérfano con solo esos campos — y un enlace sin `uid` es un enlace
 * que nadie puede reclamar.
 */
export async function escribirCampos(
  ruta: string,
  campos: Record<string, unknown>,
  opciones: { soloSiExiste?: boolean } = {},
): Promise<boolean> {
  if (!configurado()) {
    avisarUnaVez();
    return false;
  }
  const token = await accessToken();
  if (!token) return false;

  const params = new URLSearchParams();
  for (const clave of Object.keys(campos)) params.append('updateMask.fieldPaths', clave);
  if (opciones.soloSiExiste) params.append('currentDocument.exists', 'true');

  try {
    const respuesta = await fetch(`${urlBase()}/${ruta}?${params.toString()}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      // Un campo `undefined` va en la máscara y `aCampos` lo deja fuera del
      // cuerpo: así Firestore lo **borra**. No es lo mismo que `null` para las
      // reglas de UniPlanner.
      body: JSON.stringify({ fields: aCampos(campos) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) {
      console.warn(
        `[uniplanner] no se pudo escribir ${ruta.split('/')[0]} (${respuesta.status}): ` +
          (await respuesta.text().catch(() => '')).slice(0, 200),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[uniplanner] fallo de red escribiendo:', err instanceof Error ? err.message : err);
    return false;
  }
}

/** Un valor de Firestore convertido a JavaScript. */
function aPlano(valor: ValorFirestore | undefined): unknown {
  if (!valor) return null;
  if ('stringValue' in valor) return valor.stringValue;
  if ('booleanValue' in valor) return valor.booleanValue;
  if ('integerValue' in valor) return Number(valor.integerValue);
  if ('doubleValue' in valor) return Number(valor.doubleValue);
  if ('timestampValue' in valor) {
    const fecha = new Date(String(valor.timestampValue));
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }
  if ('mapValue' in valor) {
    const campos = (valor.mapValue as { fields?: Record<string, ValorFirestore> }).fields ?? {};
    return Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, aPlano(v)]));
  }
  if ('arrayValue' in valor) {
    const valores = (valor.arrayValue as { values?: ValorFirestore[] }).values ?? [];
    return valores.map(aPlano);
  }
  return null;
}

export type DocumentoPlano = { id: string; nombre: string; datos: Record<string, unknown> };

export function documentoPlano(documento: { name?: string; fields?: Record<string, ValorFirestore> }): DocumentoPlano {
  const nombre = documento.name ?? '';
  return {
    id: nombre.slice(nombre.lastIndexOf('/') + 1),
    nombre,
    datos: Object.fromEntries(Object.entries(documento.fields ?? {}).map(([k, v]) => [k, aPlano(v)])),
  };
}

/**
 * Documentos de una colección de primer nivel con filtros de igualdad.
 *
 * Solo igualdades y ordenado por nombre del documento: con eso bastan los
 * índices de campo único que Firestore crea solo, y no hay que declarar ningún
 * índice compuesto en el proyecto de otra aplicación. La página siguiente se
 * pide con `despuesDe` (el `nombre` del último documento).
 */
export async function consultarColeccion(
  coleccion: 'institution_links' | 'link_requests',
  igualdades: Record<string, string | boolean>,
  opciones: { limite?: number; despuesDe?: string | null } = {},
): Promise<{ ok: true; documentos: DocumentoPlano[] } | { ok: false }> {
  if (!configurado()) {
    avisarUnaVez();
    return { ok: false };
  }
  const token = await accessToken();
  if (!token) return { ok: false };

  const filtros = Object.entries(igualdades).map(([campo, valor]) => ({
    fieldFilter: { field: { fieldPath: campo }, op: 'EQUAL', value: aValor(valor) },
  }));
  const consulta: Record<string, unknown> = {
    from: [{ collectionId: coleccion }],
    orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
    limit: Math.min(Math.max(opciones.limite ?? 50, 1), 200),
  };
  if (filtros.length === 1) consulta.where = filtros[0];
  if (filtros.length > 1) consulta.where = { compositeFilter: { op: 'AND', filters: filtros } };
  if (opciones.despuesDe) {
    consulta.startAt = { values: [{ referenceValue: opciones.despuesDe }], before: false };
  }

  try {
    const respuesta = await fetch(`${urlBase()}:runQuery`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: consulta }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!respuesta.ok) {
      console.warn(
        `[uniplanner] no se pudo consultar ${coleccion} (${respuesta.status}): ` +
          (await respuesta.text().catch(() => '')).slice(0, 200),
      );
      return { ok: false };
    }
    const filas = (await respuesta.json()) as {
      document?: { name?: string; fields?: Record<string, ValorFirestore> };
    }[];
    return { ok: true, documentos: filas.flatMap((f) => (f.document ? [documentoPlano(f.document)] : [])) };
  } catch (err) {
    console.warn('[uniplanner] fallo de red consultando:', err instanceof Error ? err.message : err);
    return { ok: false };
  }
}

/** Un documento por su ruta, o `null` si no existe (o no se pudo leer). */
export async function leerDocumento(
  ruta: string,
): Promise<{ ok: true; documento: DocumentoPlano | null } | { ok: false }> {
  if (!configurado()) {
    avisarUnaVez();
    return { ok: false };
  }
  const token = await accessToken();
  if (!token) return { ok: false };
  try {
    const respuesta = await fetch(`${urlBase()}/${ruta}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (respuesta.status === 404) return { ok: true, documento: null };
    if (!respuesta.ok) return { ok: false };
    return { ok: true, documento: documentoPlano((await respuesta.json()) as { name?: string; fields?: Record<string, ValorFirestore> }) };
  } catch {
    return { ok: false };
  }
}

/** Borra un documento. `true` también si ya no existía: el objetivo es que no esté. */
export async function borrarDocumento(ruta: string): Promise<boolean> {
  if (!configurado()) {
    avisarUnaVez();
    return false;
  }
  const token = await accessToken();
  if (!token) return false;
  try {
    const respuesta = await fetch(`${urlBase()}/${ruta}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    return respuesta.ok || respuesta.status === 404;
  } catch {
    return false;
  }
}

/** Para las pruebas: olvida el token cacheado. */
export function _reiniciarTokenParaPruebas(): void {
  tokenCache = null;
  tokenEnVuelo = null;
}
