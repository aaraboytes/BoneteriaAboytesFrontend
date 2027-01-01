'use client';

import * as React from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputAdornment,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import apiClient from '@/lib/api-client';
import { formatMoney } from '@/lib/format';
import {
  CatalogQuery,
  clearFilters,
  countColumnFilters,
  FilterOptions,
  FilterSelect,
  stockStatusOptions,
  useFilterOptions,
} from '../products/catalog-filters';
import { MapLocationPicker } from '../products/map-location-picker';
import { StoreMapDialog } from './store-map-dialog';
import {
  MagnifyingGlass as SearchIcon,
  Funnel as FilterIcon,
  X as ClearIcon,
  PencilSimple as EditIcon,
  ArrowsClockwise as RefreshIcon,
  Package as PackageIcon,
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  TrendUp as TrendIcon,
  Sparkle as SparkleIcon,
  ArrowsLeftRight as TransferIcon,
  Plus as PlusIcon,
  Minus as MinusIcon,
  MapTrifold as MapIcon,
} from '@phosphor-icons/react';

export interface InventoryItem {
  id: string;
  productVariantId: string;
  productId: number;
  sku: string;
  description: string;
  provider: string;
  department: string;
  genre: string;
  model?: string;
  size: string;
  color: string;
  price: number;
  cost: number;
  stockQuantity: number;
  barcodes?: string[];
storeId?: number;
    mapLocation?: string[];
  supplierId?: number | null;
  departmentId?: number | null;
  genreId?: number | null;
  modelId?: number | null;
  sizeId?: number | null;
  colorId?: number | null;
}

export interface InventorySummary {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface InventoryPageData {
  items: InventoryItem[];
  totalCount: number;
  summary: InventorySummary;
}

export interface InventorySort {
  sort: 'sku' | 'description' | 'provider' | 'genre' | 'model' | 'size' | 'color' | 'price' | 'stockQuantity';
  direction: 'asc' | 'desc';
}

const editValues = (item: InventoryItem) => ({
  description: item.description || '',
  price: item.price || 0,
  cost: item.cost || 0,
  supplierId: item.supplierId ?? null,
  departmentId: item.departmentId ?? null,
  genreId: item.genreId ?? null,
  modelId: item.modelId ?? null,
  sizeId: item.sizeId ?? null,
  colorId: item.colorId ?? null,
  sku: item.sku || '',
  mapLocation: Array.isArray(item.mapLocation) ? item.mapLocation : [],
});

export type ProductChanges = Partial<Record<keyof ReturnType<typeof editValues>, string | number | string[]>>;

interface InventoryTableProps {
  /** The current page only; searching, filtering and sorting happen on the server. */
  items: InventoryItem[];
  totalCount: number;
  summary?: InventorySummary;
  query: CatalogQuery;
  onQueryChange: (query: CatalogQuery) => void;
  sort: InventorySort;
  onSortChange: (sort: InventorySort) => void;
  options: FilterOptions;
  stores?: { id: number; name: string; code: string }[];
  selectedStoreId?: number;
  onStoreChange?: (storeId: number) => void;
  loading?: boolean;
  onRefresh?: () => void;
  onAdjustStock?: (variantId: string, newStock: number) => Promise<void>;
  /** `changes` holds only the product fields that were edited. */
  onUpdateProduct?: (item: InventoryItem, changes: ProductChanges, stockQuantity: number) => Promise<void>;
  onOpenTransfer?: () => void;
  onOpenIntake?: () => void;
  onOpenWithdrawal?: () => void;
  onOpenMissing?: () => void;
}

// The server sends "N/A" or "Sin Proveedor" for what was never filled in.
const filled = (value?: string) => Boolean(value && value !== 'N/A');

// Stays visible while the rest of the table scrolls sideways.
const stickyActions = { position: 'sticky', right: 0, bgcolor: 'background.paper', borderLeft: 1, borderLeftColor: 'divider' } as const;

const noSummary: InventorySummary = { totalSkus: 0, totalUnits: 0, lowStockCount: 0, outOfStockCount: 0 };

export function InventoryTable({
  items,
  totalCount,
  summary = noSummary,
  query,
  onQueryChange,
  sort,
  onSortChange,
  options,
  stores = [],
  selectedStoreId,
  onStoreChange,
  loading = false,
  onRefresh,
  onAdjustStock,
  onUpdateProduct,
  onOpenTransfer,
  onOpenIntake,
  onOpenWithdrawal,
  onOpenMissing,
}: InventoryTableProps): React.JSX.Element {
  // Store Map Dialog State
  const [mapDialogOpen, setMapDialogOpen] = React.useState<boolean>(false);
  const [hoveredItem, setHoveredItem] = React.useState<InventoryItem | null>(null);

  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Edit Product Modal State
  const [editItem, setEditItem] = React.useState<InventoryItem | null>(null);
  const [editTab, setEditTab] = React.useState<number>(0);
  const [saving, setSaving] = React.useState<boolean>(false);
  const [editForm, setEditForm] = React.useState<ReturnType<typeof editValues> & { stockQuantity: number }>({
    ...editValues({} as InventoryItem),
    stockQuantity: 0,
  });
  const { options: formOptions, reloadOptions: reloadFormOptions } = useFilterOptions('/Products/form-options');

  // The map shows where every product is, so it loads the whole inventory, only when opened.
  const [mapItems, setMapItems] = React.useState<InventoryItem[]>([]);
  const [mapLoading, setMapLoading] = React.useState(false);

  React.useEffect(() => {
    if (!mapDialogOpen || !selectedStoreId) return;
    let stale = false;
    setMapItems([]);
    setMapLoading(true);
    apiClient
      .get(`/Inventory?storeId=${selectedStoreId}`)
      .then((res) => {
        if (!stale) setMapItems(res.data);
      })
      .catch((err) => console.error('Failed to load the inventory for the map', err))
      .finally(() => {
        if (!stale) setMapLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [mapDialogOpen, selectedStoreId]);

  // Stock Adjustment Dialog Modal
  const [adjustItem, setAdjustItem] = React.useState<InventoryItem | null>(null);
  const [newStockVal, setNewStockVal] = React.useState<number>(0);
  const [adjusting, setAdjusting] = React.useState(false);

  const handleSort = (property: InventorySort['sort']) => {
    const isAsc = sort.sort === property && sort.direction === 'asc';
    onSortChange({ sort: property, direction: isAsc ? 'desc' : 'asc' });
  };

  // Any change to the search or the filters goes back to the first page.
  const setFilter = (change: Partial<CatalogQuery>) => onQueryChange({ ...query, page: 0, ...change });
  const handleClearFilters = () => onQueryChange(clearFilters(query));

  const columnFiltersCount = countColumnFilters(query);
  const hasFilters = columnFiltersCount > 0 || query.search !== '';

  const handleOpenEdit = (item: InventoryItem) => {
    setEditItem(item);
    setEditTab(0);
    setSaveError(null);
    setEditForm({ ...editValues(item), stockQuantity: item.stockQuantity || 0 });
    reloadFormOptions();
  };

  // Genre, model and color take room only when something on this page has them.
  const showGenre = items.some((item) => filled(item.genre));
  const showModel = items.some((item) => filled(item.model));
  const showColor = items.some((item) => filled(item.color));
  const columns = 8 + Number(showGenre) + Number(showModel) + Number(showColor);

  const stockChip = (item: InventoryItem) => {
    const isOut = item.stockQuantity <= 0;
    const isLow = !isOut && item.stockQuantity <= 5;
    return (
      <Chip
        label={isOut ? 'Agotado' : isLow ? `Poco stock · ${item.stockQuantity}` : `${item.stockQuantity} unid.`}
        color={isOut ? 'error' : isLow ? 'warning' : 'success'}
        variant={isOut ? 'filled' : 'outlined'}
        size="small"
        sx={{ fontWeight: 700, px: 1 }}
      />
    );
  };

  const editButton = (item: InventoryItem) => (
    <Tooltip title="Editar producto y existencias">
      <IconButton size="small" color="primary" aria-label={`Editar ${item.description}`} onClick={() => handleOpenEdit(item)}>
        <EditIcon size={18} />
      </IconButton>
    </Tooltip>
  );

  const emptyState =
    loading && items.length === 0 ? (
      <Stack spacing={2} alignItems="center">
        <CircularProgress size={40} />
        <Typography variant="body2" color="text.secondary">
          Cargando inventario…
        </Typography>
      </Stack>
    ) : items.length === 0 ? (
      <Stack spacing={1.5} alignItems="center">
        <PackageIcon size={48} color="var(--mui-palette-text-disabled)" />
        <Typography variant="h6" color="text.secondary">
          No hay artículos que coincidan.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Prueba con otra búsqueda o quita los filtros.
        </Typography>
        {hasFilters && (
          <Button variant="outlined" size="small" onClick={handleClearFilters} sx={{ mt: 1 }}>
            Quitar filtros
          </Button>
        )}
      </Stack>
    ) : null;

  const handleSaveProduct = async () => {
    if (!editItem) return;
    setSaving(true);
    setSaveError(null);
    try {
      // Send only what was edited, so nothing else gets overwritten. A cleared list goes as 0.
      const before = editValues(editItem);
      const changes: ProductChanges = {};
      for (const key of Object.keys(before) as (keyof typeof before)[]) {
        if (JSON.stringify(before[key]) !== JSON.stringify(editForm[key])) changes[key] = editForm[key] ?? 0;
      }

      if (onUpdateProduct) {
        await onUpdateProduct(editItem, changes, Number(editForm.stockQuantity));
      }
      setEditItem(null);
    } catch (e: any) {
      console.error('Failed to update product', e);
      setSaveError(e?.message || 'No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={3}>

      {/* Main Filter & Search Control Panel */}
      <Card variant="outlined" sx={{ borderRadius: 2, p: 2.5 }}>
        <Stack spacing={2}>
          {/* Top Control Bar: Store Selector & Action Buttons */}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="center" justifyContent="space-between">
            {/* Store Selector Dropdown */}
            {stores.length > 0 && (
              <FormControl size="small" sx={{ minWidth: 260, width: { xs: '100%', sm: 'auto' } }}>
                <InputLabel id="store-select-label">Sucursal</InputLabel>
                <Select
                  labelId="store-select-label"
                  value={selectedStoreId ?? (stores[0]?.id || 1)}
                  label="Sucursal"
                  onChange={(e) => onStoreChange && onStoreChange(Number(e.target.value))}
                  sx={{ borderRadius: 2, bgcolor: 'background.paper', fontWeight: 700 }}
                >
                  {stores.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.name} ({s.code || `SUC-${s.id}`})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              {onOpenIntake && (
                <Button variant="contained" size="medium" startIcon={<PlusIcon size={18} />} onClick={onOpenIntake} sx={{ borderRadius: 2, fontWeight: 700 }}>
                  Ingresar mercancía
                </Button>
              )}
              {onOpenTransfer && (
                <Button variant="outlined" startIcon={<TransferIcon size={18} />} onClick={onOpenTransfer} sx={{ borderRadius: 2 }}>
                  Transferir
                </Button>
              )}
              {onOpenWithdrawal && (
                <Button variant="outlined" color="error" startIcon={<MinusIcon size={18} />} onClick={onOpenWithdrawal} sx={{ borderRadius: 2 }}>
                  Retirar
                </Button>
              )}
              {onOpenMissing && (
                <Button variant="outlined" color="inherit" startIcon={<WarningIcon size={18} />} onClick={onOpenMissing} sx={{ borderRadius: 2 }}>
                  Faltantes
                </Button>
              )}
              <Button variant="outlined" color="inherit" startIcon={<MapIcon size={18} />} onClick={() => setMapDialogOpen(true)} sx={{ borderRadius: 2 }}>
                Mapa
              </Button>
              {onRefresh && (
                <Tooltip title="Actualizar inventario">
                  <span>
                    <IconButton aria-label="Actualizar inventario" onClick={onRefresh} disabled={loading}>
                      <RefreshIcon size={20} className={loading ? 'spin' : ''} />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
            </Stack>
          </Stack>

          {/* Global Autocomplete Search Bar (Full Width below store dropdown & buttons) */}
          <Stack direction="row" spacing={1.5} alignItems="center">
          <TextField
            fullWidth
            size="small"
            value={query.search}
            onChange={(e) => setFilter({ search: e.target.value })}
            placeholder="Buscar por nombre, SKU, código de barras o proveedor"
            slotProps={{
              htmlInput: { 'aria-label': 'Buscar en el inventario' },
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
            startIcon={<FilterIcon />}
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            sx={{ borderRadius: 2, whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            Filtros{columnFiltersCount > 0 ? ` (${columnFiltersCount})` : ''}
          </Button>
          {hasFilters && (
            <Button variant="text" startIcon={<ClearIcon />} onClick={handleClearFilters} sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              Limpiar
            </Button>
          )}
          </Stack>

          <Collapse in={filtersOpen || columnFiltersCount > 0} unmountOnExit>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: 'background.neutral' }}>
            <Stack spacing={1.5}>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6, md: 2.2 }}>
                  <FilterSelect label="Proveedor / Marca" options={options.suppliers} value={query.supplierId} onChange={(supplierId) => setFilter({ supplierId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 1.8 }}>
                  <FilterSelect label="Género" options={options.genres} value={query.genreId} onChange={(genreId) => setFilter({ genreId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 1.8 }}>
                  <FilterSelect label="Modelo" options={options.models} value={query.modelId} onChange={(modelId) => setFilter({ modelId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 1.8 }}>
                  <FilterSelect label="Talla" placeholder="Todas" options={options.sizes} value={query.sizeId} onChange={(sizeId) => setFilter({ sizeId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.2 }}>
                  <FilterSelect label="Color" options={options.colors} value={query.colorId} onChange={(colorId) => setFilter({ colorId })} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 2.2 }}>
                  <FilterSelect label="Existencias" options={stockStatusOptions} value={query.stockStatus} onChange={(stockStatus) => setFilter({ stockStatus })} />
                </Grid>
              </Grid>
            </Stack>
          </Paper>
          </Collapse>
        </Stack>
      </Card>

      {/* Metrics Summary (3 Cards) */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: 'background.paper' }}>
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: 'primary.alpha12',
                    color: 'primary.main',
                    display: 'flex',
                  }}
                >
                  <PackageIcon size={28} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Productos (SKU)
                  </Typography>
                  <Typography variant="h5" fontWeight={700}>
                    {summary.totalSkus.toLocaleString('es-MX')}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: 'background.paper' }}>
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: 'success.alpha12',
                    color: 'success.main',
                    display: 'flex',
                  }}
                >
                  <CheckIcon size={28} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    UNIDADES EN INVENTARIO
                  </Typography>
                  <Typography variant="h5" fontWeight={700}>
                    {summary.totalUnits.toLocaleString('es-MX')}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined" sx={{ borderRadius: 2, bgcolor: 'background.paper' }}>
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: 'warning.alpha12',
                    color: 'warning.main',
                    display: 'flex',
                  }}
                >
                  <WarningIcon size={28} />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Poco stock (≤ 5) / Agotados
                  </Typography>
                  <Typography variant="h5" fontWeight={700} color={summary.outOfStockCount > 0 ? 'error.main' : 'warning.main'}>
                    {summary.lowStockCount} / {summary.outOfStockCount}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap role="group" aria-label="Filtrar por existencias" alignItems="center">
        <Chip clickable aria-pressed={query.stockStatus === null} label={`Todos (${summary.totalSkus})`} color={query.stockStatus === null ? 'primary' : 'default'} onClick={() => setFilter({ stockStatus: null })} />
        <Chip clickable aria-pressed={query.stockStatus === 'low'} label={`Poco stock (${summary.lowStockCount})`} color={query.stockStatus === 'low' ? 'warning' : 'default'} onClick={() => setFilter({ stockStatus: 'low' })} />
        <Chip clickable aria-pressed={query.stockStatus === 'out'} label={`Agotados (${summary.outOfStockCount})`} color={query.stockStatus === 'out' ? 'error' : 'default'} onClick={() => setFilter({ stockStatus: 'out' })} />
        <Typography variant="body2" color="text.secondary" role="status" sx={{ ml: 1 }}>
          {totalCount === summary.totalSkus ? `${totalCount} artículos` : `${totalCount} de ${summary.totalSkus} artículos`}
        </Typography>
      </Stack>

      {/* Main Inventory Data Table */}
      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <Box sx={{ height: 4 }}>{loading ? <LinearProgress aria-label="Cargando inventario" /> : null}</Box>
        {/* Phones: one card per article */}
        <Stack divider={<Divider />} sx={{ display: { xs: 'flex', md: 'none' } }}>
          {emptyState ? (
            <Box sx={{ py: 6, px: 2, textAlign: 'center' }}>{emptyState}</Box>
          ) : (
            items.map((item) => {
              const details = [
                filled(item.provider) && item.provider !== 'Sin Proveedor' ? item.provider : null,
                filled(item.genre) ? item.genre : null,
                filled(item.model) ? item.model : null,
                filled(item.size) ? `Talla ${item.size}` : null,
                filled(item.color) ? item.color : null,
              ].filter(Boolean);
              return (
                <Stack key={item.productVariantId || item.id} spacing={1} sx={{ p: 2 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle2" fontWeight={600} sx={{ overflowWrap: 'anywhere' }}>
                        {item.description}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        #{item.productId || item.sku}
                        {details.length > 0 ? ` · ${details.join(' · ')}` : ''}
                      </Typography>
                    </Box>
                    {editButton(item)}
                  </Stack>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography variant="subtitle2" fontWeight={700}>
                      {formatMoney(item.price)}
                    </Typography>
                    {stockChip(item)}
                  </Stack>
                  {item.mapLocation?.length ? (
                    <Typography variant="caption" color="text.secondary">
                      Ubicación: {item.mapLocation.join(', ')}
                    </Typography>
                  ) : null}
                </Stack>
              );
            })
          )}
        </Stack>

        <TableContainer sx={{ display: { xs: 'none', md: 'block' }, maxHeight: 680, overflowX: 'auto' }}>
          <Table stickyHeader size="medium" sx={{ minWidth: 900, '& .MuiTableCell-root': { px: 1.25 } }}>
            <TableHead>
              <TableRow>
                <TableCell style={{ width: '10%' }}>
                  <TableSortLabel
                    active={sort.sort === 'sku'}
                    direction={sort.sort === 'sku' ? sort.direction : 'asc'}
                    onClick={() => handleSort('sku')}
                  >
                    SKU / ID
                  </TableSortLabel>
                </TableCell>

                <TableCell style={{ width: '28%' }}>
                  <TableSortLabel
                    active={sort.sort === 'description'}
                    direction={sort.sort === 'description' ? sort.direction : 'asc'}
                    onClick={() => handleSort('description')}
                  >
                    Producto
                  </TableSortLabel>
                </TableCell>

                <TableCell style={{ width: '16%' }}>
                  <TableSortLabel
                    active={sort.sort === 'provider'}
                    direction={sort.sort === 'provider' ? sort.direction : 'asc'}
                    onClick={() => handleSort('provider')}
                  >
                    Proveedor / Marca
                  </TableSortLabel>
                </TableCell>

                {showGenre ? (
                <TableCell style={{ width: '10%' }}>
                  <TableSortLabel
                    active={sort.sort === 'genre'}
                    direction={sort.sort === 'genre' ? sort.direction : 'asc'}
                    onClick={() => handleSort('genre')}
                  >
                    Género
                  </TableSortLabel>
                </TableCell>
                ) : null}

                {showModel ? (
                <TableCell style={{ width: '10%' }}>
                  <TableSortLabel
                    active={sort.sort === 'model'}
                    direction={sort.sort === 'model' ? sort.direction : 'asc'}
                    onClick={() => handleSort('model')}
                  >
                    Modelo
                  </TableSortLabel>
                </TableCell>
                ) : null}

                <TableCell style={{ width: '9%' }}>
                  <TableSortLabel
                    active={sort.sort === 'size'}
                    direction={sort.sort === 'size' ? sort.direction : 'asc'}
                    onClick={() => handleSort('size')}
                  >
                    Talla
                  </TableSortLabel>
                </TableCell>

                {showColor ? (
                <TableCell style={{ width: '11%' }}>
                  <TableSortLabel
                    active={sort.sort === 'color'}
                    direction={sort.sort === 'color' ? sort.direction : 'asc'}
                    onClick={() => handleSort('color')}
                  >
                    Color
                  </TableSortLabel>
                </TableCell>
                ) : null}

                <TableCell align="right" style={{ width: '10%' }}>
                  <TableSortLabel
                    active={sort.sort === 'price'}
                    direction={sort.sort === 'price' ? sort.direction : 'asc'}
                    onClick={() => handleSort('price')}
                  >
                    Precio
                  </TableSortLabel>
                </TableCell>

                <TableCell align="center" style={{ width: '11%' }}>
                  <TableSortLabel
                    active={sort.sort === 'stockQuantity'}
                    direction={sort.sort === 'stockQuantity' ? sort.direction : 'asc'}
                    onClick={() => handleSort('stockQuantity')}
                  >
                    Existencias
                  </TableSortLabel>
                </TableCell>

                <TableCell style={{ width: '12%' }}>
                  <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                    Ubicación
                  </Typography>
                </TableCell>

                <TableCell align="right" sx={{ ...stickyActions, zIndex: 3 }} style={{ width: '5%' }}>
                  Acciones
                </TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {emptyState ? (
                <TableRow>
                  <TableCell colSpan={columns} align="center" sx={{ py: 8 }}>
                    {emptyState}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => {
                  return (
                    <TableRow
                      hover
                      key={item.productVariantId || item.id}
                      onMouseEnter={() => setHoveredItem(item)}
                      onMouseLeave={() => setHoveredItem(null)}
                      sx={{
                        transition: 'background-color 0.15s',
                        bgcolor: hoveredItem?.productVariantId === item.productVariantId ? 'action.hover' : 'inherit',
                      }}
                    >
                      <TableCell>
                        <Typography variant="subtitle2" fontWeight={700} color="primary.main">
                          #{item.productId || item.sku}
                        </Typography>
                        {item.sku && item.sku !== `SKU-${item.productId}` && (
                          <Typography variant="caption" color="text.disabled" display="block">
                            {item.sku}
                          </Typography>
                        )}
                      </TableCell>

                      <TableCell>
                        <Typography variant="subtitle2" fontWeight={600} sx={{ wordBreak: 'break-word' }}>
                          {item.description}
                        </Typography>
                        {item.barcodes && item.barcodes.length > 0 && (
                          <Stack direction="row" spacing={0.5} mt={0.5} flexWrap="wrap" gap={0.5}>
                            {item.barcodes.slice(0, 2).map((bc) => (
                              <Chip key={bc} label={bc} size="small" variant="outlined" sx={{ fontSize: 10, height: 18 }} />
                            ))}
                          </Stack>
                        )}
                      </TableCell>

                      <TableCell>
                        {item.provider && item.provider !== 'Sin Proveedor' ? (
                          <Chip
                            label={item.provider}
                            size="small"
                            color="primary"
                            variant="outlined"
                            sx={{ fontWeight: 600, borderRadius: 1.5 }}
                          />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            Sin Proveedor
                          </Typography>
                        )}
                      </TableCell>

                      {showGenre ? (
                      <TableCell>
                        {item.genre && item.genre !== 'N/A' ? (
                          <Chip label={item.genre} size="small" variant="outlined" sx={{ fontSize: 11, height: 20 }} />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            -
                          </Typography>
                        )}
                      </TableCell>
                      ) : null}

                      {showModel ? (
                      <TableCell>
                        {item.model && item.model !== 'N/A' ? (
                          <Chip label={item.model} size="small" color="info" variant="outlined" sx={{ fontSize: 11, height: 20 }} />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            -
                          </Typography>
                        )}
                      </TableCell>
                      ) : null}

                      <TableCell>
                        {item.size && item.size !== 'N/A' ? (
                          <Chip
                            label={item.size}
                            size="small"
                            color="info"
                            variant="outlined"
                            sx={{ fontWeight: 700, fontSize: 11, height: 22 }}
                          />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            -
                          </Typography>
                        )}
                      </TableCell>

                      {showColor ? (
                      <TableCell>
                        {item.color && item.color !== 'N/A' ? (
                          <Chip label={item.color} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            -
                          </Typography>
                        )}
                      </TableCell>
                      ) : null}

                      <TableCell align="right">
                        <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                          {formatMoney(item.price)}
                        </Typography>
                        {item.cost > 0 && (
                          <Typography variant="caption" color="text.disabled" display="block">
                            Costo: {formatMoney(item.cost)}
                          </Typography>
                        )}
                      </TableCell>

                      <TableCell align="center">{stockChip(item)}</TableCell>

                      <TableCell>
                        {item.mapLocation && Array.isArray(item.mapLocation) && item.mapLocation.length > 0 ? (
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" gap={0.5}>
                            {item.mapLocation.map((loc) => (
                              <Chip
                                key={loc}
                                label={loc}
                                size="small"
                                color="primary"
                                sx={{ fontWeight: 700, fontSize: 10, height: 20 }}
                              />
                            ))}
                          </Stack>
                        ) : (
                          <Typography variant="caption" color="text.disabled">
                            Sin ubicación
                          </Typography>
                        )}
                      </TableCell>

                      <TableCell align="right" sx={{ ...stickyActions, zIndex: 1 }}>
                        {editButton(item)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={totalCount}
          rowsPerPage={query.pageSize}
          page={totalCount === 0 ? 0 : query.page}
          onPageChange={(_, page) => onQueryChange({ ...query, page })}
          onRowsPerPageChange={(event) => setFilter({ pageSize: parseInt(event.target.value, 10) })}
          labelRowsPerPage="Artículos por página:"
          labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count !== -1 ? count : `más de ${to}`}`}
        />
      </Card>

      {/* Complete Product Edit Modal Dialog */}
      {editItem && (
        <Dialog open={Boolean(editItem)} onClose={() => setEditItem(null)} maxWidth="md" fullWidth>
          <DialogTitle sx={{ pb: 1 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Stack direction="row" alignItems="center" spacing={1.5}>
                <Box
                  sx={{
                    p: 1,
                    borderRadius: 2,
                    bgcolor: 'primary.alpha12',
                    color: 'primary.main',
                    display: 'flex',
                  }}
                >
                  <PackageIcon size={24} weight="bold" />
                </Box>
                <Box>
                  <Typography variant="h6" fontWeight={700}>
                    Editar Producto
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    SKU #{editItem.sku || editItem.productId} • {editItem.description}
                  </Typography>
                </Box>
              </Stack>
              <Chip
                label={`ID #${editItem.productId}`}
                variant="outlined"
                size="small"
                color="primary"
                sx={{ fontWeight: 700 }}
              />
            </Stack>
          </DialogTitle>

          <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 3 }}>
            <Tabs value={editTab} onChange={(_, val) => setEditTab(val)}>
              <Tab label="Información General" id="tab-0" />
              <Tab label="Especificaciones" id="tab-1" />
              <Tab label="Sección de Stock / Existencias" id="tab-2" />
            </Tabs>
          </Box>

          <DialogContent dividers sx={{ p: 3 }}>
            {saveError ? (
              <Alert severity="error" sx={{ mb: 2 }}>
                {saveError}
              </Alert>
            ) : null}
            {/* Tab 0: General Product Information */}
            {editTab === 0 && (
              <Stack spacing={3}>
                <TextField
                  label="Nombre / Descripción del Producto"
                  fullWidth
                  value={editForm.description}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))}
                />

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Precio de Venta ($)"
                      type="number"
                      fullWidth
                      value={editForm.price}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, price: Number(e.target.value) }))}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">$</InputAdornment>,
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Costo de Compra ($)"
                      type="number"
                      fullWidth
                      value={editForm.cost}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, cost: Number(e.target.value) }))}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">$</InputAdornment>,
                      }}
                    />
                  </Grid>
                </Grid>

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Proveedor / Marca" options={formOptions.suppliers} value={editForm.supplierId} onChange={(supplierId) => setEditForm((prev) => ({ ...prev, supplierId }))} />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Departamento" options={formOptions.departments} value={editForm.departmentId} onChange={(departmentId) => setEditForm((prev) => ({ ...prev, departmentId }))} />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Categoría / Género" options={formOptions.genres} value={editForm.genreId} onChange={(genreId) => setEditForm((prev) => ({ ...prev, genreId }))} />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Modelo" options={formOptions.models} value={editForm.modelId} onChange={(modelId) => setEditForm((prev) => ({ ...prev, modelId }))} />
                  </Grid>
                </Grid>

                <MapLocationPicker
                  selectedLocations={editForm.mapLocation || []}
                  onChange={(locations) => setEditForm((prev) => ({ ...prev, mapLocation: locations }))}
                />
              </Stack>
            )}

            {/* Tab 1: Variant Specifications */}
            {editTab === 1 && (
              <Stack spacing={3}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Código SKU"
                      fullWidth
                      value={editForm.sku}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, sku: e.target.value }))}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Talla / Medida" options={formOptions.sizes} value={editForm.sizeId} onChange={(sizeId) => setEditForm((prev) => ({ ...prev, sizeId }))} />
                  </Grid>
                </Grid>

                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <FilterSelect size="medium" placeholder="Sin asignar" label="Color" options={formOptions.colors} value={editForm.colorId} onChange={(colorId) => setEditForm((prev) => ({ ...prev, colorId }))} />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Código de Barras (Barcodes)"
                      fullWidth
                      value={editItem.barcodes?.join(', ') || 'N/A'}
                      disabled
                      helperText="No se edita aquí"
                    />
                  </Grid>
                </Grid>
              </Stack>
            )}

            {/* Tab 2: Stock & Inventory Section */}
            {editTab === 2 && (
              <Stack spacing={3}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: 'background.neutral' }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Box>
                      <Typography variant="caption" color="text.secondary" display="block">
                        Sucursal / Almacén Activo
                      </Typography>
                      <Typography variant="subtitle1" fontWeight={700}>
                        {stores.find((s) => s.id === selectedStoreId)?.name || 'Tienda Principal'}
                      </Typography>
                    </Box>
                    <Chip
                      label={`Valor Stock: $${(editForm.stockQuantity * editForm.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`}
                      color="primary"
                      variant="filled"
                      sx={{ fontWeight: 800 }}
                    />
                  </Stack>
                </Paper>

                <Stack spacing={1}>
                  <Typography variant="subtitle2" fontWeight={700}>
                    Cantidad en Stock
                  </Typography>
                  <TextField
                    type="number"
                    fullWidth
                    value={editForm.stockQuantity}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, stockQuantity: Number(e.target.value) }))}
                    inputProps={{ min: 0 }}
                  />
                </Stack>

                <Stack spacing={1}>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Ajuste Rápido de Stock (+ / -)
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap">
                    {[-10, -5, -1, 1, 5, 10].map((delta) => (
                      <Button
                        key={delta}
                        variant="outlined"
                        size="small"
                        color={delta > 0 ? 'success' : 'error'}
                        onClick={() =>
                          setEditForm((prev) => ({
                            ...prev,
                            stockQuantity: Math.max(0, prev.stockQuantity + delta),
                          }))
                        }
                        sx={{ minWidth: 60, fontWeight: 700 }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </Button>
                    ))}
                  </Stack>
                </Stack>
              </Stack>
            )}
          </DialogContent>

          <DialogActions sx={{ p: 2.5, px: 3 }}>
            <Button onClick={() => setEditItem(null)} disabled={saving} color="inherit">
              Cancelar
            </Button>
            <Button variant="contained" onClick={handleSaveProduct} disabled={saving} sx={{ borderRadius: 2, px: 3 }}>
              {saving ? <CircularProgress size={20} color="inherit" /> : 'Guardar Cambios'}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      {/* Interactive Store Map Dialog Modal */}
      <StoreMapDialog
        open={mapDialogOpen}
        onClose={() => setMapDialogOpen(false)}
        items={mapItems}
        loading={mapLoading}
        stores={stores}
        selectedStoreId={selectedStoreId}
        hoveredItem={hoveredItem}
        onHoverItem={setHoveredItem}
      />
    </Stack>
  );
}
