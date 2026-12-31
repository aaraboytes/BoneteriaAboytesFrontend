import type { Components } from '@mui/material/styles';

import type { Theme } from '../types';

// In light mode `secondary` is the brand yellow: fine as a fill, unreadable as text or outline on white.
// Those uses turn navy; filled buttons and chips keep the yellow.
const navy = { color: 'var(--mui-palette-primary-main)', borderColor: 'var(--mui-palette-primary-main)' };

export const MuiChip = {
  styleOverrides: {
    root: ({ theme, ownerState }) =>
      ownerState.color === 'secondary' && ownerState.variant === 'outlined' ? theme.applyStyles('light', navy) : {},
  },
} satisfies Components<Theme>['MuiChip'];

export const MuiIconButton = {
  styleOverrides: {
    root: ({ theme, ownerState }) => (ownerState.color === 'secondary' ? theme.applyStyles('light', navy) : {}),
  },
} satisfies Components<Theme>['MuiIconButton'];
