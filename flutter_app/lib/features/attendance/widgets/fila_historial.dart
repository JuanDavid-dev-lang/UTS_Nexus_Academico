import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/compact.dart';
import '../../../core/widgets/ui_kit.dart';
import '../excusa_sheet.dart';

/// Una clase ya registrada, en el historial.
class FilaHistorial extends StatelessWidget {
  final Map<String, dynamic> fila;
  final Map<String, dynamic> estudiante;

  /// Abre la hoja de la excusa. Solo en una falta ya guardada.
  final VoidCallback? onTap;

  const FilaHistorial({
    super.key,
    required this.fila,
    required this.estudiante,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final presente = fila['present'] == true;
    final tarde = int.tryParse(fila['lateMinutes']?.toString() ?? '0') ?? 0;
    final excusa = presente ? null : etiquetaDeExcusa(fila);

    return AcademicRow(
      titulo: estudiante['fullName']?.toString() ?? 'Estudiante',
      metadatos: [
        fila['date']?.toString().split('T').first ?? '',
        '${fila['durationMinutes'] ?? 90} min',
        if (tarde > 0) '$tarde min tarde',
        if (excusa != null) excusa,
      ],
      onTap: onTap,
      acento: presente
          ? (tarde > 0 ? SemanticKind.warning : null)
          : (excusa != null ? SemanticKind.info : SemanticKind.danger),
      estado: fila['pendiente'] == true
          ? StatusPill.warning('Sin enviar')
          : presente
          ? (tarde > 0
                ? StatusPill.warning('Tarde')
                : StatusPill.success('Presente'))
          : excusa != null
          ? const StatusPill('Justificada')
          : StatusPill.danger('Falta'),
    );
  }
}
