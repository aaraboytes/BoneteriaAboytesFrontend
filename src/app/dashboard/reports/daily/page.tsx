import * as React from 'react';
import type { Metadata } from 'next';
import Stack from '@mui/material/Stack';

import { config } from '@/config';
import { PageHeader } from '@/components/core/page-header';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { DailyReportView } from '@/components/dashboard/reports/daily-report-view';

export const metadata = { title: `Reporte del Día | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return (
    <Stack spacing={3}>
      <PageHeader title="Reporte del Día" />
      <PermissionGuard permission="reports.view">
        <DailyReportView />
      </PermissionGuard>
    </Stack>
  );
}
