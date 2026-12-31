'use client';

import * as React from 'react';
import {
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  Collapse,
  Grid,
  IconButton,
  InputAdornment,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  MagnifyingGlass as SearchIcon,
  Funnel as FilterIcon,
  X as ClearIcon,
  PencilSimple as PencilIcon,
  Trash as TrashIcon,
} from '@phosphor-icons/react';

import {
  CatalogQuery,
  clearFilters,
  countColumnFilters,
  FilterOptions,
  FilterSelect,
  stockStatusOptions,
} from './catalog-filters';

export interface ProductVariant {
  id?: string;
  sku?: string;
  size?: { id: number; name: string } | string | null;
  color?: { id: number; name: string } | string | null;
  inventories?: Array<{ storeId: number; stockQuantity: number }> | null;
  barcodes?: Array<{ barcode: string }> | string[] | null;
}

export interface Product {
  id: number;
  name?: string;
  description?: string;
  price: number;
  cost?: number;
  quantity?: number;
  imageBase64?: string;
  isDefault?: boolean;
  mapLocation?: string[];
  department?: { id: number; name: string } | string | null;
  supplier?: { id: number; name: string } | string | null;
  provider?: string;
  genre?: { id: number; name: string } | string | null;
  model?: { id: number; name: string } | string | null;
  size?: string;
  color?: string;
  sku?: string;
  barcodes?: string[];
  variants?: ProductVariant[];
}

interface ProductsTableProps {
  /** The current page only; searching and filtering happen on the server. */
  products: Product[];
  totalCount: number;
  loading: boolean;
  query: CatalogQuery;
  onQueryChange: (query: CatalogQuery) => void;
  options: FilterOptions;
  onEdit: (product: Product) => void;
  onDelete: (id: number) => void;
  onAdd?: () => void;
}

// Helpers to extract filter attributes from product or variants
function getProvider(p: Product): string {
  if (p.provider) return p.provider;
  if (p.supplier) {
    if (typeof p.supplier === 'object' && p.supplier.name) return p.supplier.name;
    if (typeof p.supplier === 'string') return p.supplier;
  }
  return 'Sin Proveedor';
}

function getGenre(p: Product): string {
  if (p.genre) {
    if (typeof p.genre === 'object' && p.genre.name) return p.genre.name;
    if (typeof p.genre === 'string') return p.genre;
  }
  return 'N/A';
}

function getModel(p: Product): string {
  if (p.model) {
    if (typeof p.model === 'object' && p.model.name) return p.model.name;
    if (typeof p.model === 'string') return p.model;
  }
  return 'N/A';
}

function getSizes(p: Product): string[] {
  const sizes = new Set<string>();
  if (p.size && p.size !== 'N/A') sizes.add(p.size);
  if (p.variants && Array.isArray(p.variants)) {
    p.variants.forEach((v) => {
      if (v.size) {
        const s = typeof v.size === 'object' ? v.size.name : v.size;
        if (s && s !== 'N/A') sizes.add(s);
      }
    });
  }
  return Array.from(sizes);
}

function getColors(p: Product): string[] {
  const colors = new Set<string>();
  if (p.color && p.color !== 'N/A') colors.add(p.color);
  if (p.variants && Array.isArray(p.variants)) {
    p.variants.forEach((v) => {
      if (v.color) {
        const c = typeof v.color === 'object' ? v.color.name : v.color;
        if (c && c !== 'N/A') colors.add(c);
      }
    });
  }
  return Array.from(colors);
}

export function getStock(p: Product): number {
  if (p.variants && Array.isArray(p.variants) && p.variants.length > 0) {
    let sum = 0;
    let hasInventory = false;
    p.variants.forEach((v) => {
      // Stock is per store; the products list shows the total across all stores.
      v.inventories?.forEach((inv) => {
        if (typeof inv.stockQuantity === 'number') {
          sum += inv.stockQuantity;
          hasInventory = true;
        }
      });
    });
    if (hasInventory) return sum;
  }
  return p.quantity ?? 0;
}

export function ProductsTable({
  products,
  totalCount,
  loading,
  query,
  onQueryChange,
  options,
  onEdit,
  onDelete,
  onAdd,
}: ProductsTableProps): React.JSX.Element {
  const [filtersOpen, setFiltersOpen] = React.useState(false);

  // Any change to the search or the filters goes back to the first page.
  const setFilter = (change: Partial<CatalogQuery>) => onQueryChange({ ...query, page: 0, ...change });
  const handleClearFilters = () => onQueryChange(clearFilters(query));

  const columnFiltersCount = countColumnFilters(query);
  const hasFilters = columnFiltersCount > 0 || query.search !== '';

  return (
    <Stack spacing={3}>
      {/* Main Filter & Search Control Panel */}
      <Card variant="outlined" sx={{ borderRadius: 2, p: 2.5 }}>
        <Stack spacing={2}>
          {/* Global Autocomplete Search Bar */}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" justifyContent="space-between">
            <TextField
              fullWidth
              size="small"
              value={query.search}
              onChange={(e) => setFilter({ search: e.target.value })}
              placeholder="Buscar por nombre, SKU, código de barras o proveedor"
              slotProps={{
                htmlInput: { 'aria-label': 'Buscar productos' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon size={20} color="var(--mui-palette-text-secondary)" />
                    </InputAdornment>
                  ),
                  endAdornment: query.search ? (
                    <IconButton size="small" aria-label="Borrar búsqueda" onClick={() => setFilter({ search: '' })}>
                      <ClearIcon size={16} />
                    </IconButton>
                  ) : null,
                },
              }}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2, bgcolor: 'background.neutral' } }}
            />
            <Button
              variant={columnFiltersCount > 0 ? 'contained' : 'outlined'}
              size="small"
              startIcon={<FilterIcon />}
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              sx={{ borderRadius: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              Filtros{columnFiltersCount > 0 ? ` (${columnFiltersCount})` : ''}
            </Button>
            {hasFilters && (
              <Button variant="text" size="small" startIcon={<ClearIcon />} onClick={handleClearFilters} sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                Limpiar
              </Button>
            )}
          </Stack>

          <Collapse in={filtersOpen || columnFiltersCount > 0} unmountOnExit>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: 'background.neutral' }}>
            <Stack spacing={1.5}>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6, md: 2.4 }}>
                  <FilterSelect label="Proveedor / Marca" options={options.suppliers} value={query.supplierId} onChange={(supplierId) => setFilter({ supplierId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                  <FilterSelect label="Género" options={options.genres} value={query.genreId} onChange={(genreId) => setFilter({ genreId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                  <FilterSelect label="Modelo" options={options.models} value={query.modelId} onChange={(modelId) => setFilter({ modelId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 1.8 }}>
                  <FilterSelect label="Talla" placeholder="Todas" options={options.sizes} value={query.sizeId} onChange={(sizeId) => setFilter({ sizeId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 1.8 }}>
                  <FilterSelect label="Color" options={options.colors} value={query.colorId} onChange={(colorId) => setFilter({ colorId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                  <FilterSelect label="Existencias" options={stockStatusOptions} value={query.stockStatus} onChange={(stockStatus) => setFilter({ stockStatus })} />
                </Grid>
              </Grid>
            </Stack>
          </Paper>
          </Collapse>
        </Stack>
      </Card>

      <Typography variant="body2" color="text.secondary" role="status">
        {`${totalCount.toLocaleString('es-MX')} ${totalCount === 1 ? 'producto' : 'productos'}`}
      </Typography>

      {/* Products Table Card */}
      <Card variant="outlined">
        <Box sx={{ height: 4 }}>{loading ? <LinearProgress aria-label="Cargando productos" /> : null}</Box>
        <Box sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: '800px' }}>
            <TableHead>
              <TableRow>
                <TableCell>Producto</TableCell>
                <TableCell>Detalles</TableCell>
                <TableCell>Precio</TableCell>
                <TableCell>Existencias</TableCell>
                <TableCell>Ubicación</TableCell>
                <TableCell align="right">Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {products.map((product) => {
                const displayName = product.name || product.description || 'Producto';
                const firstLetter = displayName.length > 0 ? displayName.charAt(0).toUpperCase() : 'P';
                const locations = product.mapLocation && Array.isArray(product.mapLocation) ? product.mapLocation : [];
                const provider = getProvider(product);
                const genre = getGenre(product);
                const model = getModel(product);
                const colors = getColors(product);
                const sizes = getSizes(product);
                const stock = getStock(product);

                return (
                  <TableRow hover key={product.id}>
                    <TableCell>
                      <Stack direction="row" spacing={2} alignItems="center">
                        <Avatar
                          src={product.imageBase64 ? product.imageBase64 : undefined}
                          variant="rounded"
                          sx={{ width: 48, height: 48, bgcolor: 'background.neutral' }}
                        >
                          {firstLetter}
                        </Avatar>
                        <Box>
                          <Typography variant="subtitle2">{displayName}</Typography>
                          <Stack direction="row" spacing={0.5} mt={0.5} flexWrap="wrap" useFlexGap>
                            {product.isDefault && (
                              <Chip label="Default" size="small" color="primary" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                            )}
                            {provider !== 'Sin Proveedor' && (
                              <Chip label={provider} size="small" color="default" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                            )}
                            {genre !== 'N/A' && (
                              <Chip label={genre} size="small" color="secondary" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                            )}
                            {model !== 'N/A' && (
                              <Chip label={`Modelo: ${model}`} size="small" color="info" variant="outlined" sx={{ height: 20, fontSize: 10 }} />
                            )}
                          </Stack>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {product.description || 'Sin descripción'}
                      </Typography>
                      {(sizes.length > 0 || colors.length > 0) && (
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                          {sizes.length > 0 && `Talla: ${sizes.join(', ')}`}{' '}
                          {colors.length > 0 && `${sizes.length > 0 ? '| ' : ''}Color: ${colors.join(', ')}`}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="subtitle2" fontWeight={700}>
                        ${product.price.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={stock === 0 ? 'Sin existencia' : `${stock} en total`}
                        size="small"
                        color={stock > 5 ? 'success' : stock > 0 ? 'warning' : 'error'}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      {locations.length > 0 ? (
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                          {locations.map((loc) => (
                            <Chip key={loc} label={loc} size="small" color="info" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                          ))}
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.disabled">Sin asignar</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} justifyContent="flex-end">
                        <IconButton size="small" aria-label={`Editar ${displayName}`} onClick={() => onEdit(product)}>
                          <PencilIcon fontSize="var(--icon-fontSize-md)" />
                        </IconButton>
                        <IconButton size="small" color="error" aria-label={`Eliminar ${displayName}`} onClick={() => onDelete(product.id)}>
                          <TrashIcon fontSize="var(--icon-fontSize-md)" />
                        </IconButton>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!loading && products.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                    <Typography variant="body2" color="text.secondary">
                      {hasFilters
                        ? 'No se encontraron productos con los filtros seleccionados.'
                        : 'Aún no hay productos en el catálogo.'}
                    </Typography>
                    {!hasFilters && onAdd && (
                      <Button variant="contained" size="small" onClick={onAdd} sx={{ mt: 1.5 }}>
                        Agregar el primer producto
                      </Button>
                    )}
                    {hasFilters && (
                      <Button variant="text" size="small" onClick={handleClearFilters} sx={{ mt: 1 }}>
                        Limpiar Filtros
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>

        {/* Pagination */}
        <TablePagination
          component="div"
          count={totalCount}
          page={totalCount === 0 ? 0 : query.page}
          onPageChange={(_, page) => onQueryChange({ ...query, page })}
          rowsPerPage={query.pageSize}
          onRowsPerPageChange={(e) => setFilter({ pageSize: parseInt(e.target.value, 10) })}
          rowsPerPageOptions={[10, 25, 50, 100]}
          labelRowsPerPage="Productos por página:"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
        />
      </Card>
    </Stack>
  );
}
