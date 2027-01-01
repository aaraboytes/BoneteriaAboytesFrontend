'use client';

import * as React from 'react';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Snackbar,
    Stack,
    Typography,
} from '@mui/material';
import { Plus as PlusIcon } from '@phosphor-icons/react/dist/ssr/Plus';
import apiClient from '@/lib/api-client';

import { emptyCatalogQuery, useFilterOptions, usePagedList } from '@/components/dashboard/products/catalog-filters';
import { getStock, ProductsTable, Product } from '@/components/dashboard/products/products-table';
import { ProductDialog, ProductPayload } from '@/components/dashboard/products/product-dialog';

const errorMessage = (err: any, fallback: string): string => err?.response?.data?.message || err?.response?.data?.title || fallback;

export default function ProductsPage(): React.JSX.Element {
    const [query, setQuery] = React.useState(emptyCatalogQuery);
    // Suppliers link here with ?supplierId= to show only their products.
    React.useEffect(() => {
        const supplierId = Number(new URLSearchParams(window.location.search).get('supplierId'));
        if (supplierId) setQuery((q) => ({ ...q, supplierId }));
    }, []);
    const { data, loading, failed, reload } = usePagedList<Product>('/Products/catalog', query);
    const { options, reloadOptions } = useFilterOptions();
    const products = data?.items ?? [];
    const [dialogOpen, setDialogOpen] = React.useState(false);
    const [selectedProduct, setSelectedProduct] = React.useState<Product | null>(null);
    const [toDelete, setToDelete] = React.useState<Product | null>(null);
    const [deleting, setDeleting] = React.useState(false);
    const [deleteError, setDeleteError] = React.useState<string | null>(null);
    const [toast, setToast] = React.useState<string | null>(null);

    const refresh = () => {
        reload();
        reloadOptions();
    };

    // Deleting the only row of the last page leaves it empty: go back one.
    React.useEffect(() => {
        if (!loading && data && data.items.length === 0 && data.totalCount > 0 && query.page > 0) {
            setQuery((q) => ({ ...q, page: q.page - 1 }));
        }
    }, [data, loading, query.page]);

    const handleAdd = () => {
        setSelectedProduct(null);
        setDialogOpen(true);
    };

    const handleEdit = (product: Product) => {
        setSelectedProduct(product);
        setDialogOpen(true);
    };

    const askDelete = (id: number) => {
        setDeleteError(null);
        setToDelete(products.find((p) => p.id === id) ?? null);
    };

    const confirmDelete = async () => {
        if (!toDelete) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await apiClient.delete(`/Products/${toDelete.id}`);
            setToast(`Producto "${toDelete.name || toDelete.description}" eliminado.`);
            setToDelete(null);
            refresh();
        } catch (err) {
            console.error('Failed to delete product', err);
            setDeleteError(errorMessage(err, 'No se pudo eliminar el producto. Inténtalo de nuevo.'));
        } finally {
            setDeleting(false);
        }
    };

    // Throws on failure so the dialog stays open and shows what went wrong.
    const handleSave = async (payload: ProductPayload) => {
        try {
            if (selectedProduct) {
                await apiClient.put(`/Products/${selectedProduct.id}`, payload);
            } else {
                await apiClient.post('/Products', payload);
            }
        } catch (err) {
            console.error('Failed to save product', err);
            throw new Error(errorMessage(err, 'No se pudo guardar el producto. Revisa los datos e inténtalo de nuevo.'));
        }
        setDialogOpen(false);
        setToast(selectedProduct ? 'Cambios guardados.' : 'Producto agregado.');
        refresh();
    };

    return (
        <Stack spacing={3}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
                <Stack spacing={0.5}>
                    <Typography variant="h4" component="h2">Productos</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Catálogo de la tienda: precios, existencias y ubicación en el mapa.
                    </Typography>
                </Stack>
                <Button startIcon={<PlusIcon fontSize="var(--icon-fontSize-md)" />} variant="contained" onClick={handleAdd}>
                    Agregar producto
                </Button>
            </Stack>

            {failed && (
                <Alert
                    severity="error"
                    action={
                        <Button color="inherit" size="small" onClick={refresh}>
                            Reintentar
                        </Button>
                    }
                >
                    No se pudo cargar el catálogo de productos.
                </Alert>
            )}

            {data === null && loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }} role="status" aria-label="Cargando productos">
                    <CircularProgress />
                </Box>
            ) : (
                <ProductsTable
                    products={products}
                    totalCount={data?.totalCount ?? 0}
                    loading={loading}
                    query={query}
                    onQueryChange={setQuery}
                    options={options}
                    onEdit={handleEdit}
                    onDelete={askDelete}
                    onAdd={handleAdd}
                />
            )}

            <ProductDialog open={dialogOpen} product={selectedProduct} onClose={() => setDialogOpen(false)} onSave={handleSave} />

            <Dialog open={toDelete !== null} onClose={deleting ? undefined : () => setToDelete(null)} maxWidth="xs" fullWidth>
                <DialogTitle>¿Eliminar este producto?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        <strong>{toDelete?.name || toDelete?.description}</strong> se archivará: dejará de aparecer en el catálogo y en el
                        inventario y ya no se podrá vender. Sus ventas y movimientos se conservan.
                    </DialogContentText>
                    {toDelete && getStock(toDelete) > 0 ? (
                        <Alert severity="warning" sx={{ mt: 2 }}>
                            Todavía tiene {getStock(toDelete)} en existencia.
                        </Alert>
                    ) : null}
                    {deleteError ? (
                        <Alert severity="error" sx={{ mt: 2 }}>
                            {deleteError}
                        </Alert>
                    ) : null}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setToDelete(null)} disabled={deleting} color="inherit">
                        Conservar
                    </Button>
                    <Button onClick={confirmDelete} disabled={deleting} color="error" variant="contained">
                        {deleting ? 'Eliminando…' : 'Eliminar producto'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={toast !== null} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert onClose={() => setToast(null)} severity="success" variant="filled" sx={{ width: '100%' }}>
                    {toast}
                </Alert>
            </Snackbar>
        </Stack>
    );
}
