/** Nota media. `null` no es un cero: es «todavía no hay nada calificado». */
export function nota(valor: number | null): string {
  return valor == null ? '—' : valor.toFixed(2);
}

export function porcentaje(valor: number | null): string {
  return valor == null ? '—' : `${Math.round(valor)}%`;
}
