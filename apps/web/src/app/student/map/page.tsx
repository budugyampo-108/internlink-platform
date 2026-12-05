import { VacancyExplorer } from '@/components/VacancyExplorer';

export const metadata = { title: 'Map / Discover Organizations' };

export default function StudentMapPage() {
  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Find Industries Near Me (OpenStreetMap)</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Explore published internship organizations across Ghana using free OpenStreetMap &amp; Leaflet.js.
        </p>
      </div>
      <VacancyExplorer />
    </div>
  );
}
