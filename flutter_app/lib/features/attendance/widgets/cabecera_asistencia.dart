import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/compact.dart';
import '../../../core/widgets/debounced_search_field.dart';

/// Filtros y acciones de la clase: materia, grupo, duración, buscador, fecha
/// y «Todos presentes». No guarda estado: todo cambio sube por callback.
class CabeceraAsistencia extends StatelessWidget {
  final bool periodoAbierto;
  final bool sinConexion;
  final bool clasePendiente;
  final String periodo;
  final String? subjectId;
  final String? groupId;
  final List<Map<String, dynamic>> subjects;
  final List<Map<String, dynamic>> groups;
  final int durationMinutes;
  final DateTime date;
  final TextEditingController studentSearch;
  final ValueChanged<String?> onMateria;
  final ValueChanged<String?> onGrupo;
  final ValueChanged<int> onDuracion;
  final ValueChanged<String> onBuscar;
  final ValueChanged<DateTime> onFecha;
  final VoidCallback onTodosPresentes;

  const CabeceraAsistencia({
    super.key,
    required this.periodoAbierto,
    required this.sinConexion,
    required this.clasePendiente,
    required this.periodo,
    required this.subjectId,
    required this.groupId,
    required this.subjects,
    required this.groups,
    required this.durationMinutes,
    required this.date,
    required this.studentSearch,
    required this.onMateria,
    required this.onGrupo,
    required this.onDuracion,
    required this.onBuscar,
    required this.onFecha,
    required this.onTodosPresentes,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (!periodoAbierto)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.gapSm),
            child: CompactEmpty(
              icono: Icons.lock_outline,
              mensaje:
                  'El periodo $periodo no admite cambios de asistencia. Para '
                  'modificarlo hay que reabrirlo desde la administración.',
            ),
          )
        else if (sinConexion)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.gapSm),
            child: CompactEmpty(
              icono: Icons.cloud_off_outlined,
              mensaje:
                  'Sin conexión con el servidor. Puedes pasar lista: se guarda '
                  'en el teléfono y se envía sola cuando vuelva la conexión.',
            ),
          ),
        if (clasePendiente)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.gapSm),
            child: CompactEmpty(
              icono: Icons.schedule_send_outlined,
              mensaje:
                  'Esta clase tiene una lista guardada en el teléfono que aún '
                  'no se envía. Lo que ves es lo que marcaste.',
            ),
          ),

        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: subjectId,
                isExpanded: true,
                items: subjects
                    .map(
                      (s) => DropdownMenuItem(
                        value: s['_id'].toString(),
                        child: Text(
                          '${s['code'] ?? ''} · ${s['name'] ?? ''}',
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: onMateria,
                decoration: const InputDecoration(
                  labelText: 'Materia',
                  isDense: true,
                ),
              ),
            ),
            if (groups.isNotEmpty) ...[
              const SizedBox(width: AppSpacing.gapSm),
              SizedBox(
                width: 110,
                child: DropdownButtonFormField<String>(
                  key: ValueKey('grupos-$subjectId'),
                  initialValue: groupId,
                  isExpanded: true,
                  hint: const Text('Grupo'),
                  items: groups
                      .map(
                        (g) => DropdownMenuItem(
                          value: g['_id'].toString(),
                          child: Text(g['name']?.toString() ?? ''),
                        ),
                      )
                      .toList(),
                  onChanged: groups.length == 1 ? null : onGrupo,
                  decoration: const InputDecoration(
                    labelText: 'Grupo',
                    isDense: true,
                  ),
                ),
              ),
            ],
            const SizedBox(width: AppSpacing.gapSm),
            SizedBox(
              width: 110,
              child: DropdownButtonFormField<int>(
                initialValue: durationMinutes,
                items: const [
                  DropdownMenuItem(value: 90, child: Text('90 min')),
                  DropdownMenuItem(value: 180, child: Text('180 min')),
                ],
                onChanged: (value) => onDuracion(value ?? 90),
                decoration: const InputDecoration(
                  labelText: 'Duración',
                  isDense: true,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.gapSm),

        DebouncedSearchField(
          controller: studentSearch,
          labelText: 'Buscar estudiante',
          onChanged: onBuscar,
        ),
        const SizedBox(height: AppSpacing.gapSm),

        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () async {
                  final elegida = await showDatePicker(
                    context: context,
                    firstDate: DateTime(2020),
                    lastDate: DateTime(2035),
                    initialDate: date,
                  );
                  if (elegida != null) onFecha(elegida);
                },
                icon: const Icon(Icons.date_range_outlined, size: 18),
                label: Text(date.toIso8601String().split('T').first),
              ),
            ),
            const SizedBox(width: AppSpacing.gapSm),
            Expanded(
              // «Todos presentes» es la acción que de verdad se usa —casi todos
              // vinieron y lo que se hace es señalar las excepciones—, así que
              // va rellena y no en trazo: en trazo pesaba lo mismo que el
              // selector de fecha, que se toca una vez por clase.
              child: FilledButton.icon(
                onPressed: periodoAbierto ? onTodosPresentes : null,
                icon: const Icon(Icons.done_all_outlined, size: 18),
                label: const Text('Todos presentes'),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.gapSm),
        Divider(height: 1, color: context.palette.border),
        const SizedBox(height: AppSpacing.gapSm),
        if (groups.length > 1 && groupId == null)
          CompactEmpty(
            icono: Icons.groups_outlined,
            mensaje:
                'Esta materia tiene ${groups.length} grupos '
                '(${groups.map((g) => g['name']).join(', ')}). Cada uno tiene '
                'su lista: elige a cuál le pasas asistencia.',
          ),
      ],
    );
  }
}
