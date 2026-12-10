import Link from 'next/link';
import { AuthForm } from '@/components/AuthForm';

export const metadata = { title: 'Create account' };

export default function RegisterPage() {
  return (
    <main id="main" className="container">
      <p style={{ paddingTop: '1.5rem' }}>
        <Link href="/" className="brand">
          <img src="/pu-logo.jpg" alt="Pentecost University logo" style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1px solid #e5e7eb', background: '#fff' }} />
          <span className="brand-name">
            <span className="brand-name-main">InternLink</span>
            <span className="brand-name-sub">Pentecost University</span>
          </span>
        </Link>
      </p>
      <AuthForm mode="register" />
    </main>
  );
}
