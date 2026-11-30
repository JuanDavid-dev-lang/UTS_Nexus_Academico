import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import 'marca.dart';

/// Tres botones: presente, tarde, ausente.
///
/// En vez del interruptor anterior, que solo tenía dos posiciones y por tanto
/// no podía registrar un retraso. Cada botón mide 36×36 dentro de un área
/// pulsable de 44, que es el mínimo accesible.
class SelectorDeMarca extends StatelessWidget {
  final Marca marca;
  final bool habilitado;
  final ValueChanged<Marca> onElegir;
  final VoidCallback onAjustarTarde;

  const SelectorDeMarca({
    super.key,
    required this.marca,
    required this.habilitado,
    required this.onElegir,
    required this.onAjustarTarde,
  });

  @override
  Widget build(BuildContext context) {
    // Los tres van dentro de un carril hundido. Sueltos y separados por 4 dp,
    // se leían como tres acciones independientes y no era raro tocarlos en
    // secuencia esperando que hicieran cosas distintas; el carril dice que
    // elegir uno apaga los otros dos, que es lo que realmente pasa.
    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        color: context.palette.surfaceSunken,
        borderRadius: BorderRadius.circular(AppSpacing.radiusInput + 2),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _Boton(
            icono: Icons.check,
            etiqueta: 'Presente',
            activo: marca == Marca.presente,
            tono: SemanticKind.success,
            habilitado: habilitado,
            onTap: () => onElegir(Marca.presente),
          ),
          _Boton(
            icono: Icons.schedule,
            etiqueta: 'Tarde',
            activo: marca == Marca.tarde,
            tono: SemanticKind.warning,
            habilitado: habilitado,
            onTap: () => onElegir(Marca.tarde),
            onLongPress: onAjustarTarde,
          ),
          _Boton(
            icono: Icons.close,
            etiqueta: 'Ausente',
            activo: marca == Marca.ausente,
            tono: SemanticKind.danger,
            habilitado: habilitado,
            onTap: () => onElegir(Marca.ausente),
          ),
        ],
      ),
    );
  }
}

class _Boton extends StatelessWidget {
  final IconData icono;
  final String etiqueta;
  final bool activo;
  final SemanticKind tono;
  final bool habilitado;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;

  const _Boton({
    required this.icono,
    required this.etiqueta,
    required this.activo,
    required this.tono,
    required this.habilitado,
    required this.onTap,
    this.onLongPress,
  });

  @override
  Widget build(BuildContext context) {
    final resuelto = SemanticTone.of(context, tono);
    final palette = context.palette;

    return Semantics(
      button: true,
      selected: activo,
      label: etiqueta,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(AppSpacing.radiusInput),
          onTap: habilitado ? onTap : null,
          onLongPress: habilitado ? onLongPress : null,
          child: SizedBox(
            /*
             * 44 de zona pulsable, 40 de recuadro visible.
             *
             * Antes el `InkWell` medía 40 y el comentario daba por hecho que el
             * `visualDensity` del tema añadía los 4 que faltaban:
             * `materialTapTargetSize` solo actúa sobre los botones de Material,
             * no sobre un `InkWell` suelto, así que el objetivo real eran 40 —
             * por debajo del mínimo absoluto que fija DESIGN.md §7.2. Aquí el
             * recuadro se pinta dentro de una zona pulsable más grande, que es
             * la única forma de tener las dos cosas.
             */
            width: AppSpacing.tapTargetMin,
            height: AppSpacing.tapTargetMin,
            child: Center(
              child: AnimatedContainer(
                duration: AppMotion.fast,
                curve: AppMotion.curve,
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: activo ? resuelto.bg : Colors.transparent,
                  borderRadius: BorderRadius.circular(AppSpacing.radiusInput),
                  border: Border.all(
                    color: activo ? resuelto.border : Colors.transparent,
                  ),
                ),
                child: Icon(
                  icono,
                  size: 19,
                  color: activo
                      ? resuelto.fg
                      : palette.muted.withValues(alpha: habilitado ? 1 : 0.4),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
