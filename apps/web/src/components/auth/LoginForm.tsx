'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import LoginRoundedIcon from '@mui/icons-material/LoginRounded';
import { loginSchema } from '@internlink/shared';
import { api, ApiError } from '@/lib/client';
import { AuthShell } from './AuthShell';

type Errors = Record<string, string>;

export function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get('next');
  const reset = search.get('reset');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const parsed = loginSchema.safeParse({ email, password, remember });
    if (!parsed.success) {
      const errs: Errors = {};
      parsed.error.issues.forEach((i) => {
        errs[String(i.path[0])] ??= i.message;
      });
      setErrors(errs);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await api<{ user: { role: 'STUDENT' | 'COMPANY' } }>('/api/auth/login', {
        method: 'POST',
        json: parsed.data,
      });
      const home = res.user.role === 'STUDENT' ? '/student' : '/company';
      const dest = next && next.startsWith(home) ? next : home;
      router.replace(dest);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields?.length) setErrors(Object.fromEntries(err.fields.map((f) => [f.path, f.message])));
        setFormError(err.message);
      } else {
        setFormError('Network problem. Check your connection and try again.');
      }
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your internship journey. Students and Organization (HR) accounts use the same secure sign-in."
      footer={
        <Typography fontSize={14} color="text.secondary">
          New here?{' '}
          <Link href="/register" style={{ color: '#4338ca', fontWeight: 600 }}>
            Create an account
          </Link>
        </Typography>
      }
    >
      <Stack component="form" onSubmit={submit} noValidate spacing={2.2}>
        {reset === '1' && (
          <Alert severity="success">Your password has been reset. Sign in with your new password.</Alert>
        )}
        {formError && <Alert severity="error">{formError}</Alert>}

        <TextField
          id="email"
          label="Email address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          autoFocus
          required
          fullWidth
          error={Boolean(errors.email)}
          helperText={errors.email || 'Use the email you registered with.'}
        />

        <TextField
          id="password"
          label="Password"
          type={showPw ? 'text' : 'password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          fullWidth
          error={Boolean(errors.password)}
          helperText={errors.password || ' '}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPw((s) => !s)}
                  edge="end"
                >
                  {showPw ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1}>
          <FormControlLabel
            control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />}
            label="Remember me"
          />
          <Link href="/forgot-password" style={{ color: '#4338ca', fontWeight: 600, fontSize: 14 }}>
            Forgot password?
          </Link>
        </Stack>

        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={busy}
          startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <LoginRoundedIcon />}
          sx={{
            py: 1.4,
            textTransform: 'none',
            fontWeight: 700,
            fontSize: 16,
            borderRadius: 2.5,
            bgcolor: '#4338ca',
            '&:hover': { bgcolor: '#3730a3' },
          }}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>

        <Typography fontSize={12} color="text.secondary">
          By signing in, you agree to use this portal responsibly. Password reset codes are sent only to your registered email.
        </Typography>
      </Stack>
    </AuthShell>
  );
}
