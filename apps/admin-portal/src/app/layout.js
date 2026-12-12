import { Manrope } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';

const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  display: 'swap',
});

export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#090D16' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata = {
  metadataBase: new URL('https://incubationcenter.nitp.ac.in'),
  title: {
    default: 'Incubation Center NIT Patna | Admin Portal',
    template: '%s | IC NIT Patna Admin Portal',
  },
  description:
    'Administrative Management Portal for Incubation Center, National Institute of Technology Patna.',
  applicationName: 'IC NITP Admin Portal',
  icons: {
    icon: '/ic_logo.png',
    shortcut: '/ic_logo.png',
    apple: '/ic_logo.png',
  },
};

const themeInitScript = `
  (function() {
    try {
      var saved = localStorage.getItem('ic-admin-theme');
      var isDark = saved === 'dark' || (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = 'light';
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${manrope.variable} antialiased`} suppressHydrationWarning>
      <head suppressHydrationWarning />
      <body
        suppressHydrationWarning
        className="bg-[var(--bg-main)] text-[var(--text-primary)] min-h-screen font-sans selection:bg-blue-500/20 selection:text-blue-700 dark:selection:text-blue-300"
      >
        <Script id="ic-theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
