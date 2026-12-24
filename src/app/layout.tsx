import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/latin-400.css';
import '@fontsource/bricolage-grotesque/latin-600.css';
import '@fontsource/bricolage-grotesque/latin-800.css';
import '@fontsource/bricolage-grotesque/vietnamese-400.css';
import '@fontsource/bricolage-grotesque/vietnamese-600.css';
import '@fontsource/bricolage-grotesque/vietnamese-800.css';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource/dm-mono/latin-500.css';
import './app.css';

const description =
  'An inventory for electronic parts. Search by part number, see which drawer it is in and how many are left.';
export const metadata: Metadata = {
  metadataBase: new URL('https://treasuretrove-tau.vercel.app'),
  title: {
    default: 'TreasureTrove, an inventory for electronic parts',
    template: '%s · TreasureTrove',
  },
  description,
  openGraph: { title: 'TreasureTrove', description, images: ['/share.png'], type: 'website' },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#f5f2e8', viewportFit: 'cover' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
