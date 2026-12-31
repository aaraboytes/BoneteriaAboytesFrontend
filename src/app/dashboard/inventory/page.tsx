'use client';

import * as React from 'react';
import { Stack, Typography, Alert, Button, Snackbar } from '@mui/material';
import apiClient from '@/lib/api-client';
import { useUser } from '@/hooks/use-user';
import { emptyCatalogQuery, useFilterOptions, usePagedList } from '@/components/dashboard/products/catalog-filters';
import { InventoryTable, InventoryItem, InventoryPageData, InventorySort } from '@/components/dashboard/inventory/inventory-table';
import { StockTransferDialog } from '@/components/dashboard/inventory/stock-transfer-dialog';
import { StockIntakeDialog } from '@/components/dashboard/inventory/stock-intake-dialog';
import { StockWithdrawalDialog } from '@/components/dashboard/inventory/stock-withdrawal-dialog';
import { MissingProductsDialog } from '@/components/dashboard/inventory/missing-products-dialog';
import {
  ArrowsClockwise as RefreshIcon,
  ArrowsLeftRight as TransferIcon,
  Plus as PlusIcon,
  Warning as WarningIcon,
} from '@phosphor-icons/react';

export interface StoreSimple {
  id: number;
  name: string;
  code: string;
}

export default function InventoryPage(): React.JSX.Element {
  const [stores, setStores] = React.useState<StoreSimple[]>([]);
  const { user } = useUser();
  // 0 = not chosen yet: wait for the store list instead of assuming store 1 exists.
  const [selectedStoreId, setSelectedStoreId] = React.useState<number>(0);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState(emptyCatalogQuery);
  const [sort, setSort] = React.useState<InventorySort>({ sort: 'description', direction: 'asc' });
  const { options, reloadOptions } = useFilterOptions();
  const { data, loading, failed, reload } = usePagedList<InventoryItem, InventoryPageData>(
    '/Inventory/paged',
    query,
    { storeId: selectedStoreId, ...sort },
    selectedStoreId > 0
  );
  // Never show another store's rows while the newly chosen one loads.
  const current = data && (data.items[0]?.storeId ?? selectedStoreId) === selectedStoreId ? data : null;
  const items = current?.items ?? [];
  const [storesLoading, setStoresLoading] = React.useState(true);

  // Dialog States
  const [transferDialogOpen, setTransferDialogOpen] = React.useState(false);
  const [intakeDialogOpen, setIntakeDialogOpen] = React.useState(false);
  const [withdrawalDialogOpen, setWithdrawalDialogOpen] = React.useState(false);
  const [missingDialogOpen, setMissingDialogOpen] = React.useState(false);

  // Toast Notification State
  const [toast, setToast] = React.useState<{ open: boolean; message: string }>({
    open: false,
    message: '',
  });

  const fetchStores = async () => {
    try {
      const res = await apiClient.get('/Stores');
      if (Array.isArray(res.data) && res.data.length > 0) {
        setStores(res.data);
        // Start on the user's own store when they have one.
        const own = res.data.find((st: StoreSimple) => st.id === user?.storeId);
        setSelectedStoreId((own ?? res.data[0]).id);
      } else {
        setError('No hay sucursales registradas todavía.');
      }
    } catch (err) {
      console.error('Failed to fetch stores', err);
      setError('No se pudo cargar la lista de sucursales.');
    }
    setStoresLoading(false);
  };

  const refresh = () => {
    setError(null);
    reload();
    reloadOptions();
  };

  React.useEffect(() => {
    fetchStores();
  }, []);

  const handleAdjustStock = async (variantId: string, newStock: number) => {
    const item = items.find((i) => i.productVariantId === variantId);
    if (!item) return;
    const delta = newStock - item.stockQuantity;

    try {
      await apiClient.post('/Inventory/adjust', {
        productVariantId: variantId,
        storeId: selectedStoreId,
        quantityDelta: delta,
      });
      refresh();
    } catch (err: any) {
      // Keep showing the real stock: the server refused the change (e.g. it would go below zero).
      console.error('Failed to adjust stock on backend', err);
      setError(err?.response?.data?.message || 'No se pudo ajustar el inventario.');
    }
  };

  const handleUpdateProduct = async (updatedItem: InventoryItem) => {
    const original = items.find((i) => i.productVariantId === updatedItem.productVariantId);
    if (!original) return;

    // 1. Stock quantity adjustment if changed
    if (original.stockQuantity !== updatedItem.stockQuantity) {
      const delta = updatedItem.stockQuantity - original.stockQuantity;
      try {
        await apiClient.post('/Inventory/adjust', {
          productVariantId: updatedItem.productVariantId,
          storeId: selectedStoreId,
          quantityDelta: delta,
        });
      } catch (err: any) {
        console.error('Failed to adjust stock on backend', err);
        throw new Error(err?.response?.data?.message || 'No se pudo ajustar el inventario.');
      }
    }

    // 2. Product fields update if changed
    try {
      await apiClient.put(`/Products/${updatedItem.productId}`, {
        id: updatedItem.productId,
        description: updatedItem.description,
        price: updatedItem.price,
        cost: updatedItem.cost,
        mapLocation: updatedItem.mapLocation,
        // The API replaces the whole product: without these ids it would clear them.
        supplierId: original.supplierId,
        departmentId: original.departmentId,
        genreId: original.genreId,
        modelId: original.modelId,
      });
    } catch (err: any) {
      // Throwing keeps the edit dialog open with the reason, instead of showing the change as saved.
      console.error('Failed to update product details on backend', err);
      throw new Error(err?.response?.data?.message || 'No se pudieron guardar los datos del producto.');
    }

    // 3. Reload: the row may move or change the summary
    refresh();
  };

  const handleSuccessAction = (message: string) => {
    setToast({ open: true, message });
    refresh();
  };

  return (
    <Stack spacing={3}>
      <Stack spacing={0.5}>
        <Typography variant="h4" component="h2" fontWeight={800} sx={{ fontSize: { xs: '1.5rem', sm: '2.125rem' } }}>
          Inventario y Stock
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Existencias por sucursal. Ingresa mercancía, transfiérela entre tiendas o revisa qué falta.
        </Typography>
      </Stack>

          {(error || failed) && (
            <Alert
              severity="warning"
              onClose={error ? () => setError(null) : undefined}
              action={
                selectedStoreId ? (
                  <Button color="inherit" size="small" onClick={refresh}>
                    Reintentar
                  </Button>
                ) : undefined
              }
            >
              {error || 'No se pudo cargar el inventario de esta sucursal. Lo que ves puede estar desactualizado.'}
            </Alert>
          )}

          <InventoryTable
            items={items}
            totalCount={current?.totalCount ?? 0}
            summary={current?.summary}
            query={query}
            onQueryChange={setQuery}
            sort={sort}
            onSortChange={(next) => {
              setSort(next);
              setQuery((q) => ({ ...q, page: 0 }));
            }}
            options={options}
            stores={stores}
            selectedStoreId={selectedStoreId}
            onStoreChange={(id) => {
              setSelectedStoreId(id);
              setQuery((q) => ({ ...q, page: 0 }));
            }}
            loading={selectedStoreId ? loading : storesLoading}
            onRefresh={refresh}
            onAdjustStock={handleAdjustStock}
            onUpdateProduct={handleUpdateProduct}
            onOpenTransfer={() => setTransferDialogOpen(true)}
            onOpenIntake={() => setIntakeDialogOpen(true)}
            onOpenWithdrawal={() => setWithdrawalDialogOpen(true)}
            onOpenMissing={() => setMissingDialogOpen(true)}
          />

      {/* Missing Products Dialog */}
      <MissingProductsDialog
        open={missingDialogOpen}
        onClose={() => setMissingDialogOpen(false)}
        stores={stores}
        currentStoreId={selectedStoreId}
      />

      {/* Stock Intake Dialog */}
      <StockIntakeDialog
        open={intakeDialogOpen}
        onClose={() => setIntakeDialogOpen(false)}
        stores={stores}
        currentStoreId={selectedStoreId}
        onSuccess={handleSuccessAction}
      />

      {/* Stock Withdrawal Dialog */}
      <StockWithdrawalDialog
        open={withdrawalDialogOpen}
        onClose={() => setWithdrawalDialogOpen(false)}
        stores={stores}
        currentStoreId={selectedStoreId}
        onSuccess={handleSuccessAction}
      />

      {/* Stock Transfer Dialog */}
      <StockTransferDialog
        open={transferDialogOpen}
        onClose={() => setTransferDialogOpen(false)}
        stores={stores}
        currentStoreId={selectedStoreId}
        onSuccess={handleSuccessAction}
      />

      {/* Toast Notification */}
      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          severity="success"
          variant="filled"
          sx={{ width: '100%', fontWeight: 700, borderRadius: 2 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Stack>
  );
}

