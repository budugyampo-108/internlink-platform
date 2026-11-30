'use client';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

type LatLng = { lat: number; lng: number };

interface LeafletLocationPickerProps {
  initialPosition: LatLng;
  onChange: (loc: LatLng) => void;
}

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
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [initialPosition.lat, initialPosition.lng],
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const pickerIcon = L.divIcon({
      className: 'picker-pin',
      html: `<div style="
        background: #16a34a;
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

    marker.bindTooltip('<strong>Drag to your exact building</strong>', {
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

  // Update map when initialPosition changes externally (e.g. from preset or GPS)
  useEffect(() => {
    if (mapInstanceRef.current && markerRef.current) {
      markerRef.current.setLatLng([initialPosition.lat, initialPosition.lng]);
      mapInstanceRef.current.flyTo([initialPosition.lat, initialPosition.lng], 14, { duration: 0.5 });
    }
  }, [initialPosition.lat, initialPosition.lng]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim() || searchQuery.trim().length < 2) return;
    setSearching(true);
    setSearchError('');

    try {
      // Free OpenStreetMap Nominatim Search (respecting usage policy)
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery.trim() + ', Ghana')}&limit=1`,
        {
          headers: {
            'Accept-Language': 'en',
          },
        },
      );
      const data = await res.json();
      if (data && data[0]) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        onChange({ lat, lng });
        if (mapInstanceRef.current && markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
          mapInstanceRef.current.flyTo([lat, lng], 15, { duration: 0.8 });
        }
      } else {
        setSearchError('Location not found. Try another town, street name, or landmark.');
      }
    } catch {
      setSearchError('Search service temporarily unavailable. You can drag the pin on the map directly.');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="stack" style={{ gap: '.5rem' }}>
      <form onSubmit={handleSearch} className="row" style={{ gap: '.4rem' }}>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder="🔍 Search town, street or landmark in Ghana (e.g. Ridge, Spintex, Kumasi Adum)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button type="submit" className="btn" disabled={searching}>
          {searching ? 'Locating…' : 'Search Location'}
        </button>
      </form>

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
        💡 Tip: Click anywhere on the map or drag the green pin to position your organization’s exact office building.
      </span>
    </div>
  );
}
