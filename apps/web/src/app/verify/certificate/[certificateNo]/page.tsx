import { prisma } from '@/lib/db';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ certificateNo: string }> };

export async function generateMetadata({ params }: Props) {
  const { certificateNo } = await params;
  return { title: `Verify Certificate ${decodeURIComponent(certificateNo)} | InternLink` };
}

export default async function VerifyCertificatePage({ params }: Props) {
  const { certificateNo: raw } = await params;
  const certificateNo = decodeURIComponent(raw || '').trim();
  if (!certificateNo) notFound();

  const cert = await prisma.certificate.findUnique({
    where: { certificateNo },
    select: {
      id: true,
      certificateNo: true,
      duration: true,
      completionDate: true,
      issuedAt: true,
      issuedByName: true,
      status: true,
      student: { select: { fullName: true } },
      company: { select: { name: true } },
    },
  });

  if (!cert) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 640, width: '100%', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 28 }}>
          <p style={{ margin: 0, color: '#b91c1c', fontWeight: 700 }}>Certificate not found</p>
          <h1 style={{ margin: '8px 0 0', fontSize: 28, color: '#0f172a' }}>Unable to verify certificate</h1>
          <p style={{ color: '#475569', lineHeight: 1.7 }}>No InternLink certificate record matches <strong>{certificateNo}</strong>. Confirm the certificate number/QR code and try again.</p>
        </div>
      </main>
    );
  }

  const valid = cert.status === 'VALID';
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 720, width: '100%', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 28, boxShadow: '0 8px 30px rgba(15,23,42,.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div>
            <p style={{ margin: 0, color: '#4338ca', fontWeight: 800, letterSpacing: '.02em' }}>InternLink Certificate Verification</p>
            <h1 style={{ margin: '8px 0 0', fontSize: 30, color: '#0f172a' }}>{valid ? 'Certificate Verified' : 'Certificate Revoked'}</h1>
            <p style={{ margin: '8px 0 0', color: '#475569', lineHeight: 1.7 }}>
              {valid
                ? 'This certificate exists in the InternLink database and was officially issued by the authorized HR officer for the organization below.'
                : 'This certificate exists in the InternLink database but has been marked as revoked by the issuing organization.'}
            </p>
          </div>
          <div style={{ padding: '10px 14px', borderRadius: 999, fontWeight: 800, background: valid ? '#ecfdf5' : '#fef2f2', color: valid ? '#166534' : '#b91c1c', border: `1px solid ${valid ? '#bbf7d0' : '#fecaca'}` }}>
            {valid ? 'VALID' : 'REVOKED'}
          </div>
        </div>

        <dl style={{ marginTop: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          {[
            ['Certificate ID', cert.certificateNo],
            ['Student Name', cert.student.fullName],
            ['Organization', cert.company.name],
            ['Internship Period', cert.duration],
            ['Completion Date', new Date(cert.completionDate).toDateString()],
            ['Issue Date', new Date(cert.issuedAt).toDateString()],
            ['Issued By (HR)', cert.issuedByName],
            ['Status', valid ? 'Valid' : 'Revoked'],
          ].map(([label, value]) => (
            <div key={label} style={{ padding: 14, border: '1px solid #e2e8f0', borderRadius: 12, background: '#fcfcfd' }}>
              <dt style={{ fontSize: 12, color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</dt>
              <dd style={{ margin: '6px 0 0', color: '#0f172a', fontWeight: 600, lineHeight: 1.5, wordBreak: 'break-word' }}>{value}</dd>
            </div>
          ))}
        </dl>

        <p style={{ marginTop: 20, fontSize: 13, color: '#64748b', lineHeight: 1.7 }}>
          For privacy, only certificate verification details are shown. If you need further confirmation, contact the issuing organization directly.
        </p>
      </div>
    </main>
  );
}
