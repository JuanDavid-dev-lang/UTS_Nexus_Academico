import 'package:flutter_test/flutter_test.dart';
import 'package:uts_academico/core/data/models.dart';

/// El resumen del grupo lo calcula el servidor. Lo que se fija aquí es la
/// lectura: un servidor anterior no lo manda y la pantalla tiene que poder
/// enseñar «—» en vez de inventarlo.
void main() {
  test('lee filas y resumen del consolidado', () {
    final consolidado = Consolidado.fromJson({
      'items': [
        {'studentId': 'a', 'code': '1', 'fullName': 'ANA', 'notaFinal': 4.1},
      ],
      'resumen': {
        'estudiantes': 2,
        'conNotas': 1,
        'promedio': 4.1,
        'aprobados': 1,
        'reprobados': 0,
        'completos': 0,
      },
    });
    expect(consolidado.rows.single.finalGrade, 4.1);
    expect(consolidado.resumen?.promedio, 4.1);
    expect(consolidado.resumen?.estudiantes, 2);
  });

  test('sin notas el promedio queda vacío, no en cero', () {
    final resumen = ResumenDelGrupo.fromJson({
      'estudiantes': 3,
      'conNotas': 0,
      'promedio': null,
      'aprobados': 0,
      'reprobados': 0,
      'completos': 0,
    });
    expect(resumen?.promedio, isNull);
  });

  test('un servidor anterior no manda resumen', () {
    expect(Consolidado.fromJson({'items': []}).resumen, isNull);
  });
}
