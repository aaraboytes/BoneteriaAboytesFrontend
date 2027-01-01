'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';

import apiClient from '@/lib/api-client';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { useUser } from '@/hooks/use-user';

import { errorMessage } from './error-message';

export function AccountDetailsForm(): React.JSX.Element {
  const { user, checkSession } = useUser();
  const [fullName, setFullName] = React.useState('');
  const [storeName, setStoreName] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  React.useEffect(() => {
    setFullName(user?.fullName ?? '');
  }, [user?.fullName]);

  React.useEffect(() => {
    if (!user) return;
    if (!user.storeId) {
      setStoreName('Sin sucursal');
      return;
    }
    apiClient
      .get<{ id: number; name: string }[]>('/Stores')
      .then((res) => setStoreName(res.data.find((s) => s.id === user.storeId)?.name ?? 'Sin sucursal'))
      .catch(() => setStoreName('No disponible'));
  }, [user]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage(null);
    try {
      await apiClient.put('/Auth/me', { fullName });
      await checkSession?.();
      setMessage({ type: 'success', text: 'Perfil actualizado.' });
    } catch (error) {
      setMessage({ type: 'error', text: errorMessage(error, 'No se pudieron guardar los cambios.') });
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  const readOnly = [
    { label: 'Usuario', value: user.username ?? '' },
    { label: 'Rol', value: user.role || 'Sin rol' },
    { label: 'Sucursal', value: storeName },
  ];

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader subheader="Puedes cambiar tu nombre. Lo demás lo cambia un administrador." title="Mis datos" />
        <Divider />
        <CardContent>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12 }}>
              <TextField
                fullWidth
                label="Nombre completo"
                onChange={(e) => setFullName(e.target.value)}
                required
                value={fullName}
              />
            </Grid>
            {readOnly.map((field) => (
              <Grid key={field.label} size={{ md: 4, xs: 12 }}>
                <TextField disabled fullWidth label={field.label} value={field.value} />
              </Grid>
            ))}
          </Grid>
          {message?.type === 'error' ? (
            <Alert severity="error" sx={{ mt: 2 }}>
              {message.text}
            </Alert>
          ) : null}
        </CardContent>
        <Divider />
        <CardActions sx={{ justifyContent: 'flex-end' }}>
          <Button disabled={isSaving || !fullName.trim()} type="submit" variant="contained">
            {isSaving ? 'Guardando...' : 'Guardar'}
          </Button>
        </CardActions>
      </Card>
      <NoticeSnackbar message={message?.type === 'success' ? message.text : null} onClose={() => setMessage(null)} />
    </form>
  );
}
