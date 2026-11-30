import { useEffect, useState, type RefObject } from 'react';

/** Por debajo de esto se considera «arriba del todo» y el botón siempre se ve. */
const MARGEN_SUPERIOR_PX = 80;
/** Movimientos menores no cambian nada: el trackpad emite píxeles sueltos. */
const UMBRAL_PX = 6;

/**
 * Oculta un elemento flotante mientras se baja por el contenido y lo devuelve
 * al subir o al volver arriba.
 *
 * Es para el botón de Rubri: flota en la esquina inferior derecha y tapaba la
 * última columna de las tablas anchas —la definitiva de Notas— justo cuando
 * alguien bajaba a leerla. Quien baja está leyendo; quien sube busca algo.
 *
 * El desplazamiento ocurre dentro de cada pantalla (`PageContainer`), no en la
 * ventana, y `scroll` no burbujea: se escucha en fase de captura sobre el
 * contenedor común, así cualquier pantalla —y cualquier tabla con su propio
 * desplazamiento— cuenta sin que ninguna lo pida.
 */
export function useOcultoAlBajar(contenedor: RefObject<HTMLElement | null>): boolean {
  const [oculto, setOculto] = useState(false);

  useEffect(() => {
    const raiz = contenedor.current;
    if (!raiz) return;
    const ultimas = new WeakMap<EventTarget, number>();

    const alDesplazar = (evento: Event) => {
      const objetivo = evento.target;
      if (!(objetivo instanceof HTMLElement)) return;
      // Una tabla que solo se desplaza a lo ancho emite `scroll` con
      // `scrollTop` en 0: contarla volvería a enseñar el botón en plena lectura.
      if (objetivo.scrollHeight <= objetivo.clientHeight) return;
      const actual = objetivo.scrollTop;
      const anterior = ultimas.get(objetivo) ?? 0;
      ultimas.set(objetivo, actual);
      if (actual < MARGEN_SUPERIOR_PX) {
        setOculto(false);
        return;
      }
      if (Math.abs(actual - anterior) < UMBRAL_PX) return;
      setOculto(actual > anterior);
    };

    raiz.addEventListener('scroll', alDesplazar, { capture: true, passive: true });
    return () => raiz.removeEventListener('scroll', alDesplazar, { capture: true });
  }, [contenedor]);

  return oculto;
}
