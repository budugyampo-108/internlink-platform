'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Role } from '@internlink/shared';
import { ATTENDANCE_STATUSES } from '@internlink/shared';
import { api } from '@/lib/client';

type Record_ = {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  remarks: string | null;
  application: {
    id: string;
    student: { fullName: string; student: { studentIdNo: string | null; program: string } | null };
    vacancy: { title: string; company: { name: string } };
  };
};

type Summary = { total: number; present: number; late: number; absent: number; excused: number };
type Internship = { id: string; status: string; vacancy: { title: string; company: { name: string } }; student: { fullName: string } };

const STATUS_BADGE: Record<Record_['status'], string> = {
  PRESENT: 'ok',
  LATE: 'warn',
  ABSENT: 'danger',
  EXCUSED: '',
};

const day = (d: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(d));
const statusLabel = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function AttendanceView({ role }: { role: Role }) {
  const [records, setRecords] = useState<Record_[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [interns, setInterns] = useState<Internship[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [applicationId, setApplicationId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkIn, setCheckIn] = useState('08:00');
  const [checkOut, setCheckOut] = useState('17:00');
  const [status, setStatus] = useState<Record_['status']>('PRESENT');
  const [remarks, setRemarks] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, e] = await Promise.all([
        api<{ records: Record_[]; summary: Summary }>('/api/attendance'),
        role === 'COMPANY'
          ? api<{ items: Internship[] }>('/api/evaluations')
          : Promise.resolve({ items: [] as Internship[] }),
      ]);
      setRecords(a.records);
      setSummary(a.summary);
      setInterns(e.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load attendance');
      setRecords([]);
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/api/attendance', {
        method: 'POST',
        json: { applicationId, date, checkIn, checkOut, status, remarks },
      });
      setMsg('Attendance saved. The student has been notified.');
      setRemarks('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save attendance');
    } finally {
      setBusy(false);
    }
  }

  const cards: { label: string; value: number; color?: string }[] = [
    { label: 'Total records', value: summary?.total ?? 0 },
    { label: 'Present', value: summary?.present ?? 0, color: 'var(--ok)' },
    { label: 'Late', value: summary?.late ?? 0, color: 'var(--warn)' },
    { label: 'Absent', value: summary?.absent ?? 0, color: 'var(--danger)' },
    { label: 'Excused', value: summary?.excused ?? 0 },
  ];

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>{role === 'COMPANY' ? 'Attendance Management' : 'My Attendance'}</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          {role === 'COMPANY'
            ? 'Record daily attendance for accepted interns. No GPS tracking is used.'
            : 'Your attendance record as marked by your internship organization.'}
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert ok">{msg}</div>}

      <section className="stats-grid" aria-label="Attendance summary">
        {cards.map((c) => (
          <div key={c.label} className="stat-card">
            <div className="stat-label">{c.label}</div>
            <div className="stat-val" style={c.color ? { color: c.color } : undefined}>{c.value}</div>
          </div>
        ))}
      </section>

      {role === 'COMPANY' && (
        <section className="card stack">
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Record attendance</h2>
          {interns.length === 0 ? (
            <p className="muted small">Attendance opens once an application is accepted. <Link href="/company/applications">Manage applications</Link>.</p>
          ) : (
            <form className="stack" onSubmit={submit}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="att-intern">Intern</label>
                  <select id="att-intern" className="input" required value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
                    <option value="">Select an intern…</option>
                    {interns.map((i) => (
                      <option key={i.id} value={i.id}>{i.student.fullName} — {i.vacancy.title}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="att-date">Date</label>
                  <input id="att-date" className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="att-in">Check-in</label>
                  <input id="att-in" className="input" type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="att-out">Check-out</label>
                  <input id="att-out" className="input" type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="att-status">Status</label>
                  <select id="att-status" className="input" value={status} onChange={(e) => setStatus(e.target.value as Record_['status'])}>
                    {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="att-remarks">Remarks</label>
                  <input id="att-remarks" className="input" maxLength={500} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional note" />
                </div>
              </div>
              <p className="hint" style={{ margin: 0 }}>Recording the same intern and date again updates that day’s entry.</p>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save attendance'}</button>
            </form>
          )}
        </section>
      )}

      {records === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 60 }} />)}

      {records?.length === 0 && !error && (
        <div className="empty card">
          <h3>No attendance records yet</h3>
          <p>{role === 'COMPANY' ? 'Use the form above to record the first entry.' : 'Records appear here once your organization marks attendance.'}</p>
        </div>
      )}

      {records && records.length > 0 && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                {role === 'COMPANY' && <th>Intern</th>}
                <th>Status</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>{day(r.date)}</td>
                  {role === 'COMPANY' && (
                    <td>
                      <strong>{r.application.student.fullName}</strong>
                      <div className="hint">{r.application.vacancy.title}</div>
                    </td>
                  )}
                  <td><span className={`badge ${STATUS_BADGE[r.status]}`}>{statusLabel(r.status)}</span></td>
                  <td>{r.checkIn || '—'}</td>
                  <td>{r.checkOut || '—'}</td>
                  <td className="small">{r.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
