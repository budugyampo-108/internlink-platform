'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type Notification = {
  id: string;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: string;
};

type Dashboard = {
  company: {
    id: string;
    name: string;
    logoUrl: string | null;
    industry: string;
    publicationStatus: string;
    city: string;
    region: string;
    publishedAt: string | null;
  };
  completeness: {
    percentage: number;
    completedCount: number;
    totalCount: number;
    missingFields: { key: string; label: string }[];
    isComplete: boolean;
  };
  counts: {
    totalOpportunities: number;
    totalApplications: number;
    pendingApplications: number;
    shortlistedStudents: number;
    acceptedStudents: number;
    activeInterns: number;
    completedInternships: number;
    pendingEvaluations: number;
    pendingWeeklyReports: number;
  };
  notifications: Notification[];
  unreadNotifications: number;
  recentLogs: { id: string; action: string; entity: string; createdAt: string }[];
};

type ApplicationRow = {
  id: string;
  status: string;
  updatedAt: string;
  vacancy: { title: string; department: { name: string } };
  student: { fullName: string; student: { program: string; level: number } | null };
};

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'warn',
  SUBMITTED: '',
  REVIEWING: '',
  SHORTLISTED: 'ok',
  ACCEPTED: 'ok',
  REJECTED: 'danger',
  WITHDRAWN: 'danger',
  COMPLETED: 'lock',
};

const pretty = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

export function CompanyDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api<Dashboard>('/api/company/dashboard'),
      api<{ applications: ApplicationRow[] }>('/api/applications'),
    ])
      .then(([d, a]) => {
        setData(d);
        setApplications(a.applications);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load dashboard'));
  }, []);

  if (error) return <div className="alert error" role="alert">{error}</div>;
  if (!data) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton" style={{ height: 110 }} />
        <div className="stats-grid">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 88 }} />)}
        </div>
        <div className="skeleton" style={{ height: 260 }} />
      </div>
    );
  }

  const { company, completeness, counts, notifications, recentLogs } = data;
  const active = applications.filter((a) => a.status === 'ACCEPTED').length;
  const progress = counts.totalApplications > 0 ? Math.min(100, 20 + counts.totalApplications * 8) : 20;

  return (
    <div className="stack">
      <section className="card" style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f7f8ff 55%, #eef6ff 100%)' }}>
        <div className="page-hero">
          <div className="page-hero-main">
            {company.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={company.logoUrl} alt={company.name} width={68} height={68} style={{ borderRadius: 16, objectFit: 'cover', border: '3px solid #fff', boxShadow: '0 6px 18px rgba(15,23,42,.12)', flexShrink: 0 }} />
            ) : (
              <div aria-hidden style={{ width: 68, height: 68, borderRadius: 16, background: 'linear-gradient(135deg, #4338ca, #6366f1)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: '1.6rem', fontWeight: 800, flexShrink: 0, boxShadow: '0 8px 20px rgba(67,56,202,.25)' }}>
                {company.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="page-hero-copy">
              <p className="small" style={{ margin: 0, color: '#6366f1', fontWeight: 700, letterSpacing: '.02em' }}>Organization Dashboard</p>
              <h1 style={{ fontSize: 'clamp(1.35rem, 4vw, 1.9rem)', margin: '.15rem 0 0', lineHeight: 1.2 }}>{company.name}</h1>
              <p className="muted small" style={{ margin: '.35rem 0 0', lineHeight: 1.6 }}>
                {company.industry} · {[company.city, company.region].filter(Boolean).join(', ') || 'Ghana'}
              </p>
              <div className="row" style={{ gap: '.4rem', marginTop: '.5rem' }}>
                <span className={`badge ${company.publicationStatus === 'PUBLISHED' ? 'ok' : 'warn'}`}>
                  {company.publicationStatus === 'PUBLISHED' ? '✓ Published' : pretty(company.publicationStatus)}
                </span>
                {active > 0 && <span className="badge lock">{active} active intern(s)</span>}
              </div>
            </div>
          </div>

          <div className="page-hero-actions">
            <Link href="/company/profile" className="btn">Edit Profile</Link>
            <Link href="/company/review" className="btn btn-primary">Review &amp; Publish</Link>
          </div>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <div className="row small" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
            <strong>Organization profile completeness</strong>
            <span className="muted">{completeness.percentage}% ({completeness.completedCount}/{completeness.totalCount})</span>
          </div>
          <div className="progress-bar" role="progressbar" aria-valuenow={completeness.percentage} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${completeness.percentage}%` }} />
          </div>
          {!completeness.isComplete && (
            <div className="alert warn" style={{ marginTop: '.75rem' }}>
              <strong>Complete your profile to publish and attract students.</strong>
              <div className="small" style={{ marginTop: '.25rem' }}>
                Missing: {completeness.missingFields.map((f) => f.label).join(' · ')}
              </div>
              <div style={{ marginTop: '.5rem' }}>
                <Link href="/company/profile" className="btn">Complete profile →</Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="stats-grid" aria-label="Internship programme statistics">
        <div className="stat-card"><div className="stat-label">Opportunities</div><div className="stat-val">{counts.totalOpportunities}</div></div>
        <div className="stat-card"><div className="stat-label">Applications</div><div className="stat-val">{counts.totalApplications}</div></div>
        <div className="stat-card"><div className="stat-label">Pending Review</div><div className="stat-val" style={{ color: 'var(--warn)' }}>{counts.pendingApplications}</div></div>
        <div className="stat-card"><div className="stat-label">Shortlisted</div><div className="stat-val" style={{ color: 'var(--brand)' }}>{counts.shortlistedStudents}</div></div>
        <div className="stat-card"><div className="stat-label">Active Interns</div><div className="stat-val" style={{ color: 'var(--ok)' }}>{counts.activeInterns}</div></div>
        <div className="stat-card"><div className="stat-label">Completed</div><div className="stat-val">{counts.completedInternships}</div></div>
        <div className="stat-card"><div className="stat-label">Pending Evaluations</div><div className="stat-val" style={{ color: 'var(--warn)' }}>{counts.pendingEvaluations}</div></div>
        <div className="stat-card"><div className="stat-label">Pending Reports</div><div className="stat-val" style={{ color: 'var(--warn)' }}>{counts.pendingWeeklyReports}</div></div>
      </section>

      <div className="grid-2">
        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Recent Applications</h2>
            <Link href="/company/applications" className="small">View all →</Link>
          </div>
          {applications.length === 0 ? (
            <div className="empty">
              <h3>No applications yet</h3>
              <p>Publish an internship opportunity so students can apply.</p>
              <Link href="/company/vacancies" className="btn btn-primary">Post an opportunity</Link>
            </div>
          ) : (
            <div className="stack" style={{ gap: '.55rem' }}>
              {applications.slice(0, 6).map((a) => (
                <Link
                  key={a.id}
                  href={`/company/applications/${a.id}`}
                  className="row"
                  style={{ justifyContent: 'space-between', padding: '.6rem .75rem', border: '1px solid var(--line)', borderRadius: 10, textDecoration: 'none', color: 'inherit' }}
                >
                  <div>
                    <strong className="small">{a.student.fullName}</strong>
                    <div className="hint">{a.vacancy.title} · {a.vacancy.department.name}</div>
                    <div className="hint">{a.student.student ? `${a.student.student.program} · Level ${a.student.student.level}` : 'Student'}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge ${STATUS_BADGE[a.status] ?? ''}`}>{pretty(a.status)}</span>
                    <div className="hint" style={{ marginTop: '.25rem' }}>{fmtDate(a.updatedAt)}</div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="stack">
          <div className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Notifications</h2>
              <Link href="/company/notifications" className="small">View all →</Link>
            </div>
            {notifications.length === 0 ? (
              <p className="muted small">No notifications yet.</p>
            ) : (
              <div className="stack" style={{ gap: '.5rem' }}>
                {notifications.slice(0, 4).map((n) => (
                  <Link
                    key={n.id}
                    href={n.link || '/company/notifications'}
                    style={{ textDecoration: 'none', color: 'inherit', padding: '.55rem .75rem', borderRadius: 8, border: '1px solid var(--line)', background: n.isRead ? '#fff' : '#f8faff', display: 'block' }}
                  >
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <strong className="small">{n.title}</strong>
                      {!n.isRead && <span className="badge ok">New</span>}
                    </div>
                    <div className="small muted">{n.body}</div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="card stack">
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Quick Actions</h2>
            <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
              <Link href="/company/vacancies#post" className="btn btn-primary">➕ Post Opportunity</Link>
              <Link href="/company/applications" className="btn">📥 Manage Applications</Link>
              <Link href="/company/interns" className="btn">🎓 Interns</Link>
              <Link href="/company/attendance" className="btn">📅 Attendance</Link>
              <Link href="/company/reports" className="btn">📝 Weekly Reports</Link>
              <Link href="/company/evaluations" className="btn">📋 Evaluations</Link>
              <Link href="/company/analytics" className="btn">📊 Analytics</Link>
            </div>
            {recentLogs.length > 0 && (
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '.75rem' }}>
                <div className="side-section" style={{ padding: '0 0 .35rem' }}>Recent activity</div>
                {recentLogs.slice(0, 4).map((l) => (
                  <div key={l.id} className="small muted" style={{ padding: '.15rem 0' }}>
                    {pretty(l.action.replace(/\./g, ' '))} · {fmtDate(l.createdAt)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <strong>Programme progress</strong>
            <div className="small muted">A quick view of how your internship pipeline is moving.</div>
          </div>
          <span className="badge ok">{progress}% pipeline activity</span>
        </div>
        <div className="progress-bar" style={{ marginTop: '.75rem' }} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <section className="card stack">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Certificate Settings</h2>
            <p className="muted small" style={{ margin: '.35rem 0 0', lineHeight: 1.7 }}>
              Upload your organization logo, authorized signature, and official stamp. These are used on your published profile and on student completion certificates (secure PDF download).
            </p>
          </div>
          <Link href="/company/profile" className="btn btn-primary">Open Certificate Settings</Link>
        </div>
        <div className="row" style={{ gap: '.75rem', flexWrap: 'wrap' }}>
          <span className="badge">{company.logoUrl ? 'Logo uploaded' : 'Logo missing'}</span>
          <span className="badge">Signature & stamp managed in profile</span>
          <span className="muted small">Tip: use transparent PNG for signature/stamp.</span>
        </div>
      </section>
    </div>
  );
}
