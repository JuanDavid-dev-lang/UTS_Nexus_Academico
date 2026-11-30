/**
 * Memoria de corta duración para un cálculo caro y de solo lectura.
 *
 * Guarda la **promesa**, no el resultado: dos peticiones iguales que llegan a
 * la vez comparten una sola agregación en vez de lanzar dos. Una promesa que
 * falla se olvida en el acto, para que el siguiente intento vuelva a la base en
 * lugar de repetir el error durante todo el TTL.
 *
 * El tope de entradas evita que un filtro por estudiante o por materia —uno
 * distinto en cada petición— la haga crecer sin límite: al llenarse se
 * descarta la entrada más antigua.
 */
export type CacheTtl<K, V> = {
  obtener(clave: K): Promise<V>;
  vaciar(): void;
  readonly tamano: number;
};

export function crearCacheTtl<K, V>(opciones: {
  calcular: (clave: K) => Promise<V>;
  serializar: (clave: K) => string;
  ttlMs: number;
  maxEntradas: number;
  ahora?: () => number;
}): CacheTtl<K, V> {
  const ahora = opciones.ahora ?? Date.now;
  const entradas = new Map<string, { expira: number; valor: Promise<V> }>();

  return {
    obtener(clave) {
      const id = opciones.serializar(clave);
      const existente = entradas.get(id);
      if (existente && existente.expira > ahora()) return existente.valor;

      entradas.delete(id);
      const valor = opciones.calcular(clave);
      entradas.set(id, { expira: ahora() + opciones.ttlMs, valor });
      valor.catch(() => {
        if (entradas.get(id)?.valor === valor) entradas.delete(id);
      });
      while (entradas.size > opciones.maxEntradas) {
        const masAntigua = entradas.keys().next().value;
        if (masAntigua === undefined) break;
        entradas.delete(masAntigua);
      }
      return valor;
    },
    vaciar() {
      entradas.clear();
    },
    get tamano() {
      return entradas.size;
    },
  };
}
