'use client';

import * as React from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  Buildings as StoreIcon,
  Plus as PlusIcon,
  PencilSimple as EditIcon,
  Trash as TrashIcon,
  ArrowsClockwise as RefreshIcon,
  MapPin as LocationIcon,
  Phone as PhoneIcon,
  Package as PackageIcon,
  MapTrifold as MapIcon,
  DotsThreeVertical as MoreIcon,
} from '@phosphor-icons/react';
import apiClient from '@/lib/api-client';
import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { PageHeader } from '@/components/core/page-header';

export interface StoreItem {
  id: number;
  name: string;
  code: string;
  address: string;
  phone: string;
  isActive: boolean;
  mapData?: string | null;
}

export default function StoresPage(): React.JSX.Element {
  const [stores, setStores] = React.useState<StoreItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Dialog State
  const [openDialog, setOpenDialog] = React.useState(false);
  const [editingStore, setEditingStore] = React.useState<StoreItem | null>(null);
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [menu, setMenu] = React.useState<{ anchor: HTMLElement; store: StoreItem } | null>(null);
  const [confirm, setConfirm] = React.useState<{ action: 'map' | 'store'; store: StoreItem } | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [confirmError, setConfirmError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const fetchStores = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/Stores');
      setStores(res.data);
    } catch (err) {
      console.error('Failed to fetch stores', err);
      setError('No se pudieron cargar las sucursales del servidor.');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchStores();
  }, []);

  const handleOpenCreate = () => {
    setSaveError(null);
    setEditingStore(null);
    setName('');
    setCode('');
    setAddress('');
    setPhone('');
    setOpenDialog(true);
  };

  const handleOpenEdit = (store: StoreItem) => {
    setSaveError(null);
    setEditingStore(store);
    setName(store.name);
    setCode(store.code);
    setAddress(store.address);
    setPhone(store.phone);
    setOpenDialog(true);
  };

  const handleSaveStore = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (editingStore) {
        await apiClient.put(`/Stores/${editingStore.id}`, { name, code, address, phone });
      } else {
        await apiClient.post('/Stores', { name, code, address, phone });
      }
      setOpenDialog(false);
      setNotice(editingStore ? 'Sucursal actualizada.' : 'Sucursal creada.');
      fetchStores();
    } catch (err: any) {
      console.error('Failed to save store', err);
      setSaveError(err?.response?.data?.message || 'No se pudo guardar la sucursal.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenMap = (storeId: number) => {
    window.open(`/dashboard/stores/${storeId}/map`, '_blank');
  };

  const askConfirm = (action: 'map' | 'store', store: StoreItem) => {
    setMenu(null);
    setConfirmError(null);
    setConfirm({ action, store });
  };

  const handleConfirm = async () => {
    if (!confirm) return;
    const { action, store } = confirm;
    setConfirming(true);
    setConfirmError(null);
    try {
      if (action === 'store') {
        await apiClient.delete(`/Stores/${store.id}`);
      } else {
        await apiClient.put(`/Stores/${store.id}`, {
          name: store.name,
          code: store.code,
          address: store.address,
          phone: store.phone,
          mapData: '',
        });
      }
      setConfirm(null);
      setNotice(action === 'store' ? 'Sucursal eliminada.' : 'Mapa borrado.');
      fetchStores();
    } catch (err: any) {
      console.error('Failed to delete', err);
      setConfirmError(
        err?.response?.data?.message || (action === 'store' ? 'No se pudo eliminar la sucursal.' : 'No se pudo borrar el mapa.')
      );
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        actions={
          <Button startIcon={<PlusIcon />} onClick={handleOpenCreate} variant="contained">
            Nueva sucursal
          </Button>
        }
        description="Cada tienda lleva su propio inventario."
        title="Sucursales"
      />

          {error && (
            <Alert severity="warning" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {loading ? (
            <Box display="flex" justifyContent="center" py={8}>
              <CircularProgress />
            </Box>
          ) : (
            <Grid container spacing={3}>
              {stores.map((store) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={store.id}>
                  <Card
                    variant="outlined"
                    sx={{
                      borderRadius: 3,
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      transition: 'transform 0.15s, box-shadow 0.15s',
                      '&:hover': {
                        transform: 'translateY(-2px)',
                        boxShadow: '0 8px 24px rgba(30, 43, 73, 0.08)',
                      },
                    }}
                  >
                    <CardContent sx={{ flexGrow: 1, p: 3 }}>
                      <Stack spacing={2}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box
                            sx={{
                              p: 1.5,
                              borderRadius: 2,
                              bgcolor: 'primary.main',
                              color: 'primary.contrastText',
                              display: 'flex',
                            }}
                          >
                            <StoreIcon size={28} />
                          </Box>
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Chip label={store.code || `SUC-${store.id}`} size="small" variant="outlined" />
                            <IconButton
                              aria-haspopup="menu"
                              aria-label={`Acciones de ${store.name}`}
                              onClick={(event) => setMenu({ anchor: event.currentTarget, store })}
                            >
                              <MoreIcon size={22} weight="bold" />
                            </IconButton>
                          </Stack>
                        </Stack>

                        <Box pt={1}>
                          <Typography variant="h6" fontWeight={700}>
                            {store.name}
                          </Typography>
                        </Box>

                        <Stack spacing={1} pt={0.5}>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <LocationIcon size={18} color="var(--mui-palette-text-secondary)" />
                            <Typography variant="body2" color="text.secondary">
                              {store.address || 'Sin dirección registrada'}
                            </Typography>
                          </Stack>

                          {store.phone && (
                            <Stack direction="row" spacing={1} alignItems="center">
                              <PhoneIcon size={18} color="var(--mui-palette-text-secondary)" />
                              <Typography variant="body2" color="text.secondary">
                                {store.phone}
                              </Typography>
                            </Stack>
                          )}
                        </Stack>

                        {/* Store Map Section */}
                        <Box
                          sx={{
                            mt: 1,
                            pt: 2,
                            borderTop: '1px dashed var(--mui-palette-divider)',
                          }}
                        >
                          {store.mapData ? (
                            <Stack spacing={1.5}>
                              <Stack direction="row" alignItems="center" justifyContent="space-between">
                                <Chip
                                  icon={<MapIcon size={16} weight="bold" />}
                                  label="Mapa Configurado"
                                  color="success"
                                  size="small"
                                  sx={{ fontWeight: 600, borderRadius: 1.5 }}
                                />
                              </Stack>
                              <Button
                                variant="outlined"
                                size="small"
                                startIcon={<MapIcon size={18} />}
                                onClick={() => handleOpenMap(store.id)}
                                fullWidth
                              >
                                Abrir mapa
                              </Button>
                            </Stack>
                          ) : (
                            <Stack spacing={1.5} alignItems="flex-start">
                              <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                Sin mapa
                              </Typography>
                              {/* The map is read only on small screens, so it cannot be created there. */}
                              <Typography variant="caption" color="text.secondary" sx={{ display: { md: 'none' } }}>
                                Se crea desde una computadora.
                              </Typography>
                              <Button
                                variant="contained"
                                color="secondary"
                                size="small"
                                startIcon={<MapIcon size={18} />}
                                onClick={() => handleOpenMap(store.id)}
                                sx={{ display: { xs: 'none', md: 'inline-flex' } }}
                              >
                                Crear mapa
                              </Button>
                            </Stack>
                          )}
                        </Box>
                      </Stack>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          )}

        {/* Create / Edit Dialog */}
        <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="xs" fullWidth>
          <DialogTitle>{editingStore ? 'Editar sucursal' : 'Nueva sucursal'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} pt={1}>
              {saveError ? <Alert severity="error">{saveError}</Alert> : null}
              <TextField
                label="Nombre de la Tienda / Sucursal"
                fullWidth
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Sucursal Centro, Tienda Matriz"
                autoFocus
              />
              <TextField
                label="Código Interno (Opcional)"
                fullWidth
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ej. SUC-002"
              />
              <TextField
                label="Dirección"
                fullWidth
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, Número, Colonia, Ciudad"
              />
              <TextField
                label="Teléfono de Contacto"
                fullWidth
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 477-123-4567"
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setOpenDialog(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="contained" onClick={handleSaveStore} disabled={saving || !name.trim()}>
              {saving ? <CircularProgress size={20} /> : 'Guardar Sucursal'}
            </Button>
          </DialogActions>
        </Dialog>

      <Menu anchorEl={menu?.anchor} onClose={() => setMenu(null)} open={Boolean(menu)}>
        <MenuItem
          onClick={() => {
            const store = menu!.store;
            setMenu(null);
            handleOpenEdit(store);
          }}
        >
          <ListItemIcon>
            <EditIcon size={20} />
          </ListItemIcon>
          <ListItemText>Editar sucursal</ListItemText>
        </MenuItem>
        {menu?.store.mapData ? (
          <MenuItem onClick={() => askConfirm('map', menu.store)}>
            <ListItemIcon>
              <MapIcon size={20} />
            </ListItemIcon>
            <ListItemText>Borrar mapa</ListItemText>
          </MenuItem>
        ) : null}
        {stores.length > 1 ? (
          <MenuItem onClick={() => askConfirm('store', menu!.store)} sx={{ color: 'error.main' }}>
            <ListItemIcon sx={{ color: 'inherit' }}>
              <TrashIcon size={20} />
            </ListItemIcon>
            <ListItemText>Eliminar sucursal</ListItemText>
          </MenuItem>
        ) : null}
      </Menu>

      <ConfirmDialog
        busy={confirming}
        confirmLabel={confirm?.action === 'map' ? 'Borrar mapa' : 'Eliminar sucursal'}
        destructive
        error={confirmError}
        onClose={() => setConfirm(null)}
        onConfirm={handleConfirm}
        open={Boolean(confirm)}
        title={confirm?.action === 'map' ? 'Borrar mapa' : 'Eliminar sucursal'}
      >
        {confirm?.action === 'map'
          ? `Se borrará el mapa de "${confirm.store.name}". No se puede deshacer.`
          : `La sucursal "${confirm?.store.name}" dejará de aparecer. Sus ventas e inventario se conservan.`}
      </ConfirmDialog>

      <NoticeSnackbar message={notice} onClose={() => setNotice(null)} />
    </Stack>
  );
}
