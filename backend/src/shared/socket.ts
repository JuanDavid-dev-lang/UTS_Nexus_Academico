import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { origenesPermitidos } from './env.js';
import { verifyAccessToken } from './jwt.js';

let io: Server | null = null;

type SocketUser = { id: string; role: string };

/**
 * Token del handshake: `auth.token` o cabecera `Authorization`.
 *
 * **No se acepta por query string.** Se aceptaba, y ningún cliente lo usaba:
 * los dos mandan `auth.token`. Lo que sí hacía era dejar la puerta abierta a
 * que alguien lo usara, y un token en la URL acaba escrito en el log de acceso
 * de cualquier proxy que haya en medio, en el historial de conexiones y en la
 * cabecera `Referer` de lo que se cargue después. Un token que se registra en
 * texto plano en tres sitios ya no es un secreto.
 */
function extractToken(socket: Socket): string | null {
  const authToken = (socket.handshake.auth as { token?: string })?.token;
  if (typeof authToken === 'string' && authToken) return authToken;
  const header = socket.handshake.headers?.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return null;
}

export function createSocketServer(server: HttpServer) {
  io = new Server(server, {
    // La misma lista que la API, resuelta con `origenesPermitidos()` y no con
    // `env.CLIENT_ORIGIN` en crudo. En producción esa variable es
    // obligatoriamente una lista separada por comas, así que pasarla tal cual
    // le daba a Socket.io la cadena literal "https://a,https://b" como si
    // fuera un único origen: no casaba con ninguna cabecera `Origin` y el
    // tiempo real quedaba caído sin un solo error que mencionara CORS.
    cors: { origin: origenesPermitidos(), credentials: true },
  });

  // Autenticación del handshake: solo clientes con token válido se conectan.
  io.use((socket, next) => {
    const token = extractToken(socket);
    if (!token) return next(new Error('unauthorized'));
    try {
      const payload = verifyAccessToken(token);
      (socket.data as { user?: SocketUser }).user = { id: payload.sub, role: payload.role };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', socket => {
    const user = (socket.data as { user?: SocketUser }).user;
    if (user) {
      // Cada usuario recibe solo lo suyo; los ADMIN/COORDINATOR además escuchan global.
      socket.join(`user:${user.id}`);
      socket.join(`role:${user.role}`);
    }
    socket.emit('sync:ready', { ok: true });
    socket.on('sync:ping', () => socket.emit('sync:pong', { ts: Date.now() }));
  });
}

/**
 * Salas que escuchan todo lo institucional.
 *
 * Secretaría entra aquí igual que coordinación: ve las mismas pantallas, así
 * que su caché caduca por las mismas razones. Dejarla fuera no le habría
 * cerrado nada —el 403 lo pone la API, no el socket— pero sí le habría dejado
 * listados desactualizados hasta que recargara a mano.
 */
const SALAS_ADMINISTRATIVAS = ['role:ADMIN', 'role:COORDINATOR', 'role:SECRETARY'];

/** Sincronización institucional para todas las salas autenticadas, nunca sockets anónimos. */
type OyenteDeSync = (payload: unknown) => void;
const oyentesDeSync: OyenteDeSync[] = [];

/**
 * Avisa dentro del proceso de cada `sync:update` que sale. Lo usa la caché de
 * `computeAcademicRecords()` para vaciarse cuando cambia una nota o una
 * asistencia: el mismo evento que hace a los clientes volver a pedir los datos
 * tiene que impedir que el servidor les conteste con los de hace un momento.
 */
export function alEmitirSync(oyente: OyenteDeSync): void {
  oyentesDeSync.push(oyente);
}

function avisarSync(event: string, payload: unknown): void {
  if (event !== 'sync:update') return;
  for (const oyente of oyentesDeSync) {
    try {
      oyente(payload);
    } catch {
      // Un oyente que falla no puede impedir que el evento llegue a los clientes.
    }
  }
}

export function emitSync(event: string, payload: unknown) {
  avisarSync(event, payload);
  io?.to('role:ADMIN')
    .to('role:COORDINATOR')
    .to('role:SECRETARY')
    .to('role:PROFESSOR')
    .to('role:STUDENT')
    .emit(event, payload);
}

/**
 * Emite solo a quien administra.
 *
 * Lo que únicamente ADMIN o COORDINATOR pueden leer no tiene por qué llegarle a
 * todos los docentes conectados: el oyente invalida su caché, pide el listado y
 * recibe un 403 —una petición inútil por cada docente conectado y por cada
 * cambio—. La cola de solicitudes de registro es exactamente eso.
 */
export function emitToAdmins(event: string, payload: unknown) {
  io?.to('role:ADMIN').to('role:COORDINATOR').to('role:SECRETARY').emit(event, payload);
}

/**
 * Emite **solo** a la sala de un usuario, sin copia a las salas
 * administrativas.
 *
 * Para lo que es personal: el contenido de una notificación. `emitToUser`
 * copia a administración, coordinación y secretaría —útil para que sus
 * pantallas refresquen—, y con `notification:new` eso hacía que una
 * coordinación de una universidad recibiera en su escritorio el aviso de
 * riesgo de un estudiante de otra, con su nombre dentro.
 */
export function emitSoloAUsuario(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

/** Emite un evento solo a un usuario concreto (y a admins/coordinadores). */
export function emitToUser(userId: string, event: string, payload: unknown) {
  avisarSync(event, payload);
  if (!io) return;
  io.to(`user:${userId}`).to(SALAS_ADMINISTRATIVAS).emit(event, payload);
}

/** Emite a varios usuarios (ej. un profesor y el estudiante afectado). */
export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  avisarSync(event, payload);
  if (!io) return;
  const rooms = [...new Set(userIds)].map(id => `user:${id}`);
  io.to(rooms).to(SALAS_ADMINISTRATIVAS).emit(event, payload);
}
