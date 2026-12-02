import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { loginWithUsernamePassword } from '../lib/userAuth';

interface LoginGateProps {
  onLoginSuccess: (account: { username: string; displayName: string }) => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMessage('Username dan password wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const result = await loginWithUsernamePassword(username, password);
      onLoginSuccess({
        username: result.username,
        displayName: result.displayName,
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Username atau password salah.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
              Masuk dengan username dan password Anda untuk mengakses Beranda
              dan data laporan masing-masing sales.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] leading-relaxed"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                Username <span className="text-[#B42318]">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Masukkan username"
                  className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl border border-[#D4DBD6] text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[#131C18] mb-1.5"
              >
                Password <span className="text-[#B42318]">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#526058] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Masukkan password"
                  className="w-full min-h-[48px] pl-10 pr-11 rounded-xl border border-[#D4DBD6] text-base sm:text-sm text-[#131C18] placeholder:text-[#8A968E] focus:outline-none focus:border-[#14533C] focus:ring-2 focus:ring-[#14533C]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#526058] hover:text-[#131C18] rounded-lg"
                  aria-label={
                    showPassword
                      ? 'Sembunyikan password'
                      : 'Tampilkan password'
                  }
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[50px] px-5 rounded-xl bg-[#14533C] text-white text-sm font-bold hover:bg-[#0F3F2D] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Masuk ke Beranda</span>
              )}
            </button>
          </form>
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
