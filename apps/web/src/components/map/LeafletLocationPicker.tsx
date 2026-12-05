'use client';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { DEFAULT_TILE_ATTRIBUTION, DEFAULT_TILE_URL } from '@internlink/shared';

type LatLng = { lat: number; lng: number };

interface LeafletLocationPickerProps {
  initialPosition: LatLng;
  onChange: (loc: LatLng) => void;
}

const TILE_URL = process.env.NEXT_PUBLIC_OSM_TILE_URL || DEFAULT_TILE_URL;

export default function LeafletLocationPicker({
  initialPosition,
  onChange,
}: LeafletLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [initialPosition.lat, initialPosition.lng],
      zoom: 13,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer(TILE_URL, {
      attribution: DEFAULT_TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const pickerIcon = L.divIcon({
      className: 'picker-pin',
      html: `<div style="
        background: #047857;
        color: white;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 3px solid white;
        box-shadow: 0 3px 10px rgba(0,0,0,0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;
        cursor: grab;
      ">🏢</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 36],
    });

    const marker = L.marker([initialPosition.lat, initialPosition.lng], {
      icon: pickerIcon,
      draggable: true,
    }).addTo(map);

    marker.bindTooltip('<strong>Drag or click map to set office location</strong>', {
      permanent: true,
      direction: 'top',
      offset: [0, -32],
    });

    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      onChange({ lat: pos.lat, lng: pos.lng });
    });

    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapInstanceRef.current && markerRef.current) {
      markerRef.current.setLatLng([initialPosition.lat, initialPosition.lng]);
      mapInstanceRef.current.flyTo([initialPosition.lat, initialPosition.lng], 14, { duration: 0.5 });
    }
  }, [initialPosition.lat, initialPosition.lng]);

  async function handleSearch() {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) return;
    setSearching(true);
    setSearchError('');

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery.trim() + ', Ghana')}&limit=1`,
        { headers: { 'Accept-Language': 'en' } },
      );
      const data = await res.json();
      if (data && data[0]) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        onChange({ lat, lng });
      } else {
        setSearchError('Location not found. Click directly on the map or drag the green pin.');
      }
    } catch {
      setSearchError('Address lookup temporarily unavailable. Please click the map directly.');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="stack" style={{ gap: '.5rem' }}>
      <div className="row" style={{ gap: '.4rem' }}>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder="🔍 Search street, town or landmark in Ghana (e.g. Sowutuom, Ridge, Kumasi Adum)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearch();
            }
          }}
        />
        <button type="button" className="btn" disabled={searching} onClick={handleSearch}>
          {searching ? 'Locating…' : 'Search Address'}
        </button>
      </div>

      {searchError && <div className="alert warn small" role="alert">{searchError}</div>}

      <div
        ref={mapContainerRef}
        style={{
          width: '100%',
          height: '320px',
          borderRadius: '8px',
          overflow: 'hidden',
          border: '1px solid var(--border, #e2e8f0)',
          zIndex: 1,
        }}
      />
      <span className="hint">
        💡 Click anywhere on the map or drag the green pin to set your exact physical office coordinates (no paid map keys required).
      </span>
    </div>
  );
}
