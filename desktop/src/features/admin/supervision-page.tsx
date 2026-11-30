import { useCallback, useMemo, useState } from 'react';
import {
  BookOpen,
  GraduationCap,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  UsersRound,
} from 'lucide-react';
import { Badge, Button, PageContainer, PageHeader, StatCard } from '@/shared/ui';
import { useAdminModeStore } from '@/state/admin-mode.store';
import { useUserRole } from '@/state/session.store';
import { useDebounce } from '@/shared/hooks/use-debounce';
import type { UsuarioPersonal } from '@/domain/schemas/users';
import type { ProfesorAdmin } from '@/domain/schemas/academic';
import {
  useCuentasSupervision,
  useDocentesSupervision,
  useMateriasSupervision,
} from './hooks/use-supervision';
import { PestanaProfesores } from './components/pestana-profesores';
import { PestanaCuentas } from './components/pestana-cuentas';
import { FichaDocenteDialog } from './components/ficha-docente-dialog';
import { FichaCuentaDialog } from './components/ficha-cuenta-dialog';

export default function SupervisionAdminPage() {
  const role = useUserRole();
  const adminMode = useAdminModeStore((s) => s.adminMode);
  const toggleAdminMode = useAdminModeStore((s) => s.toggleAdminMode);

  const [activeTab, setActiveTab] = useState<'professors' | 'accounts'>('professors');
  const [profQuery, setProfQuery] = useState('');
  const [accQuery, setAccQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');

  const debouncedProfQuery = useDebounce(profQuery, 200);
  const debouncedAccQuery = useDebounce(accQuery, 200);

  // Estados de previsualización
  const [previewProf, setPreviewProf] = useState<ProfesorAdmin | null>(null);
  const [previewUser, setPreviewUser] = useState<UsuarioPersonal | null>(null);

  // Consultas
  const esAdmin = role === 'ADMIN';
  const accountsQuery = useCuentasSupervision(esAdmin);
  const professorsQuery = useDocentesSupervision(esAdmin);
  const subjectsQuery = useMateriasSupervision(esAdmin);

  // Métricas generales
  const stats = useMemo(() => {
    const allUsers = accountsQuery.data ?? [];
    const allProfs = professorsQuery.data ?? [];

    const totalAccounts = allUsers.length;
    const totalProfessors = allProfs.length;
    const activeProfessors = allProfs.filter((p) => p.estado === 'APROBADO').length;
    const pendingProfessors = allProfs.filter((p) => p.estado === 'PENDIENTE').length;
    const coordinators = allUsers.filter((u) => u.role === 'COORDINATOR').length;

    return { totalAccounts, totalProfessors, activeProfessors, pendingProfessors, coordinators };
  }, [accountsQuery.data, professorsQuery.data]);

  // Filtrado de profesores
  const filteredProfessors = useMemo(() => {
    const term = debouncedProfQuery.trim().toLowerCase();
    const list = professorsQuery.data ?? [];
    if (!term) return list;

    return list.filter(
      (p) =>
        p.nombres.toLowerCase().includes(term) ||
        p.apellidos.toLowerCase().includes(term) ||
        (p.cedula ? p.cedula.toLowerCase().includes(term) : false) ||
        (p.userId?.email ? p.userId.email.toLowerCase().includes(term) : false) ||
        p.programas.some((prog) => prog.toLowerCase().includes(term)),
    );
  }, [professorsQuery.data, debouncedProfQuery]);

  // Materias del profesor previsualizado
  const previewProfSubjects = useMemo(() => {
    if (!previewProf) return [];
    return (subjectsQuery.data ?? []).filter((s) => {
      if (s.professorId === previewProf._id) return true;
      return false;
    });
  }, [previewProf, subjectsQuery.data]);

  // Filtrado de cuentas
  const filteredAccounts = useMemo(() => {
    const term = debouncedAccQuery.trim().toLowerCase();
    let list = accountsQuery.data ?? [];
    if (roleFilter) {
      list = list.filter((u) => u.role === roleFilter);
    }
    if (!term) return list;

    return list.filter(
      (u) =>
        u.fullName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        u.role.toLowerCase().includes(term) ||
        u.programas.some((prog) => prog.toLowerCase().includes(term)),
    );
  }, [accountsQuery.data, debouncedAccQuery, roleFilter]);

  const verDocente = useCallback((docente: ProfesorAdmin) => setPreviewProf(docente), []);
  const verCuenta = useCallback((cuenta: UsuarioPersonal) => setPreviewUser(cuenta), []);

  return (
    <PageContainer>
      <PageHeader
        eyebrow={
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            <span>Consola de administración central</span>
            <Badge tone="primary" className="whitespace-nowrap">Modo admin activo</Badge>
          </div>
        }
        title="Supervisión global: cuentas y docentes"
        subtitle="Previsualización integral de todas las cuentas institucionales, docentes registrados y asignaciones académicas."
        actions={
          <Button variant="secondary" onClick={toggleAdminMode} className="gap-2">
            <UserCheck className="size-4 text-primary" aria-hidden />
            Cambiar a {adminMode ? 'Modo Normal' : 'Modo Admin'}
          </Button>
        }
      />

      {/* Métricas clave */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          index={0}
          label="Total de cuentas"
          value={stats.totalAccounts}
          hint="Usuarios registrados en el sistema"
          icon={Users}
          tone="primary"
        />
        <StatCard
          index={1}
          label="Docentes registrados"
          value={stats.totalProfessors}
          hint={`${stats.activeProfessors} activos · ${stats.pendingProfessors} pendientes`}
          icon={UserCog}
          tone="success"
        />
        <StatCard
          index={2}
          label="Coordinadores"
          value={stats.coordinators}
          hint="Gestión de programas académicos"
          icon={UsersRound}
          tone="primary"
        />
        <StatCard
          index={3}
          label="Materias creadas"
          value={subjectsQuery.data?.length ?? 0}
          hint="En todos los periodos y docentes"
          icon={BookOpen}
          tone="neutral"
        />
      </div>

      {/* Selector de pestañas */}
      <div className="flex items-center gap-2 border-b border-border pb-2 pt-4">
        <Button
          variant={activeTab === 'professors' ? 'primary' : 'ghost'}
          onClick={() => setActiveTab('professors')}
          className="gap-2"
        >
          <GraduationCap className="size-4" aria-hidden />
          Profesores ({filteredProfessors.length})
        </Button>
        <Button
          variant={activeTab === 'accounts' ? 'primary' : 'ghost'}
          onClick={() => setActiveTab('accounts')}
          className="gap-2"
        >
          <Users className="size-4" aria-hidden />
          Cuentas y usuarios ({filteredAccounts.length})
        </Button>
      </div>

      {activeTab === 'professors' && (
        <PestanaProfesores
          query={profQuery}
          onQuery={setProfQuery}
          filtrados={filteredProfessors}
          total={professorsQuery.data?.length ?? 0}
          isPending={professorsQuery.isPending}
          onPreview={verDocente}
        />
      )}

      {activeTab === 'accounts' && (
        <PestanaCuentas
          query={accQuery}
          onQuery={setAccQuery}
          roleFilter={roleFilter}
          onRoleFilter={setRoleFilter}
          filtradas={filteredAccounts}
          isPending={accountsQuery.isPending}
          onPreview={verCuenta}
        />
      )}

      <FichaDocenteDialog
        docente={previewProf}
        materias={previewProfSubjects}
        onClose={() => setPreviewProf(null)}
      />
      <FichaCuentaDialog cuenta={previewUser} onClose={() => setPreviewUser(null)} />
    </PageContainer>
  );
}
