'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type DashboardData = {
  user: {
    fullName: string;
    email: string;
    student: {
      studentIdNo: string | null;
      institution: string;
      program: string;
      department: string;
      level: number;
      preferredIndustry: string;
      preferredLocation: string;
      photoUrl: string | null;
    } | null;
  };
  counts: {
    totalApplications: number;
    acceptedApplications: number;
    pendingApplications: number;
    rejectedApplications: number;
    completedInternships: number;
    availableOpportunities: number;
    publishedOrganizations: number;
    weeklyReportsCount: number;
    savedCount: number;
  };
  attendanceSummary: { total: number; present: number; late: number; absent: number; excused: number };
  pendingDocuments: { title: string; detail: string; link: string }[];
  upcomingDeadlines: { id: string; title: string; companyName: string; deadline: string }[];
  notifications: { id: string; title: string; body: string; link: string; isRead: boolean; createdAt: string }[];
  unreadNotifications: number;
  recommendedOpportunities: {
    id: string;
    title: string;
    companyName: string;
    companyIndustry: string;
    companyCity: string;
    companyRegion: string;
    departmentName: string;
    slotsLeft: number;
    matchScore: number;
    matchReasons: string[];
  }[];
  recommendedOrgs: {
    id: string;
    name: string;
    logoUrl: string | null;
    industry: string;
    city: string;
    region: string;
    _count: { vacancies: number };
  }[];
};

export default function StudentDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<DashboardData>('/api/student/dashboard')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load dashboard'));
  }, []);

  if (error) return <div className="alert error" role="alert">{error}</div>;
  if (!data) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton" style={{ height: 90 }} />
        <div className="stats-grid">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 88 }} />)}
        </div>
        <div className="skeleton" style={{ height: 240 }} />
      </div>
    );
  }

  const { user, counts, attendanceSummary, pendingDocuments, upcomingDeadlines, notifications, recommendedOpportunities, recommendedOrgs } = data;
  const st = user.student;

  // Compute rough internship lifecycle progress %
  let progressPct = 15;
  if (counts.totalApplications > 0) progressPct = 35;
  if (counts.acceptedApplications > 0) progressPct = 65;
  if (counts.weeklyReportsCount > 0) progressPct = 80;
  if (counts.completedInternships > 0) progressPct = 100;

  return (
    <div className="stack">
      {/* Welcome & Student Academic Profile Banner */}
      <section className="card" style={{ background: 'linear-gradient(135deg, #ffffff 0%, #f7f8ff 55%, #eef6ff 100%)' }}>
        <div className="page-hero">
          <div className="page-hero-main">
            {st?.photoUrl ? (
              <img
                src={st.photoUrl}
                alt={user.fullName}
                width={68}
                height={68}
                style={{ borderRadius: '50%', objectFit: 'cover', border: '3px solid #fff', boxShadow: '0 6px 18px rgba(15,23,42,.12)', flexShrink: 0 }}
              />
            ) : (
              <div
                aria-hidden
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #4338ca, #6366f1)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '1.55rem',
                  fontWeight: 800,
                  flexShrink: 0,
                  boxShadow: '0 8px 20px rgba(67,56,202,.25)',
                }}
              >
                {user.fullName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="page-hero-copy">
              <p className="small" style={{ margin: 0, color: '#6366f1', fontWeight: 700, letterSpacing: '.02em' }}>Student Dashboard</p>
              <h1 style={{ fontSize: 'clamp(1.35rem, 4vw, 1.9rem)', margin: '.15rem 0 0', lineHeight: 1.2 }}>Welcome back, {user.fullName.split(' ')[0] || user.fullName}</h1>
              <p className="muted small" style={{ margin: '.35rem 0 0', lineHeight: 1.6 }}>
                {st?.institution || 'Pentecost University'}
                {st?.studentIdNo && <> · ID: <strong style={{ color: '#334155' }}>{st.studentIdNo}</strong></>}
                {st?.program && <> · {st.program}</>}
                {st?.level && <> · Level {st.level}</>}
              </p>
            </div>
          </div>

          <div className="page-hero-actions">
            <Link href="/student/profile" className="btn">Edit Profile</Link>
            <Link href="/student/opportunities" className="btn btn-primary">Browse Opportunities</Link>
          </div>
        </div>

        <div style={{ marginTop: '1rem' }}>
          <div className="row small" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
            <strong>Attachment Progress</strong>
            <span className="muted">{progressPct}% complete</span>
          </div>
          <div className="progress-bar" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </section>

      {/* KPI Statistic Cards */}
      <section className="stats-grid" aria-label="Internship Statistics">
        <div className="stat-card">
          <div className="stat-label">Total Applications</div>
          <div className="stat-val">{counts.totalApplications}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Accepted</div>
          <div className="stat-val" style={{ color: 'var(--ok)' }}>{counts.acceptedApplications}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending Review</div>
          <div className="stat-val" style={{ color: 'var(--warn)' }}>{counts.pendingApplications}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Rejected</div>
          <div className="stat-val" style={{ color: 'var(--danger)' }}>{counts.rejectedApplications}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Open Opportunities</div>
          <div className="stat-val" style={{ color: 'var(--brand)' }}>{counts.availableOpportunities}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Published Organizations</div>
          <div className="stat-val">{counts.publishedOrganizations}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Weekly Reports</div>
          <div className="stat-val">{counts.weeklyReportsCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Attendance Recorded</div>
          <div className="stat-val">{attendanceSummary.present}/{attendanceSummary.total}</div>
        </div>
      </section>

      {/* Pending Documents + Recent Notifications */}
      <div className="grid-2">
        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Pending Documents &amp; Actions</h2>
            <Link href="/student/intro-letter" className="small">Intro Letter →</Link>
          </div>
          {pendingDocuments.length === 0 ? (
            <p className="muted small">All required internship documents are up to date.</p>
          ) : (
            <div className="stack" style={{ gap: '.6rem' }}>
              {pendingDocuments.map((doc, i) => (
                <div key={i} className="alert warn row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{doc.title}</strong>
                    <div className="small">{doc.detail}</div>
                  </div>
                  <Link href={doc.link} className="btn btn-primary">Open</Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Recent Notifications</h2>
            <Link href="/student/notifications" className="small">View all →</Link>
          </div>
          {notifications.length === 0 ? (
            <p className="muted small">No recent notifications.</p>
          ) : (
            <div className="stack" style={{ gap: '.5rem' }}>
              {notifications.slice(0, 4).map((n) => (
                <Link
                  key={n.id}
                  href={n.link || '/student/notifications'}
                  style={{
                    textDecoration: 'none',
                    color: 'inherit',
                    padding: '.55rem .75rem',
                    borderRadius: 8,
                    border: '1px solid var(--line)',
                    background: n.isRead ? '#fff' : '#f8faff',
                    display: 'block',
                  }}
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
        </section>
      </div>

      {/* Recommended Opportunities + Upcoming Deadlines */}
      <div className="grid-2">
        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Recommended Opportunities for You</h2>
            <Link href="/student/opportunities" className="small">See all →</Link>
          </div>
          {recommendedOpportunities.length === 0 ? (
            <p className="muted small">No open opportunities yet. Update your preferred industry and location in your profile.</p>
          ) : (
            <div className="stack" style={{ gap: '.6rem' }}>
              {recommendedOpportunities.map((v) => (
                <div key={v.id} style={{ padding: '.7rem', border: '1px solid var(--line)', borderRadius: 10 }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <strong>{v.title}</strong>
                    <span className="badge ok">{v.slotsLeft} slot(s)</span>
                  </div>
                  <div className="small muted">
                    {v.companyName} · {v.companyIndustry} · {v.companyCity || v.companyRegion || 'Ghana'}
                  </div>
                  {v.matchReasons.length > 0 && (
                    <div className="row" style={{ gap: '.3rem', marginTop: '.35rem' }}>
                      {v.matchReasons.map((r) => <span key={r} className="chip">{r}</span>)}
                    </div>
                  )}
                  <div style={{ marginTop: '.5rem' }}>
                    <Link href={`/student/apply/${v.id}`} className="btn btn-primary">Apply Now →</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="stack">
          <div className="card stack">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Published Organizations</h2>
              <Link href="/student/directory" className="small">Full Directory →</Link>
            </div>
            {recommendedOrgs.length === 0 ? (
              <p className="muted small">No published organizations yet.</p>
            ) : (
              <div className="stack" style={{ gap: '.5rem' }}>
                {recommendedOrgs.map((o) => (
                  <Link
                    key={o.id}
                    href={`/student/directory?org=${o.id}`}
                    className="row"
                    style={{
                      justifyContent: 'space-between',
                      padding: '.5rem .7rem',
                      border: '1px solid var(--line)',
                      borderRadius: 10,
                      textDecoration: 'none',
                      color: 'inherit',
                    }}
                  >
                    <div>
                      <strong className="small">{o.name}</strong>
                      <div className="hint">{o.industry} · {o.city || o.region || 'Ghana'}</div>
                    </div>
                    <span className="badge">{o._count.vacancies} role(s)</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="card stack">
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Upcoming Application Deadlines</h2>
            {upcomingDeadlines.length === 0 ? (
              <p className="muted small">No upcoming deadlines listed.</p>
            ) : (
              upcomingDeadlines.map((d) => (
                <div key={d.id} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px dashed var(--line)', paddingBottom: '.4rem' }}>
                  <div>
                    <Link href={`/student/apply/${d.id}`} className="small" style={{ fontWeight: 600 }}>{d.title}</Link>
                    <div className="hint">{d.companyName}</div>
                  </div>
                  <span className="badge warn">{fmtDate(d.deadline)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
