'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { GHANA_REGIONS, computeCompanyCompletion } from '@internlink/shared';
import { api, ApiError } from '@/lib/client';

// Dynamically load Leaflet picker client-side only (prevents window SSR errors)
const LeafletLocationPicker = dynamic(
  () => import('@/components/map/LeafletLocationPicker'),
  {
    ssr: false,
    loading: () => (
      <div
        className="skeleton"
        style={{ height: 320, width: '100%', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <span className="muted">Loading free map location picker (OpenStreetMap)...</span>
      </div>
    ),
  },
);

type Company = {
  id: string;
  name: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  stampUrl: string | null;
  overview: string | null;
  industry: string;
  culture: string | null;
  address: string | null;
  region: string | null;
  city: string | null;
  digitalAddress: string | null;
  officialEmail: string | null;
  phone: string | null;
  hrContactName: string | null;
  hrDesignation: string | null;
  internshipAreas: string[];
  lat: number | null;
  lng: number | null;
  verificationStatus?: string;
  website: string | null;
  linkedin: string | null;
  twitter: string | null;
  publicationStatus?: string;
};

type LatLng = { lat: number; lng: number };
const DEFAULT_CENTER: LatLng = { lat: 5.6037, lng: -0.187 }; // Accra

export default function CompanyProfilePage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [overview, setOverview] = useState('');
  const [culture, setCulture] = useState('');
  const [address, setAddress] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [digitalAddress, setDigitalAddress] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hrContactName, setHrContactName] = useState('');
  const [hrDesignation, setHrDesignation] = useState('');
  const [internshipAreas, setInternshipAreas] = useState('');
  const [lat, setLat] = useState<number | ''>('');
  const [lng, setLng] = useState<number | ''>('');
  const [verificationStatus, setVerificationStatus] = useState('VERIFIED');
  const [website, setWebsite] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [signatureUrl, setSignatureUrl] = useState('');
  const [stampUrl, setStampUrl] = useState('');
  const [publicationStatus, setPublicationStatus] = useState('DRAFT');

  const [mapCenter, setMapCenter] = useState<LatLng>(DEFAULT_CENTER);

  useEffect(() => {
    api<{ company: Company | null }>('/api/company')
      .then((r) => {
        if (r.company) {
          const c = r.company;
          setName(c.name || '');
          setIndustry(c.industry || '');
          setOverview(c.overview || '');
          setCulture(c.culture || '');
          setAddress(c.address || '');
          setRegion(c.region || '');
          setCity(c.city || '');
          setDigitalAddress(c.digitalAddress || '');
          setOfficialEmail(c.officialEmail || '');
          setPhone(c.phone || '');
          setHrContactName(c.hrContactName || '');
          setHrDesignation(c.hrDesignation || '');
          setInternshipAreas((c.internshipAreas || []).join(', '));
          setLat(c.lat ?? '');
          setLng(c.lng ?? '');
          setVerificationStatus(c.verificationStatus || 'VERIFIED');
          setWebsite(c.website || '');
          setLogoUrl(c.logoUrl || '');
          setSignatureUrl(c.signatureUrl || '');
          setStampUrl(c.stampUrl || '');
          setPublicationStatus(c.publicationStatus || 'DRAFT');
          if (c.lat && c.lng) {
            setMapCenter({ lat: c.lat, lng: c.lng });
          }
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const areasList = useMemo(
    () => internshipAreas.split(',').map((s) => s.trim()).filter(Boolean),
    [internshipAreas],
  );

  const completeness = useMemo(
    () =>
      computeCompanyCompletion({
        name,
        overview,
        industry,
        address,
        region,
        city,
        officialEmail,
        phone,
        hrContactName,
        hrDesignation,
        internshipAreas: areasList,
        lat: lat === '' ? null : Number(lat),
        lng: lng === '' ? null : Number(lng),
        logoUrl,
        website,
      }),
    [name, overview, industry, address, region, city, officialEmail, phone, hrContactName, hrDesignation, areasList, lat, lng, logoUrl, website],
  );

  function setCoordinates(newLat: number, newLng: number) {
    const roundedLat = Number(newLat.toFixed(6));
    const roundedLng = Number(newLng.toFixed(6));
    setLat(roundedLat);
    setLng(roundedLng);
    setMapCenter({ lat: roundedLat, lng: roundedLng });
  }

  function detectLocation() {
    if (!('geolocation' in navigator)) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordinates(pos.coords.latitude, pos.coords.longitude);
        setSuccess('Coordinates updated from your current device GPS location.');
      },
      () => setError('Could not get current location. You can drag the pin on the map instead.'),
    );
  }

  function setPreset(presetLat: number, presetLng: number, label: string) {
    setCoordinates(presetLat, presetLng);
    setSuccess(`Location coordinates set to ${label}.`);
  }

  async function uploadAsset(file: File, kind: 'COMPANY_LOGO' | 'COMPANY_SIGNATURE' | 'COMPANY_STAMP') {
    if (file.size > 4 * 1024 * 1024) { setError('File must be under 4 MB.'); return; }
    setBusy(true); setError(''); setSuccess('');
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('kind', kind);
      const res = await api<{ document: { downloadUrl: string } }>('/api/uploads', { method: 'POST', form });
      if (kind === 'COMPANY_LOGO') setLogoUrl(res.document.downloadUrl);
      if (kind === 'COMPANY_SIGNATURE') setSignatureUrl(res.document.downloadUrl);
      if (kind === 'COMPANY_STAMP') setStampUrl(res.document.downloadUrl);
      setSuccess('File uploaded. Click "Save Profile & Location to Database" to apply it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally { setBusy(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');

    if (lat === '' || lng === '') {
      setError('Latitude and longitude coordinates are required so students can locate you on the map.');
      setBusy(false);
      return;
    }

    try {
      await api('/api/company', {
        method: 'PUT',
        json: {
          name,
          industry,
          overview: overview || '',
          culture: culture || '',
          address,
          region,
          city,
          digitalAddress: digitalAddress.toUpperCase().trim(),
          officialEmail: officialEmail.trim().toLowerCase(),
          phone: phone.trim(),
          hrContactName: hrContactName.trim(),
          hrDesignation: hrDesignation.trim(),
          internshipAreas: areasList,
          lat: Number(lat),
          lng: Number(lng),
          website: website ? (website.startsWith('http') ? website : `https://${website}`) : undefined,
          logoUrl: logoUrl || null,
          signatureUrl: signatureUrl || null,
          stampUrl: stampUrl || null,
          photoDocIds: [],
        },
      });
      setSuccess('Organization profile saved. Your completion status has been updated automatically.');
      // refresh server-calculated status
      const r = await api<{ company: Company | null; completeness?: { isComplete: boolean } }>('/api/company');
      if (r.company?.publicationStatus) setPublicationStatus(r.company.publicationStatus);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.fields?.[0]?.message || err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Could not save profile');
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="stack" aria-busy="true">
        <div className="skeleton" style={{ height: 40, width: 240 }} />
        <div className="skeleton" style={{ height: 300 }} />
      </div>
    );
  }

  const isLocationConfigured = lat !== '' && lng !== '' && address && digitalAddress && phone;
  const currentPin: LatLng = lat !== '' && lng !== '' ? { lat: Number(lat), lng: Number(lng) } : mapCenter;

  return (
    <div className="stack" style={{ maxWidth: 860, margin: '0 auto' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', margin: 0 }}>Organization Profile &amp; Location</h1>
          <p className="muted" style={{ margin: '.2rem 0' }}>
            Complete your organization details so your profile can be published and students can find and apply to your opportunities.
          </p>
        </div>
        <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
          <span className="badge ok">Verified Provider</span>
          <span className={`badge ${completeness.isComplete ? 'ok' : 'warn'}`}>{completeness.isComplete ? 'Profile complete' : `Profile ${completeness.percentage}% complete`}</span>
        </div>
      </div>

      <section className="card stack">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <strong>Profile completion</strong>
            <p className="small muted" style={{ margin: '.2rem 0 0' }}>
              Status: <strong>{publicationStatus}</strong>. You can save changes at any time; publishing is available once required fields are complete.
            </p>
          </div>
          <div className="small muted">{completeness.completedCount}/{completeness.totalCount} fields complete</div>
        </div>
        <div className="progress-bar" role="progressbar" aria-valuenow={completeness.percentage} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${completeness.percentage}%` }} />
        </div>
        {!completeness.isComplete && (
          <div className="alert warn" role="status">
            <strong>Missing required information (needed before publishing):</strong>
            <ul style={{ margin: '.4rem 0 0', paddingLeft: '1.2rem' }}>
              {completeness.missingFields.map((f) => <li key={f.key}>{f.label}</li>)}
            </ul>
          </div>
        )}
        {completeness.isComplete && (
          <div className="alert ok" role="status">
            All required profile fields are complete. You can publish your organization from the <a href="/company/review">Profile Review &amp; Publish</a> page.
          </div>
        )}
      </section>

      {!isLocationConfigured && (
        <div className="alert warn" role="alert">
          <strong>Location required:</strong> Please fill in your physical address, region/city, GhanaPost GPS / digital address, and set your location on the map below.
        </div>
      )}

      {success && <div className="alert ok" role="status">{success}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}

      <form onSubmit={submit} className="card stack">
        <h2 style={{ fontSize: '1.2rem' }}>Organization Details</h2>
        <div className="field">
          <label htmlFor="name">Organization Name *</label>
          <input id="name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="industry">Industry Category *</label>
            <input
              id="industry"
              className="input"
              required
              placeholder="e.g. Technology, Banking & Finance, Healthcare, Engineering"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="officialEmail">Official Email Address *</label>
            <input
              id="officialEmail"
              className="input"
              type="email"
              required
              placeholder="e.g. hr@company.com"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="phone">Official Contact Phone Number *</label>
            <input
              id="phone"
              className="input"
              required
              placeholder="e.g. +233 24 123 4567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="website">Website (optional)</label>
            <input id="website" className="input" type="url" placeholder="https://example.com" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
        </div>

        <h2 style={{ fontSize: '1.2rem', marginTop: '.5rem' }}>HR Contact Person</h2>
        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="hrContactName">HR Contact Person&apos;s Name *</label>
            <input
              id="hrContactName"
              className="input"
              required
              placeholder="e.g. Ama Mensah"
              value={hrContactName}
              onChange={(e) => setHrContactName(e.target.value)}
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="hrDesignation">HR Designation / Job Title *</label>
            <input
              id="hrDesignation"
              className="input"
              required
              placeholder="e.g. HR Manager"
              value={hrDesignation}
              onChange={(e) => setHrDesignation(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="internshipAreas">Internship Areas Offered * (comma-separated)</label>
          <input
            id="internshipAreas"
            className="input"
            required
            placeholder="e.g. Software Development, Accounting, Marketing, Human Resource, Data Analysis"
            value={internshipAreas}
            onChange={(e) => setInternshipAreas(e.target.value)}
          />
          <span className="hint">List the departments/areas where students can be attached. This is required before publishing.</span>
        </div>

        <h2 style={{ fontSize: '1.2rem', marginTop: '1rem' }}>Location Management</h2>
        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="region">Region *</label>
            <select id="region" className="input" required value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">Select region...</option>
              {GHANA_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="city">Town / City *</label>
            <input
              id="city"
              className="input"
              required
              placeholder="e.g. Accra, Kumasi, Takoradi"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="address">Physical Street Address *</label>
          <input
            id="address"
            className="input"
            required
            placeholder="e.g. 14 Independence Avenue, Ridge, Accra"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="digitalAddress">GhanaPost GPS Digital Address (optional)</label>
          <input
            id="digitalAddress"
            className="input"
            placeholder="e.g. GA-543-1234"
            value={digitalAddress}
            onChange={(e) => setDigitalAddress(e.target.value)}
          />
          <span className="hint">Use format like GA-123-4567 when available.</span>
        </div>

        {/* Free Leaflet & OpenStreetMap Location Picker */}
        <div id="location-map" style={{ marginTop: '.5rem' }}>
          <label style={{ fontWeight: 600, display: 'block', marginBottom: '.3rem' }}>
            Interactive Map Location Picker (OpenStreetMap) *
          </label>
          <LeafletLocationPicker
            initialPosition={currentPin}
            onChange={(loc) => setCoordinates(loc.lat, loc.lng)}
          />
        </div>

        <div className="row" style={{ alignItems: 'flex-start', marginTop: '.5rem' }}>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="lat">Latitude (auto from map) *</label>
            <input
              id="lat"
              className="input"
              type="number"
              step="0.000001"
              required
              placeholder="e.g. 5.603700"
              value={lat}
              onChange={(e) => setLat(e.target.value === '' ? '' : Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="lng">Longitude (auto from map) *</label>
            <input
              id="lng"
              className="input"
              type="number"
              step="0.000001"
              required
              placeholder="e.g. -0.187000"
              value={lng}
              onChange={(e) => setLng(e.target.value === '' ? '' : Number(e.target.value))}
            />
          </div>
        </div>

        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={detectLocation}>Use Current Device GPS</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPreset(5.6037, -0.187, 'Accra Central')}>Preset: Accra</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPreset(6.6885, -1.6244, 'Kumasi')}>Preset: Kumasi</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPreset(4.8987, -1.7583, 'Takoradi')}>Preset: Takoradi</button>
        </div>

        <h2 style={{ fontSize: '1.2rem', marginTop: '1rem' }}>Organization Profile &amp; Culture</h2>
        <div className="field">
          <label htmlFor="overview">Organization Description / Overview *</label>
          <textarea id="overview" className="input" rows={4} minLength={15} maxLength={2000} placeholder="Describe what your organization does and what interns can expect." value={overview} onChange={(e) => setOverview(e.target.value)} />
          <span className="hint">Minimum 15 characters. This appears on the public organization profile.</span>
        </div>

        <div className="field">
          <label htmlFor="culture">Workplace Culture (optional)</label>
          <textarea id="culture" className="input" rows={2} maxLength={1500} placeholder="What should interns expect about your work environment?" value={culture} onChange={(e) => setCulture(e.target.value)} />
        </div>

        <h2 style={{ fontSize: '1.2rem', marginTop: '1rem' }}>Certificate Settings</h2>
        <p className="small muted" style={{ marginTop: '-.25rem' }}>
          Upload your organization logo, authorized signature, and official stamp. These appear on issued internship completion certificates.
          Use PNG images with transparent background for signature/stamp for best results.
        </p>
        <div className="grid-3" style={{ alignItems: 'start' }}>
          <div className="field">
            <label htmlFor="logoUpload">Organization logo</label>
            {logoUrl ? <img src={logoUrl} alt="Organization logo" style={{ width: 96, height: 96, objectFit: 'contain', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', padding: 6 }} /> : <div className="muted small">No logo uploaded</div>}
            <input id="logoUpload" className="input" type="file" accept=".png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], 'COMPANY_LOGO')} />
          </div>
          <div className="field">
            <label htmlFor="sigUpload">HR / authorized signature (transparent PNG)</label>
            {signatureUrl ? <img src={signatureUrl} alt="Signature preview" style={{ width: 180, height: 72, objectFit: 'contain', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', padding: 6 }} /> : <div className="muted small">No signature uploaded</div>}
            <input id="sigUpload" className="input" type="file" accept=".png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], 'COMPANY_SIGNATURE')} />
          </div>
          <div className="field">
            <label htmlFor="stampUpload">Organization stamp (transparent PNG)</label>
            {stampUrl ? <img src={stampUrl} alt="Stamp preview" style={{ width: 110, height: 110, objectFit: 'contain', border: '1px solid var(--line)', borderRadius: 12, background: '#fff', padding: 6 }} /> : <div className="muted small">No stamp uploaded</div>}
            <input id="stampUpload" className="input" type="file" accept=".png,.jpg,.jpeg" onChange={(e) => e.target.files?.[0] && uploadAsset(e.target.files[0], 'COMPANY_STAMP')} />
          </div>
        </div>

        <button className="btn btn-primary btn-lg" style={{ width: '100%', marginTop: '1rem' }} disabled={busy}>
          {busy ? 'Saving...' : 'Save Profile & Location to Database'}
        </button>
      </form>
    </div>
  );
}
