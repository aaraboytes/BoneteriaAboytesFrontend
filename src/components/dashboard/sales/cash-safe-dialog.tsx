'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { useUser } from '@/hooks/use-user';
import apiClient from '@/lib/api-client';

import { denominationLabel, describeFailure, formatCents, totalCents, type SafeDenomination, type SafeFailure, type SafeState } from './cash-safe';
import { CashSafeMovementForm, type SafeMovementDraft } from './cash-safe-movement-form';
import { SafePasswordField, SafePasswordForm } from './cash-safe-password';
import { CashSafeSummary } from './cash-safe-view';

export interface CashSafeDialogProps {
  cashRegisterId: number;
  registerLabel: string;
  /** "Caja" can only be the source or destination with today's drawer open. */
  drawer: 'open' | 'closed' | 'pending';
  cashInDrawer: number | null;
  /** The drawer's cash may have changed. */
  onDrawerChanged: () => void;
  onClose: () => void;
}

// Mounted only while open: closing it (or changing drawer or cashier) forgets the password.
export function CashSafeDialog({ cashRegisterId, registerLabel, drawer, cashInDrawer, onDrawerChanged, onClose }: CashSafeDialogProps): React.JSX.Element {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const { user } = useUser();
  const isAdmin = ['administrador', 'admin'].includes(user?.role?.toLowerCase() ?? '');
  const canDeposit = user?.permissions?.includes('cash.income') ?? false;
  const canWithdraw = user?.permissions?.includes('cash.withdraw') ?? false;

  const base = `/CashSafes/${cashRegisterId}`;
  const [status, setStatus] = React.useState<{ configured: boolean; denominations: SafeDenomination[] } | null>(null);
  const [safe, setSafe] = React.useState<SafeState | null>(null);
  // Kept in memory only, never in storage, the URL or the console.
  const passwordRef = React.useRef('');
  const [typed, setTyped] = React.useState('');
  const [view, setView] = React.useState<'safe' | 'password' | SafeMovementDraft['type']>('safe');
  const [busy, setBusy] = React.useState(false);
  const busyRef = React.useRef(false);
  const [error, setError] = React.useState<string | null>(null);
  const [failure, setFailure] = React.useState<SafeFailure | null>(null);
  const [lockedFor, setLockedFor] = React.useState(0);
  const [unverified, setUnverified] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const loadStatus = React.useCallback(async (): Promise<void> => {
    setError(null);
    try {
      const res = await apiClient.get<{ configured: boolean; denominations: SafeDenomination[] }>(base);
      setStatus(res.data);
    } catch (err) {
      setError(describeFailure(err).message);
    }
  }, [base]);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const locked = lockedFor > 0;
  React.useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => setLockedFor((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [locked]);

  // One request at a time, even with a double click.
  const run = async (task: () => Promise<void>): Promise<void> => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setFailure(null);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // The password no longer opens the safe: ask for it again.
  const handleRejected = (rejected: SafeFailure): boolean => {
    if (!['SAFE_PASSWORD_INVALID', 'SAFE_LOCKED', 'SAFE_NOT_CONFIGURED'].includes(rejected.code ?? '')) return false;
    passwordRef.current = '';
    setSafe(null);
    setView('safe');
    setUnverified(false);
    if (rejected.code === 'SAFE_LOCKED') setLockedFor(rejected.retryAfterSeconds ?? 60);
    else setError(rejected.message);
    if (rejected.code === 'SAFE_NOT_CONFIGURED') void loadStatus();
    return true;
  };

  // Every call is recorded in Actividad: only to open, or to check after a lost answer.
  const openSafe = (password: string, review = false): Promise<void> =>
    run(async () => {
      try {
        const res = await apiClient.post<SafeState>(`${base}/open`, { password });
        passwordRef.current = password;
        setTyped('');
        setSafe(res.data);
        setView('safe');
        setUnverified(false);
        if (review) onDrawerChanged();
      } catch (err) {
        const rejected = describeFailure(err);
        setTyped('');
        if (!handleRejected(rejected)) setError(rejected.message);
      }
    });

  const savePassword = (password: string): Promise<void> =>
    run(async () => {
      try {
        await apiClient.put(`${base}/password`, { password });
        // With the safe open, keep working with the new one; otherwise it is asked for.
        if (safe) passwordRef.current = password;
        setTyped('');
        setLockedFor(0);
        setStatus((prev) => prev && { ...prev, configured: true });
        setView('safe');
        setNotice('Contraseña de la caja fuerte guardada.');
      } catch (err) {
        setError(describeFailure(err).message);
      }
    });

  const sendMovement = (draft: SafeMovementDraft): Promise<void> =>
    run(async () => {
      try {
        const res = await apiClient.post<{ safe: SafeState }>(`${base}/movements`, {
          password: passwordRef.current,
          type: draft.type,
          source: draft.source,
          pieces: draft.pieces.map((p) => ({ denomination: p.denomination, quantity: p.quantity })),
          reason: draft.reason,
        });
        setSafe(res.data.safe);
        setView('safe');
        setNotice(`${draft.type === 'Deposit' ? 'Ingreso' : 'Retiro'} de ${formatCents(totalCents(draft.pieces))} registrado.`);
        if (draft.source === 'Drawer') onDrawerChanged();
      } catch (err) {
        const rejected = describeFailure(err);
        if (handleRejected(rejected)) return;
        setFailure(rejected);
        if (rejected.unknown) setUnverified(true);
        // Someone else moved pieces meanwhile: show what is really left.
        if (rejected.missing) {
          setSafe(
            (prev) =>
              prev && {
                ...prev,
                pieces: prev.pieces.map((p) => {
                  const short = rejected.missing?.find((m) => m.denomination === p.denomination);
                  return short ? { ...p, quantity: short.available } : p;
                }),
              }
          );
        }
        if (rejected.code === 'NO_CASH_SESSION' || rejected.code === 'STALE_CASH_SESSION' || rejected.code === 'INSUFFICIENT_CASH') {
          onDrawerChanged();
        }
      }
    });

  const showView = (next: typeof view): void => {
    setError(null);
    setFailure(null);
    setView(next);
  };

  const drawerBlocked =
    drawer === 'pending'
      ? 'Hay una caja de un día anterior sin cerrar: solo se puede usar "Externo".'
      : drawer === 'closed'
        ? 'La caja está cerrada: solo se puede usar "Externo".'
        : canDeposit && canWithdraw
          ? null
          : 'Para usar "Caja" necesitas permiso de ingresos y de retiros de efectivo.';

  const movementError = failure ? (
    <Alert severity={failure.unknown ? 'warning' : 'error'}>
      {failure.unknown ? (
        <>
          {failure.message} <strong>El movimiento pudo haberse registrado.</strong> Revisa los movimientos antes de repetirlo.
        </>
      ) : (
        <>
          {failure.message}
          {failure.missing?.map((m) => {
            const d = status?.denominations.find((x) => x.code === m.denomination);
            return (
              <Typography key={m.denomination} variant="body2" component="span" display="block">
                {d ? denominationLabel(d) : m.denomination}: pediste {m.requested}, hay {m.available}.
              </Typography>
            );
          })}
        </>
      )}
    </Alert>
  ) : error ? (
    <Alert severity="error">{error}</Alert>
  ) : null;

  const lockedMessage = locked
    ? `Demasiados intentos: la caja fuerte está bloqueada. Podrás intentar en ${Math.floor(lockedFor / 60)}:${String(lockedFor % 60).padStart(2, '0')}.`
    : null;

  let content: React.ReactNode;
  if (!status) {
    content = error ? (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => void loadStatus()}>
            Reintentar
          </Button>
        }
      >
        {error}
      </Alert>
    ) : (
      <Stack alignItems="center" sx={{ py: 4 }}>
        <CircularProgress aria-label="Cargando la caja fuerte" />
      </Stack>
    );
  } else if (view === 'password' || (!status.configured && isAdmin)) {
    content = (
      <SafePasswordForm
        configured={status.configured}
        busy={busy}
        error={error}
        onSubmit={(password) => void savePassword(password)}
        onCancel={view === 'password' ? () => showView('safe') : undefined}
      />
    );
  } else if (!status.configured) {
    content = <Alert severity="info">Esta caja fuerte todavía no tiene contraseña. Pide a un administrador que la asigne.</Alert>;
  } else if (!safe) {
    content = (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (typed && !locked) void openSafe(typed);
        }}
      >
        <Stack spacing={2} sx={{ maxWidth: 420, mx: 'auto', py: 1 }}>
          <SafePasswordField label="Contraseña de la caja fuerte" value={typed} onChange={setTyped} autoFocus />
          {lockedMessage ? <Alert severity="error">{lockedMessage}</Alert> : error ? <Alert severity="error">{error}</Alert> : null}
          <Button type="submit" variant="contained" size="large" disabled={!typed || busy || locked}>
            {busy ? 'Abriendo…' : 'Abrir caja fuerte'}
          </Button>
          {isAdmin ? (
            <Button size="small" onClick={() => showView('password')} disabled={busy}>
              Cambiar contraseña
            </Button>
          ) : null}
        </Stack>
      </form>
    );
  } else if (view === 'safe') {
    content = (
      <Stack spacing={2}>
        {unverified ? (
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" disabled={busy} onClick={() => void openSafe(passwordRef.current, true)}>
                Revisar movimientos
              </Button>
            }
          >
            El último movimiento pudo haberse registrado. Revísalo antes de hacer otro.
          </Alert>
        ) : null}
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {canDeposit ? (
            <Button variant="contained" color="success" onClick={() => showView('Deposit')} disabled={unverified}>
              Ingresar
            </Button>
          ) : null}
          {canWithdraw ? (
            <Button variant="contained" color="error" onClick={() => showView('Withdrawal')} disabled={unverified}>
              Retirar
            </Button>
          ) : null}
          {isAdmin ? (
            <Button size="small" onClick={() => showView('password')} sx={{ ml: 'auto' }}>
              Cambiar contraseña
            </Button>
          ) : null}
        </Stack>
        <CashSafeSummary safe={safe} />
      </Stack>
    );
  } else {
    content = (
      <CashSafeMovementForm
        key={view}
        type={view}
        stock={safe.pieces}
        drawerBlocked={drawerBlocked}
        canUseExternal={view === 'Deposit' ? canDeposit : canWithdraw}
        cashInDrawer={drawerBlocked ? null : cashInDrawer}
        busy={busy}
        unverified={unverified}
        error={movementError}
        onSubmit={(draft) => void sendMovement(draft)}
        onReview={() => void openSafe(passwordRef.current, true)}
        onCancel={() => showView('safe')}
      />
    );
  }

  return (
    <>
      <Dialog
        open
        fullWidth
        fullScreen={phone}
        maxWidth="md"
        // A stray click outside must not throw away a capture; and never while sending.
        onClose={(_, reason) => {
          if (reason !== 'backdropClick' && !busyRef.current) onClose();
        }}
      >
        <DialogTitle>Caja fuerte · {registerLabel}</DialogTitle>
        <DialogContent>{content}</DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={onClose} disabled={busy}>
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>
      <NoticeSnackbar message={notice} onClose={() => setNotice(null)} />
    </>
  );
}
