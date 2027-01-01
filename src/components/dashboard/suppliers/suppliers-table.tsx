'use client';

import * as React from 'react';
import RouterLink from 'next/link';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import OutlinedInput from '@mui/material/OutlinedInput';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Tooltip from '@mui/material/Tooltip';
import { MagnifyingGlass as MagnifyingGlassIcon } from '@phosphor-icons/react/dist/ssr/MagnifyingGlass';
import { PencilSimple as PencilIcon } from '@phosphor-icons/react/dist/ssr/PencilSimple';
import { Trash as TrashIcon } from '@phosphor-icons/react/dist/ssr/Trash';

import apiClient from '@/lib/api-client';
import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { SupplierDialog, SupplierFormData } from './supplier-dialog';

export interface SupplierItem {
  id: number;
  name: string;
  email: string;
  telephone: string;
  address: string;
  products: (number | string)[];
  productsCount: number;
}

export function SuppliersTable(): React.JSX.Element {
  const [suppliers, setSuppliers] = React.useState<SupplierItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(0);
  const [rowsPerPage, setRowsPerPage] = React.useState(10);

  // Dialog state
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [selectedSupplier, setSelectedSupplier] = React.useState<SupplierItem | null>(null);

  const [loadFailed, setLoadFailed] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<SupplierItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const fetchSuppliers = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/Suppliers');
      setSuppliers(Array.isArray(res.data) ? res.data : []);
      setLoadFailed(false);
    } catch (err) {
      console.error('Failed to fetch suppliers:', err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const filteredSuppliers = React.useMemo(() => {
    if (!search.trim()) return suppliers;
    const q = search.toLowerCase();
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.telephone.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const paginatedSuppliers = React.useMemo(() => {
    return filteredSuppliers.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
  }, [filteredSuppliers, page, rowsPerPage]);

  const handleSaveSupplier = async (data: SupplierFormData) => {
    if (data.id) {
      await apiClient.put(`/Suppliers/${data.id}`, data);
    } else {
      await apiClient.post('/Suppliers', data);
    }
    setNotice(data.id ? 'Proveedor actualizado.' : 'Proveedor creado.');
    await fetchSuppliers();
  };

  const askDelete = (supplier: SupplierItem) => {
    setDeleteError(null);
    setToDelete(supplier);
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiClient.delete(`/Suppliers/${toDelete.id}`);
      setToDelete(null);
      setNotice('Proveedor eliminado.');
      // Deleting the only row of the last page leaves it empty: go back one.
      if (paginatedSuppliers.length === 1 && page > 0) setPage(page - 1);
      await fetchSuppliers();
    } catch (err: any) {
      console.error('Failed to delete supplier:', err);
      setDeleteError(err?.response?.data?.message || 'No se pudo eliminar el proveedor.');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenAddDialog = () => {
    setSelectedSupplier(null);
    setDialogOpen(true);
  };

  const handleOpenEditDialog = (supplier: SupplierItem) => {
    setSelectedSupplier(supplier);
    setDialogOpen(true);
  };

  // Contact columns nobody has filled in only take up room.
  const hasEmail = suppliers.some((s) => s.email);
  const hasPhone = suppliers.some((s) => s.telephone);
  const hasAddress = suppliers.some((s) => s.address);
  const columns = 3 + Number(hasEmail) + Number(hasPhone) + Number(hasAddress);

  const productsLink = (supplier: SupplierItem) => {
    const count = supplier.productsCount;
    return count > 0 ? (
      <Link component={RouterLink} href={`/dashboard/products?supplierId=${supplier.id}`} sx={{ whiteSpace: 'nowrap' }} variant="body2">
        {count === 1 ? '1 producto' : `${count.toLocaleString('es-MX')} productos`}
      </Link>
    ) : (
      <Typography color="text.secondary" variant="body2">
        Sin productos
      </Typography>
    );
  };

  const actions = (supplier: SupplierItem) => (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
      <Tooltip title="Editar proveedor">
        <IconButton aria-label={`Editar ${supplier.name}`} onClick={() => handleOpenEditDialog(supplier)} size="small">
          <PencilIcon size={18} />
        </IconButton>
      </Tooltip>
      <Tooltip title="Eliminar proveedor">
        <IconButton aria-label={`Eliminar ${supplier.name}`} color="error" onClick={() => askDelete(supplier)} size="small">
          <TrashIcon size={18} />
        </IconButton>
      </Tooltip>
    </Stack>
  );

  const emptyText = loading
    ? 'Cargando proveedores…'
    : loadFailed && suppliers.length === 0
      ? 'No hay datos que mostrar.'
      : paginatedSuppliers.length === 0
        ? 'No se encontraron proveedores.'
        : null;

  return (
    <Stack spacing={3}>
      {loadFailed ? (
        <Alert
          action={
            <Button color="inherit" disabled={loading} onClick={fetchSuppliers} size="small">
              Reintentar
            </Button>
          }
          severity="error"
        >
          No se pudieron cargar los proveedores.
        </Alert>
      ) : null}
      <Card sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
          <OutlinedInput
            fullWidth
            inputProps={{ 'aria-label': 'Buscar proveedores' }}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Buscar por nombre, correo, teléfono o dirección"
            startAdornment={
              <InputAdornment position="start">
                <MagnifyingGlassIcon fontSize="var(--icon-fontSize-md)" />
              </InputAdornment>
            }
            sx={{ maxWidth: { sm: '600px' } }}
            value={search}
          />
          <Button onClick={handleOpenAddDialog} sx={{ flexShrink: 0 }} variant="contained">
            + Nuevo proveedor
          </Button>
        </Stack>
      </Card>

      <Card>
        {/* Phones: one card per supplier */}
        <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />} sx={{ display: { xs: 'flex', md: 'none' } }}>
          {emptyText ? (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>
              {emptyText}
            </Typography>
          ) : (
            paginatedSuppliers.map((s) => (
              <Stack key={s.id} spacing={0.5} sx={{ p: 2 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <Typography sx={{ overflowWrap: 'anywhere' }} variant="subtitle1">
                    {s.name}
                  </Typography>
                  {actions(s)}
                </Stack>
                {[s.email, s.telephone, s.address].filter(Boolean).map((value) => (
                  <Typography color="text.secondary" key={value} sx={{ overflowWrap: 'anywhere' }} variant="body2">
                    {value}
                  </Typography>
                ))}
                <Box>{productsLink(s)}</Box>
              </Stack>
            ))
          )}
        </Stack>

        <Box sx={{ display: { xs: 'none', md: 'block' }, overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Nombre / Empresa</TableCell>
                {hasEmail ? <TableCell>Correo</TableCell> : null}
                {hasPhone ? <TableCell>Teléfono</TableCell> : null}
                {hasAddress ? <TableCell>Dirección</TableCell> : null}
                <TableCell>Productos</TableCell>
                <TableCell align="right">Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {emptyText ? (
                <TableRow>
                  <TableCell align="center" colSpan={columns} sx={{ py: 3, color: 'text.secondary' }}>
                    {emptyText}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedSuppliers.map((s) => (
                  <TableRow hover key={s.id}>
                    <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                    {hasEmail ? <TableCell>{s.email || '-'}</TableCell> : null}
                    {hasPhone ? <TableCell>{s.telephone || '-'}</TableCell> : null}
                    {hasAddress ? <TableCell sx={{ maxWidth: 240 }}>{s.address || '-'}</TableCell> : null}
                    <TableCell>{productsLink(s)}</TableCell>
                    <TableCell align="right">{actions(s)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Box>
        <TablePagination
          component="div"
          count={filteredSuppliers.length}
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
          labelRowsPerPage="Por página:"
          onPageChange={(_, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </Card>

      <SupplierDialog
        initialData={selectedSupplier}
        onClose={() => setDialogOpen(false)}
        onSave={handleSaveSupplier}
        open={dialogOpen}
      />

      <ConfirmDialog
        busy={deleting}
        confirmLabel="Eliminar"
        destructive
        error={deleteError}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        open={Boolean(toDelete)}
        title="Eliminar proveedor"
      >
        Se eliminará el proveedor &quot;{toDelete?.name}&quot;. Sus productos se conservan, sin proveedor asignado.
      </ConfirmDialog>

      <NoticeSnackbar message={notice} onClose={() => setNotice(null)} />
    </Stack>
  );
}
