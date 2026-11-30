/**
 * Puente con UniPlanner: asistencia por QR. Publica la sesión, lee las marcas
 * de los estudiantes y las contesta.
 *
 * Las marcas son **lo único que viaja de UniPlanner hacia aquí**, y con forma
 * fija: el texto del QR, un identificador del teléfono y la hora que sella
 * Firestore. Nada de lo que el estudiante guarda en su app tiene por dónde
 * llegar (`docs/UNIPLANNER.md` §8).
 */
import {
  COLECCION_MARCAS,
  COLECCION_SESIONES,
  accessToken,
  avisarUnaVez,
  configurado,
  escribirCampos,
  fecha,
  texto,
  urlBase,
  type ValorFirestore,
} from './uniplanner-cliente.js';

export type SesionPublicada = {
  institutionId: string;
  courseCode: string;
  courseName: string;
  group: string;
  teacherName: string;
  term: string;
  startsAt: Date;
  closesAt: Date;
};

/**
 * Publica una sesión para que UniPlanner la encuentre al escanear.
 *
 * Es lo que las reglas de allí consultan antes de dejar crear una marca: sin
 * sesión abierta, la marca ni se escribe. Y es de donde la app saca el nombre
 * de la materia y del docente, que no caben en el QR sin volverlo ilegible
 * desde el fondo del salón.
 */
export async function publicarSesion(id: string, sesion: SesionPublicada): Promise<boolean> {
  return escribirCampos(`${COLECCION_SESIONES}/${id}`, {
    source: 'nexus',
    ...sesion,
    open: true,
    closedAt: null,
  });
}

/** Marca la sesión como cerrada: desde aquí las reglas no admiten marcas nuevas. */
export async function cerrarSesionPublicada(id: string, cerradaEn: Date): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_SESIONES}/${id}`,
    { open: false, closedAt: cerradaEn },
    { soloSiExiste: true },
  );
}

export type MarcaLeida = {
  uid: string;
  qr: string;
  deviceId: string;
  /** `request.time` de Firestore: las reglas exigen que `createdAt` sea eso. */
  creadaEn: Date;
  /** Cuándo pulsó «Confirmar». También la pone el servidor de Firestore. */
  confirmadaEn: Date | null;
};

/**
 * Las marcas de una sesión desde `desde` (incluido), ordenadas por `campo`.
 *
 * Con `createdAt` trae las marcas nuevas; con `confirmedAt`, las que se
 * acaban de confirmar. Son dos consultas porque confirmar es una edición de un
 * documento que ya existía, y una consulta por fecha de creación no vuelve a
 * verlo.
 *
 * `>=` y no `>`: dos marcas con el mismo sello no son imposibles, y con `>` la
 * segunda se perdería si la anterior lectura se cortó justo entre las dos. El
 * llamador descarta las que ya procesó.
 *
 * Filtro y orden van sobre el mismo campo de una subcolección, así que basta
 * el índice de campo único que Firestore crea solo: no hace falta declarar un
 * índice compuesto en el proyecto de UniPlanner.
 */
export async function leerMarcas(
  sesionId: string,
  desde: Date | null,
  campo: 'createdAt' | 'confirmedAt' = 'createdAt',
  limite = 200,
): Promise<{ ok: true; marcas: MarcaLeida[] } | { ok: false }> {
  if (!configurado()) {
    avisarUnaVez();
    return { ok: false };
  }
  const token = await accessToken();
  if (!token) return { ok: false };

  const consulta: Record<string, unknown> = {
    from: [{ collectionId: COLECCION_MARCAS }],
    orderBy: [{ field: { fieldPath: campo }, direction: 'ASCENDING' }],
    limit: limite,
  };
  if (desde) {
    consulta.where = {
      fieldFilter: {
        field: { fieldPath: campo },
        op: 'GREATER_THAN_OR_EQUAL',
        value: { timestampValue: desde.toISOString() },
      },
    };
  }

  try {
    const respuesta = await fetch(`${urlBase()}/${COLECCION_SESIONES}/${sesionId}:runQuery`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: consulta }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) {
      console.warn(
        `[uniplanner] no se pudieron leer las marcas (${respuesta.status}): ` +
          (await respuesta.text().catch(() => '')).slice(0, 200),
      );
      return { ok: false };
    }

    const filas = (await respuesta.json()) as {
      document?: { name?: string; fields?: Record<string, ValorFirestore> };
    }[];

    const marcas: MarcaLeida[] = [];
    for (const fila of filas) {
      const campos = fila.document?.fields;
      const nombre = fila.document?.name ?? '';
      const creadaEn = fecha(campos, 'createdAt');
      // El `uid` es el nombre del documento: las reglas exigen que coincida con
      // el campo y con quien la crea. Si no coinciden, no es una marca de nadie.
      const uid = nombre.slice(nombre.lastIndexOf('/') + 1);
      if (!campos || !creadaEn || !uid || texto(campos, 'uid') !== uid) continue;
      marcas.push({
        uid,
        qr: texto(campos, 'qr').slice(0, 256),
        deviceId: texto(campos, 'deviceId').slice(0, 64),
        creadaEn,
        confirmadaEn: fecha(campos, 'confirmedAt'),
      });
    }
    return { ok: true, marcas };
  } catch (err) {
    console.warn('[uniplanner] fallo de red leyendo marcas:', err instanceof Error ? err.message : err);
    return { ok: false };
  }
}

export type RespuestaMarca = {
  status: 'accepted' | 'rejected';
  /** Código del motivo, para que la app lo traduzca. */
  reason: string | null;
  /** El mismo motivo en español, por si la app no conoce el código. */
  message: string;
};

/**
 * Contesta en la propia marca, que es lo que el estudiante está mirando.
 *
 * Nexus escribe con la cuenta de servicio, que no pasa por las reglas: la app
 * no puede escribir `status`, así que una marca que dice «aceptada» solo pudo
 * escribirla este servidor.
 */
export async function responderMarca(
  sesionId: string,
  uid: string,
  respuesta: RespuestaMarca,
): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_SESIONES}/${sesionId}/${COLECCION_MARCAS}/${encodeURIComponent(uid)}`,
    { ...respuesta, stage: 'done', processedAt: new Date() },
    { soloSiExiste: true },
  );
}

export type VistaPrevia = {
  /** Nombre del estudiante tal y como lo tiene la universidad. */
  studentName: string;
  /** Documento con todo menos los cuatro últimos caracteres tapados. */
  studentDocument: string;
  courseName: string;
  courseCode: string;
  group: string;
  startTime: string;
  teacherName: string;
};

/**
 * Le enseña a la persona quién es para la universidad y en qué clase va a
 * quedar presente, **antes** de registrar nada.
 *
 * Solo la ve ella: la marca vive bajo su uid y las reglas no dejan leerla a
 * nadie más. Con `stage: 'preview'` la app le ofrece confirmar; hasta que lo
 * haga, no se escribe ninguna asistencia.
 */
export async function responderVistaPrevia(
  sesionId: string,
  uid: string,
  vista: VistaPrevia,
): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_SESIONES}/${sesionId}/${COLECCION_MARCAS}/${encodeURIComponent(uid)}`,
    { stage: 'preview', preview: vista, previewAt: new Date() },
    { soloSiExiste: true },
  );
}

