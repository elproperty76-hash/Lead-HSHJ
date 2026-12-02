import React from 'react';
import { Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface LoginGateProps {
  isCheckingAuth: boolean;
  isLoggingIn: boolean;
  pendingEmail: string | null;
  authError: string | null;
  onGoogleLogin: () => void;
  onSwitchAccount: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  isCheckingAuth,
  isLoggingIn,
  pendingEmail,
  authError,
  onGoogleLogin,
  onSwitchAccount,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#131C18] flex flex-col">
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E2E6E3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <span className="text-[11px] sm:text-base lg:text-lg font-extrabold tracking-tight text-[#131C18] whitespace-nowrap truncate">
            HARMONIA STUDENT HOUSE JATINANGOR
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E6E3] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-[#14533C]/10 text-[#14533C] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1
              className="text-xl sm:text-2xl font-extrabold text-[#131C18] tracking-tight leading-snug"
              style={{ textWrap: 'balance' }}
            >
              Laporan Lead Sales & Jadwal Survey Prospek
            </h1>
            <p className="text-xs sm:text-sm text-[#526058] leading-relaxed">
              {isCheckingAuth
                ? 'Memeriksa sesi login Google Anda...'
                : pendingEmail
                ? `Masuk kembali sebagai ${pendingEmail} untuk membuka Beranda dan mengirim laporan tanpa login ulang.`
                : 'Masuk dengan email Google Anda sebelum membuka Beranda agar data prospek dan rekap tersimpan khusus untuk akun Anda.'}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed"
            >
              {authError}
            </div>
          )}

          {isCheckingAuth ? (
            <div className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#E2E6E3] bg-[#F7F8F7] text-xs font-medium text-[#526058]">
              <Loader2 className="w-4 h-4 animate-spin text-[#14533C]" />
              <span>Memuat...</span>
            </div>
          ) : (
            <div className="space-y-3">
              <GoogleSignInButton
                onClick={onGoogleLogin}
                isLoading={isLoggingIn}
              />

              {pendingEmail && (
                <button
                  type="button"
                  onClick={onSwitchAccount}
                  disabled={isLoggingIn}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-[#D4DBD6] bg-white text-xs font-semibold text-[#526058] hover:text-[#131C18] hover:bg-[#F7F8F7] transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Gunakan Akun Google Lain</span>
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#E2E6E3] bg-white py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1 text-xs text-[#526058]">
          <p className="font-semibold text-[#131C18]">
            Harmonia Student House Jatinangor
          </p>
          <p className="font-medium text-[#526058]">Creation by Luckies7</p>
        </div>
      </footer>
    </div>
  );
};
