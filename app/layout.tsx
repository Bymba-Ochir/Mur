import { headers } from 'next/headers';
import NonceStyleRegistry from '../components/StyleRegistry';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Inter, JetBrains_Mono, Montserrat } from 'next/font/google';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { FeedbackProvider } from '../components/FeedbackButton';
import InstallPrompt from '../components/InstallPrompt';
import Onboarding from '../components/Onboarding';
import PageTransition from '../components/PageTransition';
import { ToastProvider } from '../components/Toast';
import DocumentLanguage from '../components/DocumentLanguage';
import { LanguageProvider } from '../lib/i18n';
import { AuthProvider } from '../lib/AuthProvider';
import AnalyticsProvider from '../components/AnalyticsProvider';
import { getQPayDonationConfig } from '../lib/qpay';
import { SITE_URL, siteBrandMetadata, websiteStructuredData } from '../lib/siteMetadata';
import './globals.css';

// «Ө», «Ү» are in cyrillic-ext. These two parts load first, so Mongolian text never changes shape after it appears;
// Latin letters and digits follow as soon as the page needs them.
const inter = Inter({ subsets: ['cyrillic', 'cyrillic-ext'], variable: '--font-body', display: 'swap' });
// Unbounded-ийн Ө/Ү кирилл glyph хэт өвөрмөц харагддаг тул гарчигт
// кирилл бүрэн дэмждэг, уншигдахуйц Montserrat ашиглана.
const montserrat = Montserrat({ subsets: ['cyrillic', 'cyrillic-ext'], variable: '--font-display', display: 'swap' });
// Only small counters use this font, so it waits until one is on the page.
const jetBrainsMono = JetBrains_Mono({ subsets: ['latin', 'cyrillic'], variable: '--font-mono', display: 'swap', preload: false });

export const metadata: Metadata = {
  ...siteBrandMetadata,
  metadataBase: new URL(SITE_URL),
  keywords: ['алдсан нохой', 'алдсан муур', 'олдсон нохой', 'олдсон муур', 'Улаанбаатар тэжээвэр амьтан', 'алдсан амьтан'],
  manifest: '/manifest.json',
  verification: { google: 'U9uX6mECTK3qOk3T2v7q-yoQcNeNtatSKve6Tk8yFAA' },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Off until asked for: a new visitor should not meet a request for money first.
  const donationsVisible = process.env.DONATIONS_VISIBLE === 'true';
  const iban = process.env.DONATION_IBAN?.trim();
  const bank = process.env.DONATION_BANK?.trim();
  const bankTransfer = donationsVisible && iban && bank ? { iban, bank } : undefined;
  const nonce = (await headers()).get('x-nonce') ?? '';
  return (
    <html lang="mn" suppressHydrationWarning>
      <head>
        <meta property="csp-nonce" content={nonce} />
        <script type="application/ld+json" nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData()).replace(/</g, '\\u003c') }} />
        <script nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                var system = window.matchMedia('(prefers-color-scheme: dark)');
                function apply() {
                  var saved = null;
                  try { saved = localStorage.getItem('mur-theme'); } catch (e) {}
                  var theme = saved === 'dark' || saved === 'light' ? saved : system.matches ? 'dark' : 'light';
                  document.documentElement.setAttribute('data-theme', theme);
                }
                apply();
                system.addEventListener('change', apply);
                // No saved session and no sign-in on its way: account pages can show the sign-in message at once.
                try {
                  var signedIn = Object.keys(localStorage).some(function(key) { return /^sb-.+-auth-token$/.test(key); });
                  if (!signedIn && !/[?&#](code|access_token)=/.test(location.href)) document.documentElement.setAttribute('data-guest', '');
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className={`${inter.variable} ${montserrat.variable} ${jetBrainsMono.variable}`}>
        <NonceStyleRegistry nonce={nonce}>
          <AuthProvider>
            <LanguageProvider>
              <DocumentLanguage />
              <ToastProvider>
                <FeedbackProvider>
                  <Navbar />
                  <main id="main-content"><PageTransition>{children}</PageTransition></main>
                  <InstallPrompt />
                  <AnalyticsProvider />
                  <Footer bankTransfer={bankTransfer} donationsEnabled={donationsVisible && getQPayDonationConfig() !== null} />
                </FeedbackProvider>
                <Onboarding />
              </ToastProvider>
            </LanguageProvider>
          </AuthProvider>
        </NonceStyleRegistry>
      </body>
    </html>
  );
}
