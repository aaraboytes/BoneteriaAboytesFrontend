import * as React from 'react';
import type { Metadata } from 'next';
import Stack from '@mui/material/Stack';

import { config } from '@/config';
import { PageHeader } from '@/components/core/page-header';
import { SalesHistoryTable } from '@/components/dashboard/sales-history/sales-history-table';

export const metadata = { title: `Historial de Ventas | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return (
    <Stack spacing={3}>
      <PageHeader
        title="Historial de Ventas"
        description="Las ventas más recientes primero. Pulsa una venta para ver su detalle."
      />
      {/* The filters are read from the URL (useSearchParams), which needs a Suspense boundary. */}
      <React.Suspense fallback={null}>
        <SalesHistoryTable />
      </React.Suspense>
    </Stack>
  );
}
