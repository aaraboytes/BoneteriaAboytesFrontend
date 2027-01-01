import * as React from 'react';
import type { Metadata } from 'next';
import Stack from '@mui/material/Stack';

import { config } from '@/config';
import { PageHeader } from '@/components/core/page-header';
import { ActivityTable } from '@/components/dashboard/activity/activity-table';

export const metadata = { title: `Actividad | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return (
    <Stack spacing={3}>
      <PageHeader
        title="Historial de Actividad"
        description="Registro cronológico de eventos en el sistema. Haz clic en cualquier evento para ver sus detalles."
      />
      <ActivityTable />
    </Stack>
  );
}
