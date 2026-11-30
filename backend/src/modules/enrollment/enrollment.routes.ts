import { Router } from 'express';
import multer from 'multer';
import { esExcel, excelAMatriz } from '../../shared/excel.js';
import { z } from 'zod';
import * as campo from '../../shared/validation.js';
import { identificar, requireRole } from '../../middlewares/auth.js';
import { acotarPorAlcance, dentroDelAlcanceDePrograma } from '../../domains/scope/program-scope.js';
import { auditChange } from '../../shared/audit.js';
import { emitToUser } from '../../shared/socket.js';
import { interpretarMatrizListado } from '../../domains/enrollment/import-roster.js';
import { exigirPeriodoAbierto } from '../../shared/period-guard.js';
import { assertUniqueStudentEmails } from '../students/student.service.js';
import { mlFetch } from '../../shared/ml-client.js';
import { ENTRADA_DE_ESCANER, exigirTipoReal, filtroPorMimetype } from '../../shared/uploads.js';
import { limiteLotes } from '../../middlewares/rate-limit.js';
import { reverificarEnSegundoPlano } from '../uniplanner/verificacion.service.js';
import {
  buscarGrupoVivo,
  buscarMatricula,
  existeEstudiante,
  listarMatriculas,
  matricularEnGrupo,
  matricularListado,
  retirarMatricula,
} from './enrollment.service.js';

/**
 * Tras matricular, se vuelve a comprobar el enlace de UniPlanner de esos
 * estudiantes: quien se enlazó antes de que su docente cargara el curso quedó
 * sin verificar, y ahora sí casa. Sin esperar: la respuesta no depende de otro
 * proyecto, y un fallo allí no deshace la matrícula.
 */
const reverificarEnlaces = reverificarEnSegundoPlano;

export const enrollmentRouter = Router();
enrollmentRouter.use(identificar);

/** En memoria: el archivo se reenvía al servicio de lectura y no se guarda. */
const subirArchivo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  // Ver el comentario de `attendance-scan.routes.ts`: sin filtro, lo que
  // llegara acababa dentro de los parsers nativos del servicio de visión.
  fileFilter: filtroPorMimetype(
    ENTRADA_DE_ESCANER,
    'Solo se aceptan fotos (JPG, PNG, WebP), PDF o una hoja de cálculo (.xls/.xlsx).',
  ),
});

/**
 * Verifica que el grupo sea del docente autenticado o, para coordinación, de
 * sus carreras. ADMIN, cualquiera. Fuera del alcance es 404, igual que al leer:
 * un 403 confirmaría que el grupo existe.
 */
async function assertGroupOwnership(req: any, groupId: string) {
  const group = await buscarGrupoVivo(groupId);
  if (!group) return { error: { status: 404, message: 'Grupo no encontrado' } };
  if (req.alcance && !dentroDelAlcanceDePrograma(req.alcance, 'groupIds', String(group._id))) {
    return { error: { status: 404, message: 'Grupo no encontrado' } };
  }
  if (req.user?.role === 'PROFESSOR' && String(group.professorId) !== req.user.id) {
    return { error: { status: 403, message: 'Grupo no asignado' } };
  }
  return { group };
}

// Matrículas de un grupo (o todas las del profesor).
enrollmentRouter.get('/', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    let filter: Record<string, unknown> = { deletedAt: null };
    if (req.user?.role === 'PROFESSOR') filter.professorId = req.user.id;
    // subjectId faltaba y los dos clientes lo mandan: sin él, la «lista de la
    // materia» eran las matrículas de TODAS las materias del docente, y sobre
    // esa lista se ofrecía capturar notas y asistencia de quien no cursa esta.
    if (req.query.subjectId) filter.subjectId = String(req.query.subjectId);
    if (req.query.groupId) filter.groupId = String(req.query.groupId);
    if (req.query.period) filter.period = String(req.query.period);
    // El alcance por programa va DESPUES de los filtros de la URL: pedir una
    // materia de otra carrera devuelve vacio, no sus matriculas.
    if (req.alcance && !req.alcance.total) {
      filter = acotarPorAlcance(filter, 'subjectId', req.alcance.subjectIds);
    }
    const pagina = campo.paginacionCon(2000).parse(req.query);
    const { skip, limit } = campo.saltoYTope(pagina);
    const [items, total] = await listarMatriculas(filter, { skip, limit });
    res.json(campo.respuestaPaginada(items, total, pagina));
  } catch (err) {
    next(err);
  }
});

// Matricular un estudiante existente en un grupo.
enrollmentRouter.post('/', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const body = z.object({ studentId: z.string(), groupId: z.string() }).parse(req.body);
    const owned = await assertGroupOwnership(req, body.groupId);
    if (owned.error) return res.status(owned.error.status).json({ ok: false, message: owned.error.message });
    const group = owned.group!;

    // El upsert creaba la matrícula aunque el estudiante no existiera: una
    // referencia colgante que ningún listado puede resolver después.
    const existe = await existeEstudiante(body.studentId);
    if (!existe) {
      return res.status(404).json({ ok: false, message: 'El estudiante no existe.' });
    }

    // La matrícula define quién sale en el acta: con el periodo cerrado, una
    // matrícula nueva añadiría un estudiante que la fotografía no contempla.
    await exigirPeriodoAbierto(String(group.period), 'enrollment');

    const item = await matricularEnGrupo(body.studentId, body.groupId, group);
    await auditChange({ actorId: req.user?.id, action: 'CREATE', entity: 'Matricula', entityId: item.id, after: item.toObject() });
    emitToUser(String(group.professorId), 'sync:update', { entity: 'enrollment', action: 'create', id: item.id });
    reverificarEnlaces([body.studentId]);
    res.status(201).json({ ok: true, item });
  } catch (err) {
    next(err);
  }
});

/**
 * Importación masiva: crea/actualiza estudiantes (por cédula) y los matricula en
 * el grupo. Orden de columnas esperado: cédula (code), nombres (fullName).
 */
/**
 * Lee un listado de estudiantes desde un PDF o una foto.
 *
 * Solo PROPONE. Devuelve las filas que se creyó leer, con su confianza, para
 * que el docente las revise y confirme con `POST /bulk`, que es el único que
 * escribe. Juntarlo en un paso sería peligroso de una forma que no se nota:
 * una cédula mal reconocida no da error, crea un estudiante que no existe y lo
 * matricula, y eso se descubre semanas después cuando alguien no aparece en el
 * consolidado.
 */
enrollmentRouter.post(
  '/import/scan',
  requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'),
  subirArchivo.single('file'),
  limiteLotes,
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ ok: false, message: 'Falta el archivo del listado.' });
      }

      // Igual que en el escáner de notas: la firma decide, no el nombre.
      const tipoReal = exigirTipoReal(req.file, ENTRADA_DE_ESCANER);

      const { groupId } = z.object({ groupId: z.string().min(1) }).parse(req.body);
      const owned = await assertGroupOwnership(req, groupId);
      if (owned.error) {
        return res.status(owned.error.status).json({ ok: false, message: owned.error.message });
      }

      if (esExcel(tipoReal)) {
        const lectura = interpretarMatrizListado(await excelAMatriz(req.file.buffer));
        return res.json({
          ok: true,
          origen: 'excel',
          avisos: lectura.avisos,
          filas: lectura.filas.map(fila => ({
            code: fila.cedula,
            fullName: fila.nombre,
            email: fila.correo || undefined,
            program: fila.programa || undefined,
            confianza: fila.confianza,
            avisos: fila.avisos,
          })),
        });
      }

      const formulario = new FormData();
      // Copia a Uint8Array: el Buffer de Node no satisface `BlobPart` porque su
      // memoria puede venir de un SharedArrayBuffer.
      const bytes = new Uint8Array(req.file.buffer);
      formulario.append('file', new Blob([bytes]), req.file.originalname || 'listado.pdf');

      let lectura: {
        origen: string;
        avisos: string[];
        filas: Array<{
          indice: number;
          cedula: string;
          nombre: string;
          correo: string;
          programa: string;
          confianza: number;
          avisos: string[];
        }>;
      };

      try {
        // Sin `Content-Type`: lo compone `fetch` con su boundary a partir del
        // FormData. `mlFetch` añade el secreto compartido del servicio.
        const respuesta = await mlFetch('/vision/roster', {
          method: 'POST',
          body: formulario,
          timeoutMs: 60_000,
        });

        if (!respuesta.ok) {
          const detalle = await respuesta.json().catch(() => ({ detail: '' }));
          const mensaje =
            typeof detalle?.detail === 'string' && detalle.detail
              ? detalle.detail
              : 'No se pudo interpretar el listado.';
          return res.status(respuesta.status === 503 ? 503 : 422).json({ ok: false, message: mensaje });
        }
        lectura = await respuesta.json();
      } catch (error) {
        // Sin servicio de lectura no hay nada que proponer. Se dice claro en vez
        // de devolver una lista vacía que parezca culpa del archivo.
        return res.status(503).json({
          ok: false,
          message:
            'El servicio de lectura no está disponible. ' +
            'Puedes pegar la lista como texto mientras tanto.',
          cause: error instanceof Error ? error.name : undefined,
        });
      }

      res.json({
        ok: true,
        origen: lectura.origen,
        avisos: lectura.avisos,
        // Se devuelve con los nombres que ya espera `POST /bulk`, para que
        // confirmar sea mandar de vuelta lo mismo que se revisó.
        filas: lectura.filas.map(fila => ({
          code: fila.cedula,
          fullName: fila.nombre,
          email: fila.correo || undefined,
          program: fila.programa || undefined,
          confianza: fila.confianza,
          avisos: fila.avisos,
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

enrollmentRouter.post('/bulk', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), limiteLotes, async (req, res, next) => {
  try {
    const body = z.object({
      groupId: z.string(),
      students: z.array(z.object({
        code: campo.documento,
        fullName: campo.nombrePersona,
        email: campo.correo.optional(),
        program: campo.linea.optional(),
      })).min(1).max(campo.TOPE_LOTE),
    }).parse(req.body);

    const owned = await assertGroupOwnership(req, body.groupId);
    if (owned.error) return res.status(owned.error.status).json({ ok: false, message: owned.error.message });
    const group = owned.group!;

    await exigirPeriodoAbierto(String(group.period), 'enrollment');

    await assertUniqueStudentEmails(body.students);

    const { estudianteIds, creados } = await matricularListado(body.students, group);
    const matriculados = estudianteIds.length;

    emitToUser(String(group.professorId), 'sync:update', { entity: 'enrollment', action: 'bulk', id: body.groupId });
    reverificarEnlaces(estudianteIds);
    // `creados` y `reutilizados` van en la respuesta porque ahora significan
    // cosas distintas: los reutilizados conservan el nombre que ya tenían, y el
    // docente tiene que poder ver que su listado no los renombró.
    res.status(201).json({
      ok: true,
      count: matriculados,
      creados,
      reutilizados: matriculados - creados,
    });
  } catch (err) {
    next(err);
  }
});

// Retirar (soft) una matrícula.
enrollmentRouter.delete('/:id', requireRole('ADMIN', 'PROFESSOR', 'COORDINATOR'), async (req, res, next) => {
  try {
    const before = await buscarMatricula(String(req.params.id));
    if (!before) return res.status(404).json({ ok: false, message: 'Not found' });
    if (req.user?.role === 'PROFESSOR' && String(before.professorId) !== req.user.id) {
      return res.status(403).json({ ok: false, message: 'Forbidden' });
    }
    if (req.alcance && !dentroDelAlcanceDePrograma(req.alcance, 'subjectIds', String(before.subjectId))) {
      return res.status(404).json({ ok: false, message: 'Not found' });
    }
    if (before.period) await exigirPeriodoAbierto(String(before.period), 'enrollment');
    await retirarMatricula(String(req.params.id));
    await auditChange({ actorId: req.user?.id, action: 'DELETE', entity: 'Matricula', entityId: String(before._id), before });
    emitToUser(String(before.professorId), 'sync:update', { entity: 'enrollment', action: 'delete', id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
