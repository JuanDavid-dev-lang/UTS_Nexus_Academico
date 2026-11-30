import 'package:flutter/material.dart';

import '../../theme/app_theme.dart';

// ── Fila académica ──────────────────────────────────────────────────────────

/// Fila densa de información académica.
///
/// Es el componente que más se repite en la aplicación: un estudiante con su
/// identificación, un dato numérico y un estado. Antes cada pantalla lo
/// resolvía con una `AppCard` de 16 de relleno y dos `SizedBox`, unos 92 dp
/// por fila. Esta se queda en 56 sin quitar nada de lo que se lee.
class AcademicRow extends StatelessWidget {
  /// Línea principal: el nombre.
  final String titulo;

  /// Metadatos secundarios, en 13 px. Se unen con un separador medio.
  final List<String> metadatos;

  /// Indicador numérico a la derecha (nota, porcentaje). Opcional.
  final Widget? indicador;

  /// Estado semántico a la derecha del indicador. Opcional.
  final Widget? estado;

  /// Avatar o inicial a la izquierda. Opcional.
  final Widget? avatar;

  /// Franja de color a la izquierda que comunica severidad de un vistazo.
  final SemanticKind? acento;

  /// Marca la fila como elegida dentro de una selección múltiple.
  final bool seleccionada;

  final VoidCallback? onTap;
  final VoidCallback? onLongPress;

  const AcademicRow({
    super.key,
    required this.titulo,
    this.metadatos = const [],
    this.indicador,
    this.estado,
    this.avatar,
    this.acento,
    this.seleccionada = false,
    this.onTap,
    this.onLongPress,
  });

  @override
  Widget build(BuildContext context) {
    final palette = context.palette;
    final tono = acento == null ? null : SemanticTone.of(context, acento!);
    final radio = BorderRadius.circular(AppSpacing.radiusCard);

    final contenido = AnimatedContainer(
      duration: AppMotion.fast,
      curve: AppMotion.curve,
      // 56 de mínimo: por encima del objetivo táctil sin que la fila parezca
      // un botón. El `constraints` y no un `height` fijo para que el texto
      // escalado del sistema pueda crecer sin recortarse.
      constraints: const BoxConstraints(minHeight: AppSpacing.rowHeight),
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.gap,
        vertical: AppSpacing.gapSm,
      ),
      decoration: BoxDecoration(
        color: seleccionada ? palette.primarySoft : palette.surface,
        borderRadius: radio,
        border: Border.all(
          color: seleccionada ? palette.primary : palette.border,
          width: seleccionada ? 1.5 : 1,
        ),
      ),
      child: Row(
        children: [
          if (tono != null) ...[
            // 4 de ancho y toda la altura de la fila, no 3×32 centrado. La
            // franja tiene que leerse como el borde de la fila —«esta fila
            // entera está en rojo»— y no como un elemento más dentro de ella.
            Container(
              width: 4,
              height: 36,
              decoration: BoxDecoration(
                color: tono.fg,
                borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
              ),
            ),
            const SizedBox(width: AppSpacing.gap),
          ],
          if (avatar != null) ...[
            avatar!,
            const SizedBox(width: AppSpacing.gapSm),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  titulo,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppType.bodyStrong,
                ),
                if (metadatos.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.gapXs / 2),
                  Text(
                    // Un separador medio y no una coma: los metadatos son
                    // etiquetas independientes, no una enumeración.
                    metadatos.where((m) => m.isNotEmpty).join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppType.caption.copyWith(color: palette.muted),
                  ),
                ],
              ],
            ),
          ),
          if (indicador != null) ...[
            const SizedBox(width: AppSpacing.gapSm),
            indicador!,
          ],
          if (estado != null) ...[
            const SizedBox(width: AppSpacing.gapSm),
            estado!,
          ],
          // La flecha solo aparece si la fila lleva a algún sitio, y solo
          // cuando no hay ya un estado ocupando ese extremo: dos elementos a la
          // derecha compitiendo hacen que ninguno de los dos se lea.
          if (onTap != null && estado == null) ...[
            const SizedBox(width: AppSpacing.gapXs),
            Icon(Icons.chevron_right, size: 18, color: palette.subtle),
          ],
        ],
      ),
    );

    if (onTap == null && onLongPress == null) return contenido;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: radio,
        onTap: onTap,
        onLongPress: onLongPress,
        child: contenido,
      ),
    );
  }
}

/// Iniciales de un nombre, en un círculo pequeño.
///
/// Una foto por estudiante son treinta peticiones al abrir un salón; las
/// iniciales identifican igual de bien en una lista que ya lleva el nombre al
/// lado y no cuestan una sola petición.
class InitialsAvatar extends StatelessWidget {
  final String nombre;
  final double size;

  /// Cuadrado con esquinas en vez de círculo: para lo que no es una persona
  /// (una materia, un grupo). El círculo queda para la gente.
  final bool cuadrado;

  const InitialsAvatar(
    this.nombre, {
    super.key,
    this.size = 34,
    this.cuadrado = false,
  });

  @override
  Widget build(BuildContext context) {
    final tono = SemanticTone.of(context, SemanticKind.brand);
    final partes = nombre
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty);
    final iniciales = partes.isEmpty
        ? '?'
        : partes.length == 1
        ? partes.first.characters.first.toUpperCase()
        : '${partes.first.characters.first}${partes.last.characters.first}'
              .toUpperCase();

    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: tono.bg,
        shape: cuadrado ? BoxShape.rectangle : BoxShape.circle,
        borderRadius: cuadrado
            ? BorderRadius.circular(AppSpacing.radiusInput - 2)
            : null,
        // El anillo separa el avatar de la fila sin dibujar un borde de 1 px:
        // en una lista de treinta, treinta bordes son treinta líneas más
        // compitiendo con las que ya separan las filas.
        border: Border.all(color: tono.border),
      ),
      child: Text(
        iniciales,
        style: AppType.captionStrong.copyWith(
          color: tono.fg,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
