'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type Summary = {
  totalOpportunities: number;
  openOpportunities: number;
  totalApplications: number;
  pendingApplications: number;
  shortlistedStudents: number;
  acceptedStudents: number;
  activeInterns: number;
  completedInternships: number;
  pendingEvaluations: number;
  completedEvaluations: number;
  weeklyReportsPending: number;
  weeklyReportsApproved: number;
  attendanceTotal: number;
  attendancePresent: number;
};

type Vacancy = {
  id: string;
  title: string;
  status: string;
  slots: number;
  slotsFilled: number;
  deadline: string | null;
  department: { name: string };
};

type RecentApplication = {
  id: string;
  status: string;
  createdAt: string;
  student: { fullName: string; student: { studentIdNo: string | null; program: string; level: number } | null };
  vacancy: { title: string; department: { name: string } };
};

type Data = { summary: Summary; vacancies: Vacancy[]; recentApplications: RecentApplication[] };

const pretty = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

export function CompanyAnalytics() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Data & { role: string }>('/api/analytics')
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load analytics'));
  }, []);

  if (error) return <div className="alert error" role="alert">{error}</div>;
  if (!data) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton" style={{ height: 80 }} />
        <div className="stats-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 88 }} />)}</div>
        <div className="skeleton" style={{ height: 240 }} />
      </div>
    );
  }

  const { summary, vacancies, recentApplications } = data;
  const attendanceRate = summary.attendanceTotal ? Math.round((summary.attendancePresent / summary.attendanceTotal) * 100) : 0;
  const fillRate = summary.totalOpportunities
    ? Math.round((summary.acceptedStudents / Math.max(1, vacancies.reduce((n, v) => n + v.slots, 0))) * 100)
    : 0;

  const cards: { label: string; value: string | number; color?: string; hint?: string }[] = [
    { label: 'Open opportunities', value: summary.openOpportunities, hint: `${summary.totalOpportunities} total` },
    { label: 'Applications', value: summary.totalApplications, hint: `${summary.pendingApplications} pending review` },
    { label: 'Shortlisted', value: summary.shortlistedStudents, color: 'var(--brand)' },
    { label: 'Active interns', value: summary.activeInterns, color: 'var(--ok)' },
    { label: 'Completed', value: summary.completedInternships },
    { label: 'Evaluations pending', value: summary.pendingEvaluations, color: 'var(--warn)' },
    { label: 'Reports awaiting review', value: summary.weeklyReportsPending, color: 'var(--warn)' },
    { label: 'Attendance rate', value: `${attendanceRate}%`, hint: `${summary.attendancePresent}/${summary.attendanceTotal} present` },
  ];

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: '.75rem' }}>
        <div>
          <h1 style={{ margin: 0 }}>Analytics &amp; Reports</h1>
          <p className="muted small" style={{ margin: '.2rem 0 0' }}>Programme performance across your internship opportunities.</p>
        </div>
        <a className="btn btn-primary" href="/api/analytics?format=csv" download>⬇ Export applications (CSV)</a>
      </div>

      <section className="stats-grid" aria-label="Programme analytics">
        {cards.map((c) => (
          <div key={c.label} className="stat-card">
            <div className="stat-label">{c.label}</div>
            <div className="stat-val" style={c.color ? { color: c.color } : undefined}>{c.value}</div>
            {c.hint && <div className="hint">{c.hint}</div>}
          </div>
        ))}
      </section>

      <div className="grid-2">
        <section className="card stack">
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Application funnel</h2>
          <div className="readonly-scores">
            <div><span>Pending review</span><strong>{summary.pendingApplications}</strong></div>
            <div><span>Shortlisted</span><strong>{summary.shortlistedStudents}</strong></div>
            <div><span>Accepted / active</span><strong>{summary.activeInterns}</strong></div>
            <div><span>Completed</span><strong>{summary.completedInternships}</strong></div>
          </div>
          <div>
            <div className="row small" style={{ justifyContent: 'space-between' }}>
              <strong>Slot fill rate</strong>
              <span className="muted">{fillRate}%</span>
            </div>
            <div className="progress-bar" style={{ marginTop: '.35rem' }} role="progressbar" aria-valuenow={fillRate} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress-fill" style={{ width: `${Math.min(100, fillRate)}%` }} />
            </div>
          </div>
          <div className="readonly-scores">
            <div><span>Evaluations completed</span><strong>{summary.completedEvaluations}</strong></div>
            <div><span>Weekly reports approved</span><strong>{summary.weeklyReportsApproved}</strong></div>
          </div>
        </section>

        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Opportunities</h2>
            <Link href="/company/vacancies" className="small">Manage →</Link>
          </div>
          {vacancies.length === 0 ? (
            <p className="muted small">No opportunities posted yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr><th>Role</th><th>Department</th><th>Status</th><th>Filled</th></tr>
                </thead>
                <tbody>
                  {vacancies.map((v) => (
                    <tr key={v.id}>
                      <td><strong>{v.title}</strong>{v.deadline && <div className="hint">Deadline {fmtDate(v.deadline)}</div>}</td>
                      <td>{v.department.name}</td>
                      <td><span className={`badge ${v.status === 'OPEN' ? 'ok' : ''}`}>{pretty(v.status)}</span></td>
                      <td>{v.slotsFilled}/{v.slots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card stack">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Recent applications</h2>
          <Link href="/company/applications" className="small">View all →</Link>
        </div>
        {recentApplications.length === 0 ? (
          <p className="muted small">Applications will appear here as students apply.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>Applicant</th><th>Programme</th><th>Opportunity</th><th>Status</th><th>Applied</th><th /></tr>
              </thead>
              <tbody>
                {recentApplications.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.student.fullName}</strong><div className="hint">{a.student.student?.studentIdNo || 'No student ID'}</div></td>
                    <td>{a.student.student ? `${a.student.student.program} · L${a.student.student.level}` : '—'}</td>
                    <td>{a.vacancy.title}<div className="hint">{a.vacancy.department.name}</div></td>
                    <td><span className="badge">{pretty(a.status)}</span></td>
                    <td className="small">{fmtDate(a.createdAt)}</td>
                    <td><Link className="btn" href={`/company/applications/${a.id}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
