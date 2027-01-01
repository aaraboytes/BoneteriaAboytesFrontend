'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';

import { formatDateTime } from '@/lib/format';

import { breakdownText, formatCents, subtotalCents, totalCents, valueLabel, type SafePiece, type SafeState } from './cash-safe';

function PieceTable({ title, unit, pieces }: { title: string; unit: string; pieces: SafePiece[] }): React.JSX.Element {
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Table size="small" aria-label={title}>
        <TableHead>
          <TableRow>
            <TableCell>{unit}</TableCell>
            <TableCell align="right">Piezas</TableCell>
            <TableCell align="right">Subtotal</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {pieces.map((piece) => (
            <TableRow key={piece.denomination} sx={piece.quantity === 0 ? { '& td': { color: 'text.secondary' } } : undefined}>
              <TableCell>{valueLabel(piece.value)}</TableCell>
              <TableCell align="right">{piece.quantity}</TableCell>
              <TableCell align="right">{formatCents(subtotalCents(piece))}</TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell sx={{ fontWeight: 700 }}>Total {title.toLowerCase()}</TableCell>
            <TableCell />
            <TableCell align="right" sx={{ fontWeight: 700 }}>
              {formatCents(totalCents(pieces))}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </Box>
  );
}

export function CashSafeSummary({ safe }: { safe: SafeState }): React.JSX.Element {
  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="overline" color="text.secondary">
          Total en la caja fuerte
        </Typography>
        <Typography variant="h3" component="p" sx={{ fontWeight: 800, fontSize: '2.25rem' }}>
          {formatCents(totalCents(safe.pieces))}
        </Typography>
      </Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems="flex-start" sx={{ '& > *': { width: '100%' } }}>
        <PieceTable title="Billetes" unit="Billete" pieces={safe.pieces.filter((p) => p.kind === 'Bill')} />
        <PieceTable title="Monedas" unit="Moneda" pieces={safe.pieces.filter((p) => p.kind === 'Coin')} />
      </Stack>
      <Box>
        <Typography variant="subtitle2" component="h3" gutterBottom>
          Últimos movimientos
        </Typography>
        {safe.movements.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Todavía no hay movimientos.
          </Typography>
        ) : (
          <Stack divider={<Divider />} spacing={1}>
            {safe.movements.map((m) => (
              <Stack key={m.id} spacing={0.25}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip size="small" variant="outlined" color={m.type === 'Deposit' ? 'success' : 'error'} label={m.type === 'Deposit' ? 'Ingreso' : 'Retiro'} />
                  <Typography variant="body2" color="text.secondary">
                    {m.type === 'Deposit' ? 'desde' : 'hacia'} {m.source === 'Drawer' ? 'Caja' : 'Externo'}
                  </Typography>
                  <Typography variant="body2" fontWeight={700} sx={{ ml: 'auto !important' }}>
                    {m.type === 'Deposit' ? '+' : '-'}
                    {formatCents(Math.round(m.total * 100))}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {m.reason}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatDateTime(m.createdAt)} · {m.employeeName ?? 'Sin empleado'} · {breakdownText(m.pieces)}
                </Typography>
              </Stack>
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
