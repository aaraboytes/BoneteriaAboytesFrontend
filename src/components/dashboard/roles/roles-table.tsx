'use client';

import * as React from 'react';
import NextLink from 'next/link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { PencilSimple as PencilIcon } from '@phosphor-icons/react/dist/ssr/PencilSimple';
import { Plus as PlusIcon } from '@phosphor-icons/react/dist/ssr/Plus';
import { Trash as TrashIcon } from '@phosphor-icons/react/dist/ssr/Trash';

import { paths } from '@/paths';
import apiClient from '@/lib/api-client';
import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { PageHeader } from '@/components/core/page-header';

import { RoleDialog, type PermissionOption, type RoleItem } from './role-dialog';

interface EmployeeRoleItem {
  /** Employee.Role; "" for employees saved without one. */
  name: string;
  employeeCount: number;
  permissions: { code: string; description: string }[];
}

const cardGrid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', xl: '1fr 1fr 1fr' } };

const countLabel = (count: number): string => `${count} ${count === 1 ? 'empleado' : 'empleados'}`;

export function RolesTable(): React.JSX.Element {
  const [employeeRoles, setEmployeeRoles] = React.useState<EmployeeRoleItem[]>([]);
  const [roles, setRoles] = React.useState<RoleItem[]>([]);
  const [permissions, setPermissions] = React.useState<PermissionOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [selectedRole, setSelectedRole] = React.useState<RoleItem | null>(null);
  const [deleting, setDeleting] = React.useState<RoleItem | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const fetchRoles = React.useCallback(async () => {
    setError(null);
    try {
      const [builtIn, groups, codes] = await Promise.all([
        apiClient.get<EmployeeRoleItem[]>('/StaffGroups/employee-roles'),
        apiClient.get<RoleItem[]>('/StaffGroups'),
        apiClient.get<PermissionOption[]>('/Permissions'),
      ]);
      setEmployeeRoles(builtIn.data);
      setRoles(groups.data);
      setPermissions(codes.data);
    } catch (err) {
      console.error('Failed to fetch roles', err);
      setError('Error al cargar los roles.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchRoles();
  }, [fetchRoles]);

  const openDialog = (role: RoleItem | null): void => {
    setSelectedRole(role);
    setDialogOpen(true);
  };

  const confirmDelete = async (): Promise<void> => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await apiClient.delete(`/StaffGroups/${deleting.id}`);
      setDeleting(null);
      setNotice('Rol eliminado.');
      await fetchRoles();
    } catch (err) {
      console.error('Failed to delete role', err);
      setDeleteError('No se pudo eliminar el rol.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <Stack spacing={4}>
      <PageHeader
        title="Roles y Permisos"
        description="Lo que una persona puede hacer es lo de su rol de empleado más lo que sumen sus roles adicionales."
        actions={
          <Button variant="contained" startIcon={<PlusIcon />} sx={{ whiteSpace: 'nowrap' }} onClick={() => openDialog(null)}>
            Nuevo rol adicional
          </Button>
        }
      />

      {error ? <Alert severity="error">{error}</Alert> : null}

      {loading ? (
        <Box sx={{ p: 6, textAlign: 'center' }}>
          <CircularProgress />
        </Box>
      ) : error ? null : (
        <>
          <Stack spacing={2}>
            <Box>
              <Typography variant="h6" component="h2">
                Roles de empleado
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Cada empleado tiene uno, con permisos fijos. Se asigna en{' '}
                <Link component={NextLink} href={paths.dashboard.staff}>
                  Personal
                </Link>
                .
              </Typography>
            </Box>
            <Box sx={cardGrid}>
              {employeeRoles.map((role) => (
                <Card key={role.name} variant="outlined">
                  <CardContent>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                        {role.name || 'Sin rol'}
                      </Typography>
                      <Chip size="small" label={countLabel(role.employeeCount)} />
                    </Stack>
                    <Box component="ul" sx={{ color: 'text.secondary', m: 0, mt: 1, pl: 2.5 }}>
                      {role.permissions.map((permission) => (
                        <Typography component="li" variant="body2" key={permission.code}>
                          {permission.description}
                        </Typography>
                      ))}
                    </Box>
                  </CardContent>
                </Card>
              ))}
            </Box>
          </Stack>

          <Stack spacing={2}>
            <Box>
              <Typography variant="h6" component="h2">
                Roles adicionales
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Suman permisos a algunos empleados sin cambiar su rol de empleado.
              </Typography>
            </Box>
            {roles.length === 0 ? (
              <Card variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                <Typography variant="subtitle1">Aún no hay roles adicionales</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                  Con los roles de empleado suele bastar. Crea uno si alguien necesita un permiso extra, por ejemplo una
                  cajera que también hace devoluciones.
                </Typography>
                <Button variant="outlined" startIcon={<PlusIcon />} onClick={() => openDialog(null)}>
                  Crear rol adicional
                </Button>
              </Card>
            ) : (
              <Box sx={cardGrid}>
                {roles.map((role) => (
                  <Card key={role.id} variant="outlined" sx={{ display: 'flex', flexDirection: 'column' }}>
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                          {role.name}
                        </Typography>
                        <Chip size="small" label={countLabel(role.employeeIds.length)} />
                      </Stack>
                      {role.description ? (
                        <Typography variant="body2" sx={{ mt: 0.5 }}>
                          {role.description}
                        </Typography>
                      ) : null}
                      {role.permissions.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                          Sin permisos.
                        </Typography>
                      ) : (
                        <Box component="ul" sx={{ color: 'text.secondary', m: 0, mt: 1, pl: 2.5 }}>
                          {role.permissions.map((code) => (
                            <Typography component="li" variant="body2" key={code}>
                              {permissions.find((p) => p.code === code)?.description || code}
                            </Typography>
                          ))}
                        </Box>
                      )}
                    </CardContent>
                    <CardActions sx={{ justifyContent: 'flex-end' }}>
                      <Button size="small" startIcon={<PencilIcon />} onClick={() => openDialog(role)}>
                        Editar
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        startIcon={<TrashIcon />}
                        onClick={() => {
                          setDeleteError(null);
                          setDeleting(role);
                        }}
                      >
                        Eliminar
                      </Button>
                    </CardActions>
                  </Card>
                ))}
              </Box>
            )}
          </Stack>
        </>
      )}

      <RoleDialog
        open={dialogOpen}
        initialData={selectedRole}
        onClose={() => setDialogOpen(false)}
        onSaved={() => {
          setNotice('Rol guardado.');
          void fetchRoles();
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Eliminar rol adicional"
        confirmLabel="Eliminar"
        destructive
        busy={deleteBusy}
        error={deleteError}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      >
        Se eliminará «{deleting?.name}». Sus empleados pierden los permisos que les sumaba.
      </ConfirmDialog>
      <NoticeSnackbar message={notice} onClose={() => setNotice(null)} />
    </Stack>
  );
}
