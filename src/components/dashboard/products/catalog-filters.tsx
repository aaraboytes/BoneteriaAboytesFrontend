'use client';

// Shared by Productos and Inventario: both search, filter and page on the server.
import * as React from 'react';
import { Autocomplete, TextField } from '@mui/material';

import apiClient from '@/lib/api-client';

export interface CatalogQuery {
  search: string;
  supplierId: number | null;
  genreId: number | null;
  modelId: number | null;
  sizeId: number | null;
  colorId: number | null;
  stockStatus: 'in' | 'low' | 'out' | null;
  /** 0-based, like TablePagination. */
  page: number;
  pageSize: number;
}

export const emptyCatalogQuery: CatalogQuery = {
  search: '',
  supplierId: null,
  genreId: null,
  modelId: null,
  sizeId: null,
  colorId: null,
  stockStatus: null,
  page: 0,
  pageSize: 25,
};

export function clearFilters(query: CatalogQuery): CatalogQuery {
  return { ...emptyCatalogQuery, pageSize: query.pageSize };
}

export function countColumnFilters(q: CatalogQuery): number {
  return [q.supplierId, q.genreId, q.modelId, q.sizeId, q.colorId, q.stockStatus].filter((v) => v !== null).length;
}

export const stockStatusOptions = [
  { id: 'in', name: 'En Existencia (>0)' },
  { id: 'low', name: 'Poco Stock (1 - 5)' },
  { id: 'out', name: 'Sin Stock (0)' },
] as const;

export interface FilterOption {
  id: number;
  name: string;
}

export interface FilterOptions {
  suppliers: FilterOption[];
  departments: FilterOption[];
  genres: FilterOption[];
  models: FilterOption[];
  sizes: FilterOption[];
  colors: FilterOption[];
}

const noOptions: FilterOptions = { suppliers: [], departments: [], genres: [], models: [], sizes: [], colors: [] };

// The filters list what products use; the forms ('/Products/form-options') list every choice.
export function useFilterOptions(url = '/Products/filter-options'): { options: FilterOptions; reloadOptions: () => void } {
  const [options, setOptions] = React.useState<FilterOptions>(noOptions);
  const reloadOptions = React.useCallback(() => {
    apiClient
      .get(url)
      .then((res) => setOptions(res.data))
      .catch((err) => console.error('Failed to load filter options', err));
  }, [url]);
  React.useEffect(reloadOptions, [reloadOptions]);
  return { options, reloadOptions };
}

interface PagedResponse<T> {
  items: T[];
  totalCount: number;
}

/**
 * Loads one page from `url`. Waits briefly after the last change (typing) and ignores answers that
 * arrive after a newer request. Pass `enabled: false` until the required parameters are known.
 */
export function usePagedList<T, R extends PagedResponse<T> = PagedResponse<T>>(
  url: string,
  query: CatalogQuery,
  extra: Record<string, string | number> = {},
  enabled = true
): { data: R | null; loading: boolean; failed: boolean; reload: () => void } {
  const [data, setData] = React.useState<R | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [failed, setFailed] = React.useState(false);
  const [version, setVersion] = React.useState(0);
  const params = JSON.stringify({ ...query, search: query.search.trim(), page: query.page + 1, ...extra });

  React.useEffect(() => {
    if (!enabled) return;
    let stale = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get(url, { params: JSON.parse(params) });
        if (stale) return;
        setData(res.data);
        setFailed(false);
      } catch (err) {
        if (stale) return;
        console.error(`Failed to load ${url}`, err);
        setFailed(true);
      }
      setLoading(false);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [url, params, enabled, version]);

  const reload = React.useCallback(() => setVersion((v) => v + 1), []);
  return { data, loading, failed, reload };
}

interface FilterSelectProps<V> {
  label: string;
  placeholder?: string;
  options: ReadonlyArray<{ id: V; name: string }>;
  value: V | null;
  onChange: (value: V | null) => void;
  size?: 'small' | 'medium';
}

export function FilterSelect<V extends number | string>({ label, placeholder = 'Todos', options, value, onChange, size = 'small' }: FilterSelectProps<V>): React.JSX.Element {
  return (
    <Autocomplete
      options={options}
      value={options.find((o) => o.id === value) ?? null}
      onChange={(_, option) => onChange(option?.id ?? null)}
      getOptionLabel={(o) => o.name}
      getOptionKey={(o) => o.id}
      renderInput={(params) => <TextField {...params} label={label} size={size} placeholder={placeholder} variant="outlined" />}
    />
  );
}
