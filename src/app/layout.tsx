'use client';
import { ReactNode, useEffect } from 'react';
import Script from 'next/script';
import './globals.css';
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import { usePathname } from 'next/navigation';
import Menubar from './dashboard/menubar/page';
import { DashboardProvider } from '../context/DashboardProvider';
import ToastProvider from '../components/common/ToastProvider';
import { AudioProvider } from '../context/AudioProvider';
import { trackPageView } from '../lib/tealiumTracking';

import { getOrFetchUserCountry } from '../utils/geo';

export default function RootLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';

  const hideNavbarOnRoutes = ['/auth/login', '/auth/verification'];
  const shouldShowNavbar = !hideNavbarOnRoutes.includes(pathname);

  // Initialize user country on app open & load Tealium for ZA only. ZA, and a first visit
  // whose country isn't known yet, load it straight away as before multi-country support.
  useEffect(() => {
    const isZA = (country: string | null) => {
      const normCountry = (country || '').toLowerCase().trim();
      return normCountry === 'za' || normCountry === 'south africa';
    };

    const loadTealium = () => {
      if (document.getElementById('tealium-utag-script')) return;
      (window as any).utag_cfg_ovrd = (window as any).utag_cfg_ovrd || {};
      (window as any).utag_cfg_ovrd.noview = true;
      (window as any).utag_data = (window as any).utag_data || {
        page_name: '',
        page_type: '',
        page_title: '',
        page_url: '',
      };

      const script = document.createElement('script');
      script.id = 'tealium-utag-script';
      script.src = 'https://tags.tiqcdn.com/utag/vodafone/za-storystream/prod/utag.js';
      script.async = true;
      document.head.appendChild(script);
    };

    const cachedCountry = localStorage.getItem('country');
    if (!cachedCountry || isZA(cachedCountry)) loadTealium();

    getOrFetchUserCountry().then((country) => {
      if (isZA(country)) loadTealium();
    });
  }, []);

  // Track page view on route change
  useEffect(() => {
    const isLoggedIn = localStorage.getItem("isLoggedIn") === "true";
    // Wait for Tealium to load (max 5 seconds)
    let attempts = 0;
    const maxAttempts = 50;

    const checkTealium = setInterval(() => {
      attempts++;

      if (typeof window !== 'undefined' && window.utag && typeof window.utag.view === 'function') {
        clearInterval(checkTealium);


        const loginData = JSON.parse(localStorage.getItem("loginData") || "{}");
        const userId = loginData.profile?.userId?.toString();
        const userType = loginData.profile?.vip === 1 ? 'paid' : 'free';
        const loyaltyPoints = loginData.profile?.loyaltyPoints?.toString();
        const loyaltyRedeemed = loginData.profile?.loyaltyRedeemed?.toString();

        trackPageView({
          pathname,
          isLoggedIn: isLoggedIn,
          userId: userId,
          loyaltyPoints: loyaltyPoints,
          loyaltyRedeemed: loyaltyRedeemed,
          subscriptionData: isLoggedIn ? { user_type: userType } : {}
        });
      }

      // Stop trying after max attempts
      if (attempts >= maxAttempts) {
        clearInterval(checkTealium);
        console.warn('⚠️ Tealium failed to load after retries');
      }
    }, 100);

    // Cleanup
    return () => clearInterval(checkTealium);
  }, [pathname]);

  return (
    <html lang="en">
      <head>
        {/* 🔹 StoryStream Meta Tags */}
        <meta charSet="UTF-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <title>StoryStream: Audio Books & Shows</title>
        <meta
          name="description"
          content="Discover a world of immersive audio experiences with StoryStream. Stream audio shows, audiobooks, podcasts, and much more. Available on iOS and Android."
        />
        <meta
          name="keywords"
          content="storystream, audio shows, audiobooks, podcasts, streaming audio, iOS, Android"
        />
        <meta name="author" content="StoryStream" />
        <link rel="canonical" href="https://www.storystream.mobi" />
        <meta name="robots" content="index, follow" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, user-scalable=no"
        />

        {/* Favicons */}
        <link rel="icon" type="image/png" sizes="32x32" href="/images/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/images/favicon-16x16.png" />
        <link rel="icon" href="/images/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/images/apple-touch-icon.png" />
        <link rel="manifest" href="/images/site.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/images/android-chrome-192x192.png" />
        <link rel="icon" type="image/png" sizes="512x512" href="/images/android-chrome-512x512.png" />

        {/* Apple */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="StoryStream" />

        {/* OG Tags */}
        <meta property="og:type" content="website" />
        <meta property="og:title" content="StoryStream: Audio Books & Shows" />
        <meta
          property="og:description"
          content="Discover immersive audio experiences. Stream audiobooks, podcasts, and shows."
        />
        <meta property="og:url" content="https://www.storystream.mobi" />
        <meta property="og:image" content="https://www.storystream.mobi/images/og-image.png" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="StoryStream: Audio Books & Shows" />
        <meta name="twitter:description" content="Discover immersive audio experiences." />
        <meta name="twitter:image" content="https://www.storystream.mobi/images/og-image.png" />
      </head>

      <body>
        {/* Initial utag_data formulation */}
        <Script id="utag-data-init" strategy="beforeInteractive">
          {`
            var utag_data = {
              "page_name": "",
              "page_type": "",
              "page_title": "",
              "page_url": ""
            };
          `}
        </Script>

        {/* Tealium Config - Set noview: true to handle views manually, and enforce secure SameSite cookies */}
        <Script id="utag-config" strategy="beforeInteractive">
          {`
            window.utag_cfg_ovrd = window.utag_cfg_ovrd || {};
            window.utag_cfg_ovrd.noview = true;
            window.utag_cfg_ovrd.cookie_secure = true;
            window.utag_cfg_ovrd.cookie_samesite = "Lax";
          `}
        </Script>

        <DashboardProvider>
          <AudioProvider>
            <main
              style={{ backgroundColor: '#FFFFFF' }}
              className={`flex-1 min-h-screen max-w-md w-full m-auto pt-0 px-3 overflow-y-auto thin-scrollbar ${shouldShowNavbar ? 'pb-16' : ''
                }`}
            >
              <ToastProvider />
              {children}
            </main>

            {shouldShowNavbar && <Menubar />}
          </AudioProvider>
        </DashboardProvider>
      </body>
    </html>
  );
}