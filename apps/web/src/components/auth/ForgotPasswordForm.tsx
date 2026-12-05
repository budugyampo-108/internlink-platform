'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import MarkEmailReadRoundedIcon from '@mui/icons-material/MarkEmailReadRounded';
import SmsRoundedIcon from '@mui/icons-material/SmsRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import LockResetRoundedIcon from '@mui/icons-material/LockResetRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import {
  forgotPasswordPhoneRequestSchema,
  forgotPasswordRequestSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
} from '@internlink/shared';
import { api, ApiError } from '@/lib/client';
import { AuthShell } from './AuthShell';

type Errors = Record<string, string>;
type Channel = 'email' | 'sms';
const STEPS = ['Verify identity', 'Verification code', 'New password', 'Done'];

export function ForgotPasswordForm() {
  const [step, setStep] = useState(0);
  const [channel, setChannel] = useState<Channel>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  function startCooldown(seconds: number) {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setCooldown(seconds);
    timerRef.current = window.setInterval(() => {
      setCooldown((s) => {
        if (s <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          timerRef.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  function mapApiError(err: unknown, fallback: string) {
    if (err instanceof ApiError) {
      if (err.fields?.length) setErrors(Object.fromEntries(err.fields.map((f) => [f.path, f.message])));
      setError(err.message || fallback);
    } else {
      setError(fallback);
    }
  }

  function collectFieldErrors(result: { success: false; error: { issues: { path: (string | number)[]; message: string }[] } }) {
    const errs: Errors = {};
    result.error.issues.forEach((i) => (errs[String(i.path[0])] ??= i.message));
    setErrors(errs);
  }

  const sentTo = channel === 'email' ? email : phone;

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');

    if (channel === 'email') {
      const parsed = forgotPasswordRequestSchema.safeParse({ email });
      if (!parsed.success) return collectFieldErrors(parsed);
      setErrors({});
      setBusy(true);
      try {
        const res = await api<{ message: string; cooldownSeconds?: number }>('/api/auth/forgot-password', {
          method: 'POST',
          json: parsed.data,
        });
        setEmail(parsed.data.email);
        setMessage(res.message);
        if (res.cooldownSeconds) startCooldown(res.cooldownSeconds);
        setStep(1);
      } catch (err) {
        mapApiError(err, 'Could not send the verification code. Please try again.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsed = forgotPasswordPhoneRequestSchema.safeParse({ phone });
    if (!parsed.success) return collectFieldErrors(parsed);
    setErrors({});
    setBusy(true);
    try {
      const res = await api<{ message: string; cooldownSeconds?: number }>('/api/auth/forgot-password/phone', {
        method: 'POST',
        json: parsed.data,
      });
      setPhone(parsed.data.phone);
      setMessage(res.message);
      if (res.cooldownSeconds) startCooldown(res.cooldownSeconds);
      setStep(1);
    } catch (err) {
      mapApiError(err, 'Could not send the SMS code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (cooldown > 0 || busy) return;
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const path = channel === 'email' ? '/api/auth/forgot-password' : '/api/auth/forgot-password/phone';
      const res = await api<{ message: string; cooldownSeconds?: number }>(path, {
        method: 'POST',
        json: channel === 'email' ? { email } : { phone },
      });
      setMessage(
        res.message ||
          (channel === 'email'
            ? 'If an account matches that email address, a verification code has been sent.'
            : 'If an account matches that phone number, a verification code has been sent by SMS.'),
      );
      if (res.cooldownSeconds) startCooldown(res.cooldownSeconds);
    } catch (err) {
      mapApiError(err, 'Could not resend the code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function switchChannel() {
    setChannel((c) => (c === 'email' ? 'sms' : 'email'));
    setCode('');
    setError('');
    setMessage('');
    setErrors({});
    setStep(0);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    const identifier = channel === 'email' ? { email } : { phone };
    const parsed = verifyResetCodeSchema.safeParse({ ...identifier, code });
    if (!parsed.success) return collectFieldErrors(parsed);
    setErrors({});
    setBusy(true);
    try {
      const res = await api<{ resetToken: string }>('/api/auth/forgot-password/verify', {
        method: 'POST',
        json: parsed.data,
      });
      setResetToken(res.resetToken);
      setMessage('Code verified. Create your new password.');
      setStep(2);
    } catch (err) {
      mapApiError(err, 'We could not verify that code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function submitNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    const identifier = channel === 'email' ? { email } : { phone };
    const parsed = resetPasswordSchema.safeParse({ ...identifier, resetToken, newPassword, confirmPassword });
    if (!parsed.success) return collectFieldErrors(parsed);
    setErrors({});
    setBusy(true);
    try {
      await api<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        json: parsed.data,
      });
      // The success step renders its own alert, so don't duplicate the message above it.
      setMessage('');
      setStep(3);
    } catch (err) {
      mapApiError(err, 'Could not reset your password. Please start again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Recover access to your Student or Organization (HR) account. We’ll send a 6-digit verification code by email or SMS."
      footer={
        <Stack direction="row" spacing={1} alignItems="center">
          <ArrowBackRoundedIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          <Link href="/login" style={{ color: '#4338ca', fontWeight: 600, fontSize: 14 }}>
            Back to sign in
          </Link>
        </Stack>
      }
    >
      <Stack spacing={2.5}>
        <Stepper activeStep={step} alternativeLabel sx={{ '& .MuiStepLabel-label': { fontSize: 12 } }}>
          {STEPS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {message && <Alert severity={step === 3 ? 'success' : 'info'}>{message}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}

        {step === 0 && (
          <Stack component="form" onSubmit={requestCode} noValidate spacing={2}>
            <ToggleButtonGroup
              value={channel}
              exclusive
              fullWidth
              size="small"
              aria-label="Verification code delivery method"
              onChange={(_, value: Channel | null) => {
                if (!value) return;
                setChannel(value);
                setError('');
                setMessage('');
                setErrors({});
              }}
              sx={{ '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600, py: 1 } }}
            >
              <ToggleButton value="email" aria-label="Send code by email">
                <MarkEmailReadRoundedIcon fontSize="small" sx={{ mr: 1 }} /> Email
              </ToggleButton>
              <ToggleButton value="sms" aria-label="Send code by SMS">
                <SmsRoundedIcon fontSize="small" sx={{ mr: 1 }} /> Phone (SMS)
              </ToggleButton>
            </ToggleButtonGroup>

            {channel === 'email' ? (
              <TextField
                id="reset-email"
                label="Registered email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
                required
                fullWidth
                error={Boolean(errors.email)}
                helperText={errors.email || 'Enter the email address you used for your account.'}
              />
            ) : (
              <>
                <TextField
                  id="reset-phone"
                  label="Registered phone number"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  autoFocus
                  required
                  fullWidth
                  error={Boolean(errors.phone)}
                  helperText={
                    errors.phone ||
                    'Use the phone number saved on your account, e.g. +233 24 000 0000. We’ll text the code to it.'
                  }
                />
                <Typography fontSize={12} color="text.secondary">
                  SMS codes are only sent to a number already linked to an account. If you haven’t added one, sign in and
                  add it under your profile first, or use email instead.
                </Typography>
              </>
            )}

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={busy}
              startIcon={
                busy ? (
                  <CircularProgress size={18} color="inherit" />
                ) : channel === 'email' ? (
                  <MarkEmailReadRoundedIcon />
                ) : (
                  <SmsRoundedIcon />
                )
              }
              sx={{ py: 1.35, textTransform: 'none', fontWeight: 700, borderRadius: 2.5, bgcolor: '#4338ca', '&:hover': { bgcolor: '#3730a3' } }}
            >
              {busy ? 'Sending code…' : channel === 'email' ? 'Send code by email' : 'Send code by SMS'}
            </Button>
            <Typography fontSize={12} color="text.secondary">
              For your security, we show the same response whether or not an account exists. SMS codes are only sent to a
              phone number already linked to an account.
            </Typography>
          </Stack>
        )}

        {step === 1 && (
          <Stack component="form" onSubmit={verifyCode} noValidate spacing={2}>
            <Alert severity="info" sx={{ py: 0.5 }}>
              Enter the 6-digit code sent by {channel === 'email' ? 'email' : 'SMS'} to <strong>{sentTo}</strong>. It
              expires in 10 minutes.
            </Alert>
            <TextField
              id="reset-code"
              label="Verification code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              inputProps={{ inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6, style: { letterSpacing: 6, fontWeight: 700, fontSize: 20 } }}
              autoComplete="one-time-code"
              autoFocus
              required
              fullWidth
              error={Boolean(errors.code)}
              helperText={errors.code || (channel === 'email' ? 'Check your inbox and spam folder.' : 'Check your text messages.')}
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={busy}
              startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <VerifiedUserRoundedIcon />}
              sx={{ py: 1.35, textTransform: 'none', fontWeight: 700, borderRadius: 2.5, bgcolor: '#4338ca', '&:hover': { bgcolor: '#3730a3' } }}
            >
              {busy ? 'Verifying…' : 'Verify code'}
            </Button>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Button type="button" variant="text" onClick={resendCode} disabled={busy || cooldown > 0} sx={{ textTransform: 'none' }}>
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </Button>
              <Button type="button" variant="text" onClick={switchChannel} sx={{ textTransform: 'none' }}>
                {channel === 'email' ? 'Didn’t get the email? Use phone instead' : 'Use email instead'}
              </Button>
            </Stack>
          </Stack>
        )}

        {step === 2 && (
          <Stack component="form" onSubmit={submitNewPassword} noValidate spacing={2}>
            <TextField
              id="new-password"
              label="New password"
              type={showPw ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              autoFocus
              required
              fullWidth
              error={Boolean(errors.newPassword)}
              helperText={errors.newPassword || 'At least 10 characters, with letters and numbers.'}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label={showPw ? 'Hide password' : 'Show password'} onClick={() => setShowPw((s) => !s)} edge="end">
                      {showPw ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              id="confirm-password"
              label="Confirm new password"
              type={showPw2 ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
              fullWidth
              error={Boolean(errors.confirmPassword)}
              helperText={errors.confirmPassword || 'Re-enter your new password.'}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label={showPw2 ? 'Hide password' : 'Show password'} onClick={() => setShowPw2((s) => !s)} edge="end">
                      {showPw2 ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={busy}
              startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <LockResetRoundedIcon />}
              sx={{ py: 1.35, textTransform: 'none', fontWeight: 700, borderRadius: 2.5, bgcolor: '#4338ca', '&:hover': { bgcolor: '#3730a3' } }}
            >
              {busy ? 'Updating password…' : 'Reset password'}
            </Button>
          </Stack>
        )}

        {step === 3 && (
          <Stack spacing={2} alignItems="flex-start">
            <Alert severity="success" sx={{ width: '100%' }}>
              Your password has been reset successfully. You can now sign in with your new password.
            </Alert>
            <Button component={Link} href="/login?reset=1" variant="contained" size="large" sx={{ py: 1.2, textTransform: 'none', fontWeight: 700, borderRadius: 2.5, bgcolor: '#4338ca', '&:hover': { bgcolor: '#3730a3' } }}>
              Go to sign in
            </Button>
            <Typography fontSize={12} color="text.secondary">
              For security, active sessions were signed out after the password change.
            </Typography>
          </Stack>
        )}
      </Stack>
    </AuthShell>
  );
}
