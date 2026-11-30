import type { Types } from 'mongoose';
import { EnrollmentModel } from '../../models/enrollment.model.js';
import { GroupModel } from '../../models/group.model.js';
import { StudentModel } from '../../models/student.model.js';

/**
 * Acceso a datos de matrículas. La ruta decide el alcance (docente, programa) y
 * entrega los filtros ya acotados: aquí solo se consulta y se escribe.
 */

/** Grupo vivo por id, sin comprobar de quién es: eso lo decide la ruta. */
export function buscarGrupoVivo(groupId: string) {
  return GroupModel.findOne({ _id: groupId, deletedAt: null }).lean();
}

/** Una página de matrículas y el total que casa con el filtro. */
export async function listarMatriculas(
  filtro: Record<string, unknown>,
  { skip, limit }: { skip: number; limit: number },
) {
  return Promise.all([
    // Sin populate: ningún cliente usa la identidad incrustada —los dos la
    // reducían al id y cruzaban nombres con /students— y el objeto poblado
    // es justo la forma que los rompió. Ids planos es lo que toda versión
    // instalada entiende.
    EnrollmentModel.find(filtro)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    EnrollmentModel.countDocuments(filtro),
  ]);
}

/** ¿Existe el estudiante (no borrado)? */
export function existeEstudiante(studentId: string) {
  return StudentModel.exists({ _id: studentId, deletedAt: null });
}

/** Grupo mínimo que hace falta para crear una matrícula. */
interface GrupoDeMatricula {
  _id: Types.ObjectId;
  subjectId: Types.ObjectId;
  professorId: Types.ObjectId;
  period: string;
}

/** Matricula (upsert) a un estudiante existente en el grupo. */
export function matricularEnGrupo(studentId: string, groupId: string, group: GrupoDeMatricula) {
  return EnrollmentModel.findOneAndUpdate(
    { studentId, groupId, period: group.period },
    {
      $set: { enrollmentStatus: 'ACTIVE' },
      $setOnInsert: {
        studentId,
        groupId,
        subjectId: group.subjectId,
        professorId: group.professorId,
        period: group.period,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export interface FilaDeListado {
  code: string;
  fullName: string;
  email?: string | undefined;
  program?: string | undefined;
}

/**
 * Alta del listado en cuatro consultas, no en dos por estudiante.
 *
 * Esta es la ruta de "importar la lista de mi grupo", la más usada de todo
 * el módulo, y hacía un `findOneAndUpdate` de Estudiante más otro de
 * Matrícula por cada fila, encadenados. Un grupo de 40 eran 80 viajes en
 * serie; un listado de programa entero se pasaba del minuto y el docente
 * no sabía si había funcionado.
 *
 * Van en dos pasos porque el segundo depende del primero: la matrícula
 * necesita el `_id` del estudiante, y para los que se acaban de crear ese
 * id no existía antes del `bulkWrite`.
 */
export async function matricularListado(
  students: FilaDeListado[],
  group: GrupoDeMatricula,
): Promise<{ estudianteIds: string[]; creados: number }> {
  const codigos = [...new Set(students.map(row => row.code))];

  /**
   * Un listado importado **crea** expedientes; no reescribe los que ya
   * existen.
   *
   * Antes el `$set` llevaba `fullName` y `email`, así que importar una lista
   * pisaba la identidad de cualquier estudiante cuya cédula apareciera en
   * ella. Dos problemas en uno:
   *
   *  - **De seguridad**: la cédula es la clave del upsert y el directorio
   *    global (`GET /students/search`) la entrega a cualquier docente, así
   *    que bastaba meter cédulas ajenas en el listado de un grupo propio
   *    para renombrar a estudiantes de otras carreras.
   *  - **De datos**: esta ruta recibe lo que salió de un OCR o de un pegado.
   *    Un nombre mal leído sobre una cédula correcta no da error — renombra
   *    en silencio a una persona real, y eso aparece semanas después en un
   *    acta.
   *
   * Todo lo identitario vive ahora en `$setOnInsert`. Corregir el nombre de
   * alguien que ya existe se hace por su ficha (`PATCH /students/:id`), que
   * sí comprueba el alcance y queda en la auditoría.
   */
  const yaExistian = new Set(
    (await StudentModel.find({ code: { $in: codigos }, deletedAt: null }).select('code').lean()).map(
      doc => String(doc.code),
    ),
  );

  await StudentModel.bulkWrite(
    students.map(row => ({
      updateOne: {
        filter: { code: row.code, deletedAt: null },
        update: {
          // Sin `academicHistory`: es un array del esquema, Mongoose lo
          // entrega como `[]` al leer aunque el documento no lo traiga, y
          // declararlo aquí rompe el tipado de `bulkWrite`.
          //
          // `attendanceRate`/`academicPerformance` sí van explícitos: a
          // diferencia de `findOneAndUpdate({ setDefaultsOnInsert: true })`,
          // `bulkWrite` no aplica los valores por defecto del esquema al
          // insertar. Sin esto, un estudiante dado de alta por esta ruta
          // quedaba sin esos dos campos (`undefined`, no `0`), a diferencia
          // de uno creado por `POST /students/bulk`.
          $setOnInsert: {
            code: row.code,
            fullName: row.fullName,
            email: row.email ?? null,
            program: row.program ?? 'UTS',
            attendanceRate: 0,
            academicPerformance: 0,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  const estudiantes = await StudentModel.find({ code: { $in: codigos }, deletedAt: null })
    .select('_id code')
    .lean();
  const creados = estudiantes.filter(e => !yaExistian.has(String(e.code))).length;

  await EnrollmentModel.bulkWrite(
    estudiantes.map(estudiante => ({
      updateOne: {
        filter: { studentId: estudiante._id, groupId: group._id, period: group.period },
        update: {
          $set: { enrollmentStatus: 'ACTIVE', deletedAt: null },
          $setOnInsert: {
            studentId: estudiante._id,
            groupId: group._id,
            subjectId: group.subjectId,
            professorId: group.professorId,
            period: group.period,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  return { estudianteIds: estudiantes.map(e => String(e._id)), creados };
}

export function buscarMatricula(id: string) {
  return EnrollmentModel.findById(id).lean();
}

/** Retiro lógico de una matrícula. */
export function retirarMatricula(id: string) {
  return EnrollmentModel.updateOne(
    { _id: id },
    { $set: { deletedAt: new Date(), enrollmentStatus: 'WITHDRAWN', status: 'DELETED' } }
  );
}
