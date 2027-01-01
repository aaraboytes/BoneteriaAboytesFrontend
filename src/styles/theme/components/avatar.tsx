import type { Components } from '@mui/material/styles';

import type { Theme } from '../types';

export const MuiAvatar = {
  styleOverrides: {
    root: { fontSize: '14px', fontWeight: 600, letterSpacing: 0 },
    // Initials on the default grey are unreadable (1.8:1).
    colorDefault: { backgroundColor: 'var(--mui-palette-text-secondary)', color: 'var(--mui-palette-background-paper)' },
  },
} satisfies Components<Theme>['MuiAvatar'];
