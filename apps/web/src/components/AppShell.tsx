'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client';
import { usePwa } from './PwaManager';

type NavSection = {
  heading: string;
  items: { href: string; label: string; icon: string; badge?: number }[];
};

export function AppShell({ role, children }: { role: 'STUDENT' | 'COMPANY'; children: React.ReactNode }) {
  const path = usePathname();
  const { openInstallModal } = usePwa();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    setSidebarOpen(false);
  }, [path]);

  useEffect(() => {
    let alive = true;
    async function loadChrome() {
      try {
        const [me, notif] = await Promise.all([
          api<{ user: { fullName: string; companyMember?: { company?: { name: string } } | null } }>('/api/auth/me'),
          api<{ unreadCount: number }>('/api/notifications'),
        ]);
        if (!alive) return;
        setDisplayName(
          role === 'COMPANY' && me.user.companyMember?.company?.name
            ? me.user.companyMember.company.name
            : me.user.fullName,
        );
        setUnreadCount(notif.unreadCount);
      } catch {
        // silent
      }
    }
    loadChrome();
    const id = setInterval(loadChrome, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [role]);

  const studentSections: NavSection[] = [
    {
      heading: 'Overview',
      items: [
        { href: '/student', label: 'Dashboard', icon: '🏠' },
        { href: '/student/profile', label: 'My Profile', icon: '👤' },
      ],
    },
    {
      heading: 'Discover & Apply',
      items: [
        { href: '/student/opportunities', label: 'Internship Opportunities', icon: '💼' },
        { href: '/student/directory', label: 'Organization Directory', icon: '🏢' },
        { href: '/student/map', label: 'Map / Discover Organizations', icon: '🗺️' },
        { href: '/student/applications', label: 'My Applications', icon: '📄' },
      ],
    },
    {
      heading: 'Attachment & University Docs',
      items: [
        { href: '/student/intro-letter', label: 'Introductory Letter', icon: '??' },
        { href: '/student/evaluations', label: 'Evaluation Report', icon: '??' },
        { href: '/student/certificates', label: 'Certificates', icon: '??' },
        { href: '/student/reports', label: 'Weekly Progress Reports', icon: '??' },
        { href: '/student/attendance', label: 'Attendance', icon: '??' },
      ],
    },
    {
      heading: 'Communication & Account',
      items: [
        { href: '/student/notifications', label: 'Notifications', icon: '🔔', badge: unreadCount },
        { href: '/student/messages', label: 'Messages', icon: '💬' },
        { href: '/student/reviews', label: 'Feedback & Reviews', icon: '⭐' },
        { href: '/student/settings', label: 'Settings', icon: '⚙️' },
      ],
    },
  ];

  const companySections: NavSection[] = [
    {
      heading: 'Overview',
      items: [
        { href: '/company', label: 'Dashboard', icon: '🏠' },
        { href: '/company/analytics', label: 'Analytics & Reports', icon: '📊' },
      ],
    },
    {
      heading: 'Organization Publishing',
      items: [
        { href: '/company/profile', label: 'Organization Profile', icon: '🏢' },
        { href: '/company/review', label: 'Profile Review & Publish', icon: '✅' },
        { href: '/company/profile#location-map', label: 'Map / Org Location', icon: '📍' },
      ],
    },
    {
      heading: 'Opportunities & Applicants',
      items: [
        { href: '/company/vacancies', label: 'Internship Opportunities', icon: '💼' },
        { href: '/company/vacancies#post', label: 'Post Internship', icon: '➕' },
        { href: '/company/applications', label: 'Manage Applications', icon: '📥' },
        { href: '/company/interns', label: 'Accepted Students & Interns', icon: '🎓' },
      ],
    },
    {
      heading: 'Intern Monitoring & Evals',
      items: [
        { href: '/company/reports', label: 'Weekly Progress Reports', icon: '📝' },
        { href: '/company/attendance', label: 'Attendance Management', icon: '📅' },
        { href: '/company/evaluations', label: 'Evaluation Reports', icon: '📋' },
        { href: '/company/certificates', label: 'Certificate Management', icon: '??' },
      ],
    },
    {
      heading: 'Communication & Account',
      items: [
        { href: '/company/messages', label: 'Messages', icon: '💬' },
        { href: '/company/notifications', label: 'Notifications', icon: '🔔', badge: unreadCount },
        { href: '/company/settings', label: 'Settings', icon: '⚙️' },
      ],
    },
  ];

  const sections = role === 'STUDENT' ? studentSections : companySections;
  const notifHref = role === 'STUDENT' ? '/student/notifications' : '/company/notifications';

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.assign('/login');
  }

  const homeHref = role === 'STUDENT' ? '/student' : '/company';
  const initials = (displayName || (role === 'STUDENT' ? 'Student' : 'HR'))
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-ghost menu-toggle topbar-icon-btn"
              aria-label="Toggle navigation menu"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((o) => !o)}
            >
              <span aria-hidden style={{ fontSize: '1.2rem', lineHeight: 1 }}>☰</span>
            </button>
            <Link href={homeHref} className="brand">
              <img src="/pu-logo.jpg" alt="Pentecost University logo" style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1px solid #e5e7eb', background: '#fff', flexShrink: 0 }} />
              <span className="brand-name">
                <span className="brand-name-main">InternLink</span>
                <span className="brand-name-sub">Pentecost University</span>
              </span>
            </Link>
            <span className="badge role-pill">{role === 'STUDENT' ? 'Student' : 'Organization HR'}</span>
          </div>

          <div className="topbar-right">
            {displayName && (
              <div className="topbar-user" title={displayName}>
                <span className="avatar" aria-hidden>{initials || 'U'}</span>
                <span className="topbar-user-name">{displayName}</span>
              </div>
            )}
            <Link href={notifHref} className="btn btn-ghost topbar-icon-btn notif-btn" aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}>
              <span aria-hidden style={{ fontSize: '1.1rem' }}>🔔</span>
              {unreadCount > 0 && <span className="notif-dot">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </Link>
            <button type="button" className="btn btn-ghost topbar-install" onClick={openInstallModal}>
              <span aria-hidden>📲</span><span className="hide-mobile">Install App</span>
            </button>
            <button type="button" className="btn btn-ghost topbar-signout" onClick={logout}>
              <span className="hide-mobile">Sign out</span><span className="show-mobile" aria-hidden>↪</span>
            </button>
          </div>
        </div>
      </header>

      <div className="dash-layout">
        {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden />}

        <aside className={`dash-sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Dashboard navigation">
          {sections.map((sec) => (
            <div key={sec.heading}>
              <div className="side-section">{sec.heading}</div>
              {sec.items.map((item) => {
                const cleanHref = item.href.split('#')[0];
                const isActive = path === cleanHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}>
                      <span aria-hidden>{item.icon}</span>
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="badge danger" style={{ fontSize: '.72rem', padding: '.08rem .42rem' }}>
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}

          <div className="side-section">App</div>
          <button type="button" className="side-btn" onClick={openInstallModal}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}>
              <span aria-hidden>📲</span>
              <span>Install App</span>
            </span>
          </button>
        </aside>

        <main id="main" className="dash-main">{children}</main>
      </div>
    </>
  );
}
