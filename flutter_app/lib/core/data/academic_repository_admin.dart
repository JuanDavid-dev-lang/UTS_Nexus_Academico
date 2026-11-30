part of 'academic_repository.dart';

/// Reportes, importación y listados administrativos del repositorio académico.
///
/// Vive aparte para que el archivo principal no pase de las 800 líneas; son
/// métodos que ningún cliente falso necesita sustituir.
extension AcademicRepositoryAdmin on AcademicRepository {
  /// Descarga un reporte como bytes.
  ///
  /// La versión anterior pedía el archivo y descartaba la respuesta, mostrando
  /// "Generado en backend". El reporte se generaba de verdad… y se perdía. Aquí
  /// se devuelven los bytes para que el llamador los guarde.
  Future<List<int>> downloadReport({
    required String format, // 'pdf' | 'excel'
    required String
    kind, // 'consolidado' | 'grades' | 'attendance' | 'combined'
    required String period,
    String? subjectId,
  }) async {
    final response = await _api.dio.get<List<int>>(
      '/reports/$format/$kind',
      queryParameters: {
        'period': period,
        if (subjectId != null) 'subjectId': subjectId,
      },
      options: Options(
        responseType: ResponseType.bytes,
        // Los reportes tardan más que una consulta normal.
        receiveTimeout: const Duration(seconds: 90),
      ),
    );
    return response.data ?? const [];
  }

  /// Vista previa del reporte de asistencia: mismas filas que el PDF/Excel.
  Future<ReportPreview> previewAttendanceReport({
    required String period,
    String? subjectId,
  }) async {
    final response = await _api.get(
      '/reports/preview/attendance',
      query: {'period': period, if (subjectId != null) 'subjectId': subjectId},
    );
    return ReportPreview.fromJson(response.data as Map<String, dynamic>);
  }

  Future<int> importStudents(List<Map<String, dynamic>> rows) async {
    final response = await _api.post('/students/bulk', data: rows);
    return _items(response.data).length;
  }

  /// Listado administrativo de docentes (solo ADMIN o COORDINATOR).
  Future<List<Map<String, dynamic>>> listProfessors({
    String? query,
    String? programa,
  }) async {
    final response = await _api.get(
      '/professors',
      query: {
        if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
        if (programa != null && programa.trim().isNotEmpty)
          'programa': programa.trim(),
      },
    );
    return _items(response.data);
  }

  /// Una página del listado administrativo de docentes.
  ///
  /// La pantalla de supervisión traía la lista entera y filtraba en memoria.
  /// Con varias universidades en la misma instalación eso deja de caber, y el
  /// filtro en memoria además esconde a quien esté más allá del tope sin
  /// decirlo. La búsqueda va ahora en `q`, al servidor.
  Future<PaginaDe<Map<String, dynamic>>> listProfessorsPagina({
    String? query,
    String? programa,
    String? institutionId,
    int page = 1,
    int limit = 30,
  }) async {
    final response = await _api.get(
      '/professors',
      query: {
        if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
        if (programa != null && programa.trim().isNotEmpty)
          'programa': programa.trim(),
        if (institutionId != null && institutionId.isNotEmpty)
          'institutionId': institutionId,
        'page': page,
        'limit': limit,
      },
    );
    return PaginaDe.desdeRespuesta(response.data, _items, (m) => m);
  }

  /// Listado administrativo de cuentas/usuarios (solo ADMIN).
  Future<List<Map<String, dynamic>>> listUsers({
    String? role,
    String? query,
  }) async {
    final response = await _api.get(
      '/usuarios',
      query: {
        if (role != null && role.isNotEmpty) 'role': role,
        if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
      },
    );
    return _items(response.data);
  }

  /// Una página del listado administrativo de cuentas. Ver `listProfessorsPagina`.
  Future<PaginaDe<Map<String, dynamic>>> listUsersPagina({
    String? role,
    String? query,
    String? institutionId,
    int page = 1,
    int limit = 30,
  }) async {
    final response = await _api.get(
      '/usuarios',
      query: {
        if (role != null && role.isNotEmpty) 'role': role,
        if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
        if (institutionId != null && institutionId.isNotEmpty)
          'institutionId': institutionId,
        'page': page,
        'limit': limit,
      },
    );
    return PaginaDe.desdeRespuesta(response.data, _items, (m) => m);
  }
}
