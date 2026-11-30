import 'package:flutter/material.dart';

import '../navigation/menu_preferences.dart';
import '../theme/app_theme.dart';
import 'app_scaffold.dart';

/// Hoja para reordenar el menú. Devuelve las rutas en el orden elegido, o
/// `null` si se descarta sin guardar.
Future<List<String>?> mostrarEditorDeMenu(
  BuildContext context,
  List<NavDestination> destinos,
) {
  final editables = [...destinos];
  return showModalBottomSheet<List<String>>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (sheetContext) => StatefulBuilder(
      builder: (context, setSheetState) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.78,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: AppSpacing.page),
                child: Text('Personalizar menú', style: AppType.h3),
              ),
              const Padding(
                padding: EdgeInsets.fromLTRB(
                  AppSpacing.page,
                  AppSpacing.gapXs,
                  AppSpacing.page,
                  AppSpacing.gap,
                ),
                child: Text(
                  'Arrastra las opciones. Las primeras cuatro aparecen en la barra; Más siempre queda fijo.',
                ),
              ),
              Expanded(
                child: ReorderableListView.builder(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.gap,
                  ),
                  itemCount: editables.length,
                  onReorderItem: (oldIndex, newIndex) {
                    setSheetState(() {
                      final item = editables.removeAt(oldIndex);
                      editables.insert(newIndex, item);
                    });
                  },
                  itemBuilder: (context, index) {
                    final destino = editables[index];
                    return ListTile(
                      key: ValueKey(destino.route),
                      leading: Icon(destino.icon),
                      title: Text(destino.label),
                      subtitle: index < menuPrimaryCount
                          ? const Text('Barra principal')
                          : const Text('Dentro de Más'),
                      trailing: const Icon(Icons.drag_handle),
                    );
                  },
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(AppSpacing.page),
                child: FilledButton(
                  onPressed: () => Navigator.of(sheetContext).pop(
                    editables.map((destination) => destination.route).toList(),
                  ),
                  child: const Text('Guardar orden'),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
