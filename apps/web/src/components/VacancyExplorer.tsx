'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/client';
import type { Organization } from '@/components/map/LeafletIndustryMap';

// Dynamically load Leaflet map on client-side only (prevents window SSR errors)
const LeafletIndustryMap = dynamic(
  () => import('@/components/map/LeafletIndustryMap'),
  {
    ssr: false,
    loading: () => (
      <div
        className="skeleton"
        style={{ width: '100%', minHeight: 480, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <span className="muted">Loading free interactive map (OpenStreetMap)…</span>
      </div>
    ),
  },
);

type LatLng = { lat: number; lng: number };
const DEFAULT_GHANA_CENTER: LatLng = { lat: 5.6037, lng: -0.187 }; // Accra, Ghana

export function VacancyExplorer() {
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [center, setCenter] = useState<LatLng>(DEFAULT_GHANA_CENTER);
  const [pinned, setPinned] = useState(false);
  const [radius, setRadius] = useState(50);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState('ALL');
  const [categories, setCategories] = useState<string[]>([]);
  const [organizations, setOrganizations] = useState<Organization[] | null>(null);
  const [error, setError] = useState('');
  const [geoMsg, setGeoMsg] = useState('');
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [tab, setTab] = useState<'map' | 'list'>('map');

  // Place search state
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);

  // Automatically request browser geolocation on mount
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(loc);
          setCenter(loc);
          setPinned(true);
          setGeoMsg('📍 Centered on your current GPS location.');
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGeoMsg('Location access permission was denied. You can search any town in Ghana or tap the map to set your position.');
          } else {
            setGeoMsg('Unable to retrieve current location. Use the search box or tap the map to position yourself.');
          }
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
      );
    }
  }, []);

  const selectedOrg = useMemo(
    () => organizations?.find((o) => o.id === selectedOrgId) ?? null,
    [organizations, selectedOrgId],
  );

  const fetchOrganizations = useCallback(async () => {
    setOrganizations(null);
    setError('');
    const params = new URLSearchParams({ radiusKm: String(radius) });
    if (pinned) {
      params.set('lat', String(center.lat));
      params.set('lng', String(center.lng));
    }
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    if (selectedIndustry && selectedIndustry !== 'ALL') {
      params.set('industry', selectedIndustry);
    }

    try {
      const data = await api<{ organizations: Organization[]; categories: string[] }>(
        `/api/organizations?${params.toString()}`,
      );
      setOrganizations(data.organizations);
      if (data.categories?.length) {
        setCategories(data.categories);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load organizations from database');
      setOrganizations([]);
    }
  }, [center, pinned, radius, searchQuery, selectedIndustry]);

  useEffect(() => {
    const timer = setTimeout(fetchOrganizations, 300);
    return () => clearTimeout(timer);
  }, [fetchOrganizations]);

  function returnToMyLocation() {
    setGeoMsg('');
    if (userLocation) {
      setCenter(userLocation);
      setPinned(true);
      setGeoMsg('📍 Centered back on your current GPS location.');
      return;
    }

    if (!('geolocation' in navigator)) {
      setGeoMsg('Geolocation is not supported by your browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(loc);
        setCenter(loc);
        setPinned(true);
        setGeoMsg('📍 Centered on your current GPS location.');
      },
      (err) => {
        setGeoMsg(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied in your browser settings.'
            : 'Unable to retrieve location. Search a town or click the map.',
        );
      },
    );
  }

  // Free OpenStreetMap place search
  async function handlePlaceSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!placeQuery.trim() || placeQuery.trim().length < 2) return;
    setSearchingPlace(true);
    setGeoMsg('');

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(placeQuery.trim() + ', Ghana')}&limit=1`,
        { headers: { 'Accept-Language': 'en' } },
      );
      const data = await res.json();
      if (data && data[0]) {
        const loc = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
        setCenter(loc);
        setPinned(true);
        setGeoMsg(`📍 Located ${data[0].display_name.split(',')[0]} on map.`);
      } else {
        setGeoMsg('Could not find that town. Try another landmark or region in Ghana.');
      }
    } catch {
      setGeoMsg('Search service busy. You can click on the map directly to position yourself.');
    } finally {
      setSearchingPlace(false);
    }
  }

  function getDirectionsUrl(org: Organization) {
    const origin = pinned ? `${center.lat},${center.lng}` : '';
    const destination = `${org.lat},${org.lng}`;
    return origin
      ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.replace(',', '%2C')}%3B${destination.replace(',', '%2C')}`
      : `https://www.openstreetmap.org/search?query=${encodeURIComponent(org.name + ' ' + org.address)}`;
  }

  const listPane = (
    <section aria-label="Organizations and Industries" aria-live="polite" className="stack">
      {organizations === null &&
        [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 160 }} aria-hidden />)}
      {error && <div className="alert error" role="alert">{error}</div>}
      {organizations?.length === 0 && !error && (
        <div className="empty card">
          <h3>No organizations found in this area</h3>
          <p>Try widening the search radius, clearing industry filters, or searching another town.</p>
          <button
            className="btn btn-primary"
            onClick={() => {
              setRadius(200);
              setSearchQuery('');
              setSelectedIndustry('ALL');
            }}
          >
            Widen Search Area (200 km)
          </button>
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
              border: isSelected ? '2px solid var(--brand)' : '1px solid var(--border)',
              background: isSelected ? 'var(--brand-soft, #f0fdf4)' : 'inherit',
            }}
            onClick={() => {
              setSelectedOrgId(org.id);
              setCenter({ lat: org.lat, lng: org.lng });
              setTab('map');
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="row" style={{ gap: '.5rem', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{org.name}</h3>
                  <span className="badge ok" style={{ fontSize: '.75rem' }}>✓ Verified</span>
                </div>
                <div className="muted small" style={{ margin: '.2rem 0' }}>
                  Industry: <strong>{org.industry}</strong>
                </div>
              </div>
              {org.distanceKm !== null && (
                <span className="badge" style={{ fontWeight: 600 }}>
                  📍 {org.distanceKm} km away
                </span>
              )}
            </div>

            <p className="small" style={{ margin: '.4rem 0' }}>
              <strong>Address:</strong> {org.address} · <span className="mono">{org.digitalAddress}</span>
              {org.phone && (
                <> · <strong>Tel:</strong> <a href={`tel:${org.phone}`}>{org.phone}</a></>
              )}
            </p>

            {org.overview && (
              <p className="small muted" style={{ margin: '.2rem 0 .5rem', lineClamp: 2 }}>
                {org.overview}
              </p>
            )}

            {/* Opportunities section */}
            <div style={{ marginTop: '.5rem', borderTop: '1px solid var(--border)', paddingTop: '.5rem' }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="small">
                  <strong>Available Opportunities:</strong> {org.vacancies.length} role(s) ({org.totalSlotsAvailable} total slots)
                </span>
                <a
                  className="btn btn-ghost small"
                  href={getDirectionsUrl(org)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                >
                  🗺 Get Directions (OSM) ↗
                </a>
              </div>

              {org.vacancies.length > 0 && (
                <div className="stack" style={{ gap: '.4rem', marginTop: '.4rem' }}>
                  {org.vacancies.map((v) => (
                    <div
                      key={v.id}
                      className="row"
                      style={{
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'var(--card-bg, #fff)',
                        padding: '.4rem .6rem',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div>
                        <strong>{v.title}</strong>
                        <div className="muted small">{v.departmentName} · {v.slotsLeft} slot(s) left</div>
                      </div>
                      <Link
                        href={`/student/apply/${v.id}`}
                        className="btn btn-primary small"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Apply (Upload Letter) →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );

  return (
    <div className="stack">
      {/* Search and Filter Control Bar */}
      <div className="card stack">
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={returnToMyLocation}>
            📍 Return to My Location
          </button>

          <label className="row small" style={{ alignItems: 'center' }}>
            Radius:
            <select
              className="input"
              style={{ width: 'auto' }}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              aria-label="Search radius"
            >
              {[10, 25, 50, 100, 200, 500].map((r) => (
                <option key={r} value={r}>{r} km</option>
              ))}
            </select>
          </label>

          <label className="row small" style={{ alignItems: 'center' }}>
            Industry:
            <select
              className="input"
              style={{ width: 'auto', minWidth: 140 }}
              value={selectedIndustry}
              onChange={(e) => setSelectedIndustry(e.target.value)}
              aria-label="Filter by industry"
            >
              <option value="ALL">All Industries</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>

          <input
            className="input"
            style={{ flex: 1, minWidth: 160 }}
            placeholder="Search organizations or skills..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search organizations"
            maxLength={100}
          />
        </div>

        {/* Free Town / Landmark Geocoding Search */}
        <form onSubmit={handlePlaceSearch} className="row" style={{ gap: '.4rem' }}>
          <input
            className="input"
            style={{ flex: 1 }}
            placeholder="🔍 Search town or region in Ghana (e.g. Kumasi, Osu, Takoradi, Tamale)..."
            value={placeQuery}
            onChange={(e) => setPlaceQuery(e.target.value)}
          />
          <button type="submit" className="btn" disabled={searchingPlace}>
            {searchingPlace ? 'Locating…' : 'Locate Town'}
          </button>
        </form>

        {geoMsg && <div className="alert info" role="status">{geoMsg}</div>}
        {!pinned && (
          <p className="hint" style={{ margin: 0 }}>
            Showing verified internship organizations across Ghana. Tap the map or search a town to position yourself and calculate distances.
          </p>
        )}
      </div>

      {/* Tabs for Mobile View */}
      <div className="tabs" role="tablist" aria-label="View toggle">
        <button
          role="tab"
          aria-selected={tab === 'map'}
          className={`btn ${tab === 'map' ? 'btn-primary' : ''}`}
          onClick={() => setTab('map')}
        >
          🗺 Interactive Map (OpenStreetMap)
        </button>
        <button
          role="tab"
          aria-selected={tab === 'list'}
          className={`btn ${tab === 'list' ? 'btn-primary' : ''}`}
          onClick={() => setTab('list')}
        >
          🏢 Nearby Industries ({organizations?.length ?? '…'})
        </button>
      </div>

      {/* Main Explorer View */}
      <div className="explorer">
        {/* Organizations List Pane */}
        <div data-hidden={tab === 'map'} id="list-pane">
          {listPane}
        </div>

        {/* Map Pane with Leaflet & OpenStreetMap */}
        <div className="stack" data-hidden={tab === 'list'} id="map-pane">
          <div style={{ minHeight: 480, height: '560px', width: '100%' }}>
            <LeafletIndustryMap
              center={center}
              userLocation={pinned ? center : null}
              organizations={organizations || []}
              selectedOrgId={selectedOrgId}
              onSelectOrg={(id) => setSelectedOrgId(id)}
              onLocationPick={(loc) => {
                setCenter(loc);
                setPinned(true);
                setGeoMsg('📍 Search center moved to selected map location.');
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
