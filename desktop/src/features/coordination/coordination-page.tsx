import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, PageContainer, PageHeader } from '@/shared/ui';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { can } from '@/core/auth/permissions';
import { useUserRole } from '@/state/session.store';
import {
  useExportarCoordinacion,
  useProgramasCoordinacion,
  useResumenCoordinacion,
} from './hooks/use-coordination';
import { FiltrosCoordinacion } from './components/filtros-coordinacion';
import { ResumenCoordinacion } from './components/resumen-coordinacion';
import { CortesCoordinacion } from './components/cortes-coordinacion';

/**
 * Coordinación: las carreras a cargo, de punta a punta.
 *
 * Tres cortes de un mismo conjunto —materias con su docente, docentes con sus
 * materias, grupos— y una sola barra de filtros para los tres. Separarlos en
 * tres pantallas con tres filtros habría multiplicado por tres el gesto de
 * «ahora mírame esto mismo pero del otro lado», que es exactamente lo que se
 * hace en una reunión de coordinación.
 *
 * Secretaría entra a esta misma pantalla y ve lo mismo. Lo único que no ve es
 * lo que no existe aquí: no hay ni un botón que escriba. La exportación sí,
 * porque exportar es leer.
 */

const HOY = new Date();
/** Semestre por defecto: el que está corriendo. Enero–junio es el 1. */
const PERIODO_ACTUAL = `${HOY.getFullYear()}-${HOY.getMonth() < 6 ? 1 : 2}`;

export default function CoordinationPage() {
  const role = useUserRole();
  const soloLectura = role === 'SECRETARY';

  const [period, setPeriod] = useState(PERIODO_ACTUAL);
  const [programa, setPrograma] = useState('');
  const [q, setQ] = useState('');
  const busqueda = useDebounce(q, 300);

  const filtro = useMemo(
    () => ({
      period: period || undefined,
      programa: programa || undefined,
      q: busqueda.trim() || undefined,
    }),
    [period, programa, busqueda],
  );

  const programas = useProgramasCoordinacion();
  const resumen = useResumenCoordinacion(filtro);
  const exportar = useExportarCoordinacion({ period, programa });

  const periodos = useMemo(() => {
    // Cuatro semestres hacia atrás desde el actual: más allá de eso ya no se
    // consulta desde coordinación, se consulta la fotografía del periodo.
    const anio = HOY.getFullYear();
    return [
      `${anio + 1}-1`,
      `${anio}-2`,
      `${anio}-1`,
      `${anio - 1}-2`,
      `${anio - 1}-1`,
    ];
  }, []);

  const alcanceTotal = programas.data?.alcanceTotal ?? false;

  return (
    <PageContainer>
      <PageHeader
        eyebrow={
          <>
            {soloLectura ? 'Secretaría · consulta' : 'Coordinación'}
            {!alcanceTotal && programas.data && (
              <span className="normal-case text-muted">
                · {programas.data.items.length} programa
                {programas.data.items.length === 1 ? '' : 's'} a cargo
              </span>
            )}
          </>
        }
        title="Panorama académico"
        subtitle={
          soloLectura
            ? 'Consulta y exporta las materias, los docentes y los grupos de tus programas'
            : 'Todas las materias, docentes y grupos de las carreras a tu cargo'
        }
        actions={
          can(role, 'coordination.export') && (
            <Button
              onClick={() => exportar.mutate()}
              disabled={exportar.isPending}
              variant="secondary"
            >
              <Download className="size-4" aria-hidden />
              {exportar.isPending ? 'Preparando…' : 'Exportar a Excel'}
            </Button>
          )
        }
      />


      <FiltrosCoordinacion
        period={period}
        onPeriod={setPeriod}
        periodos={periodos}
        programa={programa}
        onPrograma={setPrograma}
        programas={programas.data?.items ?? []}
        alcanceTotal={alcanceTotal}
        q={q}
        onQ={setQ}
      />

      <ResumenCoordinacion resumen={resumen} />

      <CortesCoordinacion filtro={filtro} busqueda={busqueda} onClearSearch={() => setQ('')} />
    </PageContainer>
  );
}
