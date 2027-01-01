import * as React from 'react';
import Box from '@mui/material/Box';

// Keyboard shortcut shown on a control; hidden where there is no keyboard.
export function Kbd({ children }: { children: string }): React.JSX.Element {
  return (
    <Box
      component="kbd"
      aria-hidden
      sx={{
        display: { xs: 'none', md: 'inline-block' },
        ml: 1,
        px: 0.75,
        border: '1px solid currentColor',
        borderRadius: 0.5,
        font: 'inherit',
        fontSize: '0.75rem',
        lineHeight: 1.5,
      }}
    >
      {children}
    </Box>
  );
}
