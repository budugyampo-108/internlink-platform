'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { loginSchema, registerSchema, type Role } from '@internlink/shared';
import { api, ApiError } from '@/lib/client';

type Mode = 'login' | 'register';
type Errors = Record<string, string>;

type FieldProps = {
  id: string;
  label: string;
  type?: string;
  hint?: string;
  auto?: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  showPw?: boolean;
};

function Field({ id, label, type = 'text', hint, auto, placeholder, value, onChange, error, showPw }: FieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input"
        type={type === 'password' && showPw ? 'text' : type}
        value={value}
        placeholder={placeholder}
        onChange={onChange}
        autoComplete={auto}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        inputMode={type === 'number' ? 'numeric' : undefined}
      />
      {hint && !error && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {error && <span id={`${id}-err`} className="field-error" role="alert">{error}</span>}
    </div>
  );
}

export function AuthForm({ mode }: { mode: Mode }) {
  const [role, setRole] = useState<Role>('STUDENT');
  const [values, setValues] = useState<Record<string, string>>({
    institution: 'Pentecost University',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('role');
    if (r === 'COMPANY' || r === 'STUDENT') setRole(r);
  }, []);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  function payload() {
    if (mode === 'login') return { email: values.email ?? '', password: values.password ?? '' };
    const common = {
      role,
      email: values.email ?? '',
      password: values.password ?? '',
      fullName: values.fullName ?? '',
    };
    return role === 'STUDENT'
      ? {
          ...common,
          studentIdNo: values.studentIdNo ?? '',
          institution: values.institution ?? 'Pentecost University',
          program: values.program ?? '',
          department: values.department ?? '',
          level: Number(values.level),
          phone: values.phone ?? '',
        }
      : {
          ...common,
          jobTitle: values.jobTitle ?? '',
          companyName: values.companyName ?? '',
          industry: values.industry ?? '',
          phone: values.phone ?? '',
        };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const parsed = (mode === 'login' ? loginSchema : registerSchema).safeParse(payload());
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
      const res = await api<{ user: { role: Role } }>(`/api/auth/${mode}`, {
        method: 'POST',
        json: parsed.data,
      });
      const next = new URLSearchParams(window.location.search).get('next');
      const home = res.user.role === 'STUDENT' ? '/student' : '/company';
      window.location.assign(next && next.startsWith(home) ? next : home);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields?.length) setErrors(Object.fromEntries(err.fields.map((f) => [f.path, f.message])));
        setFormError(err.message);
      } else setFormError('Network problem. Check your connection and try again.');
      setBusy(false);
    }
  }

  const fProps = (id: string) => ({ id, value: values[id] ?? '', onChange: set(id), error: errors[id] });

  return (
    <form
      onSubmit={submit}
      noValidate
      className="card"
      style={{ maxWidth: 540, margin: '2rem auto' }}
      aria-labelledby="auth-title"
    >
      <h1 id="auth-title" style={{ fontSize: '1.75rem' }}>
        {mode === 'login' ? 'Welcome back' : 'Create your account'}
      </h1>
      <p className="muted small" style={{ marginBottom: '1rem' }}>
        Pentecost University &amp; Industry Attachment Portal
      </p>

      {mode === 'register' && (
        <fieldset style={{ border: 0, padding: 0, margin: '0 0 1rem' }}>
          <legend className="small muted" style={{ marginBottom: '.4rem' }}>I am registering as…</legend>
          <div className="row" role="radiogroup">
            {(['STUDENT', 'COMPANY'] as const).map((r) => (
              <label
                key={r}
                className="btn"
                style={{
                  flex: 1,
                  ...(role === r
                    ? { background: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand)' }
                    : {}),
                }}
              >
                <input
                  type="radio"
                  name="role"
                  value={r}
                  checked={role === r}
                  onChange={() => setRole(r)}
                  className="sr-only"
                />
                {r === 'STUDENT' ? '🎓 Student' : '🏢 Organization (HR)'}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {formError && <div className="alert error" role="alert" style={{ marginBottom: '1rem' }}>{formError}</div>}

      {mode === 'register' && <Field {...fProps('fullName')} label="Full name" auto="name" />}
      <Field {...fProps('email')} label="Email address" type="email" auto="email" />
      <div>
        <Field
          {...fProps('password')}
          label="Password"
          type="password"
          showPw={showPw}
          auto={mode === 'login' ? 'current-password' : 'new-password'}
          hint={mode === 'register' ? 'At least 10 characters, with letters and numbers' : undefined}
        />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setShowPw((s) => !s)}
          aria-pressed={showPw}
          style={{ marginTop: '-.5rem', marginBottom: '1rem' }}
        >
          {showPw ? 'Hide' : 'Show'} password
        </button>
      </div>

      {mode === 'register' && role === 'STUDENT' && (
        <>
          <div className="row">
            <div style={{ flex: 1 }}>
              <Field {...fProps('studentIdNo')} label="Student ID" placeholder="e.g. PU/2023/1234" />
            </div>
            <div style={{ flex: 1 }}>
              <Field {...fProps('phone')} label="Phone number" placeholder="+233 ..." hint="Used for SMS password recovery" />
            </div>
          </div>
          <Field {...fProps('institution')} label="Institution" />
          <div className="row">
            <div style={{ flex: 1 }}>
              <Field {...fProps('program')} label="Programme of study" placeholder="e.g. BSc Information Technology" />
            </div>
            <div style={{ flex: 1 }}>
              <Field {...fProps('department')} label="Academic department" placeholder="e.g. Computer Science & IT" />
            </div>
          </div>
          <Field {...fProps('level')} label="Academic level" type="number" hint="e.g. 200, 300 or 400" />
        </>
      )}

      {mode === 'register' && role === 'COMPANY' && (
        <>
          <Field {...fProps('companyName')} label="Organization name" />
          <Field {...fProps('industry')} label="Industry category" placeholder="e.g. Software, Banking, Healthcare" />
          <Field {...fProps('jobTitle')} label="HR designation / job title" hint="e.g. HR Manager, Attachment Coordinator" />
          <Field {...fProps('phone')} label="Phone number" placeholder="+233 ..." hint="Used for SMS password recovery" />
        </>
      )}

      <button className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={busy}>
        {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
      </button>
      <p className="small muted" style={{ marginTop: '1rem', textAlign: 'center' }}>
        {mode === 'login' ? (
          <>New here? <Link href="/register">Create an account</Link></>
        ) : (
          <>Already registered? <Link href="/login">Sign in</Link></>
        )}
      </p>
    </form>
  );
}
