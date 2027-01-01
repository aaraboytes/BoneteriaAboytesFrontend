'use client';

import * as React from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    InputAdornment,
    MenuItem,
    Stack,
    TextField,
} from '@mui/material';
import apiClient from '@/lib/api-client';
import { useUser } from '@/hooks/use-user';
import { FilterSelect, useFilterOptions } from './catalog-filters';
import { Product } from './products-table';
import { MapLocationPicker } from './map-location-picker';

/** What POST and PUT /Products take. When editing it holds only the edited fields. */
export type ProductPayload = Record<string, string | number | string[]>;

interface ProductDialogProps {
    open: boolean;
    onClose: () => void;
    /** Should reject with an Error (shown inline) if saving fails; the dialog stays open. */
    onSave: (payload: ProductPayload) => Promise<void>;
    product?: Product | null;
}

interface FormValues {
    description: string;
    price: number | '';
    supplierId: number | null;
    departmentId: number | null;
    genreId: number | null;
    modelId: number | null;
    sizeId: number | null;
    colorId: number | null;
    sku: string;
    mapLocation: string[];
}

function formValues(product: any): FormValues {
    const variant = product?.variants?.[0];
    return {
        description: product?.description ?? '',
        // The sale charges the variant's own price when it has one.
        price: product ? (variant?.price > 0 ? variant.price : product.price) : '',
        supplierId: product?.supplierId ?? null,
        departmentId: product?.departmentId ?? null,
        genreId: product?.genreId ?? null,
        modelId: product?.modelId ?? null,
        sizeId: variant?.sizeId ?? null,
        colorId: variant?.colorId ?? null,
        sku: variant?.sku ?? '',
        mapLocation: Array.isArray(product?.mapLocation) ? product.mapLocation : [],
    };
}

export function ProductDialog({ open, onClose, onSave, product }: ProductDialogProps): React.JSX.Element {
    const { user } = useUser();
    const canAddStock = Boolean(user?.permissions?.includes('inventory.adjust'));
    const { options, reloadOptions } = useFilterOptions('/Products/form-options');

    const [form, setForm] = React.useState<FormValues>(() => formValues(null));
    const [barcode, setBarcode] = React.useState('');
    const [initialStock, setInitialStock] = React.useState('');
    const [stores, setStores] = React.useState<{ id: number; name: string }[]>([]);
    const [storeId, setStoreId] = React.useState<number | ''>('');
    const [saving, setSaving] = React.useState(false);
    const [saveError, setSaveError] = React.useState<string | null>(null);
    const [touched, setTouched] = React.useState(false);

    React.useEffect(() => {
        if (!open) return;
        setForm(formValues(product));
        setBarcode('');
        setInitialStock('');
        setSaveError(null);
        setTouched(false);
        reloadOptions();
    }, [product, open, reloadOptions]);

    React.useEffect(() => {
        if (!open || product) return;
        apiClient
            .get('/Stores')
            .then((res) => {
                setStores(res.data);
                const own = res.data.find((s: { id: number }) => s.id === user?.storeId) ?? res.data[0];
                setStoreId(own?.id ?? '');
            })
            .catch((err) => console.error('Failed to load stores', err));
    }, [open, product, user?.storeId]);

    const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setForm((prev) => ({ ...prev, [key]: value }));

    // With several variants, size, color and SKU belong to each one and are not edited here.
    const singleVariant = !product || (product.variants?.length ?? 0) === 1;
    const barcodes = (product?.variants ?? [])
        .flatMap((v) => (v.barcodes ?? []) as Array<string | { barcode: string }>)
        .map((b) => (typeof b === 'string' ? b : b.barcode))
        .join(', ');

    const before = formValues(product);
    const nameMissing = !form.description.trim();
    // Some imported products have no price; editing other fields must not force one.
    const priceInvalid = (!product || form.price !== before.price) && !(Number(form.price) > 0);
    const skuMissing = Boolean(product) && singleVariant && Boolean(before.sku) && !form.sku.trim();

    const buildPayload = (): ProductPayload => {
        const payload: ProductPayload = {};
        for (const key of Object.keys(before) as (keyof FormValues)[]) {
            if (JSON.stringify(before[key]) !== JSON.stringify(form[key])) payload[key] = form[key] ?? 0;
        }
        if (!product) {
            if (barcode.trim()) payload.barcode = barcode.trim();
            if (canAddStock && Number(initialStock) > 0 && storeId !== '') {
                payload.initialStock = Number(initialStock);
                payload.storeId = storeId;
            }
        }
        return payload;
    };

    const handleSave = async () => {
        setTouched(true);
        if (nameMissing || priceInvalid || skuMissing) return;
        const payload = buildPayload();
        if (product && Object.keys(payload).length === 0) {
            onClose();
            return;
        }
        setSaving(true);
        setSaveError(null);
        try {
            await onSave(payload);
        } catch (err: any) {
            setSaveError(err?.message || 'No se pudo guardar el producto.');
        } finally {
            setSaving(false);
        }
    };

    const select = (key: 'supplierId' | 'departmentId' | 'genreId' | 'modelId' | 'sizeId' | 'colorId', label: string, list: { id: number; name: string }[]) => (
        <FilterSelect size="medium" placeholder="Sin asignar" label={label} options={list} value={form[key]} onChange={(value) => set(key, value)} />
    );

    return (
        <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
            <DialogTitle>{product ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
            <form
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void handleSave();
                }}
                style={{ display: 'contents' }}
            >
                <DialogContent dividers>
                    <Stack spacing={2}>
                        <TextField
                            label="Nombre del producto"
                            required
                            fullWidth
                            autoFocus
                            value={form.description}
                            onChange={(e) => set('description', e.target.value)}
                            error={touched && nameMissing}
                            helperText={touched && nameMissing ? 'Escribe el nombre del producto.' : undefined}
                        />
                        <TextField
                            label="Precio de venta"
                            required
                            fullWidth
                            type="number"
                            value={form.price}
                            onChange={(e) => set('price', e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                            slotProps={{ htmlInput: { min: 0, step: '0.01' }, input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } }}
                            error={touched && priceInvalid}
                            helperText={touched && priceInvalid ? 'El precio debe ser mayor que $0.' : undefined}
                        />

                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
                            {select('supplierId', 'Proveedor / Marca', options.suppliers)}
                            {select('modelId', 'Modelo', options.models)}
                        </Stack>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
                            {select('departmentId', 'Departamento', options.departments)}
                            {select('genreId', 'Categoría / Género', options.genres)}
                        </Stack>

                        {singleVariant ? (
                            <>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
                                    {select('sizeId', 'Talla / Medida', options.sizes)}
                                    {select('colorId', 'Color', options.colors)}
                                </Stack>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                    <TextField
                                        label="SKU"
                                        fullWidth
                                        value={form.sku}
                                        onChange={(e) => set('sku', e.target.value)}
                                        error={touched && skuMissing}
                                        helperText={touched && skuMissing ? 'El SKU no puede quedar vacío.' : product ? undefined : 'Si lo dejas vacío se genera uno.'}
                                    />
                                    {product ? (
                                        <TextField label="Código de barras" fullWidth disabled value={barcodes || 'Sin código'} helperText="No se edita aquí" />
                                    ) : (
                                        <TextField
                                            label="Código de barras"
                                            fullWidth
                                            value={barcode}
                                            onChange={(e) => setBarcode(e.target.value)}
                                            // A barcode reader ends with Enter; that must not save the form.
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') e.preventDefault();
                                            }}
                                            helperText="Escanéalo o déjalo vacío para generarlo."
                                        />
                                    )}
                                </Stack>
                            </>
                        ) : null}

                        {!product && canAddStock ? (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                <TextField
                                    label="Existencia inicial (opcional)"
                                    fullWidth
                                    type="number"
                                    value={initialStock}
                                    onChange={(e) => setInitialStock(e.target.value ? String(Math.max(0, Math.trunc(Number(e.target.value)))) : '')}
                                    slotProps={{ htmlInput: { min: 0, step: 1 } }}
                                />
                                <TextField
                                    select
                                    label="Sucursal de la existencia"
                                    fullWidth
                                    value={storeId}
                                    onChange={(e) => setStoreId(Number(e.target.value))}
                                >
                                    {stores.map((s) => (
                                        <MenuItem key={s.id} value={s.id}>
                                            {s.name}
                                        </MenuItem>
                                    ))}
                                </TextField>
                            </Stack>
                        ) : null}

                        <MapLocationPicker selectedLocations={form.mapLocation} onChange={(locations) => set('mapLocation', locations)} />

                        {saveError ? <Alert severity="error">{saveError}</Alert> : null}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose} color="inherit" disabled={saving}>Cancelar</Button>
                    <Button type="submit" variant="contained" disabled={saving}>
                        {saving ? 'Guardando…' : product ? 'Guardar cambios' : 'Agregar producto'}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
}
