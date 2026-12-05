import Link from 'next/link';

export const metadata = { title: 'Offline — Student Internship Portal' };

export default function OfflinePage() {
  return (
    <main id="main" className="container" style={{ maxWidth: 560, padding: '4rem 1rem', textAlign: 'center' }}>
      <div className="card stack">
        <div style={{ fontSize: '2.5rem' }} aria-hidden>📡</div>
        <h1 style={{ fontSize: '1.6rem' }}>You are currently offline</h1>
        <p className="muted">
          The Student Internship Portal application shell is installed, but viewing live organizations, submitting applications, and database updates require an active internet connection.
        </p>
        <p className="small muted">
          Any unsaved weekly report drafts on your device are preserved locally and can be submitted once connectivity returns.
        </p>
        <div>
          <Link href="/" className="btn btn-primary">Retry Connection</Link>
        </div>
      </div>
    </main>
  );
}
