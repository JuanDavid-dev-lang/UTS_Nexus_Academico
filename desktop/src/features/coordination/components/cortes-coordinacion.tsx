import { BookOpen, GraduationCap, LayoutGrid } from 'lucide-react';
import {
  DataTable,
  ErrorState,
  SkeletonTable,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui';
import type { FiltroCoordinacion } from '@/domain/schemas/coordination';
import {
  useDocentesCoordinacion,
  useGruposCoordinacion,
  useMateriasCoordinacion,
} from '../hooks/use-coordination';
import { columnasDocente, columnasGrupo, columnasMateria } from './columnas-coordinacion';

interface CortesCoordinacionProps {
  filtro: FiltroCoordinacion;
  busqueda: string;
  onClearSearch: () => void;
}

/** Los tres cortes del mismo conjunto. */
export function CortesCoordinacion({ filtro, busqueda, onClearSearch }: CortesCoordinacionProps) {
  const materias = useMateriasCoordinacion(filtro);
  const docentes = useDocentesCoordinacion(filtro);
  const grupos = useGruposCoordinacion(filtro);

  return (
    <Tabs defaultValue="materias">
      <TabsList>
        <TabsTrigger value="materias">
          <BookOpen className="size-4" aria-hidden />
          Materias
        </TabsTrigger>
        <TabsTrigger value="docentes">
          <GraduationCap className="size-4" aria-hidden />
          Docentes
        </TabsTrigger>
        <TabsTrigger value="grupos">
          <LayoutGrid className="size-4" aria-hidden />
          Grupos
        </TabsTrigger>
      </TabsList>

      <TabsContent value="materias">
        {materias.isPending ? (
          <SkeletonTable rows={8} />
        ) : materias.isError ? (
          <ErrorState error={materias.error} onRetry={() => void materias.refetch()} />
        ) : (
          <DataTable
            rows={materias.data}
            columns={columnasMateria}
            getRowId={(row) => row.subjectId}
            searchQuery={busqueda}
            onClearSearch={() => onClearSearch()}
            emptyTitle="Sin materias"
            emptyMessage="No hay materias en tus programas para el periodo elegido."
          />
        )}
      </TabsContent>

      <TabsContent value="docentes">
        {docentes.isPending ? (
          <SkeletonTable rows={8} />
        ) : docentes.isError ? (
          <ErrorState error={docentes.error} onRetry={() => void docentes.refetch()} />
        ) : (
          <DataTable
            rows={docentes.data}
            columns={columnasDocente}
            getRowId={(row) => row.userId}
            searchQuery={busqueda}
            onClearSearch={() => onClearSearch()}
            emptyTitle="Sin docentes"
            emptyMessage="Ningún docente dicta materias de tus programas en este periodo."
          />
        )}
      </TabsContent>

      <TabsContent value="grupos">
        {grupos.isPending ? (
          <SkeletonTable rows={8} />
        ) : grupos.isError ? (
          <ErrorState error={grupos.error} onRetry={() => void grupos.refetch()} />
        ) : (
          <DataTable
            rows={grupos.data}
            columns={columnasGrupo}
            getRowId={(row) => row.groupId}
            searchQuery={busqueda}
            onClearSearch={() => onClearSearch()}
            emptyTitle="Sin grupos"
            emptyMessage="No hay grupos abiertos en tus programas para el periodo elegido."
          />
        )}
      </TabsContent>
    </Tabs>
  );
}
