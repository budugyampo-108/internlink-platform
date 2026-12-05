'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { GHANA_REGIONS } from '@internlink/shared';
import { api } from '@/lib/client';
import type { Organization } from '@/components/map/LeafletIndustryMap';

const PAGE_SIZE = 10;

export default function StudentDirectoryPage() {
  const [orgs, setOrgs] = useState<Organization[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [region, setRegion] = useState('ALL');
  const [city, setCity] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('org');
    if (id) setSelectedOrgId(id);
  }, []);

  const load = useCallback(async () => {
    setError('');
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (industry !== 'ALL') p.set('industry', industry);
    if (region !== 'ALL') p.set('region', region);
    if (city.trim()) p.set('city', city.trim());

    try {
      const res = await api<{ organizations: Organization[]; categories: string[] }>(
        `/api/organizations?${p.toString()}`,
      );
      setOrgs(res.organizations);
      if (res.categories?.length) setCategories(res.categories);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load organization directory');
      setOrgs([]);
    }
  }, [q, industry, region, city]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const selectedOrg = orgs?.find((o) => o.id === selectedOrgId) ?? null;
  const visible = (orgs ?? []).slice(0, limit);

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0 }}>Organization Directory</h1>
          <p className="muted small" style={{ margin: '.2rem 0 0' }}>
            Shared directory of all published internship organizations across Ghana.
          </p>
        </div>
        <Link href="/student/map" className="btn btn-primary">🗺 View on Map</Link>
      </div>

      {/* Filters */}
      <div className="card stack">
        <div className="row">
          <input
            className="input"
            style={{ flex: 2, minWidth: 180 }}
            placeholder="Search organization name, description, or address..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="input" style={{ flex: 1 }} value={industry} onChange={(e) => setIndustry(e.target.value)}>
            <option value="ALL">All Industries</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="input" style={{ flex: 1 }} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="ALL">All Regions</option>
            {GHANA_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="Town / City..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      {/* Selected Organization Details Panel */}
      {selectedOrg && (
        <section className="card stack" style={{ border: '2px solid var(--brand)' }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div className="row" style={{ gap: '1rem', alignItems: 'center' }}>
              {selectedOrg.logoUrl ? (
                <img src={selectedOrg.logoUrl} alt={selectedOrg.name} width={60} height={60} style={{ borderRadius: 12, objectFit: 'cover' }} />
              ) : (
                <div style={{ width: 60, height: 60, borderRadius: 12, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.4rem' }}>
                  {selectedOrg.name.charAt(0)}
                </div>
              )}
              <div>
                <h2 style={{ margin: 0 }}>{selectedOrg.name} <span className="badge ok">✓ Published</span></h2>
                <div className="muted small">
                  {selectedOrg.industry}
                  {selectedOrg.companySize && ` · ${selectedOrg.companySize}`}
                  {selectedOrg.avgRating !== null && ` · ★ ${selectedOrg.avgRating}/5 (${selectedOrg.reviewCount} reviews)`}
                </div>
              </div>
            </div>
            <button className="btn btn-ghost" onClick={() => setSelectedOrgId(null)}>Close Details ✕</button>
          </div>

          <p style={{ margin: 0 }}>{selectedOrg.overview || 'No description provided.'}</p>

          <div className="grid-2 small">
            <div>
              <strong>Physical Address:</strong> {selectedOrg.address}<br />
              <strong>Town / Region:</strong> {[selectedOrg.city, selectedOrg.region].filter(Boolean).join(', ') || 'Ghana'}<br />
              {selectedOrg.digitalAddress && <><strong>Digital Address:</strong> <span className="mono">{selectedOrg.digitalAddress}</span></>}
            </div>
            <div>
              <strong>Phone:</strong> {selectedOrg.phone || '—'}<br />
              <strong>Email:</strong> {selectedOrg.officialEmail || '—'}<br />
              {selectedOrg.hrContactName && <><strong>HR Contact:</strong> {selectedOrg.hrContactName} ({selectedOrg.hrDesignation})<br /></>}
              {selectedOrg.website && <><strong>Website:</strong> <a href={selectedOrg.website} target="_blank" rel="noreferrer">{selectedOrg.website}</a></>}
            </div>
          </div>

          {selectedOrg.internshipAreas?.length > 0 && (
            <div className="row" style={{ gap: '.35rem' }}>
              <span className="small muted"><strong>Internship Areas:</strong></span>
              {selectedOrg.internshipAreas.map((a) => <span key={a} className="chip">{a}</span>)}
            </div>
          )}

          <div className="stack" style={{ gap: '.5rem', borderTop: '1px solid var(--line)', paddingTop: '.85rem' }}>
            <h3 style={{ margin: 0 }}>Available Internship Opportunities ({selectedOrg.vacancies.length})</h3>
            {selectedOrg.vacancies.length === 0 ? (
              <p className="muted small">No open opportunities right now.</p>
            ) : (
              selectedOrg.vacancies.map((v) => (
                <div key={v.id} className="row" style={{ justifyContent: 'space-between', padding: '.65rem', border: '1px solid var(--line)', borderRadius: 10 }}>
                  <div>
                    <strong>{v.title}</strong>
                    <div className="small muted">{v.departmentName} · {v.slotsLeft} slot(s) left</div>
                  </div>
                  <Link href={`/student/apply/${v.id}`} className="btn btn-primary">Apply Now →</Link>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {orgs === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 140 }} />)}

      {orgs !== null && visible.length === 0 && (
        <div className="empty card">
          <h3>No published organizations match your filters</h3>
          <p>Organizations appear here automatically as soon as HR publishes their profile.</p>
        </div>
      )}

      <div className="features" style={{ marginTop: 0 }}>
        {visible.map((org) => (
          <article key={org.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: '.7rem', alignItems: 'center' }}>
                {org.logoUrl ? (
                  <img src={org.logoUrl} alt={org.name} width={44} height={44} style={{ borderRadius: 10, objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: 44, height: 44, borderRadius: 10, background: 'var(--brand-soft)', color: 'var(--brand)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>
                    {org.name.charAt(0)}
                  </div>
                )}
                <div>
                  <h3 style={{ margin: 0 }}>{org.name}</h3>
                  <div className="hint">{org.industry}</div>
                </div>
              </div>
              <span className="badge ok">{org.totalSlotsAvailable} slot(s)</span>
            </div>

            <p className="small muted" style={{ margin: 0 }}>
              {org.overview ? (org.overview.length > 130 ? org.overview.slice(0, 130) + '…' : org.overview) : 'Registered internship provider'}
            </p>

            <div className="small">
              📍 {org.address}{org.city ? `, ${org.city}` : ''}{org.region ? ` (${org.region})` : ''}
              {org.phone && <div className="hint">📞 {org.phone}</div>}
            </div>

            <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto' }}>
              <button className="btn" onClick={() => setSelectedOrgId(org.id)}>
                View Opportunities ({org.vacancies.length})
              </button>
              {org.lat !== null && org.lng !== null && (
                <Link href="/student/map" className="btn btn-ghost">🗺 On Map</Link>
              )}
            </div>
          </article>
        ))}
      </div>

      {orgs && orgs.length > limit && (
        <div style={{ textAlign: 'center' }}>
          <button className="btn" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
            Load More Organizations ({orgs.length - limit} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
