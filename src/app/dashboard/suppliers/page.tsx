import * as React from 'react';
import type { Metadata } from 'next';
import Stack from '@mui/material/Stack';

import { config } from '@/config';
import { PageHeader } from '@/components/core/page-header';
import { SuppliersTable } from '@/components/dashboard/suppliers/suppliers-table';

export const metadata = { title: `Proveedores | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return (
    <Stack spacing={3}>
      <PageHeader description="Contactos y los productos que surte cada uno." title="Proveedores" />
      <SuppliersTable />
    </Stack>
  );
}
