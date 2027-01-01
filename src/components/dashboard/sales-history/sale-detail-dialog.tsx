'use client';

import * as React from 'react';
import RouterLink from 'next/link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { paths } from '@/paths';
import apiClient from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';

interface SaleDetail {
  id: number;
  folio: string | null;
  date: string;
  total: number;
  discountTotal: number;
  status: 'Completed' | 'Voided';
  voidReason: string | null;
  employee: { name: string } | null;
  saleItems: Array<{
    id: string;
    description: string | null;
    sku: string | null;
    quantity: number;
    unitPrice: number;
    discountAmount: number;
    lineTotal: number;
    productVariant: { sku?: string; product?: { description?: string } } | null;
  }>;
  payments: Array<{ id: string; amount: number; paymentMethod: { name: string } | null }>;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }): React.JSX.Element {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
      <Typography variant="body2" fontWeight={strong ? 700 : 400}>
        {label}
      </Typography>
      <Typography variant="body2" fontWeight={strong ? 700 : 400}>
        {value}
      </Typography>
    </Stack>
  );
}

export function SaleDetailDialog({ saleId, onClose }: { saleId: number | null; onClose: () => void }): React.JSX.Element {
  const [sale, setSale] = React.useState<SaleDetail | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (saleId === null) return;
    let active = true;
    setSale(null);
    setFailed(false);
    apiClient
      .get<SaleDetail>(`/Sales/${saleId}`)
      .then((res) => active && setSale(res.data))
      .catch((err) => {
        console.error('Failed to fetch sale', err);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [saleId]);

  return (
    <Dialog open={saleId !== null} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Venta {sale ? (sale.folio ?? `#${sale.id}`) : ''}</DialogTitle>
      <DialogContent>
        {failed ? <Alert severity="error">No se pudo abrir la venta. Inténtalo de nuevo.</Alert> : null}
        {!sale && !failed ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
            <CircularProgress size={28} />
          </Box>
        ) : null}
        {sale ? (
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" color="text.secondary">
                {formatDateTime(sale.date)} · Cajero: {sale.employee?.name ?? '—'}
              </Typography>
              {sale.status === 'Voided' ? <Chip label="Cancelada" size="small" color="error" variant="outlined" /> : null}
            </Stack>
            {sale.voidReason ? <Alert severity="warning">Motivo de cancelación: {sale.voidReason}</Alert> : null}
            <Stack divider={<Divider />} component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {sale.saleItems.map((item) => (
                <Stack key={item.id} component="li" direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 1 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2">{item.description || item.productVariant?.product?.description || 'Producto'}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {[item.sku || item.productVariant?.sku, `${item.quantity} × ${formatMoney(item.unitPrice)}`].filter(Boolean).join(' · ')}
                    </Typography>
                  </Box>
                  <Typography variant="body2">
                    {formatMoney(item.lineTotal > 0 ? item.lineTotal : item.unitPrice * item.quantity - item.discountAmount)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
            <Divider />
            {sale.discountTotal > 0 ? <Row label="Descuento" value={`-${formatMoney(sale.discountTotal)}`} /> : null}
            <Row label="Total" value={formatMoney(sale.total)} strong />
            {sale.payments.length > 0 ? <Divider /> : null}
            {sale.payments.map((payment) => (
              <Row key={payment.id} label={payment.paymentMethod?.name ?? 'Pago'} value={formatMoney(payment.amount)} />
            ))}
          </Stack>
        ) : null}
      </DialogContent>
      <DialogActions>
        {sale?.status === 'Completed' ? (
          <Button component={RouterLink} href={`${paths.dashboard.returns}?saleId=${sale.id}`}>
            Devolver
          </Button>
        ) : null}
        <Button variant="contained" onClick={onClose}>
          Cerrar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
