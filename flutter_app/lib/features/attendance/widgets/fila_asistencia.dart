import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/compact.dart';
import 'marca.dart';
import 'selector_de_marca.dart';

/// Una fila de la toma de asistencia.
///
/// Tiene estado propio para que marcar una falta no obligue a reconstruir la
/// pantalla. El padre solo se entera del valor nuevo por `onCambio`, que
/// actualiza el recuento de la barra inferior a través de un `ValueNotifier`.
class FilaAsistencia extends StatefulWidget {
  final String nombre;
  final String codigo;
  final String programa;
  final Marca marca;
  final int minutosTarde;
  final bool habilitada;
  final void Function(Marca marca, int? minutos) onCambio;

  /// Motivo de la excusa de la falta guardada de este día, si la tiene.
  final String? excusa;

  /// Abre la hoja de la excusa. Solo con una falta ya guardada ese día.
  final VoidCallback? onExcusa;

  const FilaAsistencia({
    super.key,
    required this.nombre,
    required this.codigo,
    required this.programa,
    required this.marca,
    required this.minutosTarde,
    required this.habilitada,
    required this.onCambio,
    this.excusa,
    this.onExcusa,
  });

  @override
  State<FilaAsistencia> createState() => FilaAsistenciaState();
}

class FilaAsistenciaState extends State<FilaAsistencia> {
  late Marca _marca = widget.marca;
  late int _minutos = widget.minutosTarde;

  void _elegir(Marca marca) {
    setState(() => _marca = marca);
    widget.onCambio(marca, marca == Marca.tarde ? _minutos : null);
  }

  /// Ajuste fino del retraso, manteniendo pulsado «Tarde».
  ///
  /// No es un campo en la fila: en un salón de treinta, treinta campos de
  /// texto son treinta oportunidades de abrir el teclado sin querer. El valor
  /// por defecto cubre el caso normal y esto el excepcional.
  Future<void> _ajustarMinutos() async {
    final elegido = await showCompactSheet<int>(
      context: context,
      titulo: 'Minutos de retraso',
      subtitulo: widget.nombre,
      constructor: (contextoHoja) => Wrap(
        spacing: AppSpacing.gapSm,
        runSpacing: AppSpacing.gapSm,
        children: [
          for (final minutos in const [5, 10, 15, 20, 30, 45, 60])
            FilterChipCompact(
              etiqueta: '$minutos min',
              activo: _minutos == minutos,
              onTap: () => Navigator.of(contextoHoja).pop(minutos),
            ),
        ],
      ),
    );
    if (elegido == null) return;
    setState(() {
      _minutos = elegido;
      _marca = Marca.tarde;
    });
    widget.onCambio(Marca.tarde, elegido);
  }

  @override
  Widget build(BuildContext context) {
    return AcademicRow(
      titulo: widget.nombre,
      metadatos: [
        widget.codigo,
        if (_marca == Marca.tarde)
          '$_minutos min tarde'
        else if (_marca == Marca.ausente && widget.excusa != null)
          'Justificada · ${widget.excusa}'
        else if (_marca == Marca.ausente && widget.onExcusa != null)
          'Mantén pulsado para la excusa'
        else
          widget.programa,
      ],
      onLongPress: _marca == Marca.ausente ? widget.onExcusa : null,
      // Sin avatar en esta pantalla, a diferencia del resto de listados.
      //
      // No es por estética: los tres botones necesitan 44 dp cada uno para
      // cumplir el objetivo táctil mínimo, y con las iniciales delante en un
      // teléfono de 360 dp al nombre le quedaban unos 110 y se cortaba a la
      // mitad en la mayoría de los estudiantes. Aquí el nombre es lo que se
      // busca —se pasa lista leyendo, no reconociendo un círculo de colores—
      // así que las iniciales son lo que sobra.
      acento: switch (_marca) {
        Marca.presente => null,
        Marca.tarde => SemanticKind.warning,
        Marca.ausente =>
          widget.excusa != null ? SemanticKind.info : SemanticKind.danger,
      },
      estado: SelectorDeMarca(
        marca: _marca,
        habilitado: widget.habilitada,
        onElegir: _elegir,
        onAjustarTarde: _ajustarMinutos,
      ),
    );
  }
}
