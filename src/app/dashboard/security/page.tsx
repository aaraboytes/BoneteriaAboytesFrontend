import * as React from 'react';
import type { Metadata } from 'next';

import { config } from '@/config';
import { CamerasPanel } from '@/components/dashboard/security/cameras-panel';

export const metadata = { title: `Seguridad | Dashboard | ${config.site.name}` } satisfies Metadata;

export default function Page(): React.JSX.Element {
  return <CamerasPanel />;
}
