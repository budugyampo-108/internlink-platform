'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { DEFAULT_TILE_ATTRIBUTION, DEFAULT_TILE_URL } from '@internlink/shared';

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
  logoUrl: string | null;
  overview: string;
  industry: string;
  address: string;
  region: string;
  city: string;
  digitalAddress: string;
  officialEmail: string;
  phone: string;
  website: string | null;
  companySize: string;
  internshipAreas: string[];
  hrContactName: string;
  hrDesignation: string;
  lat: number | null;
  lng: number | null;
  verificationStatus: string;
  publicationStatus: string;
  distanceKm: number | null;
  totalSlotsAvailable: number;
  avgRating: number | null;
  reviewCount: number;
  vacancies: Opportunity[];
};

type LatLng = { lat: number; lng: number };

interface LeafletIndustryMapProps {
  center: LatLng;
  organizations: Organization[];
  selectedOrgId: string | null;
  onSelectOrg: (id: string) => void;
}

const TILE_URL = process.env.NEXT_PUBLIC_OSM_TILE_URL || DEFAULT_TILE_URL;

export default function LeafletIndustryMap({
  center,
  organizations,
  selectedOrgId,
  onSelectOrg,
}: LeafletIndustryMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const orgMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lng],
      zoom: 7,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer(TILE_URL, {
      attribution: DEFAULT_TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    mapInstanceRef.current.flyTo([center.lat, center.lng], 12, { duration: 0.7 });
  }, [center.lat, center.lng]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    orgMarkersRef.current.forEach((marker) => marker.remove());
    orgMarkersRef.current.clear();

    organizations.forEach((org) => {
      if (org.lat === null || org.lng === null) return;
      const isSelected = org.id === selectedOrgId;

      const orgIcon = L.divIcon({
        className: 'custom-org-marker',
        html: `<div style="
          background: ${isSelected ? '#047857' : '#4338ca'};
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
          <span>${org.name.slice(0, 16)}${org.name.length > 16 ? '…' : ''}</span>
          ${org.totalSlotsAvailable > 0 ? `<span style="background: rgba(255,255,255,0.25); border-radius: 8px; padding: 1px 5px; font-size: 10px;">${org.totalSlotsAvailable}</span>` : ''}
        </div>`,
        iconSize: [130, 28],
        iconAnchor: [65, 28],
      });

      const marker = L.marker([org.lat, org.lng], { icon: orgIcon }).addTo(map);

      const osmMapUrl = `https://www.openstreetmap.org/?mlat=${org.lat}&mlon=${org.lng}#map=16/${org.lat}/${org.lng}`;

      const popupContent = document.createElement('div');
      popupContent.style.maxWidth = '270px';
      popupContent.style.padding = '4px';
      popupContent.innerHTML = `
        <div style="font-weight: 700; font-size: 14px; margin-bottom: 2px; color: #0f172a;">
          ${org.name}
          <span style="color: #047857; font-size: 11px; margin-left: 4px;">✓ Published</span>
        </div>
        <div style="font-size: 12px; color: #64748b; margin-bottom: 4px;">${org.industry}</div>
        <div style="font-size: 11px; color: #334155; margin-bottom: 4px;">
          📍 ${org.address}${org.city ? `, ${org.city}` : ''}${org.region ? ` (${org.region})` : ''}
        </div>
        ${org.phone ? `<div style="font-size: 11px; margin-bottom: 4px;">📞 <a href="tel:${org.phone}">${org.phone}</a></div>` : ''}
        <div style="font-size: 11px; margin-bottom: 8px;">
          Open Positions: <strong>${org.totalSlotsAvailable} slot(s)</strong> (${org.vacancies.length} role(s))
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <a href="/student/directory?org=${org.id}" style="
            display: inline-block;
            padding: 4px 8px;
            background: #eef2ff;
            border-radius: 4px;
            font-size: 11px;
            text-decoration: none;
            color: #4338ca;
            font-weight: 600;
          ">View Profile</a>
          <a href="${osmMapUrl}" target="_blank" rel="noopener noreferrer" style="
            display: inline-block;
            padding: 4px 8px;
            background: #f1f5f9;
            border-radius: 4px;
            font-size: 11px;
            text-decoration: none;
            color: #1e293b;
            font-weight: 600;
          ">OpenStreetMap ↗</a>
          ${org.vacancies[0] ? `<a href="/student/apply/${org.vacancies[0].id}" style="
            display: inline-block;
            padding: 4px 8px;
            background: #047857;
            border-radius: 4px;
            font-size: 11px;
            text-decoration: none;
            color: #ffffff;
            font-weight: 600;
          ">Apply →</a>` : ''}
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => onSelectOrg(org.id));
      if (isSelected) marker.openPopup();

      orgMarkersRef.current.set(org.id, marker);
    });
  }, [organizations, selectedOrgId]);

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
