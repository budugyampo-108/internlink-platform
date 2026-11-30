'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';

type Opportunity = {
  id: string;
  title: string;
  departmentName: string;
  slotsLeft: number;
  requiredSkills: string[];
  availableFrom: string;
  availableTo: string;
};

export type Organization = {
  id: string;
  name: string;
  overview: string;
  industry: string;
  address: string;
  digitalAddress: string;
  phone: string;
  website: string | null;
  lat: number;
  lng: number;
  verificationStatus: string;
  distanceKm: number | null;
  totalSlotsAvailable: number;
  vacancies: Opportunity[];
};

type LatLng = { lat: number; lng: number };

interface LeafletIndustryMapProps {
  center: LatLng;
  userLocation: LatLng | null;
  organizations: Organization[];
  selectedOrgId: string | null;
  onSelectOrg: (id: string) => void;
  onLocationPick?: (loc: LatLng) => void;
}

export default function LeafletIndustryMap({
  center,
  userLocation,
  organizations,
  selectedOrgId,
  onSelectOrg,
  onLocationPick,
}: LeafletIndustryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const orgMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lng],
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    // OpenStreetMap free tile layer with required attribution
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e) => {
      onLocationPick?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update center smoothly
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([center.lat, center.lng], 13, { duration: 0.8 });
  }, [center.lat, center.lng]);

  // Update Student Location Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation) {
      const studentIcon = L.divIcon({
        className: 'custom-student-marker',
        html: `<div style="
          background: #2563eb;
          color: white;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          border: 3px solid white;
          box-shadow: 0 2px 8px rgba(0,0,0,0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 16px;
          cursor: pointer;
        " title="Your current location">📍</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 34],
      });

      const marker = L.marker([userLocation.lat, userLocation.lng], {
        icon: studentIcon,
        draggable: true,
      }).addTo(map);

      marker.bindTooltip('<strong>You Are Here</strong><br />(Drag to update your search center)', {
        offset: [0, -28],
      });

      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        onLocationPick?.({ lat: pos.lat, lng: pos.lng });
      });

      userMarkerRef.current = marker;
    }
  }, [userLocation]);

  // Update Organization Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Remove existing org markers
    orgMarkersRef.current.forEach((marker) => marker.remove());
    orgMarkersRef.current.clear();

    organizations.forEach((org) => {
      const isSelected = org.id === selectedOrgId;

      const orgIcon = L.divIcon({
        className: 'custom-org-marker',
        html: `<div style="
          background: ${isSelected ? '#16a34a' : '#4338ca'};
          color: white;
          padding: 4px 8px;
          border-radius: 16px;
          border: 2px solid white;
          box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          font-size: 11px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 4px;
          white-space: nowrap;
          cursor: pointer;
        ">
          <span>🏢</span>
          <span>${org.name.slice(0, 15)}${org.name.length > 15 ? '…' : ''}</span>
          ${org.totalSlotsAvailable > 0 ? `<span style="background: rgba(255,255,255,0.25); border-radius: 8px; padding: 1px 5px; font-size: 10px;">${org.totalSlotsAvailable}</span>` : ''}
        </div>`,
        iconSize: [120, 28],
        iconAnchor: [60, 28],
      });

      const marker = L.marker([org.lat, org.lng], { icon: orgIcon }).addTo(map);

      const openStreetMapUrl = userLocation
        ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${userLocation.lat}%2C${userLocation.lng}%3B${org.lat}%2C${org.lng}`
        : `https://www.openstreetmap.org/search?query=${encodeURIComponent(org.name + ' ' + org.address)}`;

      const googleMapsUrl = userLocation
        ? `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${org.lat},${org.lng}`
        : `https://www.google.com/maps/search/?api=1&query=${org.lat},${org.lng}`;

      const popupContent = document.createElement('div');
      popupContent.style.maxWidth = '260px';
      popupContent.style.padding = '4px';
      popupContent.innerHTML = `
        <div style="font-weight: 700; font-size: 14px; margin-bottom: 2px; color: #0f172a;">
          ${org.name}
          <span style="color: #16a34a; font-size: 11px; margin-left: 4px;">✓ Verified</span>
        </div>
        <div style="font-size: 12px; color: #64748b; margin-bottom: 4px;">${org.industry}</div>
        <div style="font-size: 11px; color: #334155; margin-bottom: 4px;">📍 ${org.address} · <span style="font-family: monospace;">${org.digitalAddress}</span></div>
        ${org.phone ? `<div style="font-size: 11px; margin-bottom: 4px;">📞 <a href="tel:${org.phone}">${org.phone}</a></div>` : ''}
        ${org.distanceKm !== null ? `<div style="font-size: 12px; font-weight: 600; color: #2563eb; margin-bottom: 6px;">📍 ${org.distanceKm} km away</div>` : ''}
        <div style="font-size: 11px; margin-bottom: 8px;">
          Slots: <strong>${org.totalSlotsAvailable} available</strong> (${org.vacancies.length} role(s))
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <a href="${googleMapsUrl}" target="_blank" rel="noopener noreferrer" style="
            display: inline-block;
            padding: 4px 8px;
            background: #f1f5f9;
            border-radius: 4px;
            font-size: 11px;
            text-decoration: none;
            color: #1e293b;
            font-weight: 600;
          ">🗺 Get Directions</a>
          ${org.vacancies[0] ? `<a href="/student/apply/${org.vacancies[0].id}" style="
            display: inline-block;
            padding: 4px 8px;
            background: #16a34a;
            border-radius: 4px;
            font-size: 11px;
            text-decoration: none;
            color: #ffffff;
            font-weight: 600;
          ">Apply Now →</a>` : ''}
        </div>
      `;

      marker.bindPopup(popupContent);

      marker.on('click', () => {
        onSelectOrg(org.id);
      });

      if (isSelected) {
        marker.openPopup();
      }

      orgMarkersRef.current.set(org.id, marker);
    });
  }, [organizations, selectedOrgId, userLocation]);

  return (
    <div
      ref={mapContainerRef}
      style={{
        width: '100%',
        minHeight: '480px',
        height: '100%',
        borderRadius: '12px',
        overflow: 'hidden',
        border: '1px solid var(--border, #e2e8f0)',
        zIndex: 1,
      }}
    />
  );
}
