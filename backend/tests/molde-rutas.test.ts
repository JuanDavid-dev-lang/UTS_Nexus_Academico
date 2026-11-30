import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * El molde de un módulo: un `*.routes.ts` no importa un modelo de Mongoose; le
 * pide los datos a su servicio. Se movieron las consultas de los 21 archivos
 * que lo incumplían, y esta prueba impide que vuelva a pasar sin que nadie lo
 * note: la regla no falla de ninguna otra forma visible.
 */
const MODULOS = join(__dirname, '..', 'src', 'modules');

function archivosDeRutas(): string[] {
  return readdirSync(MODULOS, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .flatMap(d =>
      readdirSync(join(MODULOS, d.name))
        .filter(f => f.endsWith('.routes.ts'))
        .map(f => join(MODULOS, d.name, f)),
    );
}

describe('molde de los módulos', () => {
  it('ningún archivo de rutas importa un modelo', () => {
    const infractores = archivosDeRutas().filter(f =>
      /from ['"]\.\.\/\.\.\/models\//.test(readFileSync(f, 'utf-8')),
    );
    expect(infractores).toEqual([]);
  });
});
