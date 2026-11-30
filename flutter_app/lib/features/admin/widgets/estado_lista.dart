import '../../../core/data/models.dart';

/// Acumulado y estado de paginación de una de las dos listas.
class EstadoLista {
  List<Map<String, dynamic>> items = [];
  int total = 0;
  bool hayMas = false;
  bool cargandoMas = false;
  String? errorAlCargarMas;
  int pagina = 1;

  void reemplazar(PaginaDe<Map<String, dynamic>> p) {
    items = p.items;
    total = p.total;
    hayMas = p.hasMore;
    cargandoMas = false;
    errorAlCargarMas = null;
    pagina = 1;
  }

  void anadir(PaginaDe<Map<String, dynamic>> p) {
    items = [...items, ...p.items];
    total = p.total;
    hayMas = p.hasMore;
    cargandoMas = false;
    errorAlCargarMas = null;
    pagina += 1;
  }
}
