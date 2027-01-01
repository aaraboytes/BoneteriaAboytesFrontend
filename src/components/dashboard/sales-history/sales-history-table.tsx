'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import MenuItem from '@mui/material/MenuItem';
import Link from '@mui/material/Link';

import RouterLink from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { paths } from '@/paths';
import apiClient from '@/lib/api-client';
import { formatDateTime, formatMoney } from '@/lib/format';

import { SaleDetailDialog } from './sale-detail-dialog';
import { VoidSaleDialog } from './void-sale-dialog';

interface SaleHistoryRow {
  id: number;
  folio: string | null;
  date: string;
  total: number;
  status: 'Completed' | 'Voided';
  cashierName: string | null;
  canVoid: boolean;
  articleCount: number;
  cashAmount: number;
  cardAmount: number;
  transferAmount: number;
}

interface SalesHistoryResponse {
  items: SaleHistoryRow[];
  totalCount: number;
  page: number;
  pageSize: number;
}

interface Option {
  id: number;
  name: string;
}

// URL parameter -> API parameter. The filters live in the URL so they survive a reload and the back button.
const FILTERS = { q: 'search', desde: 'from', hasta: 'to', cajero: 'employeeId', sucursal: 'storeId', estado: 'status' } as const;
type FilterKey = keyof typeof FILTERS;

const saleName = (row: SaleHistoryRow): string => row.folio ?? `#${row.id}`;
const amount = (value: number): string => (value > 0 ? formatMoney(value) : '-');

export function SalesHistoryTable(): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  const [rows, setRows] = React.useState<SaleHistoryRow[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [voiding, setVoiding] = React.useState<SaleHistoryRow | null>(null);
  const [detailId, setDetailId] = React.useState<number | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [loadError, setLoadError] = React.useState(false);
  const [stores, setStores] = React.useState<Option[]>([]);
  const [cashiers, setCashiers] = React.useState<Option[]>([]);

  const value = (key: FilterKey): string => searchParams.get(key) ?? '';
  const page = Math.max(0, (Number(searchParams.get('pagina')) || 1) - 1);
  const rowsPerPage = [10, 25, 50, 100].find((n) => n === Number(searchParams.get('filas'))) ?? 25;
  const filtered = (Object.keys(FILTERS) as FilterKey[]).some((key) => searchParams.has(key));

  // Changing a filter goes back to the first page.
  const setParams = React.useCallback(
    (patch: Record<string, string>): void => {
      const next = new URLSearchParams(query);
      if (!('pagina' in patch)) next.delete('pagina');
      for (const [key, v] of Object.entries(patch)) {
        if (v) next.set(key, v);
        else next.delete(key);
      }
      router.replace(next.size > 0 ? `${pathname}?${next.toString()}` : pathname, { scroll: false });
    },
    [query, pathname, router]
  );

  // The search box waits for a pause in typing before it reaches the URL.
  const q = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = React.useState(q);
  const sentSearch = React.useRef(q);
  React.useEffect(() => {
    if (q !== sentSearch.current) {
      sentSearch.current = q;
      setSearchInput(q);
    }
  }, [q]);
  React.useEffect(() => {
    const text = searchInput.trim();
    if (text === sentSearch.current) return;
    const timer = setTimeout(() => {
      sentSearch.current = text;
      setParams({ q: text });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, setParams]);

  React.useEffect(() => {
    apiClient
      .get<Option[]>('/Stores')
      .then((res) => setStores(res.data))
      .catch((err) => console.error('Failed to fetch stores', err));
    apiClient
      .get<Option[]>('/Sales/cashiers')
      .then((res) => setCashiers(res.data))
      .catch((err) => console.error('Failed to fetch cashiers', err));
  }, []);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    const current = new URLSearchParams(query);
    const params: Record<string, string | number> = { page: page + 1, pageSize: rowsPerPage };
    for (const [key, apiName] of Object.entries(FILTERS)) {
      const v = current.get(key);
      if (v) params[apiName] = v;
    }
    (async () => {
      try {
        const res = await apiClient.get<SalesHistoryResponse>('/Sales/history', { params });
        if (active) {
          setRows(res.data.items);
          setTotalCount(res.data.totalCount);
        }
      } catch (err) {
        console.error('Failed to fetch sales history:', err);
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [query, page, rowsPerPage, reloadKey]);

  const select = (key: FilterKey, label: string, all: string, options: Array<{ value: string; label: string }>): React.JSX.Element => (
    <TextField
      select
      size="small"
      label={label}
      value={options.some((o) => o.value === value(key)) ? value(key) : ''}
      onChange={(e) => setParams({ [key]: e.target.value })}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
    >
      <MenuItem value="">{all}</MenuItem>
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  );

  const status = (row: SaleHistoryRow): React.JSX.Element | null =>
    row.status === 'Voided' ? <Chip label="Cancelada" size="small" color="error" variant="outlined" /> : null;

  // The folio is the keyboard way into the detail; clicking anywhere else on the row does the same.
  const detailLink = (row: SaleHistoryRow): React.JSX.Element => (
    <Link
      component="button"
      type="button"
      variant="body2"
      onClick={(e: React.MouseEvent) => {
        e.stopPropagation();
        setDetailId(row.id);
      }}
      aria-label={`Ver detalle de la venta ${saleName(row)}`}
    >
      Venta {saleName(row)}
    </Link>
  );

  const actions = (row: SaleHistoryRow): React.JSX.Element => (
    <Box onClick={(e) => e.stopPropagation()}>
      {row.status === 'Completed' ? (
        <Button
          size="small"
          component={RouterLink}
          href={`${paths.dashboard.returns}?saleId=${row.id}`}
          aria-label={`Registrar devolución de la venta ${saleName(row)}`}
        >
          Devolver
        </Button>
      ) : null}
      {row.canVoid ? (
        <Button size="small" color="error" onClick={() => setVoiding(row)} aria-label={`Cancelar venta ${saleName(row)}`}>
          Cancelar venta
        </Button>
      ) : null}
    </Box>
  );

  const message = loading
    ? 'Cargando ventas…'
    : loadError
      ? null
      : rows.length === 0
        ? filtered
          ? 'No hay ventas con estos filtros.'
          : 'Aún no hay ventas registradas.'
        : null;

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: '2fr repeat(5, 1fr)' } }}>
        <TextField
          size="small"
          label="Folio o número"
          placeholder="V-000007 o #123"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
        />
        <TextField size="small" type="date" label="Desde" value={value('desde')} onChange={(e) => setParams({ desde: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="Hasta" value={value('hasta')} onChange={(e) => setParams({ hasta: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        {select('cajero', 'Cajero', 'Todos', cashiers.map((x) => ({ value: String(x.id), label: x.name })))}
        {select('sucursal', 'Sucursal', 'Todas', stores.map((x) => ({ value: String(x.id), label: x.name })))}
        {select('estado', 'Estado', 'Todos', [
          { value: 'Completed', label: 'Completadas' },
          { value: 'Voided', label: 'Canceladas' },
        ])}
      </Box>
      {filtered ? (
        <Box>
          <Button
            size="small"
            onClick={() => {
              sentSearch.current = '';
              setSearchInput('');
              router.replace(pathname, { scroll: false });
            }}
          >
            Quitar filtros
          </Button>
        </Box>
      ) : null}
      <Card>
        {loadError ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => setReloadKey((k) => k + 1)}>
                Reintentar
              </Button>
            }
            sx={{ m: 2 }}
          >
            No se pudo cargar el historial de ventas. Revisa tu conexión e inténtalo de nuevo.
          </Alert>
        ) : null}

        <Box sx={{ display: { xs: 'none', md: 'block' }, overflowX: 'auto' }}>
          <Table sx={{ minWidth: '800px' }}>
            <TableHead>
              <TableRow>
                <TableCell>Fecha</TableCell>
                <TableCell align="right">Artículos</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="right">Efectivo</TableCell>
                <TableCell align="right">Tarjeta</TableCell>
                <TableCell align="right">Transferencia</TableCell>
                <TableCell>Cajero</TableCell>
                <TableCell align="right"><span style={{ position: 'absolute', left: -9999 }}>Acciones</span></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {message ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                    {message}
                  </TableCell>
                </TableRow>
              ) : loadError ? null : (
                rows.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    onClick={() => setDetailId(row.id)}
                    sx={{ cursor: 'pointer', ...(row.status === 'Voided' ? { '& td': { color: 'text.disabled' } } : {}) }}
                  >
                    <TableCell>
                      <Typography variant="body2" noWrap>{formatDateTime(row.date)}</Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        {detailLink(row)}
                        {status(row)}
                      </Stack>
                    </TableCell>
                    <TableCell align="right">{row.articleCount}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {formatMoney(row.total)}
                    </TableCell>
                    <TableCell align="right">{amount(row.cashAmount)}</TableCell>
                    <TableCell align="right">{amount(row.cardAmount)}</TableCell>
                    <TableCell align="right">{amount(row.transferAmount)}</TableCell>
                    <TableCell>{row.cashierName ?? '-'}</TableCell>
                    <TableCell align="right">{actions(row)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Box>

        <Box sx={{ display: { xs: 'block', md: 'none' } }}>
          {message ? (
            <Typography color="text.secondary" variant="body2" sx={{ p: 2, textAlign: 'center' }}>
              {message}
            </Typography>
          ) : loadError ? null : (
            rows.map((row) => (
              <Box key={row.id} onClick={() => setDetailId(row.id)} sx={{ p: 2, borderBottom: '1px solid var(--mui-palette-divider)', cursor: 'pointer' }}>
                <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    {detailLink(row)}
                    {status(row)}
                  </Stack>
                  <Typography fontWeight={700}>{formatMoney(row.total)}</Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" component="p">
                  {formatDateTime(row.date)} · {row.cashierName ?? 'Sin cajero'} · {row.articleCount} {row.articleCount === 1 ? 'artículo' : 'artículos'}
                </Typography>
                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                  {actions(row)}
                </Stack>
              </Box>
            ))
          )}
        </Box>

        <TablePagination
          component="div"
          count={totalCount}
          onPageChange={(_, newPage) => setParams({ pagina: newPage > 0 ? String(newPage + 1) : '' })}
          onRowsPerPageChange={(e) => setParams({ filas: e.target.value === '25' ? '' : String(e.target.value) })}
          page={loading ? page : Math.min(page, Math.max(0, Math.ceil(totalCount / rowsPerPage) - 1))}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[10, 25, 50, 100]}
          labelRowsPerPage="Por página"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count.toLocaleString('es-MX')}`}
        />
      </Card>
      <SaleDetailDialog saleId={detailId} onClose={() => setDetailId(null)} />
      <VoidSaleDialog
        open={voiding !== null}
        sale={voiding}
        onClose={() => setVoiding(null)}
        onVoided={() => {
          setVoiding(null);
          setReloadKey((k) => k + 1);
        }}
      />
    </Stack>
  );
}
