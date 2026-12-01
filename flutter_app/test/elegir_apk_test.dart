import 'package:flutter_test/flutter_test.dart';
import 'package:uts_academico/features/settings/data/elegir_apk.dart';

Map<String, Object> asset(String name) => {'name': name, 'size': 1};

void main() {
  // El orden en que la API de GitHub los lista: por nombre.
  final publicacion = [
    asset('latest.json'),
    asset('uts-nexus-academico-v1.12.0.apk'),
    asset('uts-nexus-academico-v1.12.0_arm64-v8a.apk'),
    asset('uts-nexus-academico-v1.12.0_armeabi-v7a.apk'),
    asset('UTS.Nexus.Academico_1.12.0_x64-setup.exe'),
  ];

  String? nombre(Map<dynamic, dynamic>? apk) => apk?['name'] as String?;

  test('un teléfono de 64 bits recibe el APK arm64', () {
    final apk = elegirApk(publicacion, ['arm64-v8a', 'armeabi-v7a', 'armeabi']);
    expect(nombre(apk), 'uts-nexus-academico-v1.12.0_arm64-v8a.apk');
  });

  test('un teléfono de 32 bits recibe el APK armeabi-v7a', () {
    final apk = elegirApk(publicacion, ['armeabi-v7a', 'armeabi']);
    expect(nombre(apk), 'uts-nexus-academico-v1.12.0_armeabi-v7a.apk');
  });

  test('un procesador sin APK propio recibe el universal', () {
    final apk = elegirApk(publicacion, ['x86_64']);
    expect(nombre(apk), 'uts-nexus-academico-v1.12.0.apk');
  });

  test('sin saber el procesador, el universal', () {
    expect(
      nombre(elegirApk(publicacion, const [])),
      'uts-nexus-academico-v1.12.0.apk',
    );
  });

  test(
    'una publicación anterior, sin APK por procesador, da el único que hay',
    () {
      final anterior = [
        asset('latest.json'),
        asset('uts-nexus-academico-v1.11.0.apk'),
      ];
      expect(
        nombre(elegirApk(anterior, ['arm64-v8a'])),
        'uts-nexus-academico-v1.11.0.apk',
      );
    },
  );

  test('sin ningún APK, null', () {
    expect(elegirApk([asset('latest.json')], ['arm64-v8a']), isNull);
  });

  test(
    'las versiones instaladas, que toman el primer .apk, reciben el universal',
    () {
      // Lo que hacían hasta la 1.11.0: `firstWhere(endsWith('.apk'))` sobre la
      // lista ordenada por nombre. Si el universal no fuera el primero, un
      // teléfono de 32 bits recibiría el APK arm64 y el sistema no lo instalaría.
      final ordenados = [...publicacion]
        ..sort(
          (a, b) => (a['name'] as String).toLowerCase().compareTo(
            (b['name'] as String).toLowerCase(),
          ),
        );
      final primero = ordenados.firstWhere(
        (a) => (a['name'] as String).endsWith('.apk'),
      );
      expect(primero['name'], 'uts-nexus-academico-v1.12.0.apk');
    },
  );
}
