"use client";
import Link from 'next/link';

export function StudentIntroLetter() {
  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <div>
        <h1 style={{ margin: 0 }}>Introductory Letter</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Your official introductory letter is issued by Pentecost University (not generated in this app).
        </p>
      </div>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem', margin: 0 }}>How to get your introductory letter</h2>
        <ol className="small" style={{ lineHeight: 1.9, paddingLeft: '1.2rem', margin: 0 }}>
          <li>Obtain your introductory letter <strong>physically</strong> from Pentecost University, or through your <strong>official school email</strong>.</li>
          <li>Save the issued letter as a PDF (or clear image/document) on your device.</li>
          <li>When applying for an internship opportunity, <strong>upload that issued introductory letter</strong> in the application form.</li>
        </ol>
        <div className="alert info" role="note">
          <strong>Important:</strong> The introductory letter upload is mandatory before an internship application can be submitted. Applications without an introductory letter will not be accepted.
        </div>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Apply with your letter</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Browse published internship opportunities and upload your issued introductory letter during the application process. HR will be able to view and download the letter you upload.
        </p>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <Link href="/student/opportunities" className="btn btn-primary">Browse Internship Opportunities</Link>
          <Link href="/student/applications" className="btn">My Applications</Link>
        </div>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.1rem', margin: 0 }}>Accepted file formats</h2>
        <p className="small muted" style={{ margin: 0 }}>PDF, DOCX, PNG, or JPG (max 4 MB). PDF is recommended.</p>
      </section>
    </div>
  );
}
