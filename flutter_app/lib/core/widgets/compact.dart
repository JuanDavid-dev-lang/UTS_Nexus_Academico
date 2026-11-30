/// Componentes compactos del sistema de diseño móvil.
///
/// Existen para que la densidad sea una decisión tomada una vez y no una que
/// cada pantalla vuelve a tomar a su manera. Antes de esto convivían tres
/// formas de pintar «un estudiante con su nota y su estado», con tres altos
/// distintos y tres criterios distintos sobre qué es un metadato: la lista de
/// notas, la de asistencia y la de riesgo. Ninguna era peor que las otras;
/// el problema era que fueran tres.
///
/// Dos reglas que ninguno de estos componentes rompe:
///
///  - **El objetivo táctil no baja de [AppSpacing.tapTargetMin].** La densidad
///    se gana con el espacio muerto, nunca encogiendo lo que hay que tocar.
///  - **Los colores llegan como significado**, no como `Color`. Pasarle un
///    color suelto a cualquiera de estos widgets rompe el modo oscuro, porque
///    los hex canónicos de DESIGN.md §4 no alcanzan AA sobre las superficies
///    oliva.
library;

export 'compact/compact_header.dart';
export 'compact/academic_row.dart';
export 'compact/compact_stats.dart';
export 'compact/filter_bar.dart';
export 'compact/segmented_tabs.dart';
export 'compact/collapsible_section.dart';
export 'compact/compact_sheet.dart';
export 'compact/sticky_summary_bar.dart';
export 'compact/compact_states.dart';
