'use client';

import * as React from 'react';
import Alert, { type AlertColor } from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

export interface NoticeSnackbarProps {
  /** null hides the notice. */
  message: string | null;
  severity?: AlertColor;
  onClose: () => void;
}

// Short confirmation after an action. Errors the user must fix belong next to the form instead.
export function NoticeSnackbar({ message, severity = 'success', onClose }: NoticeSnackbarProps): React.JSX.Element {
  return (
    <Snackbar
      autoHideDuration={4000}
      onClose={(_, reason) => {
        if (reason !== 'clickaway') onClose();
      }}
      open={message !== null}
    >
      <Alert onClose={onClose} severity={severity} variant="filled">
        {message}
      </Alert>
    </Snackbar>
  );
}
