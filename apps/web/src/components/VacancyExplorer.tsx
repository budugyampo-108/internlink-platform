'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GHANA_REGIONS } from '@internlink/shared';
import { api } from '@/lib/client';
import type { Organization } from '@/components/map/LeafletIndustryMap';

const LeafletIndustryMap = dynamic(
  () => import('@/components/map/LeafletIndustryMap'),
  {
    ssr: false,
    loading: () => (
      <div
        className="skeleton"
        style={{ width: '100%', minHeight: 480, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <span className="muted">Loading interactive OpenStreetMap…</span>
      </div>
    ),
  },
);

type LatLng = { lat: number; lng: number };
const DEFAULT_GHANA_CENTER: LatLng = { lat: 5.6037, lng: -0.187 }; // Accra, Ghana

export function VacancyExplorer() {
  const [center, setCenter] = useState<LatLng>(DEFAULT_GHANA_CENTER);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('ALL');
  const [selectedRegion, setSelectedRegion] = useState('ALL');
  const [cityQuery, setCityQuery] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [organizations, setOrganizations] = useState<Organization[] | null>(null);
  const [error, setError] = useState('');
  const [placeMsg, setPlaceMsg] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [tab, setTab] = useState<'map' | 'list'>('map');
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);

  const selectedOrg = useMemo(
    () => organizations?.find((o) => o.id === selectedOrgId) ?? null,
    [organizations, selectedOrgId],
  );

  const fetchOrganizations = useCallback(async () => {
    setOrganizations(null);
    setError('');
    const params = new URLSearchParams({ mapOnly: 'true' });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedIndustry !== 'ALL') params.set('industry', selectedIndustry);
    if (selectedRegion !== 'ALL') params.set('region', selectedRegion);
    if (cityQuery.trim()) params.set('city', cityQuery.trim());

    try {
      const data = await api<{ organizations: Organization[]; categories: string[] }>(
        `/api/organizations?${params.toString()}`,
      );
      setOrganizations(data.organizations);
      if (data.categories?.length) setCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load published organizations');
      setOrganizations([]);
    }
  }, [searchQuery, selectedIndustry, selectedRegion, cityQuery]);

  useEffect(() => {
    const timer = setTimeout(fetchOrganizations, 300);
    return () => clearTimeout(timer);
  }, [fetchOrganizations]);

  async function handlePlaceSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!placeQuery.trim() || placeQuery.trim().length < 2) return;
    setSearchingPlace(true);
    setPlaceMsg('');

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(placeQuery.trim() + ', Ghana')}&limit=1`,
        { headers: { 'Accept-Language': 'en' } },
      );
      const data = await res.json();
      if (data && data[0]) {
        setCenter({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
        setPlaceMsg(`Map centered on ${data[0].display_name.split(',')[0]}.`);
      } else {
        setPlaceMsg('Location not found. Try a Ghanaian city, town, or landmark.');
      }
    } catch {
      setPlaceMsg('Place search temporarily unavailable.');
    } finally {
      setSearchingPlace(false);
    }
  }

  const listPane = (
    <section aria-label="Published Organizations on Map" aria-live="polite" className="stack">
      {organizations === null &&
        [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 150 }} aria-hidden />)}
      {error && <div className="alert error" role="alert">{error}</div>}
      {organizations?.length === 0 && !error && (
        <div className="empty card">
          <h3>No matching published organizations on map</h3>
          <p>Try clearing filters or browsing the full text-based Organization Directory.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button
              className="btn"
              onClick={() => {
                setSearchQuery('');
                setSelectedIndustry('ALL');
                setSelectedRegion('ALL');
                setCityQuery('');
              }}
            >
              Reset Filters
            </button>
            <Link href="/student/directory" className="btn btn-primary">Open Organization Directory</Link>
          </div>
        </div>
      )}

      {organizations?.map((org) => {
        const isSelected = org.id === selectedOrgId;
        return (
          <article
            key={org.id}
            className="vac card"
            style={{
              cursor: 'pointer',
              border: isSelected ? '2px solid var(--brand)' : '1px solid var(--line)',
              background: isSelected ? 'var(--brand-soft)' : '#fff',
            }}
            onClick={() => {
              setSelectedOrgId(org.id);
              if (org.lat !== null && org.lng !== null) {
                setCenter({ lat: org.lat, lng: org.lng });
              }
              setTab('map');
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0 }}>{org.name}</h3>
                <div className="muted small">{org.industry}</div>
              </div>
              <span className="badge ok">✓ Published</span>
            </div>

            <p className="small" style={{ margin: '.4rem 0' }}>
              📍 {org.address}{org.city ? `, ${org.city}` : ''}{org.region ? ` · ${org.region}` : ''}
            </p>

            <div className="row" style={{ justifyContent: 'space-between', marginTop: '.5rem' }}>
              <span className="small">
                <strong>{org.vacancies.length}</strong> open role(s) ({org.totalSlotsAvailable} slots)
              </span>
              <div className="row" style={{ gap: '.4rem' }}>
                <Link
                  href={`/student/directory?org=${org.id}`}
                  className="btn"
                  onClick={(e) => e.stopPropagation()}
                >
                  Details
                </Link>
                {org.vacancies[0] && (
                  <Link
                    href={`/student/apply/${org.vacancies[0].id}`}
                    className="btn btn-primary"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Apply →
                  </Link>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 180 }}
            placeholder="Search organization name, address or keywords..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <select
            className="input"
            style={{ flex: 1, minWidth: 140 }}
            value={selectedIndustry}
            onChange={(e) => setSelectedIndustry(e.target.value)}
            aria-label="Filter by industry"
          >
            <option value="ALL">All Industries</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            className="input"
            style={{ flex: 1, minWidth: 140 }}
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            aria-label="Filter by region"
          >
            <option value="ALL">All Regions</option>
            {GHANA_REGIONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            className="input"
            style={{ flex: 1, minWidth: 130 }}
            placeholder="Town / City..."
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
          />
        </div>

        <form onSubmit={handlePlaceSearch} className="row" style={{ gap: '.4rem' }}>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="🔍 Jump map to a town or city in Ghana (e.g. Sowutuom, Kumasi, Takoradi)..."
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
          />
          <button type="submit" className="btn" disabled={searchingPlace}>
            {searchingPlace ? 'Searching…' : 'Center Map'}
          </button>
          <Link href="/student/directory" className="btn">Open Text Directory →</Link>
        </form>

        {placeMsg && <div className="alert info" role="status">{placeMsg}</div>}
      </div>

      <div className="tabs" role="tablist" aria-label="View toggle">
        <button
          role="tab"
          aria-selected={tab === 'map'}
          className={`btn ${tab === 'map' ? 'btn-primary' : ''}`}
          onClick={() => setTab('map')}
        >
          🗺 Interactive Map
        </button>
        <button
          role="tab"
          aria-selected={tab === 'list'}
          className={`btn ${tab === 'list' ? 'btn-primary' : ''}`}
          onClick={() => setTab('list')}
        >
          🏢 Map Organizations ({organizations?.length ?? '…'})
        </button>
      </div>

      <div className="explorer">
        <div data-hidden={tab === 'map'} id="list-pane">{listPane}</div>
        <div className="stack" data-hidden={tab === 'list'} id="map-pane">
          <div style={{ minHeight: 480, height: '560px', width: '100%' }}>
            <LeafletIndustryMap
              center={center}
              organizations={organizations || []}
              selectedOrgId={selectedOrgId}
              onSelectOrg={(id) => setSelectedOrgId(id)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
