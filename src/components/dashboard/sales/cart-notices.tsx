'use client';

import * as React from 'react';
import NextLink from 'next/link';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';

import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { formatMoney } from '@/lib/format';
import { paths } from '@/paths';

import type { SavedCart, UnsoldCharge } from './cart-storage';
import type { PendingState } from './use-saved-cart';

const time = (iso: string): string => new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export interface PendingSaleDialogProps {
  pending: SavedCart | null;
  state: PendingState;
  onRetry: () => void;
  onDiscard: () => void;
  onRecover: () => void;
}

// Shown when a charge got no answer (reload, closed tab or lost connection): the sale may exist.
// The server is asked about it; the cashier only decides when it can't tell.
export function PendingSaleDialog({ pending, state, onRetry, onDiscard, onRecover }: PendingSaleDialogProps): React.JSX.Element {
  const [confirming, setConfirming] = React.useState(false);
  const items = pending?.lines.reduce((sum, l) => sum + l.quantity, 0) ?? 0;

  const manual = state === 'manual';

  return (
    <>
      <Dialog open={pending !== null && !manual} fullWidth maxWidth="sm">
        <DialogTitle>Verificando si la venta se registró…</DialogTitle>
        <DialogContent>
          {state === 'offline' ? (
            <Alert severity="warning">
              Todavía no se sabe qué pasó: sin conexión o el cobro sigue en proceso. Se sigue consultando; este carrito no se puede cobrar hasta saberlo.
            </Alert>
          ) : (
            <Stack alignItems="center" sx={{ py: 2 }}>
              <CircularProgress aria-label="Verificando" />
            </Stack>
          )}
        </DialogContent>
        {state === 'offline' ? (
          <DialogActions>
            <Button component={NextLink} href={paths.dashboard.salesHistory} target="_blank" rel="noopener">
              Abrir Historial
            </Button>
            <Button variant="contained" onClick={onRetry}>
              Reintentar
            </Button>
          </DialogActions>
        ) : null}
      </Dialog>
      <Dialog open={pending !== null && manual && !confirming} fullWidth maxWidth="sm">
        <DialogTitle>Revisa si la venta se registró</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Se interrumpió un cobro y no sabemos si la venta quedó guardada. Intento: {pending?.sending ? time(pending.sending.at) : ''},{' '}
            {items} {items === 1 ? 'artículo' : 'artículos'}, total aproximado {formatMoney(pending?.sending?.total ?? 0)}.
          </DialogContentText>
          <DialogContentText sx={{ mt: 1 }}>Búscala en el Historial antes de volver a cobrar.</DialogContentText>
          {pending?.charges.map((c) => (
            <Alert key={c.orderId} severity="warning" sx={{ mt: 2 }}>
              Incluye un cobro de Mercado Pago de {formatMoney(Number(c.amount))}. Orden {c.orderId}.
            </Alert>
          ))}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button component={NextLink} href={paths.dashboard.salesHistory} target="_blank" rel="noopener">
            Abrir Historial
          </Button>
          <Button color="inherit" onClick={() => setConfirming(true)}>
            Recuperar, no se registró
          </Button>
          <Button variant="contained" onClick={onDiscard}>
            Descartar carrito
          </Button>
        </DialogActions>
      </Dialog>
      <ConfirmDialog
        open={pending !== null && manual && confirming}
        title="¿Seguro que no se registró?"
        confirmLabel="Sí, recuperar el carrito"
        destructive
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          onRecover();
        }}
      >
        Si la venta ya está en el Historial y vuelves a cobrarla, quedará cobrada dos veces.
      </ConfirmDialog>
    </>
  );
}

export interface UnsoldChargesProps {
  charges: UnsoldCharge[];
  onDismiss: (orderId: string) => void;
}

// Money collected on the terminal that ended up in no sale.
export function UnsoldCharges({ charges, onDismiss }: UnsoldChargesProps): React.JSX.Element | null {
  const [target, setTarget] = React.useState<UnsoldCharge | null>(null);
  if (charges.length === 0) return null;

  return (
    <Stack spacing={1}>
      {charges.map((c) => (
        <Alert
          key={c.orderId}
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={() => setTarget(c)}>
              Quitar aviso
            </Button>
          }
        >
          Cobro de Mercado Pago sin venta confirmada: {formatMoney(Number(c.amount))}, orden <strong>{c.orderId}</strong> ({time(c.at)}). Avisa a un
          administrador.
        </Alert>
      ))}
      <ConfirmDialog
        open={target !== null}
        title="¿Quitar el aviso?"
        confirmLabel="Quitar aviso"
        destructive
        onClose={() => setTarget(null)}
        onConfirm={() => {
          if (target) onDismiss(target.orderId);
          setTarget(null);
        }}
      >
        Anota antes la orden {target?.orderId} por {formatMoney(Number(target?.amount ?? 0))}: ya no volverá a mostrarse.
      </ConfirmDialog>
    </Stack>
  );
}
