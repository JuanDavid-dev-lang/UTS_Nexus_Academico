import { describe, expect, it } from 'vitest';
import { crearCacheTtl } from '../src/shared/ttl-cache.js';

/**
 * La caché del panel no puede servir datos viejos más allá del TTL ni repetir
 * un error, y dos peticiones iguales a la vez tienen que compartir el cálculo.
 */
function crear(ttlMs = 1000, maxEntradas = 10) {
  let reloj = 0;
  let llamadas = 0;
  let fallar = false;
  const cache = crearCacheTtl<string, number>({
    calcular: async () => {
      llamadas += 1;
      if (fallar) throw new Error('base caída');
      return llamadas;
    },
    serializar: clave => clave,
    ttlMs,
    maxEntradas,
    ahora: () => reloj,
  });
  return {
    cache,
    avanzar: (ms: number) => { reloj += ms; },
    llamadas: () => llamadas,
    fallar: (valor: boolean) => { fallar = valor; },
  };
}

describe('crearCacheTtl', () => {
  it('reutiliza dentro del TTL y recalcula al vencer', async () => {
    const c = crear();
    expect(await c.cache.obtener('a')).toBe(1);
    expect(await c.cache.obtener('a')).toBe(1);
    c.avanzar(1001);
    expect(await c.cache.obtener('a')).toBe(2);
  });

  it('dos peticiones simultáneas comparten un solo cálculo', async () => {
    const c = crear();
    const [x, y] = await Promise.all([c.cache.obtener('a'), c.cache.obtener('a')]);
    expect(x).toBe(y);
    expect(c.llamadas()).toBe(1);
  });

  it('un error no se guarda', async () => {
    const c = crear();
    c.fallar(true);
    await expect(c.cache.obtener('a')).rejects.toThrow('base caída');
    c.fallar(false);
    expect(await c.cache.obtener('a')).toBe(2);
  });

  it('vaciar obliga a recalcular', async () => {
    const c = crear();
    await c.cache.obtener('a');
    c.cache.vaciar();
    await c.cache.obtener('a');
    expect(c.llamadas()).toBe(2);
  });

  it('no pasa del tope de entradas', async () => {
    const c = crear(1000, 2);
    await c.cache.obtener('a');
    await c.cache.obtener('b');
    await c.cache.obtener('c');
    expect(c.cache.tamano).toBe(2);
  });
});
