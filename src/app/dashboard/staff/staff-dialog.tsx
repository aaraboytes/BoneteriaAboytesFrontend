'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

import apiClient from '@/lib/api-client';
import { useUser } from '@/hooks/use-user';
import { errorMessage } from '@/components/dashboard/account/error-message';

import type { StaffRecord, StoreOption } from './staff-client';

const ROLES = ['Administrador', 'Desarrollador', 'Jefe', 'Gerente', 'Empleado', 'Bodega'];
const MIN_PASSWORD = 8;

export interface StaffDialogProps {
  open: boolean;
  staff?: StaffRecord;
  stores: StoreOption[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const emptyForm = { fullName: '', username: '', role: 'Empleado', storeId: 0, password: '', pin: '' };

export function StaffDialog({ open, staff, stores, onClose, onSuccess }: StaffDialogProps): React.JSX.Element {
  const { user: currentUser, checkSession } = useUser();
  const [form, setForm] = React.useState(emptyForm);
  const [usernameTouched, setUsernameTouched] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const isEdit = Boolean(staff);
  const isSelf = staff !== undefined && staff.id === String(currentUser?.id);

  React.useEffect(() => {
    if (!open) return;
    setForm(
      staff
        ? {
            ...emptyForm,
            fullName: staff.fullName,
            username: staff.username,
            role: staff.role,
            storeId: staff.storeId ?? 0,
          }
        : emptyForm
    );
    setUsernameTouched(Boolean(staff));
    setError(null);
    setConfirmOpen(false);
  }, [open, staff]);

  const set = (changes: Partial<typeof emptyForm>) => setForm((prev) => ({ ...prev, ...changes }));

  const roles = ROLES.includes(form.role) ? ROLES : [...ROLES, form.role];
  // A store that was removed later stays as-is unless the user picks another one.
  const knownStore = form.storeId === 0 || stores.some((s) => s.id === form.storeId);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!form.fullName.trim() || !form.username) {
      setError('Escribe el nombre y el usuario.');
      return;
    }
    if ((!isEdit || form.password) && form.password.length < MIN_PASSWORD) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
      return;
    }
    if (form.pin && form.pin.length < 4) {
      setError('El PIN debe tener de 4 a 6 dígitos.');
      return;
    }

    const payload = {
      fullName: form.fullName.trim(),
      username: form.username,
      role: form.role,
      storeId: knownStore ? form.storeId : undefined,
      password: form.password || undefined,
      pin: form.pin || undefined,
    };

    setSaving(true);
    try {
      if (staff) {
        await apiClient.put(`/Users/${staff.id}`, payload);
        if (isSelf) await checkSession?.();
      } else {
        await apiClient.post('/Users', payload);
      }
      onSuccess(staff ? 'Cambios guardados.' : 'Empleado creado.');
    } catch (error_) {
      setError(errorMessage(error_, 'No se pudo guardar el empleado.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!staff) return;
    setSaving(true);
    try {
      await apiClient.delete(`/Users/${staff.id}`);
      onSuccess('Empleado desactivado.');
    } catch (error_) {
      setError(errorMessage(error_, 'No se pudo desactivar el empleado.'));
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  return (
    <React.Fragment>
      <Dialog fullWidth maxWidth="sm" onClose={onClose} open={open}>
        <form noValidate onSubmit={handleSubmit}>
          <DialogTitle>{isEdit ? 'Editar empleado' : 'Nuevo empleado'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2.5}>
              {error ? <Alert severity="error">{error}</Alert> : null}
              <TextField
                autoComplete="off"
                fullWidth
                label="Nombre completo"
                onChange={(e) => {
                  const fullName = e.target.value;
                  set(usernameTouched ? { fullName } : { fullName, username: fullName.toLowerCase().replaceAll(/\s+/g, '') });
                }}
                required
                value={form.fullName}
              />
              <TextField
                autoComplete="off"
                fullWidth
                helperText="Para iniciar sesión, sin espacios"
                label="Usuario"
                onChange={(e) => {
                  setUsernameTouched(true);
                  set({ username: e.target.value.replaceAll(/\s+/g, '') });
                }}
                required
                value={form.username}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField fullWidth label="Rol" onChange={(e) => set({ role: e.target.value })} select value={form.role}>
                  {roles.map((role) => (
                    <MenuItem key={role} value={role}>
                      {role}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  fullWidth
                  label="Sucursal"
                  onChange={(e) => set({ storeId: Number(e.target.value) })}
                  select
                  value={form.storeId}
                >
                  <MenuItem value={0}>Sin sucursal</MenuItem>
                  {stores.map((store) => (
                    <MenuItem key={store.id} value={store.id}>
                      {store.name}
                    </MenuItem>
                  ))}
                  {knownStore ? null : <MenuItem value={form.storeId}>Sucursal dada de baja</MenuItem>}
                </TextField>
              </Stack>
              <TextField
                autoComplete="new-password"
                fullWidth
                helperText={
                  isEdit
                    ? `Déjala vacía para no cambiarla. Mínimo ${MIN_PASSWORD} caracteres.`
                    : `Mínimo ${MIN_PASSWORD} caracteres`
                }
                label={isEdit ? 'Contraseña nueva' : 'Contraseña'}
                onChange={(e) => set({ password: e.target.value })}
                required={!isEdit}
                type="password"
                value={form.password}
              />
              <TextField
                autoComplete="new-password"
                fullWidth
                helperText={
                  isEdit
                    ? '4 a 6 dígitos para cobrar rápido. Déjalo vacío para no cambiarlo.'
                    : '4 a 6 dígitos para identificarse rápido al cobrar.'
                }
                label="PIN de cajero (opcional)"
                onChange={(e) => set({ pin: e.target.value.replaceAll(/\D/g, '').slice(0, 6) })}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                type="password"
                value={form.pin}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ justifyContent: 'space-between', px: 3, py: 2 }}>
            {isEdit && !isSelf ? (
              <Button color="error" disabled={saving} onClick={() => setConfirmOpen(true)} variant="outlined">
                Desactivar
              </Button>
            ) : (
              <span />
            )}
            <Stack direction="row" spacing={1}>
              <Button color="inherit" onClick={onClose}>
                Cancelar
              </Button>
              <Button disabled={saving} type="submit" variant="contained">
                {isEdit ? 'Guardar' : 'Crear'}
              </Button>
            </Stack>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog fullWidth maxWidth="xs" onClose={() => setConfirmOpen(false)} open={open ? confirmOpen : false}>
        <DialogTitle>Desactivar empleado</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {staff?.fullName} ya no podrá iniciar sesión ni aparecerá en la lista de personal. Sus ventas y cortes se
            conservan.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirmOpen(false)}>
            Cancelar
          </Button>
          <Button color="error" disabled={saving} onClick={handleDeactivate} variant="contained">
            Desactivar
          </Button>
        </DialogActions>
      </Dialog>
    </React.Fragment>
  );
}
