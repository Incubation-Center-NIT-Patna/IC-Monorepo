'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Image from 'next/image';
import { AlertCircle, Loader2, Shield } from '@/components/icons';
import ThemeToggle from '@/components/layout/ThemeToggle';

function LoginContent() {
  const { initiateGoogleSignIn, currentUser, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (!errorParam) return;

    const ERROR_MESSAGES = {
      not_found: 'Account not found. Only pre-registered users can sign in.',
      not_registered: 'Your email is not registered. Contact an administrator for access.',
      unable_to_create_user: 'Account creation is disabled. Ask an administrator to add you first.',
      signup_disabled: 'Self-registration is disabled for the Admin Portal.',
      forbidden: 'Access denied. You do not have permission to sign in.',
      domain: 'Only authorized institutional Google domains are permitted.',
      access_denied: 'Google sign-in was cancelled or access was denied.',
      suspended: 'Your account has been suspended. Please contact administration.',
      sign_in_failed: 'Google sign-in failed. Please try again.',
    };

    const lower = errorParam.trim().toLowerCase();
    const exact = ERROR_MESSAGES[lower];
    const matchedKey = exact
      ? null
      : Object.keys(ERROR_MESSAGES).find((code) => lower.includes(code));
    const nextMessage =
      exact ||
      (matchedKey ? ERROR_MESSAGES[matchedKey] : 'Sign-in failed. Please try again.');

    let active = true;
    Promise.resolve().then(() => {
      if (active) setErrorMessage(nextMessage);
    });
    return () => {
      active = false;
    };
  }, [searchParams]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && currentUser) {
      router.replace('/dashboard');
    }
  }, [currentUser, isAuthenticated, isLoading, router]);

  const handleContinueWithGoogle = async () => {
    try {
      setIsRedirecting(true);
      setErrorMessage('');
      await initiateGoogleSignIn();
    } catch (err) {
      console.error('Google Sign-in error:', err);
      setErrorMessage('Unable to start Google sign-in. Please try again.');
      setIsRedirecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col justify-center items-center p-4 antialiased font-sans relative overflow-hidden transition-colors">
      {/* Top-right theme switcher */}
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>

      {/* Subtle institutional background accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-[#1E3A8A]/10 dark:from-blue-500/15 to-transparent"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-[400px] space-y-5">
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-lg shadow-slate-200/60 dark:shadow-black/40 overflow-hidden">
          {/* Top Institutional Accent Bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-[#1E3A8A] via-[#1E40AF] to-[#2563EB]" />

          <div className="p-8 sm:p-9 space-y-6 text-center">
            {/* Logo & Title */}
            <div className="space-y-4">
              <div className="mx-auto w-20 h-20 rounded-full overflow-hidden flex items-center justify-center">
                <Image
                  src="/ic_logo.webp"
                  alt="Incubation Center NIT Patna"
                  width={80}
                  height={80}
                  className="w-full h-full object-cover rounded-full"
                  priority
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#1E40AF] dark:text-blue-400 tracking-[0.14em] uppercase">
                  Admin Portal
                </p>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                  Incubation Center
                </h1>
                <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  National Institute of Technology Patna
                </p>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800" />

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl flex items-start gap-2.5 text-left text-xs text-rose-700 dark:text-rose-400 animate-in fade-in duration-150">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <span className="leading-snug font-medium">{errorMessage}</span>
              </div>
            )}

            {/* Sign-in Action */}
            <div className="space-y-3.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Sign in with your registered Google account
              </p>
              <button
                type="button"
                disabled={isRedirecting || isLoading}
                onClick={handleContinueWithGoogle}
                className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 active:scale-[0.99] text-slate-800 dark:text-slate-100 font-semibold text-sm transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/25 dark:focus:ring-blue-500/30"
              >
                {isRedirecting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#1E40AF]" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Sign in with Google</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                <Shield className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                <span>Authorized personnel only</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} National Institute of Technology Patna
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] dark:bg-[#090D16]">
          <Loader2 className="w-6 h-6 animate-spin text-[#1E40AF] dark:text-blue-400" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
