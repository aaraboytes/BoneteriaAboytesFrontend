'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  List,
  ListItem,
  Paper,
  OutlinedInput,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import {
  ArrowLeft as ArrowLeftIcon,
  FloppyDisk as SaveIcon,
  Trash as TrashIcon,
  TextT as TextIcon,
  BoundingBox as RectIcon,
  DownloadSimple as ExportIcon,
  Broom as ClearIcon,
  ArrowUp as BringFrontIcon,
  ArrowDown as SendBackIcon,
  X as CloseIcon,
  MagnifyingGlassPlus as ZoomInIcon,
  MagnifyingGlassMinus as ZoomOutIcon,
  ArrowsOut as ZoomResetIcon,
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  Eye as EyeIcon,
  EyeSlash as EyeSlashIcon,
  TreeStructure as HierarchyIcon,
  DotsSixVertical as DragHandleIcon,
  Folder as FolderIcon,
  FolderOpen as FolderOpenIcon,
  ArrowsDownUp as RootDropIcon,
  Copy as CopyIcon,
  Clipboard as PasteIcon,
  PencilSimple as EditIcon,
  Check as CheckIcon,
  Cards as CardsIcon,
} from '@phosphor-icons/react';
import * as fabric from 'fabric';
import apiClient from '@/lib/api-client';
import { ConfirmDialog } from '@/components/core/confirm-dialog';
import { NoticeSnackbar } from '@/components/core/notice-snackbar';
import { PageHeader } from '@/components/core/page-header';

const COLOR_PALETTE = [
  '#2563eb', // Blue
  '#10b981', // Green
  '#f59e0b', // Amber/Orange
  '#ef4444', // Red
  '#8b5cf6', // Purple
  '#06b6d4', // Cyan
  '#64748b', // Slate
  '#1e293b', // Dark Slate
  '#f1f5f9', // Light Gray
];

// Saved with each object on top of what fabric writes by itself. `toJSON()` ignores extra names: use `toObject`.
const SAVED_PROPS = [
  'customId',
  'customName',
  'parentId',
  'lockMovementX',
  'lockMovementY',
  'lockRotation',
  'lockScalingX',
  'lockScalingY',
];

const serializeMap = (canvas: fabric.Canvas): string => JSON.stringify(canvas.toObject(SAVED_PROPS));

// Objects saved without a name are identified elsewhere (product locations) by their text, or "Zona N".
const defaultName = (obj: any, index: number): string => {
  const textObj = typeof obj.getObjects === 'function' ? obj.getObjects().find((o: any) => o.text) : obj;
  return textObj?.text || `Zona ${index + 1}`;
};

// Zooms out so the whole map fits on a small screen. Only changes the view, not the objects.
const fitToView = (canvas: fabric.Canvas) => {
  const boxes = canvas.getObjects().map((o) => o.getBoundingRect());
  if (boxes.length === 0) return;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  const width = Math.max(...boxes.map((b) => b.left + b.width)) - left;
  const height = Math.max(...boxes.map((b) => b.top + b.height)) - top;
  if (left >= 0 && top >= 0 && left + width <= canvas.getWidth() && top + height <= canvas.getHeight()) return;
  const zoom = Math.min(1, (canvas.getWidth() - 24) / width, (canvas.getHeight() - 24) / height);
  canvas.setViewportTransform([zoom, 0, 0, zoom, 12 - left * zoom, 12 - top * zoom]);
};

export interface HierarchyItem {
  id: string;
  name: string;
  type: string;
  parentId: string | null;
  visible: boolean;
  locked: boolean;
  fill?: string;
}

export default function StoreMapEditorPage(): React.JSX.Element {
  const params = useParams();
  const router = useRouter();
  const storeId = params?.id as string;

  const [storeName, setStoreName] = React.useState<string>('');
  const [storeCode, setStoreCode] = React.useState<string>('');
  const [initialMapData, setInitialMapData] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);
  const [saving, setSaving] = React.useState<boolean>(false);
  const [toast, setToast] = React.useState<{ message: string; severity: 'success' | 'error' } | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [dirty, setDirty] = React.useState(false);
  // The map as it was loaded or last saved. null until it is on the canvas, so loading never counts as a change.
  const savedMapRef = React.useRef<string | null>(null);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [leaveAction, setLeaveAction] = React.useState<(() => void) | null>(null);

  // Small screens only look at the map.
  const readOnly = useMediaQuery((theme: Theme) => theme.breakpoints.down('md'), { noSsr: true });
  const readOnlyRef = React.useRef(readOnly);
  readOnlyRef.current = readOnly;
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up('xl'), { noSsr: true });
  const [toolsOpen, setToolsOpen] = React.useState(true);
  const [treeChoice, setTreeChoice] = React.useState<boolean | null>(null);
  const treeOpen = treeChoice ?? wide;

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const canvasContainerRef = React.useRef<HTMLDivElement | null>(null);
  const fabricCanvasRef = React.useRef<fabric.Canvas | null>(null);
  const clipboardRef = React.useRef<any>(null);

  const [selectedColor, setSelectedColor] = React.useState<string>('#2563eb');
  const [selectedTextColor, setSelectedTextColor] = React.useState<string>('#ffffff');
  const [selectedObjText, setSelectedObjText] = React.useState<string>('');
  const [hasSelection, setHasSelection] = React.useState<boolean>(false);

  // Zoom & Hierarchy State
  const [zoomLevel, setZoomLevel] = React.useState<number>(1.0);
  const [hierarchyItems, setHierarchyItems] = React.useState<HierarchyItem[]>([]);
  const [selectedObjectId, setSelectedObjectId] = React.useState<string | null>(null);

  // Drag and Drop Hierarchy State
  const [draggedItemId, setDraggedItemId] = React.useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = React.useState<string | null>(null);
  const [isRootDropActive, setIsRootDropActive] = React.useState<boolean>(false);

  // Layer Renaming State
  const [editingItemId, setEditingItemId] = React.useState<string | null>(null);
  const [editingItemName, setEditingItemName] = React.useState<string>('');

  // Track previous object positions for relative parent-child movement
  const prevPositionsRef = React.useRef<{ [id: string]: { left: number; top: number } }>({});

  const handleStartRename = (item: HierarchyItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingItemId(item.id);
    setEditingItemName(item.name);
  };

  const handleSaveRename = (id: string) => {
    if (editingItemName.trim()) {
      const canvas = fabricCanvasRef.current;
      if (canvas) {
        const obj = canvas.getObjects().find((o: any) => o.customId === id) as any;
        if (obj) {
          obj.customName = editingItemName.trim();
          if (obj.type === 'textbox' || obj.type === 'text') {
            obj.set('text', editingItemName.trim());
          } else if (obj.type === 'group' && typeof obj.getObjects === 'function') {
            const subText = obj.getObjects().find((o: any) => o.type === 'textbox' || o.type === 'text');
            if (subText) subText.set('text', editingItemName.trim());
          }
          canvas.renderAll();
          updateHierarchyList();
        }
      }
    }
    setEditingItemId(null);
  };

  // 1. Fetch Store Info
  React.useEffect(() => {
    if (!storeId) return;

    let isMounted = true;
    const fetchStore = async () => {
      try {
        setLoading(true);
        const res = await apiClient.get(`/Stores/${storeId}`);
        if (isMounted) {
          const store = res.data;
          setStoreName(store.name || `Sucursal #${storeId}`);
          setStoreCode(store.code || `SUC-${storeId}`);
          setInitialMapData(store.mapData || null);
        }
      } catch (err) {
        console.error('Failed to load store data', err);
        if (isMounted) {
          setLoadError('No se pudo cargar el mapa de la sucursal. Recarga la página para intentarlo de nuevo.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchStore();

    return () => {
      isMounted = false;
    };
  }, [storeId]);

  // Helper: Sync hierarchy list from canvas objects
  const updateHierarchyList = React.useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const objects = canvas.getObjects().filter((obj: any) => obj.type !== 'activeSelection');
    const items: HierarchyItem[] = objects.map((obj: any, index: number) => {
      if (!obj.customId) {
        obj.customId = `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      }
      if (!obj.customName) {
        obj.customName = defaultName(obj, index);
      }
      return {
        id: obj.customId,
        name: obj.customName,
        type: obj.type || 'object',
        parentId: obj.parentId || null,
        visible: obj.visible !== false,
        locked: !!obj.lockMovementX,
        fill: (obj as any).fill || '#2563eb',
      };
    });

    // A child whose parent was deleted goes back to the root instead of disappearing from the list.
    const ids = new Set(items.map((item) => item.id));
    setHierarchyItems(items.map((item) => (item.parentId && !ids.has(item.parentId) ? { ...item, parentId: null } : item)));
    if (savedMapRef.current !== null) setDirty(serializeMap(canvas) !== savedMapRef.current);

    const activeObj = canvas.getActiveObject() as any;
    setSelectedObjectId(activeObj ? activeObj.customId || null : null);
  }, []);

  // 2. Initialize Fabric Canvas & Dynamic Resize Observer & Middle Click Panning
  React.useEffect(() => {
    if (loading || loadError || !canvasRef.current || !canvasContainerRef.current) return;

    let disposed = false;
    savedMapRef.current = null;
    const containerWidth = Math.max(canvasContainerRef.current.clientWidth - 8, 200);

    const initCanvas = new fabric.Canvas(canvasRef.current, {
      width: containerWidth,
      height: 580,
      backgroundColor: '#f8fafc',
      selection: true,
    });

    fabricCanvasRef.current = initCanvas;

    // Selection handlers
    const handleSelectionChange = () => {
      const activeObj = initCanvas.getActiveObject() as any;
      setHasSelection(!!activeObj);
      setSelectedObjectId(activeObj ? activeObj.customId || null : null);

      if (activeObj) {
        let labelText = activeObj.customName || activeObj.text || '';
        if (activeObj.type === 'group' && typeof activeObj.getObjects === 'function') {
          const subText = activeObj.getObjects().find((o: any) => o.type === 'textbox' || o.type === 'text');
          if (subText) labelText = subText.text || activeObj.customName || '';
        }
        setSelectedObjText(labelText);
      } else {
        setSelectedObjText('');
      }
    };

    initCanvas.on('selection:created', handleSelectionChange);
    initCanvas.on('selection:updated', handleSelectionChange);
    initCanvas.on('selection:cleared', handleSelectionChange);

    // Objects change handler
    const handleObjectChange = () => {
      updateHierarchyList();
    };

    initCanvas.on('object:added', handleObjectChange);
    initCanvas.on('object:removed', handleObjectChange);
    initCanvas.on('object:modified', handleObjectChange);
    initCanvas.on('text:changed', handleObjectChange);

    // Middle Click Canvas Panning Navigation
    let isMiddleClickPanning = false;
    let lastMousePos = { x: 0, y: 0 };

    const pointerOf = (evt: any) => {
      const point = evt.touches?.[0] ?? evt;
      return { x: point.clientX || 0, y: point.clientY || 0 };
    };

    initCanvas.on('mouse:down', (opt) => {
      const evt = opt.e as MouseEvent;
      if (evt && (readOnlyRef.current || evt.button === 1 || evt.buttons === 4)) {
        isMiddleClickPanning = true;
        initCanvas.defaultCursor = 'grabbing';
        initCanvas.setCursor('grabbing');
        lastMousePos = pointerOf(evt);
        evt.preventDefault();
        evt.stopPropagation();
      }
    });

    initCanvas.on('mouse:move', (opt) => {
      if (isMiddleClickPanning) {
        const evt = opt.e as MouseEvent;
        if (evt) {
          const next = pointerOf(evt);
          initCanvas.relativePan(new fabric.Point(next.x - lastMousePos.x, next.y - lastMousePos.y));
          lastMousePos = next;
          evt.preventDefault();
          evt.stopPropagation();
        }
      }
    });

    initCanvas.on('mouse:up', () => {
      if (isMiddleClickPanning) {
        isMiddleClickPanning = false;
        initCanvas.defaultCursor = 'default';
        initCanvas.setCursor('default');
      }
    });

    // Parent-Child Movement Sync
    initCanvas.on('object:moving', (e) => {
      const target = e.target as any;
      if (!target || !target.customId) return;

      const prevPos = prevPositionsRef.current[target.customId];
      const currentLeft = target.left || 0;
      const currentTop = target.top || 0;

      if (prevPos) {
        const deltaX = currentLeft - prevPos.left;
        const deltaY = currentTop - prevPos.top;

        if (deltaX !== 0 || deltaY !== 0) {
          const moveChildren = (parentId: string, dx: number, dy: number) => {
            const allObjects = initCanvas.getObjects() as any[];
            allObjects.forEach((child) => {
              if (child.parentId === parentId) {
                const childLeft = (child.left || 0) + dx;
                const childTop = (child.top || 0) + dy;
                child.set({ left: childLeft, top: childTop });
                child.setCoords();
                prevPositionsRef.current[child.customId] = { left: childLeft, top: childTop };

                moveChildren(child.customId, dx, dy);
              }
            });
          };

          moveChildren(target.customId, deltaX, deltaY);
        }
      }

      prevPositionsRef.current[target.customId] = { left: currentLeft, top: currentTop };
      initCanvas.renderAll();
    });

    // Mouse Wheel Zoom
    initCanvas.on('mouse:wheel', (opt) => {
      const delta = opt.e.deltaY;
      let zoom = initCanvas.getZoom();
      zoom *= 0.999 ** delta;
      zoom = Math.min(Math.max(zoom, 0.3), 3.0);
      initCanvas.zoomToPoint(new fabric.Point(opt.e.offsetX, opt.e.offsetY), zoom);
      opt.e.preventDefault();
      opt.e.stopPropagation();
      setZoomLevel(zoom);
    });

    // Load saved map json
    const onLoaded = () => {
      if (disposed) return;
      updateHierarchyList(); // assigns the missing ids and names
      // Without a previous position a parent would not drag its children on the first move.
      initCanvas.getObjects().forEach((obj: any) => {
        prevPositionsRef.current[obj.customId] = { left: obj.left || 0, top: obj.top || 0 };
      });
      savedMapRef.current = serializeMap(initCanvas);
      setDirty(false);
      initCanvas.skipTargetFind = readOnlyRef.current;
      initCanvas.selection = !readOnlyRef.current;
      fitToView(initCanvas);
      setZoomLevel(initCanvas.getZoom());
      initCanvas.renderAll();
    };

    if (initialMapData) {
      const failed = (e: unknown) => {
        console.error('Failed to load the saved map', e);
        // Saving now would replace the stored map with an empty one.
        if (!disposed) setLoadError('El mapa guardado no se pudo abrir. No se ha modificado.');
      };
      try {
        initCanvas.loadFromJSON(JSON.parse(initialMapData)).then(onLoaded).catch(failed);
      } catch (e) {
        failed(e);
      }
    } else {
      onLoaded();
    }

    // Dynamic Container Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Math.floor(entry.contentRect.width);
        if (width > 50 && fabricCanvasRef.current) {
          fabricCanvasRef.current.setDimensions({ width: width - 8 });
          fabricCanvasRef.current.renderAll();
        }
      }
    });

    if (canvasContainerRef.current) {
      resizeObserver.observe(canvasContainerRef.current);
    }

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      initCanvas.dispose();
      fabricCanvasRef.current = null;
    };
  }, [loading, loadError, initialMapData, updateHierarchyList]);

  React.useEffect(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || savedMapRef.current === null) return;
    canvas.discardActiveObject();
    canvas.skipTargetFind = readOnly;
    canvas.selection = !readOnly;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    fitToView(canvas);
    setZoomLevel(canvas.getZoom());
    canvas.renderAll();
  }, [readOnly]);

  // Warn before losing unsaved changes: closing or reloading the tab, and links inside the app.
  React.useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.('a[href]');
      const href = link?.getAttribute('href');
      if (!href?.startsWith('/') || link?.getAttribute('target') === '_blank' || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveAction(() => () => router.push(href));
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty, router]);

  const leave = (action: () => void) => {
    if (dirty) setLeaveAction(() => action);
    else action();
  };

  // Copy & Paste Functionality (Supports Single and Multi-Select ActiveSelection)
  const handleCopy = React.useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const selectedObjects = canvas.getActiveObjects();
    if (!selectedObjects || selectedObjects.length === 0) return;

    // Extract snapshot of each item with absolute matrix coordinates
    clipboardRef.current = selectedObjects.map((obj: any) => {
      let absLeft = obj.left || 100;
      let absTop = obj.top || 100;

      if (typeof obj.calcTransformMatrix === 'function') {
        const matrix = obj.calcTransformMatrix();
        absLeft = matrix[4];
        absTop = matrix[5];
      }

      let groupRectFill = obj.fill || '#2563eb';
      let groupTextVal = obj.text || obj.customName || 'Zona';
      let groupTextColor = '#ffffff';
      let groupWidth = obj.width || 140;
      let groupHeight = obj.height || 90;

      if (obj.type === 'group' && typeof obj.getObjects === 'function') {
        const subObjs = obj.getObjects();
        const rectSub = subObjs.find((so: any) => so.type === 'rect') || subObjs[0];
        const textSub = subObjs.find((so: any) => so.type === 'textbox' || so.type === 'text') || subObjs[1];
        if (rectSub) {
          groupRectFill = rectSub.fill || groupRectFill;
          if (rectSub.width) groupWidth = rectSub.width;
          if (rectSub.height) groupHeight = rectSub.height;
        }
        if (textSub) {
          groupTextVal = textSub.text || groupTextVal;
          groupTextColor = textSub.fill || groupTextColor;
        }
      }

      return {
        type: obj.type,
        customName: obj.customName,
        text: groupTextVal,
        textColor: groupTextColor,
        left: absLeft,
        top: absTop,
        width: groupWidth,
        height: groupHeight,
        fontSize: obj.fontSize || 18,
        fontWeight: obj.fontWeight || 'bold',
        fill: groupRectFill,
        fontFamily: obj.fontFamily || 'sans-serif',
        textAlign: obj.textAlign || 'center',
        rx: obj.rx || 8,
        ry: obj.ry || 8,
        stroke: obj.stroke || '#1e293b',
        strokeWidth: obj.strokeWidth || 2,
        angle: obj.angle || 0,
        scaleX: obj.scaleX || 1,
        scaleY: obj.scaleY || 1,
      };
    });

    setToast({ message: `¡${clipboardRef.current.length} objeto(s) copiado(s)!`, severity: 'success' });
  }, []);

  const handlePaste = React.useCallback(async () => {
    const canvas = fabricCanvasRef.current;
    const copiedItems = clipboardRef.current;
    if (!canvas || !copiedItems || !Array.isArray(copiedItems) || copiedItems.length === 0) return;

    canvas.discardActiveObject();
    const baseCount = canvas.getObjects().filter((o: any) => o.type !== 'activeSelection').length;
    const pastedObjects: fabric.Object[] = [];

    for (let i = 0; i < copiedItems.length; i++) {
      const item = copiedItems[i];
      const count = baseCount + i + 1;
      const newCustomId = `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${i}`;
      const newLeft = item.left + 25;
      const newTop = item.top + 25;

      let newObj: fabric.Object | null = null;
      const itemType = (item.type || '').toLowerCase();

      if (itemType === 'group') {
        const rect = new fabric.Rect({
          width: item.width || 140,
          height: item.height || 90,
          fill: item.fill || '#2563eb',
          rx: item.rx || 8,
          ry: item.ry || 8,
          stroke: item.stroke || '#1e293b',
          strokeWidth: item.strokeWidth || 2,
          originX: 'center',
          originY: 'center',
        });

        const text = new fabric.Textbox(item.text || `Zona ${count}`, {
          fontSize: item.fontSize || 18,
          fontWeight: item.fontWeight || 'bold',
          fill: item.textColor || '#ffffff',
          fontFamily: item.fontFamily || 'sans-serif',
          textAlign: item.textAlign || 'center',
          originX: 'center',
          originY: 'center',
          width: (item.width || 140) - 20,
        });

        newObj = new fabric.Group([rect, text], {
          left: newLeft,
          top: newTop,
        });

        (newObj as any).customName = `${item.customName || 'Caja Zona'} (Copia ${count})`;
      } else if (itemType === 'textbox' || itemType === 'text') {
        newObj = new fabric.Textbox(item.text || 'Texto', {
          left: newLeft,
          top: newTop,
          width: item.width || 180,
          fontSize: item.fontSize || 20,
          fontWeight: item.fontWeight || 'bold',
          fill: item.fill || '#1e293b',
          fontFamily: item.fontFamily || 'sans-serif',
          textAlign: item.textAlign || 'center',
          angle: item.angle || 0,
          scaleX: item.scaleX || 1,
          scaleY: item.scaleY || 1,
        });
        (newObj as any).customName = `${item.customName || 'Texto'} (Copia ${count})`;
      } else if (itemType === 'rect') {
        newObj = new fabric.Rect({
          left: newLeft,
          top: newTop,
          width: item.width || 140,
          height: item.height || 90,
          fill: item.fill || '#2563eb',
          rx: item.rx || 6,
          ry: item.ry || 6,
          stroke: item.stroke || '#1e293b',
          strokeWidth: item.strokeWidth || 2,
          angle: item.angle || 0,
          scaleX: item.scaleX || 1,
          scaleY: item.scaleY || 1,
        });
        (newObj as any).customName = `${item.customName || 'Rectángulo'} (Copia ${count})`;
      }

      if (newObj) {
        (newObj as any).customId = newCustomId;
        (newObj as any).parentId = null;
        prevPositionsRef.current[newCustomId] = { left: newLeft, top: newTop };

        canvas.add(newObj);
        pastedObjects.push(newObj);
      }
    }

    if (pastedObjects.length === 1) {
      canvas.setActiveObject(pastedObjects[0]);
    } else if (pastedObjects.length > 1) {
      const selection = new fabric.ActiveSelection(pastedObjects, { canvas });
      canvas.setActiveObject(selection);
    }

    canvas.renderAll();
    updateHierarchyList();
    setToast({ message: `¡${pastedObjects.length} objeto(s) pegado(s)!`, severity: 'success' });
  }, [updateHierarchyList]);

  // Global Keyboard Shortcuts (Ctrl+C / Ctrl+V)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (readOnlyRef.current || activeTag === 'input' || activeTag === 'textarea') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        handleCopy();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        handlePaste();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCopy, handlePaste]);

  // Zoom Actions
  const handleZoom = (zoomRatio: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const clampedZoom = Math.min(Math.max(zoomRatio, 0.3), 3.0);
    const center = canvas.getCenterPoint();
    canvas.zoomToPoint(new fabric.Point(center.x, center.y), clampedZoom);
    setZoomLevel(clampedZoom);
  };

  const handleZoomIn = () => handleZoom(zoomLevel + 0.15);
  const handleZoomOut = () => handleZoom(zoomLevel - 0.15);
  const handleZoomReset = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    setZoomLevel(1.0);
  };

  // Add Rectangle
  const handleAddRectangle = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const count = canvas.getObjects().length + 1;
    const customId = `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const left = 80 + Math.random() * 120;
    const top = 80 + Math.random() * 100;

    const rect = new fabric.Rect({
      left,
      top,
      fill: selectedColor,
      width: 140,
      height: 90,
      rx: 6,
      ry: 6,
      stroke: '#1e293b',
      strokeWidth: 2,
    });

    (rect as any).customId = customId;
    (rect as any).customName = `Rectángulo ${count}`;
    (rect as any).parentId = null;

    prevPositionsRef.current[customId] = { left, top };

    canvas.add(rect);
    canvas.setActiveObject(rect);
    canvas.renderAll();
    updateHierarchyList();
  };

  // Add Text Label
  const handleAddText = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const count = canvas.getObjects().length + 1;
    const customId = `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const left = 100 + Math.random() * 120;
    const top = 100 + Math.random() * 100;

    const text = new fabric.Textbox(`Zona ${count}`, {
      left,
      top,
      width: 180,
      fontSize: 20,
      fontWeight: 'bold',
      fill: '#1e293b',
      fontFamily: 'sans-serif',
      textAlign: 'center',
    });

    (text as any).customId = customId;
    (text as any).customName = `Texto Zona ${count}`;
    (text as any).parentId = null;

    prevPositionsRef.current[customId] = { left, top };

    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
    updateHierarchyList();
  };

  // Add Box with Text (Combined Object)
  const handleAddBoxWithText = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const count = canvas.getObjects().filter((o: any) => o.type !== 'activeSelection').length + 1;
    const customId = `obj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const left = 100 + Math.random() * 120;
    const top = 100 + Math.random() * 100;

    const rect = new fabric.Rect({
      width: 140,
      height: 90,
      fill: selectedColor || '#2563eb',
      rx: 8,
      ry: 8,
      stroke: '#1e293b',
      strokeWidth: 2,
      originX: 'center',
      originY: 'center',
    });

    const text = new fabric.Textbox(`Zona ${count}`, {
      fontSize: 18,
      fontWeight: 'bold',
      fill: '#ffffff',
      fontFamily: 'sans-serif',
      textAlign: 'center',
      originX: 'center',
      originY: 'center',
      width: 120,
    });

    const group = new fabric.Group([rect, text], {
      left,
      top,
    });

    (group as any).customId = customId;
    (group as any).customName = `Caja Zona ${count}`;
    (group as any).parentId = null;

    prevPositionsRef.current[customId] = { left, top };

    canvas.add(group);
    canvas.setActiveObject(group);
    canvas.renderAll();
    updateHierarchyList();
  };

  // Fill / Background Color Change
  const handleColorChange = (color: string) => {
    setSelectedColor(color);
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const activeObj = canvas.getActiveObject() as any;
    if (activeObj) {
      if (activeObj.type === 'group' && typeof activeObj.getObjects === 'function') {
        const subObjects = activeObj.getObjects();
        const rectObj = subObjects.find((o: any) => o.type === 'rect') || subObjects[0];
        if (rectObj) rectObj.set('fill', color);
      } else {
        activeObj.set('fill', color);
      }
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  // Text Color Change
  const handleTextColorChange = (color: string) => {
    setSelectedTextColor(color);
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const activeObj = canvas.getActiveObject() as any;
    if (activeObj) {
      if (activeObj.type === 'group' && typeof activeObj.getObjects === 'function') {
        const subObjects = activeObj.getObjects();
        const textObj = subObjects.find((o: any) => o.type === 'textbox' || o.type === 'text');
        if (textObj) textObj.set('fill', color);
      } else if (activeObj.type === 'textbox' || activeObj.type === 'text') {
        activeObj.set('fill', color);
      }
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  // Live Text Label Content Change
  const handleTextContentChange = (newText: string) => {
    setSelectedObjText(newText);
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const activeObj = canvas.getActiveObject() as any;
    if (activeObj) {
      activeObj.customName = newText;

      if (activeObj.type === 'group' && typeof activeObj.getObjects === 'function') {
        const subObjects = activeObj.getObjects();
        const textObj = subObjects.find((o: any) => o.type === 'textbox' || o.type === 'text');
        if (textObj) textObj.set('text', newText);
      } else if (activeObj.type === 'textbox' || activeObj.type === 'text') {
        activeObj.set('text', newText);
      }
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  // Hierarchy Selection & Layer Controls
  const handleSelectObjectInHierarchy = (id: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const obj = canvas.getObjects().find((o: any) => o.customId === id);
    if (obj) {
      canvas.setActiveObject(obj);
      canvas.renderAll();
      setSelectedObjectId(id);
      setHasSelection(true);
    }
  };

  const handleToggleVisibility = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const obj = canvas.getObjects().find((o: any) => o.customId === id);
    if (obj) {
      obj.set('visible', !obj.visible);
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  const handleToggleLock = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const obj = canvas.getObjects().find((o: any) => o.customId === id);
    if (obj) {
      const isLocked = !obj.lockMovementX;
      obj.set({
        lockMovementX: isLocked,
        lockMovementY: isLocked,
        lockRotation: isLocked,
        lockScalingX: isLocked,
        lockScalingY: isLocked,
      });
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  // -------------------------------------------------------------
  // Photoshop-Style Drag & Drop Hierarchy Logic
  // -------------------------------------------------------------

  const isDescendant = (checkId: string, potentialParentId: string): boolean => {
    let currentId: string | null = potentialParentId;
    while (currentId) {
      if (currentId === checkId) return true;
      const parentItem = hierarchyItems.find((i) => i.id === currentId);
      currentId = parentItem ? parentItem.parentId : null;
    }
    return false;
  };

  const handleDragStart = (id: string, e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedItemId(id);
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOverItem = (id: string, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedItemId && draggedItemId !== id && !isDescendant(draggedItemId, id)) {
      setDropTargetId(id);
    }
  };

  const handleDragLeaveItem = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);
  };

  const handleDropOnItem = (targetParentId: string, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetId(null);

    const draggedId = draggedItemId || e.dataTransfer.getData('text/plain');
    if (!draggedId || draggedId === targetParentId || isDescendant(draggedId, targetParentId)) {
      setDraggedItemId(null);
      return;
    }

    const canvas = fabricCanvasRef.current;
    if (canvas) {
      const childObj = canvas.getObjects().find((o: any) => o.customId === draggedId) as any;
      if (childObj) {
        childObj.parentId = targetParentId;
        canvas.renderAll();
        updateHierarchyList();
      }
    }
    setDraggedItemId(null);
  };

  const handleDropOnRoot = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsRootDropActive(false);

    const draggedId = draggedItemId || e.dataTransfer.getData('text/plain');
    if (!draggedId) return;

    const canvas = fabricCanvasRef.current;
    if (canvas) {
      const childObj = canvas.getObjects().find((o: any) => o.customId === draggedId) as any;
      if (childObj) {
        childObj.parentId = null;
        canvas.renderAll();
        updateHierarchyList();
      }
    }
    setDraggedItemId(null);
  };

  // Render Tree Node recursively (Photoshop Layers style)
  const renderTreeNodes = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = hierarchyItems.filter((item) => item.parentId === parentId);
    if (children.length === 0) return null;

    return children.map((item) => {
      const isSelected = selectedObjectId === item.id;
      const isBeingDragged = draggedItemId === item.id;
      const isDropHover = dropTargetId === item.id;
      const hasSubChildren = hierarchyItems.some((i) => i.parentId === item.id);

      return (
        <React.Fragment key={item.id}>
          <ListItem
            draggable
            onDragStart={(e) => handleDragStart(item.id, e)}
            onDragOver={(e) => handleDragOverItem(item.id, e)}
            onDragLeave={handleDragLeaveItem}
            onDrop={(e) => handleDropOnItem(item.id, e)}
            onClick={() => handleSelectObjectInHierarchy(item.id)}
            sx={{
              pl: 1 + depth * 2.2,
              pr: 1.5,
              py: 1,
              mb: 0.8,
              borderRadius: 2,
              border: '2px dashed',
              borderColor: isDropHover ? '#2563eb' : isSelected ? 'primary.main' : 'transparent',
              bgcolor: isDropHover ? 'action.selected' : isSelected ? 'action.selected' : isBeingDragged ? 'background.default' : 'background.paper',
              opacity: isBeingDragged ? 0.5 : 1,
              boxShadow: isSelected ? '0 2px 8px rgba(37,99,235,0.12)' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'grab',
              userSelect: 'none',
              transition: 'all 0.15s ease-in-out',
              '&:hover': {
                bgcolor: isSelected ? 'action.selected' : 'background.default',
              },
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1} sx={{ flex: 1, minWidth: 0, mr: 1, '& > svg': { flexShrink: 0 } }}>
              <DragHandleIcon size={16} color="#94a3b8" />

              {hasSubChildren ? (
                <FolderOpenIcon size={18} color="#2563eb" />
              ) : item.type === 'group' ? (
                <CardsIcon size={18} color="#3b82f6" />
              ) : item.type === 'textbox' || item.type === 'text' ? (
                <TextIcon size={18} color="#10b981" />
              ) : (
                <RectIcon size={18} color="#8b5cf6" />
              )}

              <Box
                sx={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  bgcolor: item.fill || '#2563eb',
                  flexShrink: 0,
                }}
              />

              {editingItemId === item.id ? (
                <OutlinedInput
                  size="small"
                  autoFocus
                  value={editingItemName}
                  onChange={(e) => setEditingItemName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveRename(item.id);
                    if (e.key === 'Escape') setEditingItemId(null);
                  }}
                  onBlur={() => handleSaveRename(item.id)}
                  onClick={(e) => e.stopPropagation()}
                  sx={{ height: 26, fontSize: 12, px: 1, py: 0, flex: 1, minWidth: 0, bgcolor: 'background.paper' }}
                />
              ) : (
                <Tooltip title="Doble clic para renombrar">
                  <Typography
                    variant="body2"
                    fontWeight={isSelected ? 800 : 600}
                    sx={{ fontSize: 13, cursor: 'pointer', minWidth: 0, overflowWrap: 'anywhere' }}
                    onDoubleClick={(e) => handleStartRename(item, e)}
                  >
                    {item.name}
                  </Typography>
                </Tooltip>
              )}
            </Stack>

            <Stack direction="row" spacing={0.3} flexShrink={0}>
              {editingItemId === item.id ? (
                <IconButton
                  size="small"
                  color="primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSaveRename(item.id);
                  }}
                >
                  <CheckIcon size={15} />
                </IconButton>
              ) : (
                <IconButton
                  size="small"
                  aria-label={`Renombrar ${item.name}`}
                onClick={(e) => handleStartRename(item, e)}
                  color="default"
                >
                  <EditIcon size={14} />
                </IconButton>
              )}

              <IconButton
                size="small"
                aria-label={`${item.visible ? 'Ocultar' : 'Mostrar'} ${item.name}`}
                onClick={(e) => handleToggleVisibility(item.id, e)}
                color={item.visible ? 'default' : 'error'}
              >
                {item.visible ? <EyeIcon size={15} /> : <EyeSlashIcon size={15} />}
              </IconButton>

              <IconButton
                size="small"
                aria-label={`${item.locked ? 'Desbloquear' : 'Bloquear'} ${item.name}`}
                onClick={(e) => handleToggleLock(item.id, e)}
                color={item.locked ? 'warning' : 'default'}
              >
                {item.locked ? <LockIcon size={15} /> : <LockOpenIcon size={15} />}
              </IconButton>
            </Stack>
          </ListItem>

          {renderTreeNodes(item.id, depth + 1)}
        </React.Fragment>
      );
    });
  };

  // Layer Ordering & Delete
  const handleDeleteSelected = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const activeObjects = canvas.getActiveObjects();
    if (activeObjects.length > 0) {
      activeObjects.forEach((obj) => canvas.remove(obj));
      canvas.discardActiveObject();
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  const handleClearCanvas = () => {
    setConfirmClear(false);
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    canvas.clear();
    canvas.backgroundColor = '#f8fafc';
    canvas.renderAll();
    setHasSelection(false);
    updateHierarchyList();
  };

  const handleBringToFront = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (activeObj) {
      canvas.bringObjectToFront(activeObj);
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  const handleSendToBack = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const activeObj = canvas.getActiveObject();
    if (activeObj) {
      canvas.sendObjectToBack(activeObj);
      canvas.renderAll();
      updateHierarchyList();
    }
  };

  // Save & Export
  const handleSaveMap = async () => {
    const canvas = fabricCanvasRef.current;
    // Not loaded yet: saving now would replace the stored map with an empty one.
    if (!canvas || savedMapRef.current === null) return;

    setSaving(true);
    try {
      const jsonMap = serializeMap(canvas);
      await apiClient.put(`/Stores/${storeId}`, {
        name: storeName,
        code: storeCode,
        mapData: jsonMap,
      });

      savedMapRef.current = jsonMap;
      setDirty(serializeMap(canvas) !== jsonMap);
      setToast({ message: 'Mapa guardado.', severity: 'success' });
    } catch (err: any) {
      console.error('Failed to save map', err);
      setToast({ message: err?.response?.data?.message || 'No se pudo guardar el mapa.', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleExportImage = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL({
      format: 'png',
      quality: 1,
      multiplier: 2,
    });

    const link = document.createElement('a');
    link.download = `Mapa-${storeCode || storeId}.png`;
    link.href = dataUrl;
    link.click();
  };

  if (loading) {
    return (
      <Box display="flex" minHeight="100vh" alignItems="center" justifyContent="center">
        <Stack spacing={2} alignItems="center">
          <CircularProgress size={48} />
          <Typography variant="body1" color="text.secondary">
            Cargando mapa…
          </Typography>
        </Stack>
      </Box>
    );
  }

  return (
    <Stack spacing={2}>
      <PageHeader
        actions={
          <>
            <Button
              color="inherit"
              onClick={() => leave(() => router.push('/dashboard/stores'))}
              startIcon={<ArrowLeftIcon size={20} />}
            >
              Sucursales
            </Button>
            <Button color="inherit" onClick={handleExportImage} startIcon={<ExportIcon size={20} />} variant="outlined">
              Exportar PNG
            </Button>
            {readOnly ? null : (
              <Button
                disabled={saving || Boolean(loadError)}
                onClick={handleSaveMap}
                startIcon={saving ? <CircularProgress size={20} color="inherit" /> : <SaveIcon size={20} />}
                variant="contained"
              >
                {saving ? 'Guardando…' : 'Guardar mapa'}
              </Button>
            )}
            <Button color="inherit" onClick={() => leave(() => window.close())} startIcon={<CloseIcon size={20} />}>
              Cerrar pestaña
            </Button>
          </>
        }
        description={
          readOnly
            ? `${storeCode} · Solo lectura: arrastra para mover el mapa. Para editarlo usa una computadora.`
            : `${storeCode} · Mueve el lienzo con el botón central · Ctrl+C y Ctrl+V copian y pegan`
        }
        title={`Mapa de ${storeName}`}
      />

      {loadError ? (
        <Alert severity="error">{loadError}</Alert>
      ) : (
        <>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
            {readOnly ? null : (
              <>
                <Button aria-expanded={toolsOpen} onClick={() => setToolsOpen((o) => !o)} size="small" variant={toolsOpen ? 'contained' : 'outlined'}>
                  Herramientas
                </Button>
                <Button
                  aria-expanded={treeOpen}
                  onClick={() => setTreeChoice(!treeOpen)}
                  size="small"
                  startIcon={<HierarchyIcon size={18} />}
                  variant={treeOpen ? 'contained' : 'outlined'}
                >
                  Jerarquía
                </Button>
              </>
            )}
            {dirty ? <Chip color="warning" label="Cambios sin guardar" role="status" size="small" /> : null}
            <Box sx={{ flexGrow: 1 }} />
            {/* Floating Canvas Zoom Bar */}
            <Paper
              elevation={0}
              sx={{
                px: 1.5,
                py: 0.5,
                borderRadius: 3,
                                    border: '1px solid var(--mui-palette-divider)',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <Tooltip title="Alejar (Zoom Out)">
                <IconButton size="small" onClick={handleZoomOut}>
                  <ZoomOutIcon size={18} />
                </IconButton>
              </Tooltip>

              <Chip
                label={`${Math.round(zoomLevel * 100)}%`}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 700, fontSize: 11, height: 24 }}
              />

              <Tooltip title="Acercar (Zoom In)">
                <IconButton size="small" onClick={handleZoomIn}>
                  <ZoomInIcon size={18} />
                </IconButton>
              </Tooltip>

              <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />

              <Tooltip title="Restablecer Zoom (100%)">
                <IconButton size="small" onClick={handleZoomReset}>
                  <ZoomResetIcon size={18} />
                </IconButton>
              </Tooltip>
            </Paper>

          </Stack>

          <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
            {!readOnly && toolsOpen ? (
              <Box sx={{ width: 220, flexShrink: 0 }}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 3, border: '1px solid var(--mui-palette-divider)', height: '100%' }}>
                <Stack spacing={2.5}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    Herramientas
                  </Typography>

                  {/* Add Shapes */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      AGREGAR FORMAS
                    </Typography>

                    <Button
                      variant="outlined"
                      startIcon={<RectIcon size={18} />}
                      onClick={handleAddRectangle}
                      fullWidth
                      sx={{ borderRadius: 2, justifyContent: 'flex-start', py: 1 }}
                    >
                      Agregar Rectángulo
                    </Button>

                    <Button
                      variant="outlined"
                      startIcon={<TextIcon size={18} />}
                      onClick={handleAddText}
                      fullWidth
                      sx={{ borderRadius: 2, justifyContent: 'flex-start', py: 1 }}
                    >
                      Agregar Texto
                    </Button>

                    <Button
                      variant="contained"
                      color="primary"
                      startIcon={<CardsIcon size={18} />}
                      onClick={handleAddBoxWithText}
                      fullWidth
                      sx={{ borderRadius: 2, justifyContent: 'flex-start', py: 1, fontWeight: 700 }}
                    >
                      Caja con Texto
                    </Button>
                  </Stack>

                  <Divider />

                  {/* Copy & Paste Tools */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      PORTAPAPELES (EDITAR)
                    </Typography>

                    <Stack direction="row" spacing={1}>
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={!hasSelection}
                        onClick={handleCopy}
                        startIcon={<CopyIcon size={16} />}
                        fullWidth
                        sx={{ borderRadius: 2 }}
                      >
                        Copiar
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={!clipboardRef.current}
                        onClick={handlePaste}
                        startIcon={<PasteIcon size={16} />}
                        fullWidth
                        sx={{ borderRadius: 2 }}
                      >
                        Pegar
                      </Button>
                    </Stack>
                  </Stack>

                  <Divider />

                  {/* Edit Selected Object Text */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      EDITAR TEXTO DEL OBJETO
                    </Typography>
                    <OutlinedInput
                      size="small"
                      placeholder="Nombre / Texto de la zona..."
                      disabled={!hasSelection}
                      value={selectedObjText}
                      onChange={(e) => handleTextContentChange(e.target.value)}
                      sx={{ bgcolor: 'background.paper', borderRadius: 2, fontSize: 13 }}
                    />
                  </Stack>

                  <Divider />

                  {/* Shape Fill Color Palette */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      COLOR DE RELLENO (CAJA)
                    </Typography>
                    <Box display="flex" flexWrap="wrap" gap={1}>
                      {COLOR_PALETTE.map((color) => (
                        <Box
                          key={color}
                          onClick={() => handleColorChange(color)}
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            bgcolor: color,
                            cursor: 'pointer',
                            border: selectedColor === color ? '3px solid var(--mui-palette-text-primary)' : '1px solid var(--mui-palette-divider)',
                            transition: 'transform 0.1s',
                            '&:hover': { transform: 'scale(1.15)' },
                          }}
                        />
                      ))}
                    </Box>
                  </Stack>

                  <Divider />

                  {/* Text Color Palette */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      COLOR DE TEXTO
                    </Typography>
                    <Box display="flex" flexWrap="wrap" gap={1}>
                      {['#ffffff', '#1e293b', '#2563eb', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#000000'].map((color) => (
                        <Box
                          key={`text_${color}`}
                          onClick={() => handleTextColorChange(color)}
                          sx={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            bgcolor: color,
                            cursor: 'pointer',
                            border: selectedTextColor === color ? '3px solid #2563eb' : '1px solid var(--mui-palette-divider)',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                            transition: 'transform 0.1s',
                            '&:hover': { transform: 'scale(1.15)' },
                          }}
                        />
                      ))}
                    </Box>
                  </Stack>

                  <Divider />

                  {/* Layer Actions */}
                  <Stack spacing={1.2}>
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      CAPAS Y ACCIONES
                    </Typography>

                    <Stack direction="row" spacing={1}>
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={!hasSelection}
                        onClick={handleBringToFront}
                        startIcon={<BringFrontIcon size={16} />}
                        fullWidth
                      >
                        Frente
                      </Button>
                      <Button
                        variant="outlined"
                        size="small"
                        disabled={!hasSelection}
                        onClick={handleSendToBack}
                        startIcon={<SendBackIcon size={16} />}
                        fullWidth
                      >
                        Fondo
                      </Button>
                    </Stack>

                    <Button
                      variant="outlined"
                      color="error"
                      disabled={!hasSelection}
                      startIcon={<TrashIcon size={16} />}
                      onClick={handleDeleteSelected}
                      fullWidth
                      sx={{ borderRadius: 2 }}
                    >
                      Eliminar Selección
                    </Button>
                  </Stack>

                  <Divider />

                  <Button
                    variant="text"
                    color="error"
                    startIcon={<ClearIcon size={16} />}
                    onClick={() => setConfirmClear(true)}
                    fullWidth
                  >
                    Limpiar Lienzo
                  </Button>
                </Stack>
              </Paper>
              </Box>
            ) : null}

            {/* The canvas takes all the room the panels leave */}
            <Box
              ref={canvasContainerRef}
              onAuxClick={(e: React.MouseEvent) => { if (e.button === 1) e.preventDefault(); }}
              onMouseDown={(e: React.MouseEvent) => { if (e.button === 1) e.preventDefault(); }}
              sx={{
                flex: 1,
                minWidth: 0,
                border: '2px dashed var(--mui-palette-divider)',
                borderRadius: 2,
                overflow: 'hidden',
                bgcolor: 'background.default',
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <canvas ref={canvasRef} />
            </Box>

            {!readOnly && treeOpen ? (
              <Box sx={{ width: 300, flexShrink: 0 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 3,
                  border: '1px solid var(--mui-palette-divider)',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Stack spacing={2} sx={{ flexGrow: 1 }}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <HierarchyIcon size={22} color="#2563eb" />
                    <Typography variant="subtitle1" fontWeight={700}>
                      Jerarquía
                    </Typography>
                  </Stack>

                  <Typography variant="caption" color="text.secondary">
                    <strong>Arrastra</strong> cualquier elemento y <strong>suéltalo sobre otro</strong> para convertirlo en su hijo, o suéltalo arriba para desasociarlo.
                  </Typography>

                  {/* Drop zone to unparent items */}
                  <Box
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsRootDropActive(true);
                    }}
                    onDragLeave={() => setIsRootDropActive(false)}
                    onDrop={handleDropOnRoot}
                    sx={{
                      p: 1.2,
                      borderRadius: 2,
                      border: '2px dashed',
                      borderColor: isRootDropActive ? 'primary.main' : 'divider',
                      bgcolor: isRootDropActive ? 'action.selected' : 'background.default',
                      textAlign: 'center',
                      transition: 'all 0.15s ease-in-out',
                      cursor: 'pointer',
                    }}
                  >
                    <Stack direction="row" spacing={1} justifyContent="center" alignItems="center">
                      <RootDropIcon size={18} color="#2563eb" />
                      <Typography variant="caption" fontWeight={700} color={isRootDropActive ? 'primary.main' : 'text.secondary'}>
                        Soltar aquí para dejarlo sin padre
                      </Typography>
                    </Stack>
                  </Box>

                  <Divider />

                  <Box sx={{ overflowY: 'auto', maxHeight: 480, pr: 0.5 }}>
                    {hierarchyItems.length === 0 ? (
                      <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                        No hay objetos en el mapa. Agrega rectángulos o texto para comenzar.
                      </Typography>
                    ) : (
                      <List disablePadding>
                        {renderTreeNodes(null, 0)}
                      </List>
                    )}
                  </Box>
                </Stack>
              </Paper>
              </Box>
            ) : null}
          </Stack>
        </>
      )}

      <ConfirmDialog
        confirmLabel="Borrar todo"
        destructive
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClearCanvas}
        open={confirmClear}
        title="Limpiar lienzo"
      >
        Se borrarán todos los objetos del mapa. El mapa guardado no cambia hasta que guardes.
      </ConfirmDialog>

      <ConfirmDialog
        cancelLabel="Seguir editando"
        confirmLabel="Salir sin guardar"
        destructive
        onClose={() => setLeaveAction(null)}
        onConfirm={() => {
          const action = leaveAction;
          setLeaveAction(null);
          setDirty(false);
          action?.();
        }}
        open={Boolean(leaveAction)}
        title="Cambios sin guardar"
      >
        Si sales ahora se pierden los cambios del mapa.
      </ConfirmDialog>

      <NoticeSnackbar message={toast?.message ?? null} onClose={() => setToast(null)} severity={toast?.severity} />
    </Stack>
  );
}
