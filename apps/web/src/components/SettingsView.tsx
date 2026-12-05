'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client';
import { usePwa } from './PwaManager';

export function SettingsView() {
  const { openInstallModal, isStandalone } = usePwa();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api<{ user: { email: string; fullName: string; role: string } }>('/api/auth/me')
      .then((r) => {
        setEmail(r.user.email);
        setFullName(r.user.fullName);
        setRole(r.user.role);
      })
      .catch(() => undefined);
  }, []);

  async function updatePassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    if (newPassword !== confirmPassword) {
      setErr('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api('/api/auth/password', {
        method: 'POST',
        json: { currentPassword, newPassword },
      });
      setMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      if (error instanceof ApiError) setErr(error.fields?.[0]?.message || error.message);
      else setErr(error instanceof Error ? error.message : 'Could not update password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 680 }}>
      <h1 style={{ margin: 0 }}>Account Settings</h1>

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem' }}>Account Identity</h2>
        <p className="small" style={{ margin: 0 }}><strong>Name:</strong> {fullName || '—'}</p>
        <p className="small" style={{ margin: 0 }}><strong>Email:</strong> {email || '—'}</p>
        <p className="small" style={{ margin: 0 }}><strong>Portal Role:</strong> {role === 'COMPANY' ? 'Organization (HR)' : 'Student'}</p>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem' }}>Change Password</h2>
        {msg && <div className="alert ok">{msg}</div>}
        {err && <div className="alert error">{err}</div>}
        <form onSubmit={updatePassword} className="stack">
          <div className="field">
            <label htmlFor="curpw">Current Password</label>
            <input id="curpw" type="password" className="input" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="newpw">New Password</label>
            <input id="newpw" type="password" className="input" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <span className="hint">At least 10 characters, including letters and numbers</span>
          </div>
          <div className="field">
            <label htmlFor="confpw">Confirm New Password</label>
            <input id="confpw" type="password" className="input" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          </div>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Updating…' : 'Update Password'}</button>
        </form>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem' }}>Progressive Web App (Install on Device)</h2>
        <p className="small muted" style={{ margin: 0 }}>
          {isStandalone
            ? 'You are using the installed standalone app.'
            : 'Install Student Internship Portal on Android, iPhone/iPad, or Windows for quick launch and offline shell support.'}
        </p>
        <div>
          <button type="button" className="btn" onClick={openInstallModal}>📲 Open Install Guide</button>
        </div>
      </section>
    </div>
  );
}
