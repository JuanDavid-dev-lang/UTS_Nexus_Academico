import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/data/models.dart';
import '../../core/data/providers.dart';
import '../../core/network/api_error.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/session_menu.dart';
import '../../core/widgets/ui_kit.dart';
import '../students/student_detail_sheet.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/auth/permisos.dart';
import '../../core/widgets/debounced_search_field.dart';
import 'agregar_estudiantes_sheet.dart';

/// Estudiantes de una materia.
///
/// Todo lo que el docente necesita de un estudiante —nota, asistencia y nivel de
/// riesgo— está en la misma fila. Antes había que cruzar tres pantallas
/// distintas para reunir esa información.
///
/// El orden no es alfabético: quien está en riesgo alto aparece primero. La
/// lista está para decidir a quién ayudar, no para pasar lista.
class SubjectDetailPage extends ConsumerStatefulWidget {
  final String subjectId;
  const SubjectDetailPage({super.key, required this.subjectId});

  @override
  ConsumerState<SubjectDetailPage> createState() => _SubjectDetailPageState();
}

class _SubjectDetailPageState extends ConsumerState<SubjectDetailPage> {
  String _query = '';
  RiskLevel? _riskFilter;

  @override
  Widget build(BuildContext context) {
    final roster = ref.watch(subjectRosterProvider(widget.subjectId));
    final subject = ref
        .watch(subjectsProvider)
        .maybeWhen(
          data: (items) =>
              items.where((s) => s.id == widget.subjectId).firstOrNull,
          orElse: () => null,
        );
    // Matricular es escribir: secretaría solo consulta. El servidor lo vuelve
    // a comprobar; esto es para no ofrecer un botón que responde 403.
    final puedeMatricular = !esSoloLectura(
      ref.watch(authControllerProvider.select((s) => s.user?.role)),
    );

    void agregarEstudiantes() => mostrarAgregarEstudiantes(
      context,
      subjectId: widget.subjectId,
      period: ref.read(selectedPeriodProvider),
      codigoMateria: subject?.code ?? '',
      nombreMateria: subject?.name ?? 'Materia',
    );

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_outlined),
          onPressed: () => context.go('/subjects'),
        ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              subject?.name ?? 'Materia',
              style: AppType.bodyStrong.copyWith(fontWeight: FontWeight.w700),
            ),
            if (subject != null)
              Text(
                '${subject.code} · ${ref.watch(selectedPeriodProvider)}',
                style: AppType.caption,
              ),
          ],
        ),
        actions: [
          if (puedeMatricular)
            IconButton(
              key: const Key('agregar-estudiantes'),
              icon: const Icon(Icons.person_add_alt_1_outlined),
              tooltip: 'Agregar estudiantes',
              onPressed: agregarEstudiantes,
            ),
          const SessionMenuButton(),
        ],
      ),
      body: roster.when(
        loading: () => ListView(
          padding: AppSpacing.pagePadding,
          children: List.generate(
            6,
            (_) => const Padding(
              padding: EdgeInsets.only(bottom: 12),
              child: SkeletonBox(height: 76, radius: 18),
            ),
          ),
        ),
        error: (error, _) => StateView.error(
          ApiError.from(error).message,
          action: FilledButton(
            onPressed: () =>
                ref.invalidate(subjectRosterProvider(widget.subjectId)),
            child: const Text('Reintentar'),
          ),
        ),
        data: (students) {
          if (students.isEmpty) {
            final vacio = StateView.empty(
              'Todavía no hay estudiantes matriculados en esta materia '
              'para el periodo seleccionado.',
            );
            if (!puedeMatricular) return vacio;
            // Es justo el momento en que hace falta: una materia recién creada
            // no sirve de nada hasta que tiene a quién calificar.
            return StateView(
              icon: vacio.icon,
              title: vacio.title,
              message: vacio.message,
              rubri: vacio.rubri,
              action: FilledButton.icon(
                onPressed: agregarEstudiantes,
                icon: const Icon(Icons.person_add_alt_1_outlined),
                label: const Text('Agregar estudiantes'),
              ),
            );
          }

          final filtered = students.where((entry) {
            if (_riskFilter != null && entry.riskLevel != _riskFilter) {
              return false;
            }
            if (_query.isEmpty) return true;
            final term = _query.toLowerCase();
            return entry.student.fullName.toLowerCase().contains(term) ||
                entry.student.code.toLowerCase().contains(term);
          }).toList();

          final atRisk = students
              .where((s) => s.riskLevel != RiskLevel.low)
              .length;

          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(subjectRosterProvider(widget.subjectId));
              await ref.read(subjectRosterProvider(widget.subjectId).future);
            },
            // El roster va en un `SliverList.builder`: con `ListView(children:)`
            // se construían todas las filas del curso aunque se vieran ocho.
            // La cabecera es un `SliverToBoxAdapter`, que no se desmonta al
            // desplazar, así que el buscador conserva su texto.
            child: CustomScrollView(
              slivers: [
                SliverPadding(
                  padding: AppSpacing.pagePadding,
                  sliver: SliverMainAxisGroup(
                    slivers: [
                      SliverToBoxAdapter(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            _SummaryStrip(
                              subjectId: widget.subjectId,
                              students: students,
                            ),
                            const SizedBox(height: 14),
                            DebouncedSearchField(
                              hintText: 'Buscar por nombre o cédula…',
                              onChanged: (value) =>
                                  setState(() => _query = value),
                            ),
                            const SizedBox(height: 12),
                            SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: Row(
                                children: [
                                  _FilterChip(
                                    label: 'Todos (${students.length})',
                                    selected: _riskFilter == null,
                                    onTap: () =>
                                        setState(() => _riskFilter = null),
                                  ),
                                  const SizedBox(width: 8),
                                  _FilterChip(
                                    label: 'En riesgo ($atRisk)',
                                    selected: _riskFilter == RiskLevel.high,
                                    onTap: () => setState(
                                      () => _riskFilter =
                                          _riskFilter == RiskLevel.high
                                          ? null
                                          : RiskLevel.high,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  _FilterChip(
                                    label: 'Seguimiento',
                                    selected: _riskFilter == RiskLevel.medium,
                                    onTap: () => setState(
                                      () => _riskFilter =
                                          _riskFilter == RiskLevel.medium
                                          ? null
                                          : RiskLevel.medium,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 14),
                          ],
                        ),
                      ),
                      if (filtered.isEmpty)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.only(top: 40),
                            child: StateView.empty(
                              _query.isEmpty
                                  ? 'Ningún estudiante en esta categoría.'
                                  : 'Sin coincidencias para "$_query".',
                            ),
                          ),
                        )
                      else
                        SliverList.builder(
                          itemCount: filtered.length,
                          itemBuilder: (context, index) => Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: _StudentRow(
                              entry: filtered[index],
                              subjectId: widget.subjectId,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// Cifras del grupo, arriba del todo. Promedio y aprobados vienen en el
/// `resumen` del consolidado (los calcula el servidor); «en riesgo» solo
/// cuenta las filas que ya traen su nivel.
class _SummaryStrip extends ConsumerWidget {
  final String subjectId;
  final List<SubjectStudent> students;
  const _SummaryStrip({required this.subjectId, required this.students});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final resumen = ref.watch(
      consolidatedProvider(subjectId).select((c) => c.valueOrNull?.resumen),
    );
    final promedio = resumen?.promedio;
    final atRisk = students.where((s) => s.riskLevel != RiskLevel.low).length;

    return Row(
      children: [
        Expanded(
          child: StatTile(
            label: 'Promedio',
            value: promedio == null ? '—' : promedio.toStringAsFixed(2),
            hint: 'del grupo',
            tone: promedio == null || promedio >= 3
                ? SemanticKind.success
                : SemanticKind.danger,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: StatTile(
            label: 'Aprobando',
            value: resumen == null ? '—' : '${resumen.aprobados}',
            hint: 'de ${resumen?.conNotas ?? 0} con notas',
            tone: SemanticKind.success,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: StatTile(
            label: 'En riesgo',
            value: '$atRisk',
            hint: 'requieren atención',
            tone: atRisk == 0 ? SemanticKind.success : SemanticKind.warning,
          ),
        ),
      ],
    );
  }
}

class _FilterChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      showCheckmark: false,
    );
  }
}

class _StudentRow extends StatelessWidget {
  final SubjectStudent entry;
  final String subjectId;

  const _StudentRow({required this.entry, required this.subjectId});

  @override
  Widget build(BuildContext context) {
    final muted = context.palette.muted;
    final style = RiskStyle.from(context, entry.riskLevel.name);
    final grade = entry.finalGrade;

    return AppCard(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      onTap: () =>
          showStudentDetailSheet(context, entry: entry, subjectId: subjectId),
      child: Row(
        children: [
          // Franja de color a la izquierda: identifica el riesgo sin ocupar
          // ancho, que en un teléfono es lo escaso.
          Container(
            width: 4,
            height: 46,
            decoration: BoxDecoration(
              color: entry.riskLevel == RiskLevel.low
                  ? Colors.transparent
                  : style.color,
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          const SizedBox(width: 12),
          CircleAvatar(
            radius: 20,
            backgroundColor: Theme.of(
              context,
            ).colorScheme.primary.withValues(alpha: 0.12),
            child: Text(
              _initials(entry.student.fullName),
              style: AppType.captionStrong.copyWith(
                fontWeight: FontWeight.w700,
                color: Theme.of(context).colorScheme.primary,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  entry.student.fullName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppType.bodyStrong,
                ),
                const SizedBox(height: 2),
                Text(
                  entry.attendanceRate == null
                      ? entry.student.code
                      : '${entry.student.code} · asistencia ${entry.attendanceRate!.toStringAsFixed(0)}%',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppType.caption.copyWith(color: muted),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                grade == null || grade == 0 ? '—' : grade.toStringAsFixed(2),
                style: AppType.bodyStrong.copyWith(
                  fontWeight: FontWeight.w800,
                  color: grade == null || grade == 0
                      ? muted
                      : (grade >= 3
                            ? SemanticTone.of(context, SemanticKind.success).fg
                            : SemanticTone.of(context, SemanticKind.danger).fg),
                ),
              ),
              if (entry.riskLevel != RiskLevel.low)
                Text(
                  style.label,
                  style: AppType.captionStrong.copyWith(
                    fontWeight: FontWeight.w700,
                    color: style.color,
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }

  static String _initials(String name) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
}
