import * as React from 'react';
import type { Metadata } from 'next';

import { config } from '@/config';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { RolesTable } from '@/components/dashboard/roles/roles-table';

export const metadata = { title: `Roles y Permisos | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
    return (
        <PermissionGuard permission="users.manage">
            <RolesTable />
        </PermissionGuard>
    );
}
