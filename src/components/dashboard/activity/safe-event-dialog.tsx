'use client';

import * as React from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableFooter from '@mui/material/TableFooter';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';

export interface SafeEventData {
  createdAt: string;
  employeeName: string;
  cashRegisterName: string;
  storeName: string;
  // Only on money movements.
  type?: 'Deposit' | 'Withdrawal';
  source?: 'Drawer' | 'External';
  total?: number;
  reason?: string;
  pieces?: { denomination: string; kind: 'Bill' | 'Coin'; value: number; quantity: number; subtotal: number }[];
  // Only on openings and password changes.
  action?: 'Opened' | 'PasswordSet' | 'PasswordChanged';
}

const ACTION_TITLES = {
  Opened: 'Apertura de caja fuerte',
  PasswordSet: 'Contraseña de caja fuerte asignada',
  PasswordChanged: 'Contraseña de caja fuerte cambiada',
};

const money = (amount: number): string =>
  `$${amount.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Field({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <Stack direction="row" spacing={2} justifyContent="space-between">
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>
        {value}
      </Typography>
    </Stack>
  );
}

export function SafeEventDialog({ data, onClose }: { data: SafeEventData; onClose: () => void }): React.JSX.Element {
  let title = data.action ? ACTION_TITLES[data.action] : 'Retiro de caja fuerte';
  if (data.type === 'Deposit') title = 'Ingreso a caja fuerte';

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1}>
          <Field label="Fecha y hora" value={new Date(data.createdAt).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })} />
          <Field label="Empleado" value={data.employeeName} />
          <Field label="Sucursal" value={data.storeName} />
          <Field label="Caja" value={data.cashRegisterName} />
          {data.type ? (
            <>
              <Field label={data.type === 'Deposit' ? 'Origen del dinero' : 'Destino del dinero'} value={data.source === 'Drawer' ? 'Caja' : 'Externo'} />
              <Field label="Motivo" value={data.reason ?? ''} />
            </>
          ) : null}
        </Stack>
        {data.pieces ? (
          <Table size="small" sx={{ mt: 2, '& th, & td': { px: 1 } }}>
            <TableHead>
              <TableRow>
                <TableCell>Denominación</TableCell>
                <TableCell align="right">Piezas</TableCell>
                <TableCell align="right">Subtotal</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.pieces.map((piece) => (
                <TableRow key={piece.denomination}>
                  <TableCell>
                    {piece.kind === 'Bill' ? 'Billete' : 'Moneda'} de {money(piece.value)}
                  </TableCell>
                  <TableCell align="right">{piece.quantity}</TableCell>
                  <TableCell align="right">{money(piece.subtotal)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>
                  <Typography variant="subtitle2" color="text.primary">
                    Total
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="subtitle2" color="text.primary">
                    {money(data.total ?? 0)}
                  </Typography>
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="contained">
          Cerrar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
