'use client';

import * as React from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { PlusIcon } from '@phosphor-icons/react/dist/ssr/Plus';

import apiClient from '@/lib/api-client';
import { useUser } from '@/hooks/use-user';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { PageHeader } from '@/components/core/page-header';
import { errorMessage } from '@/components/dashboard/account/error-message';

import { StaffDialog } from './staff-dialog';
import { StaffFilters } from './staff-filters';
import { StaffTable } from './staff-table';

export interface StaffRecord {
  id: string;
  fullName: string;
  username: string;
  role: string;
  storeId: number | null;
}

export interface StoreOption {
  id: number;
  name: string;
}

export function StaffClient(): React.JSX.Element {
  const { user } = useUser();
  // Matches the server: only users with users.manage can create, edit or deactivate staff.
  const canManage = user?.permissions?.includes('users.manage') ?? false;

  const [page, setPage] = React.useState(0);
  const [rowsPerPage, setRowsPerPage] = React.useState(10);
  const [staff, setStaff] = React.useState<StaffRecord[]>([]);
  const [stores, setStores] = React.useState<StoreOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [selectedStaff, setSelectedStaff] = React.useState<StaffRecord | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const fetchStaff = React.useCallback(async () => {
    try {
      const [usersRes, storesRes] = await Promise.all([
        apiClient.get<StaffRecord[]>('/Users'),
        apiClient.get<StoreOption[]>('/Stores'),
      ]);
      setStaff(usersRes.data);
      setStores(storesRes.data);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error, 'No se pudo cargar el personal.'));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchStaff();
  }, [fetchStaff]);

  const filteredStaff = React.useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return staff;
    return staff.filter((s) => s.fullName.toLowerCase().includes(term) || s.username.toLowerCase().includes(term));
  }, [staff, searchTerm]);

  // Deactivating the last row of a page must not leave the table on an empty one.
  const lastPage = Math.max(0, Math.ceil(filteredStaff.length / rowsPerPage) - 1);
  const currentPage = Math.min(page, lastPage);
  const paginatedStaff = filteredStaff.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage);

  const closeDialog = () => {
    setIsDialogOpen(false);
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setSelectedStaff(null);
                setIsDialogOpen(true);
              }}
              startIcon={<PlusIcon fontSize="var(--icon-fontSize-md)" />}
              variant="contained"
            >
              Nuevo empleado
            </Button>
          ) : null
        }
        title="Personal"
      />

      {loadError ? <Alert severity="error">{loadError}</Alert> : null}

      <StaffFilters
        onSearch={(term: string) => {
          setSearchTerm(term);
          setPage(0);
        }}
        searchTerm={searchTerm}
      />

      <StaffTable
        count={filteredStaff.length}
        loading={loading}
        onEdit={
          canManage
            ? (member) => {
                setSelectedStaff(member);
                setIsDialogOpen(true);
              }
            : undefined
        }
        onPageChange={setPage}
        onRowsPerPageChange={(rows: number) => {
          setRowsPerPage(rows);
          setPage(0);
        }}
        page={currentPage}
        rows={paginatedStaff}
        rowsPerPage={rowsPerPage}
        stores={stores}
      />

      <StaffDialog
        onClose={closeDialog}
        onSuccess={(text) => {
          closeDialog();
          setNotice(text);
          void fetchStaff();
        }}
        open={isDialogOpen}
        staff={selectedStaff ?? undefined}
        stores={stores}
      />

      <NoticeSnackbar message={notice} onClose={() => setNotice(null)} />
    </Stack>
  );
}
