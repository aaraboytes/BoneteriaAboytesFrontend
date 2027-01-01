'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';

import { denominationLabel, formatCents, MAX_PIECES, subtotalCents, toCents, totalCents, valueLabel, type SafeMovement, type SafePiece } from './cash-safe';

export interface SafeMovementDraft {
  type: SafeMovement['type'];
  source: SafeMovement['source'];
  pieces: SafePiece[];
  reason: string;
}

export interface SafeMovementFormProps {
  type: SafeMovement['type'];
  /** What the safe holds now. */
  stock: SafePiece[];
  /** Why "Caja" can't be chosen; null when it can. */
  drawerBlocked: string | null;
  canUseExternal: boolean;
  cashInDrawer: number | null;
  busy: boolean;
  /** The last attempt got no answer: nothing can be sent until the movements are reviewed. */
  unverified: boolean;
  error: React.ReactNode;
  onSubmit: (draft: SafeMovementDraft) => void;
  onReview: () => void;
  onCancel: () => void;
}

export function CashSafeMovementForm({
  type,
  stock,
  drawerBlocked,
  canUseExternal,
  cashInDrawer,
  busy,
  unverified,
  error,
  onSubmit,
  onReview,
  onCancel,
}: SafeMovementFormProps): React.JSX.Element {
  const deposit = type === 'Deposit';
  const [chosen, setChosen] = React.useState<SafeMovement['source'] | null>(null);
  const [quantities, setQuantities] = React.useState<Record<string, string>>({});
  const [reason, setReason] = React.useState('');
  const [reviewing, setReviewing] = React.useState(false);

  // With only one possible source there is nothing to choose.
  const only: SafeMovement['source'] | null = drawerBlocked ? (canUseExternal ? 'External' : null) : canUseExternal ? null : 'Drawer';
  const source = chosen === 'Drawer' && drawerBlocked ? null : (only ?? chosen);

  const pieces = stock
    .map((p) => ({ ...p, available: p.quantity, quantity: Number(quantities[p.denomination] || 0) }))
    .filter((p) => p.quantity > 0);
  const total = totalCents(pieces);
  const tooMany = pieces.some((p) => p.quantity > MAX_PIECES);
  const short = !deposit && pieces.some((p) => p.quantity > p.available);
  // Putting money from the drawer into the safe takes it out of the drawer.
  const noCash = deposit && source === 'Drawer' && cashInDrawer != null && total > toCents(cashInDrawer);
  const valid = source !== null && total > 0 && !tooMany && !short && !noCash && reason.trim().length > 0;
  // A rejection can change the stock under the summary: go back to the capture then.
  if (reviewing && !valid && !unverified) setReviewing(false);

  const sourceTitle = deposit ? '¿De dónde sale el dinero?' : '¿A dónde va el dinero?';
  const sourceName = source === 'Drawer' ? 'Caja' : 'Externo';

  if (reviewing && (valid || unverified)) {
    return (
      <Stack spacing={2}>
        <Typography variant="h6" component="h2">
          Revisa el {deposit ? 'ingreso' : 'retiro'}
        </Typography>
        <Box>
          <Typography variant="h3" component="p" sx={{ fontWeight: 800, fontSize: '2.25rem' }}>
            {formatCents(total)}
          </Typography>
          <Typography variant="body2">
            {deposit ? 'Origen' : 'Destino'}: <strong>{sourceName}</strong>
            {source === 'Drawer' ? ' (también queda registrado en la caja)' : ''}
          </Typography>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            Motivo: {reason.trim()}
          </Typography>
        </Box>
        <Table size="small" aria-label="Piezas del movimiento">
          <TableBody>
            {pieces.map((p) => (
              <TableRow key={p.denomination}>
                <TableCell>{denominationLabel(p)}</TableCell>
                <TableCell align="right">× {p.quantity}</TableCell>
                <TableCell align="right">{formatCents(subtotalCents(p))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {error}
        <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
          <Button color="inherit" onClick={unverified ? onCancel : () => setReviewing(false)} disabled={busy}>
            {unverified ? 'Volver' : 'Corregir'}
          </Button>
          {unverified ? (
            <Button variant="contained" color="warning" onClick={onReview} disabled={busy}>
              Revisar movimientos
            </Button>
          ) : null}
          <Button
            variant="contained"
            color={deposit ? 'success' : 'error'}
            disabled={busy || unverified}
            // A barcode scanner ends with Enter: it must never confirm a movement.
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            onClick={() => source && onSubmit({ type, source, pieces, reason: reason.trim() })}
          >
            {busy ? 'Registrando…' : deposit ? 'Confirmar ingreso' : 'Confirmar retiro'}
          </Button>
        </Stack>
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h2">
        {deposit ? 'Ingresar a la caja fuerte' : 'Retirar de la caja fuerte'}
      </Typography>

      <Box>
        <Typography variant="subtitle2" id="safe-source" gutterBottom>
          {sourceTitle}
        </Typography>
        <ToggleButtonGroup exclusive size="small" color="primary" aria-labelledby="safe-source" value={source} onChange={(_, value) => value && setChosen(value)}>
          <ToggleButton value="Drawer" disabled={Boolean(drawerBlocked)} sx={{ px: 3 }}>
            Caja
          </ToggleButton>
          <ToggleButton value="External" disabled={!canUseExternal} sx={{ px: 3 }}>
            Externo
          </ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
          {drawerBlocked ??
            (cashInDrawer == null
              ? '"Caja" registra también el movimiento en la caja; "Externo" no la cambia.'
              : `Efectivo en caja: ${formatCents(toCents(cashInDrawer))}. "Externo" no cambia la caja.`)}
        </Typography>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
        {(['Bill', 'Coin'] as const).map((kind) => (
          <Stack key={kind} spacing={1} sx={{ flex: 1 }}>
            <Typography variant="subtitle2">{kind === 'Bill' ? 'Billetes' : 'Monedas'}</Typography>
            {stock
              .filter((p) => p.kind === kind)
              .map((p) => {
                const quantity = Number(quantities[p.denomination] || 0);
                const over = quantity > MAX_PIECES || (!deposit && quantity > p.quantity);
                const note =
                  quantity > MAX_PIECES ? 'Cantidad demasiado grande' : deposit ? null : `${over ? 'Solo hay' : 'Disponibles:'} ${p.quantity}`;
                return (
                  <Stack key={p.denomination} direction="row" spacing={1.5} alignItems="center">
                    <Typography variant="body2" sx={{ width: 52, flexShrink: 0, fontWeight: 600 }}>
                      {valueLabel(p.value)}
                    </Typography>
                    <TextField
                      size="small"
                      value={quantities[p.denomination] ?? ''}
                      placeholder="0"
                      error={over}
                      onChange={(e) => {
                        const text = e.target.value;
                        if (/^\d*$/.test(text)) setQuantities((prev) => ({ ...prev, [p.denomination]: text }));
                      }}
                      slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'off', 'aria-label': `Piezas de ${denominationLabel(p).toLowerCase()}` } }}
                      sx={{ width: 96, flexShrink: 0 }}
                    />
                    <Box sx={{ minWidth: 0, flex: 1, textAlign: 'right' }}>
                      <Typography variant="body2">{quantity > 0 && quantity <= MAX_PIECES ? formatCents(toCents(p.value) * quantity) : ''}</Typography>
                      {note ? (
                        <Typography variant="caption" color={over ? 'error' : 'text.secondary'} component="p">
                          {note}
                        </Typography>
                      ) : null}
                    </Box>
                  </Stack>
                );
              })}
          </Stack>
        ))}
      </Stack>

      <TextField
        label="Motivo"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: 200 } }}
      />

      {/* Errors and total stay in sight while the denominations scroll. */}
      <Stack
        spacing={1}
        sx={{ position: 'sticky', bottom: -20, px: 2, py: 1.5, borderRadius: 1, bgcolor: 'background.paper', borderTop: '1px solid var(--mui-palette-divider)', zIndex: 1 }}
      >
        {error}
        {noCash ? <Alert severity="error">No hay suficiente efectivo en caja: disponible {formatCents(toCents(cashInDrawer ?? 0))}.</Alert> : null}
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ mr: 'auto' }} role="status">
            <Typography variant="caption" color="text.secondary">
              Total
            </Typography>
            <Typography variant="h6" component="p" sx={{ fontWeight: 800 }}>
              {tooMany ? '—' : formatCents(total)}
            </Typography>
          </Box>
          <Button color="inherit" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          {unverified ? (
            <Button variant="contained" color="warning" onClick={onReview} disabled={busy}>
              Revisar movimientos
            </Button>
          ) : (
            <Button variant="contained" onClick={() => setReviewing(true)} disabled={!valid || busy}>
              Revisar
            </Button>
          )}
        </Stack>
      </Stack>
    </Stack>
  );
}
