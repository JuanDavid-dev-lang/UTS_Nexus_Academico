/**
 * Puente con UniPlanner: enlaces de los estudiantes (buscar, verificar,
 * bloquear, asignar, liberar) y solicitudes de revisión.
 *
 * Todo pasa por el cliente REST de `uniplanner-cliente.ts`; aquí no hay estado.
 */
import {
  CAMPO_BLOQUEO,
  COLECCION_ENLACES,
  accessToken,
  borrarDocumento,
  avisarUnaVez,
  booleano,
  configurado,
  escribirCampos,
  fecha,
  raizDocumentos,
  texto,
  urlBase,
  type ValorFirestore,
} from './uniplanner-cliente.js';

/**
 * Cuántos enlaces se piden de una vez.
 *
 * `batchGet` acepta más, pero una lista de clase son treinta o cuarenta
 * estudiantes y trocear en cien deja el peor caso en una sola petición.
 */
const TAM_LOTE = 100;

export type EnlaceUniPlanner = {
  /** Cuenta de UniPlanner a la que escribir. */
  uid: string;
  /** Código con el que la persona se enlazó, ya normalizado. */
  studentCode: string;
  /** Si la institución confirmó que ese documento es de esa persona. */
  verified: boolean;
  /** Nombre completo que escribió la persona al enlazarse. Vacío en enlaces anteriores. */
  nombre: string;
  /** Resultado de la verificación automática, si ya pasó por ella. */
  estadoVerificacion: 'verified' | 'not_matched' | null;
  /**
   * Hasta cuándo no se puede soltar el enlace. Lo escribe Nexus al marcar
   * asistencia con él (`lockedUntil`); la app no puede tocarlo.
   */
  bloqueadoHasta: Date | null;
};

function enlaceDesde(campos: Record<string, ValorFirestore> | undefined): EnlaceUniPlanner | null {
  const uid = texto(campos, 'uid');
  if (!uid) return null;
  const estado = texto(campos, 'verificationStatus');
  return {
    uid,
    studentCode: texto(campos, 'studentCode'),
    verified: booleano(campos, 'verified'),
    nombre: texto(campos, 'fullName').slice(0, 120),
    estadoVerificacion: estado === 'verified' || estado === 'not_matched' ? estado : null,
    bloqueadoHasta: fecha(campos, CAMPO_BLOQUEO),
  };
}

/**
 * Enlaces que pidieron verificarse desde `desde`, en orden.
 *
 * UniPlanner sella `verificationRequestedAt` con la hora del servidor al crear
 * el enlace y cada vez que la persona corrige su nombre, así que leer por ese
 * campo trae **solo lo nuevo**: con miles de enlaces, cada pasada lee los que
 * cambiaron desde la anterior y ninguno más. `>=` y no `>` para no perder dos
 * del mismo instante; el llamador descarta los que ya vio.
 */
export async function leerEnlacesPorVerificar(
  desde: Date | null,
  limite = 200,
): Promise<{ ok: true; enlaces: (EnlaceUniPlanner & { id: string; pedidoEn: Date })[] } | { ok: false }> {
  if (!configurado()) {
    avisarUnaVez();
    return { ok: false };
  }
  const token = await accessToken();
  if (!token) return { ok: false };

  const consulta: Record<string, unknown> = {
    from: [{ collectionId: COLECCION_ENLACES }],
    orderBy: [{ field: { fieldPath: 'verificationRequestedAt' }, direction: 'ASCENDING' }],
    limit: limite,
  };
  if (desde) {
    consulta.where = {
      fieldFilter: {
        field: { fieldPath: 'verificationRequestedAt' },
        op: 'GREATER_THAN_OR_EQUAL',
        value: { timestampValue: desde.toISOString() },
      },
    };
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
        `[uniplanner] no se pudieron leer los enlaces por verificar (${respuesta.status}): ` +
          (await respuesta.text().catch(() => '')).slice(0, 200),
      );
      return { ok: false };
    }
    const filas = (await respuesta.json()) as {
      document?: { name?: string; fields?: Record<string, ValorFirestore> };
    }[];
    const enlaces: (EnlaceUniPlanner & { id: string; pedidoEn: Date })[] = [];
    for (const fila of filas) {
      const nombre = fila.document?.name ?? '';
      const enlace = enlaceDesde(fila.document?.fields);
      const pedidoEn = fecha(fila.document?.fields, 'verificationRequestedAt');
      if (!enlace || !pedidoEn) continue;
      enlaces.push({ ...enlace, id: nombre.slice(nombre.lastIndexOf('/') + 1), pedidoEn });
    }
    return { ok: true, enlaces };
  } catch (err) {
    console.warn('[uniplanner] fallo de red leyendo enlaces por verificar:', err instanceof Error ? err.message : err);
    return { ok: false };
  }
}

/**
 * Escribe el resultado de la verificación automática en un enlace.
 *
 * `verified` solo se pone, nunca se quita desde aquí: un enlace que la
 * institución verificó a mano no deja de estarlo porque la comprobación
 * automática no case (por ejemplo, un nombre que la universidad tiene mal
 * escrito). Quitarla es una acción de la pantalla de Vínculos.
 */
export async function escribirVerificacion(linkId: string, estado: 'verified' | 'not_matched'): Promise<boolean> {
  const ahora = new Date();
  return escribirCampos(
    `${COLECCION_ENLACES}/${linkId}`,
    estado === 'verified'
      ? { verified: true, verifiedAt: ahora, verificationStatus: estado, verificationCheckedAt: ahora }
      : { verificationStatus: estado, verificationCheckedAt: ahora },
    { soloSiExiste: true },
  );
}

/**
 * Los enlaces de una tanda de identificadores, por id.
 *
 * Devuelve un mapa para que el llamador no tenga que casar posiciones: los
 * documentos que no existen simplemente no aparecen, y eso es exactamente lo
 * que significa «este estudiante no tiene UniPlanner».
 */
export async function buscarEnlaces(ids: readonly string[]): Promise<Map<string, EnlaceUniPlanner>> {
  const encontrados = new Map<string, EnlaceUniPlanner>();
  const unicos = [...new Set(ids.filter(Boolean))];
  if (unicos.length === 0) return encontrados;

  if (!configurado()) {
    avisarUnaVez();
    return encontrados;
  }

  const token = await accessToken();
  if (!token) return encontrados;

  const url = `https://firestore.googleapis.com/v1/${raizDocumentos()}:batchGet`;

  for (let i = 0; i < unicos.length; i += TAM_LOTE) {
    const lote = unicos.slice(i, i + TAM_LOTE);
    try {
      const respuesta = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documents: lote.map((id) => `${raizDocumentos()}/${COLECCION_ENLACES}/${id}`),
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!respuesta.ok) {
        console.warn(
          `[uniplanner] batchGet respondió ${respuesta.status}: ${(await respuesta.text().catch(() => '')).slice(0, 200)}`,
        );
        continue;
      }

      const filas = (await respuesta.json()) as {
        found?: { name?: string; fields?: Record<string, ValorFirestore> };
      }[];

      for (const fila of filas) {
        const nombre = fila.found?.name;
        if (!nombre) continue;
        const id = nombre.slice(nombre.lastIndexOf('/') + 1);
        const enlace = enlaceDesde(fila.found?.fields);
        if (enlace) encontrados.set(id, enlace);
      }
    } catch (err) {
      console.warn(
        '[uniplanner] fallo leyendo enlaces:',
        err instanceof Error ? err.message : err,
      );
    }
  }

  return encontrados;
}

/** El enlace de un solo identificador, o `null`. */
export async function buscarEnlace(id: string): Promise<EnlaceUniPlanner | null> {
  return (await buscarEnlaces([id])).get(id) ?? null;
}

/**
 * Fija un enlace hasta `hasta`.
 *
 * Mientras la fecha no pase, las reglas de UniPlanner no dejan borrarlo: quien
 * marca asistencia con un documento no puede cambiarlo por el de un compañero,
 * marcar por él y volver al suyo.
 */
export async function bloquearEnlace(linkId: string, hasta: Date): Promise<boolean> {
  return escribirCampos(`${COLECCION_ENLACES}/${linkId}`, { [CAMPO_BLOQUEO]: hasta }, { soloSiExiste: true });
}

/**
 * Confirma —o retira la confirmación de— que un enlace es de quien lo tiene.
 *
 * Es lo que la app enseña como «Verificado». La app no puede escribirlo: lo
 * pone quien comprobó la matrícula con credenciales de servidor, y aquí eso es
 * la institución desde «Vínculos UniPlanner» (`vinculos.service.ts`).
 */
export async function marcarVerificacion(linkId: string, verificado: boolean): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_ENLACES}/${linkId}`,
    { verified: verificado, verifiedAt: verificado ? new Date() : null },
    { soloSiExiste: true },
  );
}

/** Colección donde el estudiante pide a su universidad que revise su enlace. */
const COLECCION_SOLICITUDES = 'link_requests';

/** Quita el bloqueo del semestre: el estudiante vuelve a poder cambiar su enlace. */
/**
 * Quita el bloqueo del semestre. **Borra** el campo en vez de dejarlo en
 * `null`: las reglas de UniPlanner comparan `lockedUntil <= request.time`, y
 * con `null` esa comparación falla y deniega, así que el enlace quedaba
 * imborrable para siempre justo cuando la institución lo había liberado.
 */
export async function desbloquearEnlace(linkId: string): Promise<boolean> {
  return escribirCampos(`${COLECCION_ENLACES}/${linkId}`, { [CAMPO_BLOQUEO]: undefined }, { soloSiExiste: true });
}

/**
 * Asigna un enlace a otra cuenta —la que la institución comprobó que es la
 * dueña del documento—, ya verificado y sin bloqueo.
 *
 * Se reescribe en vez de borrar para que no haya carrera: borrado, la cuenta
 * anterior podía reclamarlo otra vez antes que su dueño. Escrito con la cuenta
 * del dueño, las reglas de UniPlanner solo dejan tocarlo a él, y al volver a
 * enlazarse desde su app el lote actualiza este documento en vez de crearlo.
 */
export async function asignarEnlace(linkId: string, uid: string): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_ENLACES}/${linkId}`,
    { uid, verified: true, verifiedAt: new Date(), [CAMPO_BLOQUEO]: undefined },
    { soloSiExiste: true },
  );
}

/** Libera un documento: borra el enlace, sea de quien sea. */
export async function liberarEnlace(linkId: string): Promise<boolean> {
  return borrarDocumento(`${COLECCION_ENLACES}/${linkId}`);
}

/** Contesta la solicitud de un estudiante, que la ve en su app. */
export async function resolverSolicitudEnlace(
  uid: string,
  resolucion: { status: 'approved' | 'rejected'; action: string; message: string },
): Promise<boolean> {
  return escribirCampos(
    `${COLECCION_SOLICITUDES}/${encodeURIComponent(uid)}`,
    { ...resolucion, resolvedAt: new Date() },
    { soloSiExiste: true },
  );
}
