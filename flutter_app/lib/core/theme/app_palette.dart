import 'package:flutter/material.dart';

import 'appearance/palettes.dart';
import 'app_theme.dart';

/// `#RRGGBB` → [Color]. Los hex de [TokensDeTono] y [Semantico] ya salen
/// normalizados (mayúsculas, con almohadilla), así que no hace falta pasar
/// por `normalizarHex` de nuevo.
///
/// Pública porque la pantalla de apariencia la necesita para pintar la
/// vista previa de un tono o una visión que todavía no es la activa —
/// `context.palette` solo resuelve la que ya está aplicada.
Color colorDeHex(String hex) =>
    Color(int.parse('FF${hex.substring(1)}', radix: 16));

/// Un par (color de texto/icono, fondo suave, borde) resuelto para el tono y
/// la visión activos. Ver [AppPalette.success] y compañía.
class SemanticTone {
  final Color fg;
  final Color bg;
  final Color border;
  const SemanticTone(this.fg, this.bg, this.border);

  factory SemanticTone._deSemantico(Semantico s) =>
      SemanticTone(colorDeHex(s.fg), colorDeHex(s.soft), colorDeHex(s.border));

  static SemanticTone _lerp(SemanticTone a, SemanticTone b, double t) =>
      SemanticTone(
        Color.lerp(a.fg, b.fg, t) ?? a.fg,
        Color.lerp(a.bg, b.bg, t) ?? a.bg,
        Color.lerp(a.border, b.border, t) ?? a.border,
      );

  /// Resuelve un estado semántico contra el tema activo.
  ///
  /// `brand` no es un estado de [TonosSemanticos]: es énfasis de marca
  /// (etiqueta de rol, chip de identidad) y se arma con el primario y el
  /// acento suave del TONO, no con la visión del color.
  static SemanticTone of(BuildContext context, SemanticKind kind) {
    final palette = context.palette;
    return switch (kind) {
      SemanticKind.success => palette.success,
      SemanticKind.warning => palette.warning,
      SemanticKind.danger => palette.danger,
      SemanticKind.info => palette.info,
      SemanticKind.brand => SemanticTone(
        palette.primary,
        palette.accentSoft,
        palette.accentSecondary,
      ),
    };
  }
}

/// Los colores del tono activo, resueltos una vez contra el tema de Material.
///
/// Existe porque `isDark ? AppColors.textMutedDark : AppColors.textMuted`
/// aparecía cincuenta y cinco veces repartido por las pantallas. No es solo
/// ruido: cada una de esas cincuenta y cinco copias es un sitio donde se puede
/// olvidar el caso oscuro, y olvidarlo no da error —da texto gris oscuro sobre
/// fondo oliva, que solo se ve cambiando de tema a mano.
///
/// Ahora además varía por tono y por visión del color: es una
/// `ThemeExtension`, así que cada `ThemeData` que construye [AppTheme] lleva
/// la suya y `Theme.of(context).extension<AppPalette>()` la resuelve como
/// cualquier otro dato de tema. Se lee con `context.palette`.
class AppPalette extends ThemeExtension<AppPalette> {
  final bool isDark;

  final Color bg;
  final Color surface;
  final Color surfaceAlt;
  final Color surfaceSunken;
  final Color border;
  final Color borderStrong;
  final Color text;
  final Color muted;
  final Color subtle;
  final Color primary;
  final Color onPrimary;
  final Color primarySoft;
  final Color primaryTint;
  final Color accent;
  final Color onAccent;
  final Color accentStrong;
  final Color accentSecondary;
  final Color accentSoft;

  /// Tres paradas del degradado de marca y el color de su velo. Ver
  /// [BrandSurface].
  final Color brandStart;
  final Color brandMid;
  final Color brandEnd;
  final Color veil;

  final SemanticTone success;
  final SemanticTone warning;
  final SemanticTone danger;
  final SemanticTone info;

  const AppPalette({
    required this.isDark,
    required this.bg,
    required this.surface,
    required this.surfaceAlt,
    required this.surfaceSunken,
    required this.border,
    required this.borderStrong,
    required this.text,
    required this.muted,
    required this.subtle,
    required this.primary,
    required this.onPrimary,
    required this.primarySoft,
    required this.primaryTint,
    required this.accent,
    required this.onAccent,
    required this.accentStrong,
    required this.accentSecondary,
    required this.accentSoft,
    required this.brandStart,
    required this.brandMid,
    required this.brandEnd,
    required this.veil,
    required this.success,
    required this.warning,
    required this.danger,
    required this.info,
  });

  /// Arma la paleta a partir de los tokens de un tono y los tonos semánticos
  /// de una visión del color — la misma pareja de argumentos que recibe
  /// `tokensDeTono()`/`tonosSemanticos()` del lado del escritorio.
  factory AppPalette.desde({
    required TokensDeTono tokens,
    required TonosSemanticos semanticos,
    required bool isDark,
  }) {
    Color c(String hex) => colorDeHex(hex);
    return AppPalette(
      isDark: isDark,
      bg: c(tokens.bg),
      surface: c(tokens.surface),
      surfaceAlt: c(tokens.surfaceAlt),
      surfaceSunken: c(tokens.surfaceSunken),
      border: c(tokens.border),
      borderStrong: c(tokens.borderStrong),
      text: c(tokens.text),
      muted: c(tokens.textMuted),
      subtle: c(tokens.textSubtle),
      primary: c(tokens.primary),
      onPrimary: c(tokens.onPrimary),
      primarySoft: c(tokens.primarySoft),
      primaryTint: c(tokens.primaryTint),
      accent: c(tokens.accent),
      onAccent: c(tokens.onAccent),
      accentStrong: c(tokens.accentStrong),
      accentSecondary: c(tokens.accentSecondary),
      accentSoft: c(tokens.accentSoft),
      brandStart: c(tokens.brandStart),
      brandMid: c(tokens.brandMid),
      brandEnd: c(tokens.brandEnd),
      veil: c(tokens.veil),
      success: SemanticTone._deSemantico(semanticos.success),
      warning: SemanticTone._deSemantico(semanticos.warning),
      danger: SemanticTone._deSemantico(semanticos.danger),
      info: SemanticTone._deSemantico(semanticos.info),
    );
  }

  /// Paleta institucional en visión normal: lo que se pintaba antes de que
  /// existiera el tono elegible, y lo que se usa cuando el widget que pide
  /// `context.palette` no cuelga de un `ThemeData` construido por
  /// [AppTheme] (por ejemplo, una prueba que arma su propio `MaterialApp`
  /// sin tema).
  static AppPalette _institucionalDe(Brightness brightness) {
    final modo = brightness == Brightness.dark
        ? ModoResuelto.dark
        : ModoResuelto.light;
    return AppPalette.desde(
      tokens: tokensDeTono(Tono.institucional, modo),
      semanticos: tonosSemanticos(VisionColor.normal, modo),
      isDark: brightness == Brightness.dark,
    );
  }

  static AppPalette of(BuildContext context) {
    final theme = Theme.of(context);
    return theme.extension<AppPalette>() ?? _institucionalDe(theme.brightness);
  }

  @override
  AppPalette copyWith({
    bool? isDark,
    Color? bg,
    Color? surface,
    Color? surfaceAlt,
    Color? surfaceSunken,
    Color? border,
    Color? borderStrong,
    Color? text,
    Color? muted,
    Color? subtle,
    Color? primary,
    Color? onPrimary,
    Color? primarySoft,
    Color? primaryTint,
    Color? accent,
    Color? onAccent,
    Color? accentStrong,
    Color? accentSecondary,
    Color? accentSoft,
    Color? brandStart,
    Color? brandMid,
    Color? brandEnd,
    Color? veil,
    SemanticTone? success,
    SemanticTone? warning,
    SemanticTone? danger,
    SemanticTone? info,
  }) => AppPalette(
    isDark: isDark ?? this.isDark,
    bg: bg ?? this.bg,
    surface: surface ?? this.surface,
    surfaceAlt: surfaceAlt ?? this.surfaceAlt,
    surfaceSunken: surfaceSunken ?? this.surfaceSunken,
    border: border ?? this.border,
    borderStrong: borderStrong ?? this.borderStrong,
    text: text ?? this.text,
    muted: muted ?? this.muted,
    subtle: subtle ?? this.subtle,
    primary: primary ?? this.primary,
    onPrimary: onPrimary ?? this.onPrimary,
    primarySoft: primarySoft ?? this.primarySoft,
    primaryTint: primaryTint ?? this.primaryTint,
    accent: accent ?? this.accent,
    onAccent: onAccent ?? this.onAccent,
    accentStrong: accentStrong ?? this.accentStrong,
    accentSecondary: accentSecondary ?? this.accentSecondary,
    accentSoft: accentSoft ?? this.accentSoft,
    brandStart: brandStart ?? this.brandStart,
    brandMid: brandMid ?? this.brandMid,
    brandEnd: brandEnd ?? this.brandEnd,
    veil: veil ?? this.veil,
    success: success ?? this.success,
    warning: warning ?? this.warning,
    danger: danger ?? this.danger,
    info: info ?? this.info,
  );

  @override
  AppPalette lerp(ThemeExtension<AppPalette>? other, double t) {
    if (other is! AppPalette) return this;
    Color lc(Color a, Color b) => Color.lerp(a, b, t) ?? a;
    return AppPalette(
      isDark: t < 0.5 ? isDark : other.isDark,
      bg: lc(bg, other.bg),
      surface: lc(surface, other.surface),
      surfaceAlt: lc(surfaceAlt, other.surfaceAlt),
      surfaceSunken: lc(surfaceSunken, other.surfaceSunken),
      border: lc(border, other.border),
      borderStrong: lc(borderStrong, other.borderStrong),
      text: lc(text, other.text),
      muted: lc(muted, other.muted),
      subtle: lc(subtle, other.subtle),
      primary: lc(primary, other.primary),
      onPrimary: lc(onPrimary, other.onPrimary),
      primarySoft: lc(primarySoft, other.primarySoft),
      primaryTint: lc(primaryTint, other.primaryTint),
      accent: lc(accent, other.accent),
      onAccent: lc(onAccent, other.onAccent),
      accentStrong: lc(accentStrong, other.accentStrong),
      accentSecondary: lc(accentSecondary, other.accentSecondary),
      accentSoft: lc(accentSoft, other.accentSoft),
      brandStart: lc(brandStart, other.brandStart),
      brandMid: lc(brandMid, other.brandMid),
      brandEnd: lc(brandEnd, other.brandEnd),
      veil: lc(veil, other.veil),
      success: SemanticTone._lerp(success, other.success, t),
      warning: SemanticTone._lerp(warning, other.warning, t),
      danger: SemanticTone._lerp(danger, other.danger, t),
      info: SemanticTone._lerp(info, other.info, t),
    );
  }
}

extension AppPaletteContext on BuildContext {
  /// Colores del tono activo. Ver [AppPalette].
  AppPalette get palette => AppPalette.of(this);
}
