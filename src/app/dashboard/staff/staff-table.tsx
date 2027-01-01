'use client';

import * as React from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Divider from '@mui/material/Divider';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import type { StaffRecord, StoreOption } from './staff-client';
import { Chip } from '@mui/material';

interface StaffTableProps {
  count?: number;
  page?: number;
  rows?: StaffRecord[];
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
  onEdit?: (staffMember: StaffRecord) => void;
  stores?: StoreOption[];
  loading?: boolean;
}

const getRoleColor = (roleStr?: string): 'error' | 'warning' | 'secondary' | 'info' | 'success' | 'primary' => {
  const r = (roleStr || '').toLowerCase();
  if (r === 'administrador' || r === 'admin') return 'error';
  if (r === 'desarrollador' || r === 'developer') return 'warning';
  if (r === 'jefe') return 'secondary';
  if (r === 'gerente') return 'info';
  if (r === 'bodega') return 'success';
  return 'primary';
};

export function StaffTable({
  count = 0,
  rows = [],
  page = 0,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
  onEdit,
  stores = [],
  loading = false,
}: StaffTableProps): React.JSX.Element {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const storeName = (row: StaffRecord) => stores.find((s) => s.id === row.storeId)?.name ?? 'Sin sucursal';
  const emptyText = loading ? 'Cargando...' : 'No se encontraron empleados';

  // Rows open the editor, with mouse or keyboard, only for users who can edit.
  const rowProps = (row: StaffRecord) =>
    onEdit
      ? {
          onClick: () => onEdit(row),
          onKeyDown: (event: React.KeyboardEvent) => {
            if (event.key === 'Enter') onEdit(row);
          },
          tabIndex: 0,
        }
      : {};

  return (
    <Card>
      <Box sx={{ overflowX: 'auto' }}>
        {isMobile ? (
          <Box sx={{ p: 2 }}>
            <Stack divider={<Divider />} spacing={2}>
              {rows.map((row) => (
                <Box
                  key={row.id}
                  {...rowProps(row)}
                  sx={{ p: 1, cursor: onEdit ? 'pointer' : 'default', borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}
                >
                  <Stack spacing={0.5}>
                    <Stack alignItems="center" direction="row" justifyContent="space-between" spacing={1}>
                      <Typography fontWeight={700} variant="subtitle2">
                        {row.fullName}
                      </Typography>
                      <Chip color={getRoleColor(row.role)} label={row.role || 'Sin rol'} size="small" sx={{ fontWeight: 600 }} />
                    </Stack>
                    <Typography color="text.secondary" variant="caption">
                      @{row.username} · {storeName(row)}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
            {rows.length === 0 && (
              <Typography align="center" sx={{ py: 3, color: 'text.secondary' }}>
                {emptyText}
              </Typography>
            )}
          </Box>
        ) : (
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Nombre</TableCell>
                <TableCell>Usuario</TableCell>
                <TableCell>Rol</TableCell>
                <TableCell>Sucursal</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow hover key={row.id} {...rowProps(row)} sx={{ cursor: onEdit ? 'pointer' : 'default' }}>
                  <TableCell>{row.fullName}</TableCell>
                  <TableCell>@{row.username}</TableCell>
                  <TableCell>
                    <Chip color={getRoleColor(row.role)} label={row.role || 'Sin rol'} size="small" sx={{ fontWeight: 600 }} />
                  </TableCell>
                  <TableCell>{storeName(row)}</TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell align="center" colSpan={4} sx={{ color: 'text.secondary' }}>
                    {emptyText}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </Box>
      <Divider />
      <TablePagination
        component="div"
        labelDisplayedRows={({ from, to, count: total }) => `${from}-${to} de ${total}`}
        labelRowsPerPage="Filas por página"
        count={count}
        onPageChange={(e, newPage) => onPageChange?.(newPage)}
        onRowsPerPageChange={(e) => onRowsPerPageChange?.(Number.parseInt(e.target.value, 10))}
        page={page}
        rowsPerPage={rowsPerPage}
        rowsPerPageOptions={[5, 10, 25]}
        // The label does not fit on a phone and pushed the next-page button off screen.
        sx={{ '& .MuiTablePagination-selectLabel': { display: { xs: 'none', sm: 'block' } } }}
      />
    </Card>
  );
}
