import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/data/providers.dart';
import '../../core/network/api_error.dart';
import '../../core/network/mensajes_de_fallo.dart';
import '../../core/sync/outbox_logic.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/auth/auth_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/storage/offline_status.dart';
import '../../core/widgets/compact.dart';
import '../../core/widgets/session_menu.dart';
import '../../core/widgets/ui_kit.dart';
import '../../core/auth/permisos.dart';
import 'excusa_sheet.dart';
import 'widgets/cabecera_asistencia.dart';
import 'widgets/fila_asistencia.dart';
import 'widgets/fila_historial.dart';
import 'widgets/marca.dart';

export 'widgets/marca.dart';

/// Toma de asistencia de una clase.
///
/// Es la pantalla que más se usa con el teléfono en la mano y de pie, así que
/// manda la velocidad de pasar lista:
///
///  - **La lista es perezosa.** `SliverList.builder`: solo se construye lo que
///    se ve. Con la lista eager anterior, cada pulsación del buscador rehacía
///    las cuarenta filas para enseñar ocho.
///  - **Cada fila se marca sola.** El control vive en la propia fila y no llama
///    a `setState` de la pantalla; lo único que sube es el recuento, y eso lo
///    escucha un `ValueListenableBuilder` en la barra inferior.
///  - **El resumen está fijo abajo.** Sin él, el docente termina de pasar lista
///    de treinta y no sabe si marcó a los treinta o a veintiocho hasta que
///    guarda. Ahí abajo el recuento está a la vista todo el rato y el botón
///    dice cuántos va a guardar.
///  - **Tres estados y no dos.** Presente, tarde y ausente. Con un interruptor
///    de dos posiciones no había forma de registrar un retraso, y sin retraso
///    el patrón de tardanzas repetidas es indetectable.
class AttendancePage extends ConsumerStatefulWidget {
  const AttendancePage({super.key});

  @override
  ConsumerState<AttendancePage> createState() => _AttendancePageState();
}

class _AttendancePageState extends ConsumerState<AttendancePage> {
  final _studentSearch = TextEditingController();

  /// Texto de búsqueda ya reposado. `DebouncedSearchField` avisa solo cuando el
  /// docente deja de escribir, así que la lista no se refiltra en cada tecla.
  String _query = '';

  String? _subjectId;

  /// El grupo al que se pasa lista (A194). Con un solo grupo es ese; con
  /// varios, el que elija el docente, y hasta entonces no hay lista.
  String? _groupId;
  List<Map<String, dynamic>> _groups = [];
  int _durationMinutes = 90;
  DateTime _date = DateTime.now();
  bool _loading = false;
  bool _guardando = false;

  /// La lista no se pudo leer ni de la red ni de la caché.
  String? _errorDeCarga;

  /// Hay marcas tocadas desde la última carga. Una sincronización en segundo
  /// plano no recarga encima de lo que el docente está marcando.
  bool _sucio = false;

  /// Lo que el docente marcó de este día y aún no salió del teléfono.
  bool _clasePendiente = false;
  StreamSubscription<void>? _alSincronizar;
  List<Map<String, dynamic>> _students = [];
  List<Map<String, dynamic>> _subjects = [];
  List<Map<String, dynamic>> _attendance = [];

  /// Porcentaje del grupo en el periodo, calculado por el servidor
  /// (`/attendance/resumen`). `null` sin clases o si no se pudo leer.
  double? _porcentajeDelGrupo;
  final Map<String, Marca> _marcas = {};
  final Map<String, int> _minutosTarde = {};
  final Map<String, Map<String, dynamic>> _studentById = {};

  /// La falta ya guardada de cada estudiante en el día elegido: es la que se
  /// puede justificar desde su fila (manteniéndola pulsada).
  final Map<String, Map<String, dynamic>> _faltaDelDia = {};

  /// Recuento en vivo para la barra inferior.
  ///
  /// Un `ValueNotifier` y no `setState`: marcar a un estudiante tiene que
  /// repintar su fila y el resumen, no la pantalla entera con su lista de
  /// cuarenta.
  final ValueNotifier<({int presentes, int tarde, int ausentes})> _recuento =
      ValueNotifier((presentes: 0, tarde: 0, ausentes: 0));

  /// Cambia con cada recarga. Forma parte de la clave de cada fila, así que al
  /// recargar las filas se rehacen con el valor que acaba de llegar del
  /// servidor en vez de conservar el que tenían marcado.
  int _generacion = 0;

  /// Toma la materia que pidió la hoja de Materias, si es para esta pantalla.
  /// Devuelve si la tomó, para recargar la lista.
  bool _tomarMateriaPedida(({String destino, String materia})? pedida) {
    if (pedida == null || pedida.destino != '/attendance') return false;
    _subjectId = pedida.materia;
    _groupId = null;
    // Se suelta después del fotograma: un provider no se cambia en `build`.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.read(materiaPedidaProvider.notifier).state = null;
    });
    return true;
  }

  @override
  void initState() {
    super.initState();
    // La primera vez que se entra a la rama la pantalla nace con la petición
    // ya hecha; las siguientes la reciben por `ref.listen` en `build`.
    _tomarMateriaPedida(ref.read(materiaPedidaProvider));
    _load();
    // Cuando la bandeja logra enviar algo, lo que se ve se vuelve a leer del
    // servidor para dejar de marcarlo como pendiente.
    _alSincronizar = OutboxService.instance.alSincronizar.listen((_) {
      if (mounted && !_loading && !_guardando && !_sucio) unawaited(_load());
    });
  }

  @override
  void dispose() {
    _alSincronizar?.cancel();
    _studentSearch.dispose();
    _recuento.dispose();
    super.dispose();
  }

  String get _period => ref.read(selectedPeriodProvider);

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _errorDeCarga = null;
    });

    // Todo pasa por el repositorio: con su caché, la pantalla abre sin red con
    // lo último que llegó. Antes llamaba a la API directamente y sin red se
    // quedaba en el esqueleto para siempre.
    final repo = ref.read(academicRepositoryProvider);
    final List<Map<String, dynamic>> allSubjects;
    final List<Map<String, dynamic>> allGroups;
    try {
      // Materias y grupos a la vez: ninguna depende de la otra. Encadenadas la
      // pantalla se quedaba en blanco el doble de tiempo sobre el wifi del aula.
      final resultados = await Future.wait([
        repo.subjectsRaw(),
        repo.groupsRaw(),
      ]);
      allSubjects = resultados[0];
      allGroups = resultados[1];
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _errorDeCarga = ApiError.from(error).message;
      });
      return;
    }
    final filteredSubjects = allSubjects
        .where((s) => s['period']?.toString() == _period)
        .toList();
    final subjectId =
        _subjectId ??
        (filteredSubjects.isNotEmpty
            ? filteredSubjects.first['_id']?.toString()
            : null);

    // Se pasa lista a un grupo (A194, A193…), no a la materia entera: cada
    // grupo es otro salón, con otros estudiantes.
    final groups =
        allGroups
            .where(
              (g) =>
                  g['subjectId']?.toString() == subjectId &&
                  ((g['period'] ?? '').toString().isEmpty ||
                      g['period'].toString() == _period),
            )
            .toList()
          ..sort(
            (a, b) => (a['name'] ?? '').toString().compareTo(
              (b['name'] ?? '').toString(),
            ),
          );
    final groupId = groups.length == 1
        ? groups.first['_id'].toString()
        : (groups.any((g) => g['_id'].toString() == _groupId)
              ? _groupId
              : null);
    final faltaGrupo = groups.length > 1 && groupId == null;

    // Solo los matriculados de esa materia y ese grupo. Antes se cargaban todos
    // los estudiantes del docente y la lista guardaba asistencia en esta
    // materia a quien cursa otra.
    final List<Map<String, dynamic>> students;
    List<Map<String, dynamic>> attendanceItems = const [];
    double? porcentajeDelGrupo;
    try {
      if (subjectId == null || faltaGrupo) {
        students = [];
      } else {
        students =
            (await repo.studentsRaw(
              subjectId: subjectId,
              groupId: groupId,
              period: _period,
            )).toList()..sort(
              (a, b) => (a['code'] ?? '').toString().compareTo(
                (b['code'] ?? '').toString(),
              ),
            );
      }
      // El porcentaje va en paralelo con la lista y no la bloquea: si falla,
      // la pantalla sigue sin la cifra en vez de quedarse en error.
      final porcentaje = subjectId == null || faltaGrupo
          ? Future<double?>.value(null)
          : repo
                .porcentajeDeAsistencia(
                  subjectId: subjectId,
                  groupId: groupId,
                  period: _period,
                )
                .catchError((Object _) => null);
      attendanceItems = await repo.attendance(
        subjectId: subjectId,
        period: _period,
      );
      porcentajeDelGrupo = await porcentaje;
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _errorDeCarga = ApiError.from(error).message;
      });
      return;
    }

    final delGrupo = {for (final s in students) s['_id'].toString()};
    var attendance = attendanceItems
        .where((fila) => delGrupo.contains(fila['studentId']?.toString()))
        .toList();

    // Lo que el docente marcó y todavía no salió del teléfono manda sobre lo
    // que dice el servidor: es lo último que hizo.
    final pendiente = subjectId == null
        ? null
        : claseAsistenciaPendiente(
            OutboxService.instance.snapshot.entradas,
            subjectId: subjectId,
            groupId: groupId,
            date: _date,
          );
    attendance = superponerAsistencia(attendance, pendiente);

    _students = students;
    _subjects = filteredSubjects;
    _subjectId = subjectId;
    _groups = groups;
    _groupId = groupId;
    _attendance = attendance;
    _porcentajeDelGrupo = porcentajeDelGrupo;
    _clasePendiente = pendiente != null;
    _studentById.clear();
    for (final estudiante in students) {
      final id = estudiante['_id'].toString();
      _studentById[id] = estudiante;
      _marcas.putIfAbsent(id, () => Marca.presente);
    }
    final dia =
        '${_date.year.toString().padLeft(4, '0')}-${_date.month.toString().padLeft(2, '0')}-${_date.day.toString().padLeft(2, '0')}';
    _faltaDelDia
      ..clear()
      ..addEntries(
        attendance
            .where(
              (fila) =>
                  fila['present'] == false &&
                  fila['pendiente'] != true &&
                  fila['_id'] != null &&
                  fila['date']?.toString().split('T').first == dia,
            )
            .map((fila) => MapEntry(fila['studentId'].toString(), fila)),
      );
    // Lo ya registrado manda sobre el valor por defecto: reabrir una clase que
    // ya se pasó tiene que mostrar lo que se guardó, no todo presente.
    for (final fila in attendance) {
      final id = fila['studentId']?.toString();
      if (id == null) continue;
      final tarde = int.tryParse(fila['lateMinutes']?.toString() ?? '0') ?? 0;
      _marcas[id] = fila['present'] == false
          ? Marca.ausente
          : (tarde > 0 ? Marca.tarde : Marca.presente);
      if (tarde > 0) _minutosTarde[id] = tarde;
    }

    if (!mounted) return;
    setState(() {
      _loading = false;
      _sucio = false;
      _generacion++;
    });
    _recalcularResumen();
  }

  void _recalcularResumen() {
    var presentes = 0;
    var tarde = 0;
    var ausentes = 0;
    for (final estudiante in _students) {
      switch (_marcas[estudiante['_id'].toString()] ?? Marca.presente) {
        case Marca.presente:
          presentes += 1;
        case Marca.tarde:
          tarde += 1;
        case Marca.ausente:
          ausentes += 1;
      }
    }
    _recuento.value = (presentes: presentes, tarde: tarde, ausentes: ausentes);
  }

  Future<void> _abrirExcusa(
    Map<String, dynamic> fila,
    Map<String, dynamic> estudiante,
  ) async {
    final cambio = await mostrarHojaExcusa(
      context,
      repo: ref.read(academicRepositoryProvider),
      registro: fila,
      nombre: estudiante['fullName']?.toString() ?? 'Estudiante',
    );
    if (cambio == true && mounted && !_sucio) await _load();
  }

  List<Map<String, dynamic>> get _filtrados {
    final q = _query.trim().toLowerCase();
    if (q.isEmpty) return _students;
    return _students.where((s) {
      return (s['code'] ?? '').toString().toLowerCase().contains(q) ||
          (s['fullName'] ?? '').toString().toLowerCase().contains(q);
    }).toList();
  }

  /// Marca a todos como presentes.
  ///
  /// Es el gesto real de un salón: casi todos vinieron, y lo que el docente
  /// hace es señalar las excepciones. Sin este botón hay que confirmar treinta
  /// veces lo que ya era el valor por defecto.
  void _marcarTodosPresentes() {
    for (final estudiante in _students) {
      _marcas[estudiante['_id'].toString()] = Marca.presente;
    }
    _sucio = true;
    setState(() => _generacion++);
    _recalcularResumen();
  }

  /// Guarda la lista completa en una sola petición.
  ///
  /// Antes era un POST por estudiante dentro de un bucle: con 40 en el salón,
  /// 40 viajes sobre el wifi de un aula. Y si se cortaba en el 23, media lista
  /// quedaba guardada sin que nadie lo dijera. Ahora entra la clase entera o no
  /// entra, y el error se ve.
  Future<void> _guardar() async {
    if (_subjectId == null || _students.isEmpty) return;

    final resumen = _recuento.value;

    // Confirmación antes de escribir: la asistencia entra en el consolidado y
    // en el riesgo, y una fecha equivocada se descubre semanas después.
    final confirmado = await showDialog<bool>(
      context: context,
      builder: (contextoDialogo) => AlertDialog(
        title: const Text('¿Guardar la asistencia?'),
        content: Text(
          'Clase del ${_date.toIso8601String().split('T').first}, '
          '$_durationMinutes minutos.\n\n'
          '${resumen.presentes} presentes · ${resumen.tarde} con retraso · '
          '${resumen.ausentes} ausentes.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(contextoDialogo).pop(false),
            child: const Text('Revisar'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(contextoDialogo).pop(true),
            child: const Text('Guardar'),
          ),
        ],
      ),
    );
    if (confirmado != true) return;

    setState(() => _guardando = true);

    final ResultadoEscritura resultado;
    try {
      resultado = await ref
          .read(academicRepositoryProvider)
          .saveAttendanceClass(
            subjectId: _subjectId!,
            groupId: _groupId,
            teacherId: ref.read(authControllerProvider).user?.id ?? '',
            period: _period,
            date: _date,
            durationMinutes: _durationMinutes,
            subjectLabel: _subjects
                .where((s) => s['_id'].toString() == _subjectId)
                .map((s) => s['code']?.toString() ?? '')
                .firstOrNull,
            groupLabel: _groups
                .where((g) => g['_id'].toString() == _groupId)
                .map((g) => g['name']?.toString() ?? '')
                .firstOrNull,
            registros: [
              for (final estudiante in _students)
                () {
                  final id = estudiante['_id'].toString();
                  final marca = _marcas[id] ?? Marca.presente;
                  return {
                    'studentId': id,
                    'present': marca != Marca.ausente,
                    // El retraso solo viaja cuando se marcó tarde: mandarlo en 0
                    // para todos es correcto, pero deja el campo lleno de ceros que
                    // no significan nada.
                    'lateMinutes': marca == Marca.tarde
                        ? (_minutosTarde[id] ?? minutosTardeDefecto)
                        : 0,
                    'notes': '',
                  };
                }(),
            ],
          );
    } catch (error) {
      if (!mounted) return;
      setState(() => _guardando = false);
      // El 409 de periodo cerrado llega aquí con su mensaje ya explicado por
      // el backend; no hay que traducirlo.
      AppToast.error(context, 'No se guardó', ApiError.from(error).message);
      return;
    }

    _sucio = false;
    await _load();
    if (mounted) {
      setState(() => _guardando = false);
      if (resultado == ResultadoEscritura.encolada) {
        AppToast.info(
          context,
          'Asistencia de ${_students.length} estudiantes guardada',
          mensajeCambiosGuardados,
        );
      } else {
        AppToast.success(
          context,
          'Asistencia guardada',
          '${_students.length} estudiantes registrados.',
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(materiaPedidaProvider, (_, pedida) {
      if (_tomarMateriaPedida(pedida)) unawaited(_load());
    });
    final filtrados = _filtrados;
    final periodoAbierto = ref.watch(periodoActivoAbiertoProvider);
    // Solo quien dicta la clase (o ADMIN) guarda asistencia: coordinación y
    // secretaría ven la lista y no la guardan. El boton desactivado dice eso
    // antes de intentarlo, en vez de dejar que el servidor lo diga despues de
    // que alguien haya marcado a treinta estudiantes.
    final rol = ref.watch(authControllerProvider.select((s) => s.user?.role));
    final soloLectura = !puedeCapturar(rol);
    final puedeJustificar = puedeJustificarFalta(rol);
    final periodo = ref.watch(selectedPeriodProvider);
    // Solo el booleano: el estado completo cambia en cada lectura buena.
    final sinConexion = ref.watch(
      offlineStatusProvider.select((s) => s.valueOrNull?.desdeCache != null),
    );
    // Reconstruye al cambiar la bandeja: cuando salga la clase pendiente, el
    // aviso de «sin enviar» tiene que desaparecer.
    ref.watch(outboxProvider);

    return Scaffold(
      appBar: CompactHeader(
        titulo: 'Asistencia',
        contexto: periodo,
        acciones: [
          IconButton(
            icon: const Icon(Icons.document_scanner_outlined),
            tooltip: 'Importar desde una foto',
            onPressed: sinConexion
                ? null
                : () async {
                    final importado = await context.push<bool>(
                      '/attendance/scan',
                    );
                    // Solo se recarga si de verdad se guardó algo: volver sin
                    // importar no debería costar una consulta.
                    if (importado == true && mounted) {
                      _sucio = false;
                      await _load();
                    }
                  },
          ),
          const SessionMenuButton(),
        ],
      ),
      body: _loading
          ? const Padding(
              padding: AppSpacing.listPadding,
              child: SkeletonRows(filas: 8),
            )
          : _errorDeCarga != null
          ? StateView.error(
              'No se pudo cargar la lista: $_errorDeCarga\n'
              'Sin conexión solo se puede abrir lo que ya se había cargado '
              'antes en este teléfono.',
              action: FilledButton.tonal(
                onPressed: _load,
                child: const Text('Reintentar'),
              ),
            )
          : RefreshIndicator(
              onRefresh: _load,
              child: CustomScrollView(
                slivers: [
                  SliverPadding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.page,
                      AppSpacing.gapSm,
                      AppSpacing.page,
                      AppSpacing.gapSm,
                    ),
                    sliver: SliverToBoxAdapter(
                      child: CabeceraAsistencia(
                        periodoAbierto: periodoAbierto,
                        sinConexion: sinConexion,
                        clasePendiente: _clasePendiente,
                        periodo: _period,
                        subjectId: _subjectId,
                        groupId: _groupId,
                        subjects: _subjects,
                        groups: _groups,
                        durationMinutes: _durationMinutes,
                        date: _date,
                        studentSearch: _studentSearch,
                        onMateria: (value) async {
                          _subjectId = value;
                          _groupId = null;
                          await _load();
                        },
                        onGrupo: (value) async {
                          _groupId = value;
                          await _load();
                        },
                        onDuracion: (value) =>
                            setState(() => _durationMinutes = value),
                        onBuscar: (valor) => setState(() => _query = valor),
                        onFecha: (elegida) => setState(() => _date = elegida),
                        onTodosPresentes: _marcarTodosPresentes,
                      ),
                    ),
                  ),

                  SliverPadding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.page,
                    ),
                    sliver: SliverList.separated(
                      itemCount: filtrados.length,
                      separatorBuilder: (_, __) =>
                          const SizedBox(height: AppSpacing.gapSm),
                      itemBuilder: (_, indice) {
                        final estudiante = filtrados[indice];
                        final id = estudiante['_id'].toString();
                        return FilaAsistencia(
                          // La generación entra en la clave: al recargar, la
                          // fila se rehace con lo que llegó del servidor en
                          // vez de conservar lo que tuviera marcado.
                          key: ValueKey('$id-$_generacion'),
                          nombre: estudiante['fullName']?.toString() ?? '',
                          codigo: estudiante['code']?.toString() ?? '',
                          programa: estudiante['program']?.toString() ?? '',
                          marca: _marcas[id] ?? Marca.presente,
                          minutosTarde:
                              _minutosTarde[id] ?? minutosTardeDefecto,
                          habilitada: periodoAbierto,
                          excusa: _faltaDelDia[id] == null
                              ? null
                              : etiquetaDeExcusa(_faltaDelDia[id]!),
                          onExcusa: puedeJustificar && _faltaDelDia[id] != null
                              ? () =>
                                    _abrirExcusa(_faltaDelDia[id]!, estudiante)
                              : null,
                          onCambio: (marca, minutos) {
                            _marcas[id] = marca;
                            _sucio = true;
                            if (minutos != null) _minutosTarde[id] = minutos;
                            // Solo el resumen: la lista no se reconstruye.
                            _recalcularResumen();
                          },
                        );
                      },
                    ),
                  ),

                  SliverPadding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.page,
                      AppSpacing.gap,
                      AppSpacing.page,
                      AppSpacing.gapSm,
                    ),
                    sliver: SliverToBoxAdapter(
                      child: CompactSectionHeader(
                        _porcentajeDelGrupo == null
                            ? 'Historial reciente'
                            : 'Historial reciente · ${_porcentajeDelGrupo!.toStringAsFixed(1)}%',
                      ),
                    ),
                  ),
                  SliverPadding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.page,
                      0,
                      AppSpacing.page,
                      AppSpacing.tapTarget,
                    ),
                    sliver: SliverList.separated(
                      itemCount: _attendance.length > 12
                          ? 12
                          : _attendance.length,
                      separatorBuilder: (_, __) =>
                          const SizedBox(height: AppSpacing.gapSm),
                      itemBuilder: (_, indice) {
                        final fila = _attendance[indice];
                        final estudiante =
                            _studentById[fila['studentId']?.toString()] ??
                            const <String, dynamic>{};
                        // Solo se justifica una falta que ya está en el
                        // servidor: una que sigue en la bandeja no tiene id.
                        final justificable =
                            puedeJustificar &&
                            fila['present'] != true &&
                            fila['pendiente'] != true &&
                            fila['_id'] != null;
                        return FilaHistorial(
                          fila: fila,
                          estudiante: estudiante,
                          onTap: justificable
                              ? () => _abrirExcusa(fila, estudiante)
                              : null,
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),

      // El resumen fijo: siempre a la vista mientras se pasa lista.
      bottomNavigationBar: _loading
          ? null
          : ValueListenableBuilder<({int presentes, int tarde, int ausentes})>(
              valueListenable: _recuento,
              builder: (_, resumen, __) => StickySummaryBar(
                metricas: [
                  (
                    etiqueta: 'Presentes',
                    valor: '${resumen.presentes}',
                    tono: SemanticKind.success,
                  ),
                  (
                    etiqueta: 'Tarde',
                    valor: '${resumen.tarde}',
                    tono: SemanticKind.warning,
                  ),
                  (
                    etiqueta: 'Ausentes',
                    valor: '${resumen.ausentes}',
                    tono: SemanticKind.danger,
                  ),
                ],
                etiquetaAccion: 'Guardar ${_students.length}',
                cargando: _guardando,
                onAccion: periodoAbierto && _subjectId != null && !soloLectura
                    ? _guardar
                    : null,
              ),
            ),
    );
  }
}
