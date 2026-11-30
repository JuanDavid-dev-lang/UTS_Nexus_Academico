/**
 * Asistencia por QR: abrir la clase, leer lo que escanean los estudiantes en
 * UniPlanner y escribir la asistencia sin que el docente toque nada.
 *
 * El recorrido de una marca:
 *
 *   1. El docente abre la sesión. Se leen de una vez los enlaces de UniPlanner
 *      de todos los matriculados —la misma lectura que la lista de clase— y la
 *      sesión se publica en Firestore.
 *   2. El estudiante escanea. UniPlanner crea `attendance_sessions/{id}/checkins/{uid}`
 *      con el texto del QR; sus reglas exigen que la marca sea de su cuenta y
 *      sellan la hora con la del servidor.
 *   3. El lector (`procesarSesionesAbiertas`, cada pocos segundos) trae lo nuevo
 *      y `domains/attendance/qr-session.ts` decide. Si vale, **no se escribe
 *      todavía**: se le contesta con una vista previa —su nombre y su documento
 *      como los tiene la universidad, la materia, el grupo— para que confirme
 *      que es él y que es su clase. Si ya estaba presente hoy, se le dice y no
 *      se escribe nada.
 *   4. Al confirmar, se escribe en `asistencias` con `origen: 'QR'` y se le
 *      contesta en la propia marca, que es lo que está mirando.
 *   5. Al cerrar —el docente o el reloj—, quien no escaneó o no confirmó y no
 *      tenía marca de ese día queda ausente. Lo que el docente ya había
 *      marcado a mano no se toca.
 *
 * **La identidad nunca la dice el teléfono.** La marca solo lleva el QR; quién
 * es sale de la cuenta que la creó y del mapa cuenta → estudiante que se armó
 * con los enlaces de los matriculados. Un estudiante está en varias materias y
 * tiene un solo enlace: aparece en el mapa de cada una de sus clases, y en el
 * de ninguna más.
 *
 * Este archivo es la entrada pública y solo reexporta; el código vive por
 * responsabilidad:
 *  - `attendance-qr-comun.ts`: tipos, error, cola por sesión y sesiones activas.
 *  - `attendance-qr-sesion.service.ts`: abrir la lista y consultarla.
 *  - `attendance-qr-confirmacion.service.ts`: leer marcas, confirmar y escribir.
 *  - `attendance-qr-cierre.service.ts`: cerrar y marcar ausentes.
 *  - `attendance-qr-lector.service.ts`: el lector periódico de sesiones abiertas.
 */
export { ErrorDeSesionQr } from './attendance-qr-comun.js';
export { abrirSesion, sesionesAbiertas, vistaDeSesion, qrVigente, type AbrirSesion } from './attendance-qr-sesion.service.js';
export { cerrarSesion } from './attendance-qr-cierre.service.js';
export { SEGUNDOS_ENTRE_LECTURAS, procesarSesionesAbiertas } from './attendance-qr-lector.service.js';
