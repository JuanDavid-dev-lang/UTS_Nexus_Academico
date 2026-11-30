/**
 * Puente con UniPlanner: lee el enlace de un estudiante, le escribe en su
 * buzón y lee las marcas de la asistencia por QR.
 *
 * Este archivo solo reexporta; el código vive por responsabilidad:
 *  - `uniplanner-cliente.ts`: REST de Firestore, token y estado compartido.
 *  - `uniplanner-enlaces.ts`: enlaces y solicitudes de los estudiantes.
 *  - `uniplanner-buzon.ts`: avisos en el buzón institucional.
 *  - `uniplanner-qr.ts`: sesiones y marcas de la asistencia por QR.
 *
 * Contrato completo en `docs/UNIPLANNER.md`.
 */
export {
  configurado,
  consultarColeccion,
  leerDocumento,
  borrarDocumento,
  _reiniciarTokenParaPruebas,
  type DocumentoPlano,
} from './uniplanner-cliente.js';
export * from './uniplanner-enlaces.js';
export * from './uniplanner-buzon.js';
export * from './uniplanner-qr.js';
