import type { Metadata, Viewport } from 'next';
import { PwaProvider } from '@/components/PwaManager';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Student Internship Portal — Pentecost University & Industry Hub', template: '%s · Internship Portal' },
  description: 'Student Internship and Industrial Attachment Management System connecting students and organizations across Ghana.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Internship Portal',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/icons/favicon-32.png'],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#4338ca',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only">Skip to content</a>
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
