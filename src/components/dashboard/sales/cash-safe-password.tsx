'use client';

import * as React from 'react';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField, { type TextFieldProps } from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';

const MIN_LENGTH = 8;

// The safe password is not the account password: a plain text field masked with CSS keeps the
// browser from offering to save it (or to fill in the account's). Browsers without that CSS get
// a password field, so the text is never shown.
export function SafePasswordField({ onChange, value, ...props }: Omit<TextFieldProps, 'onChange' | 'value'> & { value: string; onChange: (value: string) => void }): React.JSX.Element {
  const canMask = typeof CSS !== 'undefined' && CSS.supports('-webkit-text-security', 'disc');
  const block = (event: React.ClipboardEvent): void => event.preventDefault();
  return (
    <TextField
      {...props}
      type={canMask ? 'text' : 'password'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      autoComplete="off"
      onCopy={block}
      onCut={block}
      sx={canMask ? { '& input': { WebkitTextSecurity: 'disc' } } : undefined}
      slotProps={{ htmlInput: { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, 'data-1p-ignore': true, 'data-lpignore': 'true' } }}
    />
  );
}

export interface SafePasswordFormProps {
  configured: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (password: string) => void;
  onCancel?: () => void;
}

// Assign or change the password (administrators only; the server checks it too).
export function SafePasswordForm({ configured, busy, error, onSubmit, onCancel }: SafePasswordFormProps): React.JSX.Element {
  const [password, setPassword] = React.useState('');
  const [repeat, setRepeat] = React.useState('');
  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = repeat.length > 0 && repeat !== password;
  const ready = password.length >= MIN_LENGTH && repeat === password;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) onSubmit(password);
      }}
    >
      <Stack spacing={2} sx={{ maxWidth: 420, mx: 'auto', py: 1 }}>
        <Typography variant="h6" component="h2">
          {configured ? 'Cambiar la contraseña' : 'Asignar contraseña'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Es la contraseña de esta caja fuerte, distinta de la de tu cuenta.
        </Typography>
        <SafePasswordField
          label="Contraseña nueva"
          value={password}
          onChange={setPassword}
          autoFocus
          error={tooShort}
          helperText={`Mínimo ${MIN_LENGTH} caracteres.`}
        />
        <SafePasswordField
          label="Repite la contraseña nueva"
          value={repeat}
          onChange={setRepeat}
          error={mismatch}
          helperText={mismatch ? 'Las contraseñas no coinciden.' : ' '}
        />
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          {onCancel ? (
            <Button color="inherit" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
          ) : null}
          <Button type="submit" variant="contained" disabled={!ready || busy}>
            {busy ? 'Guardando…' : 'Guardar contraseña'}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
