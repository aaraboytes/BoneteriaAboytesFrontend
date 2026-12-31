import * as React from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

export interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  /** Buttons for the page, aligned to the right (below the title on phones). */
  actions?: React.ReactNode;
}

// The only title of a page. The margin around the page comes from the dashboard layout: do not add another one.
export function PageHeader({ title, description, actions }: PageHeaderProps): React.JSX.Element {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={{ xs: 1.5, sm: 3 }}
      sx={{ alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between' }}
    >
      <Box>
        <Typography component="h1" sx={{ fontSize: { xs: '1.5rem', sm: '2.125rem' } }} variant="h4">
          {title}
        </Typography>
        {description ? (
          <Typography color="text.secondary" variant="body2">
            {description}
          </Typography>
        ) : null}
      </Box>
      {actions ? (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {actions}
        </Stack>
      ) : null}
    </Stack>
  );
}
