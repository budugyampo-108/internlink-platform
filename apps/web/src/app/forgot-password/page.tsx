import { Suspense } from 'react';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';

export const metadata = { title: 'Forgot password' };

export default function ForgotPasswordPage() {
  return (
    <main id="main">
      <Suspense>
        <ForgotPasswordForm />
      </Suspense>
    </main>
  );
}
