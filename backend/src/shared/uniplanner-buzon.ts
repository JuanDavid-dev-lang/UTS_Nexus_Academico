/**
 * Puente con UniPlanner: avisos en el buzón institucional de cada estudiante.
 */
import type { Aviso } from '../domains/uniplanner/message.js';
import {
  COLECCION_BUZON,
  aCampos,
  accessToken,
  avisarUnaVez,
  configurado,
  urlBase,
} from './uniplanner-cliente.js';

export type ResultadoEnvio =
  | { ok: true; id: string }
  | { ok: false; motivo: 'sin-configurar' | 'sin-token' | 'rechazado' | 'red' };

/**
 * Escribe un aviso en el buzón de una cuenta.
 *
 * `institutionId` llega como argumento y no de la configuración: es la clave
 * del perfil institucional de quien dicta la materia
 * (`Institucion.institutionId`), y en un despliegue con varias universidades no
 * hay una sola respuesta correcta que pudiera vivir en una variable.
 *
 * `sentAt` lo pone **el reloj de Nexus**, no el del servidor de Firestore: la
 * API REST solo sabe poner una marca de servidor dentro de un `commit` con
 * transformaciones, y aquí el que escribe es el propio autor del mensaje, así
 * que su reloj es la fecha del hecho. Importa que exista y no cuál sea, porque
 * el buzón se lee ordenado por ese campo y **Firestore deja fuera de una
 * consulta ordenada todo documento que no lo tenga**: un aviso sin `sentAt` se
 * escribiría sin error y no lo vería nadie nunca.
 *
 * Con `id`, el aviso tiene nombre fijo y **se escribe una sola vez**: si ya
 * existe, Firestore contesta 409 y eso cuenta como enviado. Es para los avisos
 * que dos procesos pueden disparar a la vez por el mismo hecho (la
 * verificación de un enlace).
 */
export async function escribirAviso(
  uid: string,
  institutionId: string,
  aviso: Aviso,
  id?: string,
): Promise<ResultadoEnvio> {
  if (!configurado()) {
    avisarUnaVez();
    return { ok: false, motivo: 'sin-configurar' };
  }

  const token = await accessToken();
  if (!token) return { ok: false, motivo: 'sin-token' };

  const documento = {
    type: aviso.type,
    source: 'nexus',
    institutionId,
    courseCode: aviso.courseCode,
    courseName: aviso.courseName,
    teacherName: aviso.teacherName,
    term: aviso.term,
    message: aviso.message,
    sentAt: new Date(),
    expiresAt: aviso.expiresAt,
    payload: aviso.payload,
  };

  const url =
    `${urlBase()}/users/${encodeURIComponent(uid)}/${COLECCION_BUZON}` +
    (id ? `?documentId=${encodeURIComponent(id)}` : '');

  try {
    const respuesta = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: aCampos(documento) }),
      signal: AbortSignal.timeout(15_000),
    });

    if (id && respuesta.status === 409) return { ok: true, id };
    if (!respuesta.ok) {
      console.warn(
        `[uniplanner] el buzón rechazó el aviso (${respuesta.status}): ${(await respuesta.text().catch(() => '')).slice(0, 200)}`,
      );
      return { ok: false, motivo: 'rechazado' };
    }

    const creado = (await respuesta.json()) as { name?: string };
    const nombre = creado.name ?? '';
    return { ok: true, id: nombre.slice(nombre.lastIndexOf('/') + 1) };
  } catch (err) {
    console.warn(
      '[uniplanner] fallo de red escribiendo el aviso:',
      err instanceof Error ? err.message : err,
    );
    return { ok: false, motivo: 'red' };
  }
}
