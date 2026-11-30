import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import '@/styles/globals.css';
import { brandIconsMetadata } from '@/lib/brandIcons';
import { RootProviders } from '@/providers/RootProviders';

const inter = Inter({ subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: {
    default: 'OrderNow Admin',
    template: '%s | OrderNow Admin',
  },
  description: 'Panel de superadministración de OrderNow.',
  applicationName: 'OrderNow Admin',
  icons: brandIconsMetadata(),
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#0C0B10',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={inter.className}>
        <RootProviders>{children}</RootProviders>
      </body>
    </html>
  );
}
