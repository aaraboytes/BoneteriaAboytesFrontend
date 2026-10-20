'use client';

import * as React from 'react';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import TextField from '@mui/material/TextField';
import Stack from '@mui/material/Stack';
import apiClient from '@/lib/api-client';

// Intentionally minimal and unlabeled. The amount is the first field; the developer-held password
// is entered below it. Enter submits. On success it reduces the drawer's expected cash via the
// CashAdjustments ledger (not a CashMovement), so it does not appear in the normal movements view
// or the standard closing report. No toast, no confirmation text.
export interface DevAdjustmentDialogProps {
  open: boolean;
  sessionId: number;
  onClose: () => void;
  onDone: () => void;
}

export function DevAdjustmentDialog({ open, sessionId, onClose, onDone }: DevAdjustmentDialogProps): React.JSX.Element {
  const [amount, setAmount] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [bad, setBad] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setAmount('');
      setPassword('');
      setSubmitting(false);
      setBad(false);
    }
  }, [open]);

  const submit = async (): Promise<void> => {
    const value = parseFloat(amount);
    if (isNaN(value) || value <= 0 || !password) {
      setBad(true);
      return;
    }
    setSubmitting(true);
    setBad(false);
    try {
      await apiClient.post(`/CashSessions/${sessionId}/dev-adjustment`, { amount: value, password });
      onDone();
      onClose();
    } catch {
      // Wrong password / disabled / insufficient cash all surface the same way: red border, no text.
      setBad(true);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 0.5 }}>
          <TextField
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
            inputProps={{ step: '0.01', min: 0, 'aria-label': ' ' }}
            error={bad}
            autoFocus
            fullWidth
          />
          <TextField
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
            inputProps={{ autoComplete: 'off', 'aria-label': ' ' }}
            error={bad}
            fullWidth
          />
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
