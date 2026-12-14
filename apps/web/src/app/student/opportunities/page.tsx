'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { GHANA_REGIONS } from '@internlink/shared';
import { api, fmtDate } from '@/lib/client';

type Vacancy = {
  id: string;
  title: string;
  description: string;
  requiredSkills: string[];
  eligiblePrograms: string[];
  duration: string;
  requirements: string;
  deadline: string | null;
  locationText: string;
  slotsLeft: number;
  availableFrom: string;
  availableTo: string;
  departmentName: string;
  companyId: string;
  companyName: string;
  companyLogoUrl: string | null;
  companyIndustry: string;
  address: string;
  city: string;
  region: string;
};

export default function StudentOpportunitiesPage() {
  const [items, setItems] = useState<Vacancy[] | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('ALL');
  const [program, setProgram] = useState('');
  const [region, setRegion] = useState('ALL');
  const [city, setCity] = useState('');
  const [error, setError] = useState('');

  const loadSaved = useCallback(async () => {
    try {
      const res = await api<{ saved: { vacancyId: string }[] }>('/api/student/saved-vacancies');
      setSavedIds(new Set(res.saved.map((s) => s.vacancyId)));
    } catch {
      // ignore
    }
  }, []);

  const load = useCallback(async () => {
    setError('');
    const p = new URLSearchParams({ limit: '60' });
    if (q.trim()) p.set('q', q.trim());
    if (industry !== 'ALL') p.set('industry', industry);
    if (program.trim()) p.set('program', program.trim());
    if (region !== 'ALL') p.set('region', region);
    if (city.trim()) p.set('city', city.trim());

    try {
      const res = await api<{ vacancies: Vacancy[] }>(`/api/vacancies?${p.toString()}`);
      setItems(res.vacancies);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load opportunities');
      setItems([]);
    }
  }, [q, industry, program, region, city]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  async function toggleSave(vacancyId: string) {
    try {
      const res = await api<{ saved: boolean }>('/api/student/saved-vacancies', {
        method: 'POST',
        json: { vacancyId },
      });
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (res.saved) next.add(vacancyId);
        else next.delete(vacancyId);
        return next;
      });
    } catch {
      // ignore
    }
  }

  const industries = Array.from(new Set((items ?? []).map((v) => v.companyIndustry).filter(Boolean))).sort();
  const visible = (items ?? []).filter((v) => !showSavedOnly || savedIds.has(v.id));

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0 }}>Internship Opportunities</h1>
          <p className="muted small" style={{ margin: '.2rem 0 0' }}>
            Browse active, non-expired internship openings from published organizations.
          </p>
        </div>
        <button
          type="button"
          className={`btn ${showSavedOnly ? 'btn-primary' : ''}`}
          onClick={() => setShowSavedOnly((s) => !s)}
        >
          {showSavedOnly ? `★ Saved (${savedIds.size})` : `☆ Saved (${savedIds.size})`}
        </button>
      </div>

      {/* Filters */}
      <div className="card stack">
        <div className="row">
          <input
            className="input"
            style={{ flex: 2, minWidth: 180 }}
            placeholder="Search by role title, organization, or department..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <input
            className="input"
            style={{ flex: 1.5, minWidth: 160 }}
            placeholder="Filter by programme (e.g. IT, Accounting)..."
            value={program}
            onChange={(e) => setProgram(e.target.value)}
          />
        </div>
        <div className="row">
          <select className="input" style={{ flex: 1 }} value={industry} onChange={(e) => setIndustry(e.target.value)}>
            <option value="ALL">All Industries</option>
            {industries.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
          </select>
          <select className="input" style={{ flex: 1 }} value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="ALL">All Regions</option>
            {GHANA_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="Town or city..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {items === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}

      {items !== null && visible.length === 0 && (
        <div className="empty card">
          <h3>No matching opportunities found</h3>
          <p>Adjust your search filters or browse the Organization Directory.</p>
          <Link href="/student/directory" className="btn btn-primary">Browse Organization Directory</Link>
        </div>
      )}

      {visible.map((v) => {
        const isSaved = savedIds.has(v.id);
        return (
          <article key={v.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{v.title}</h2>
                <div className="small muted">
                  <strong>{v.companyName}</strong> ({v.companyIndustry}) · Department: {v.departmentName}
                </div>
                <div className="small muted">
                  📍 {v.locationText || [v.city, v.region].filter(Boolean).join(', ') || v.address}
                  {v.duration && <> · ⏱ Duration: {v.duration}</>}
                </div>
              </div>
              <div className="row" style={{ gap: '.4rem' }}>
                <span className="badge ok">{v.slotsLeft} position(s) left</span>
                {v.deadline && <span className="badge warn">Deadline: {fmtDate(v.deadline)}</span>}
              </div>
            </div>

            <p className="small" style={{ margin: 0 }}>{v.description}</p>
            {v.requirements && (
              <p className="small muted" style={{ margin: 0 }}>
                <strong>Requirements:</strong> {v.requirements}
              </p>
            )}

            <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
              {v.eligiblePrograms.map((p) => <span key={p} className="chip">Programme: {p}</span>)}
              {v.requiredSkills.map((sk) => <span key={sk} className="chip">{sk}</span>)}
            </div>

            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="hint">Attachment window: {fmtDate(v.availableFrom)} – {fmtDate(v.availableTo)}</span>
              <div className="row" style={{ gap: '.5rem' }}>
                <button type="button" className="btn" onClick={() => toggleSave(v.id)}>
                  {isSaved ? '★ Saved' : '☆ Save'}
                </button>
                <Link href={`/student/directory?org=${v.companyId}`} className="btn">Organization Profile</Link>
                <Link href={`/student/apply/${v.id}`} className="btn btn-primary">Apply (Upload Intro Letter)</Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
