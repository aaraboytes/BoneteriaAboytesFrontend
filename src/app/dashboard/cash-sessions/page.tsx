import * as React from 'react';
import type { Metadata } from 'next';
import Stack from '@mui/material/Stack';

import { config } from '@/config';
import { PageHeader } from '@/components/core/page-header';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { CashSessionsTable } from '@/components/dashboard/cash-sessions/cash-sessions-table';

export const metadata = { title: `Cortes de Caja | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return (
    <Stack spacing={3}>
      <PageHeader title="Cortes de Caja" description="Historial de cierres de caja: lo esperado contra lo contado, y quién abrió y cerró." />
      <PermissionGuard permission="reports.view">
        <CashSessionsTable />
      </PermissionGuard>
    </Stack>
  );
}
