'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

import apiClient from '@/lib/api-client';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { errorMessage } from '@/components/dashboard/account/error-message';

const MIN_LENGTH = 8;

export function UpdatePasswordForm(): React.JSX.Element {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [message, setMessage] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (password.length < MIN_LENGTH) {
      setMessage({ type: 'error', text: `La contraseña nueva debe tener al menos ${MIN_LENGTH} caracteres.` });
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ type: 'error', text: 'Las contraseñas nuevas no coinciden.' });
      return;
    }

    try {
      setLoading(true);
      await apiClient.put('/Auth/password', { currentPassword, newPassword: password });
      setMessage({ type: 'success', text: 'Contraseña actualizada.' });
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setMessage({ type: 'error', text: errorMessage(error, 'No se pudo cambiar la contraseña.') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Card>
        <CardHeader subheader="Cambia la contraseña con la que inicias sesión" title="Contraseña" />
        <Divider />
        <CardContent>
          <Stack spacing={3} sx={{ maxWidth: 'sm' }}>
            {message?.type === 'error' ? <Alert severity="error">{message.text}</Alert> : null}
            <TextField
              autoComplete="current-password"
              label="Contraseña actual"
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              type="password"
              value={currentPassword}
            />
            <TextField
              autoComplete="new-password"
              helperText={`Mínimo ${MIN_LENGTH} caracteres`}
              label="Contraseña nueva"
              onChange={(e) => setPassword(e.target.value)}
              required
              type="password"
              value={password}
            />
            <TextField
              autoComplete="new-password"
              label="Confirmar contraseña nueva"
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </Stack>
        </CardContent>
        <Divider />
        <CardActions sx={{ justifyContent: 'flex-end' }}>
          <Button disabled={loading} type="submit" variant="contained">
            {loading ? <CircularProgress color="inherit" size={24} /> : 'Cambiar contraseña'}
          </Button>
        </CardActions>
      </Card>
      <NoticeSnackbar message={message?.type === 'success' ? message.text : null} onClose={() => setMessage(null)} />
    </form>
  );
}
