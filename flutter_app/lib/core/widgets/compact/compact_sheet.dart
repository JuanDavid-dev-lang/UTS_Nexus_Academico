import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';
import '../keyboard_inset.dart';

// ── Panel inferior ──────────────────────────────────────────────────────────

/// Abre un panel inferior con el aspecto del sistema.
///
/// Centraliza tres cosas que cada pantalla resolvía a su manera y a veces mal:
/// el tope de altura (sin él, en un teléfono bajo o con la fuente del sistema
/// ampliada el contenido se recorta y las últimas filas dejan de existir), el
/// área segura y el desplazamiento propio.
///
/// Dos detalles que no son cosméticos y que hay que conservar al tocar esto:
///
/// **`useSafeArea: true` va en la ruta, no un `SafeArea` dentro del
/// constructor.** Sin la bandera, `showModalBottomSheet` envuelve la hoja en un
/// `MediaQuery.removePadding`, que depende del `MediaQueryData` **entero**: cada
/// fotograma de la animación del teclado invalida la construcción de la página
/// y rehace el subárbol completo de la hoja. Además, sin ella la hoja no puede
/// pintar bajo la barra de estado.
///
/// **El desplazamiento del teclado lo pone `KeyboardInset`**, que lee el inset
/// en su propio `build` y recibe el contenido ya construido. Leerlo aquí, en el
/// constructor de la hoja, volvía a poner la dependencia sobre todo lo que la
/// hoja contiene.
Future<T?> showCompactSheet<T>({
  required BuildContext context,
  required String titulo,
  required Widget Function(BuildContext) constructor,
  String? subtitulo,
  List<Widget> acciones = const [],
}) {
  return showModalBottomSheet<T>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    // Ver la nota de arriba: sin esto la hoja se reconstruye entera en cada
    // fotograma de la animación del teclado.
    useSafeArea: true,
    // `sizeOf` y no `of`: leer solo el alto no debe suscribir al MediaQueryData
    // entero, que el teclado anima fotograma a fotograma.
    constraints: BoxConstraints(
      maxHeight: MediaQuery.sizeOf(context).height * 0.88,
    ),
    builder: (contextoHoja) {
      final palette = AppPalette.of(contextoHoja);

      return KeyboardInset(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.page,
                0,
                AppSpacing.page,
                AppSpacing.gap,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          titulo,
                          style: AppType.bodyStrong.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        if (subtitulo != null)
                          Text(
                            subtitulo,
                            style: AppType.caption.copyWith(
                              color: palette.muted,
                            ),
                          ),
                      ],
                    ),
                  ),
                  ...acciones,
                ],
              ),
            ),
            // Un separador bajo el título: sin él, el contenido de la hoja
            // empieza pegado al encabezado y las dos cosas se leen como un
            // bloque, sobre todo cuando lo primero es una lista.
            Divider(height: 1, color: palette.border),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.page,
                  AppSpacing.gap,
                  AppSpacing.page,
                  AppSpacing.gap,
                ),
                child: constructor(contextoHoja),
              ),
            ),
          ],
        ),
      );
    },
  );
}
