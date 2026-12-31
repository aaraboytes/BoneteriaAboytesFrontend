import type { Components } from '@mui/material/styles';

import type { Theme } from '../types';

export const MuiButton = {
  styleOverrides: {
    // Light mode `secondary` is the brand yellow: unreadable as text or outline on white, so those turn navy.
    root: ({ theme, ownerState }) => ({
      borderRadius: '12px',
      textTransform: 'none',
      ...(ownerState.color === 'secondary' && ownerState.variant !== 'contained'
        ? theme.applyStyles('light', { color: 'var(--mui-palette-primary-main)', borderColor: 'var(--mui-palette-primary-main)' })
        : {}),
    }),
    sizeSmall: { padding: '6px 16px' },
    sizeMedium: { padding: '8px 20px' },
    sizeLarge: { padding: '11px 24px' },
    textSizeSmall: { padding: '7px 12px' },
    textSizeMedium: { padding: '9px 16px' },
    textSizeLarge: { padding: '12px 16px' },
  },
} satisfies Components<Theme>['MuiButton'];
