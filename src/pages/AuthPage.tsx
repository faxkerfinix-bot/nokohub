import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, Mail, Phone, ShieldAlert, Tag, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { useRouter } from '../lib/router';

type AuthMode = 'login' | 'register' | 'reset' | 'bootstrap';

export function AuthPage({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const { user, needsAdminSetup, requiresPasscode, refreshUser, settings } = useAuth();
  const { showToast } = useToast();
  const { navigate } = useRouter();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [regRefCode, setRegRefCode] = useState(() => {
    const sp = new URLSearchParams(window.location.search);
    return sp.get('ref') || '';
  });

  // Reset password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [previewHint, setPreviewHint] = useState('');

  // Admin bootstrap fields
  const [bootUsername, setBootUsername] = useState('');
  const [bootEmail, setBootEmail] = useState('');
  const [bootPassword, setBootPassword] = useState('');
  const [bootPasscode, setBootPasscode] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin' : '/', true);
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await api.login(identifier, loginPassword);
      await refreshUser();
      showToast(`Selamat datang kembali, ${loggedIn.username}!`, 'success');
      navigate(loggedIn.role === 'admin' ? '/admin' : '/', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const created = await api.register({
        username: regUsername,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        confirmPassword: regConfirm,
        referralCode: regRefCode,
      });
      await refreshUser();
      showToast(`Akun ${created.username} berhasil dibuat!`, 'success');
      navigate('/', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pendaftaran gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.requestPasswordReset(resetEmail);
      if (res.previewResetHint) {
        setPreviewHint(res.previewResetHint);
      }
      setResetStep('confirm');
      showToast(res.message, 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim permintaan reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.confirmPasswordReset({
        email: resetEmail,
        token: resetToken,
        newPassword: resetNewPwd,
      });
      showToast(res.message, 'success');
      setResetStep('request');
      setPreviewHint('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengatur ulang kata sandi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.bootstrapAdmin({
        username: bootUsername,
        email: bootEmail,
        password: bootPassword,
        passcode: bootPasscode,
      });
      await refreshUser();
      showToast('Akun Administrator pertama berhasil diklaim!', 'success');
      navigate('/admin', true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EF] flex flex-col justify-center py-8 px-4">
      <div className="max-w-[460px] w-full mx-auto">
        <div className="text-center mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#252525]">NOKOHUB</h1>
          <p className="mt-1.5 text-sm text-[#77736B]">
            {settings.brand_tagline || 'Marketplace Layanan Digital Modern'}
          </p>
        </div>

        {needsAdminSetup && mode !== 'bootstrap' && (
          <div className="mb-4 p-4 rounded-[16px] bg-[#F6D84A]/50 border border-[#252525]/20 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#252525]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Belum ada administrator terdaftar. Klaim akun admin pertama sekarang.</span>
            </div>
            <button
              type="button"
              onClick={() => setMode('bootstrap')}
              className="noko-btn px-3 py-1.5 bg-[#252525] text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              Setup Admin
            </button>
          </div>
        )}

        <div className="noko-card p-6 sm:p-7">
          {/* Mode Tabs */}
          {mode !== 'bootstrap' && (
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[12px] bg-[#F7F5EF] border border-[#252525]/10 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 text-xs sm:text-sm font-bold rounded-[9px] transition-colors min-h-[40px] ${
                  mode === 'login' ? 'bg-white text-[#252525] shadow-sm' : 'text-[#77736B] hover:text-[#252525]'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2 text-xs sm:text-sm font-bold rounded-[9px] transition-colors min-h-[40px] ${
                  mode === 'register' ? 'bg-white text-[#252525] shadow-sm' : 'text-[#77736B] hover:text-[#252525]'
                }`}
              >
                Daftar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                }}
                className={`py-2 text-xs sm:text-sm font-bold rounded-[9px] transition-colors min-h-[40px] ${
                  mode === 'reset' ? 'bg-white text-[#252525] shadow-sm' : 'text-[#77736B] hover:text-[#252525]'
                }`}
              >
                Reset Sandi
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3.5 rounded-[12px] bg-[#FF9EBA]/45 border border-[#252525]/15 text-xs font-semibold text-[#4D1426]">
              {error}
            </div>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1.5">Email atau Username</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="nama@email.com atau username"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1.5">Kata Sandi</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="noko-btn w-full py-3 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_3px_0_rgba(37,37,37,0.14)] text-sm font-bold text-[#252525] hover:bg-[#f2cf2e] disabled:opacity-60 flex items-center justify-center gap-2 min-h-[48px]"
              >
                {submitting ? 'Memproses...' : 'Masuk ke NOKOHUB'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* REGISTER FORM */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="Contoh: rizky_dev"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Nomor Telepon (Opsional)</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#252525] mb-1">Kata Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Min. 8 karakter"
                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#252525] mb-1">Konfirmasi Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Kode Referral (Opsional)</label>
                <div className="relative">
                  <Tag className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={regRefCode}
                    onChange={(e) => setRegRefCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: NOKO-ABC123"
                    className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="noko-btn w-full py-3 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_3px_0_rgba(37,37,37,0.14)] text-sm font-bold text-[#252525] hover:bg-[#f2cf2e] disabled:opacity-60 min-h-[48px]"
              >
                {submitting ? 'Mendaftarkan Akun...' : 'Buat Akun Sekarang'}
              </button>
            </form>
          )}

          {/* RESET PASSWORD FORM */}
          {mode === 'reset' && (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={handleResetRequest} className="space-y-4">
                  <p className="text-xs text-[#77736B] leading-relaxed">
                    Masukkan email akun Anda untuk membuat kode verifikasi reset kata sandi.
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-[#252525] mb-1.5">Email Terdaftar</label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[44px]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="noko-btn w-full py-3 px-4 bg-[#A9CEFF] border border-[#252525]/20 text-sm font-bold text-[#142D4C] hover:brightness-95 min-h-[48px]"
                  >
                    {submitting ? 'Memproses...' : 'Kirim Permintaan Reset'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-4">
                  {previewHint && (
                    <div className="p-3.5 rounded-[12px] bg-[#B8E8BD]/60 border border-[#252525]/15 text-xs text-[#183B1D]">
                      Kode verifikasi preview Anda: <strong className="font-mono text-sm">{previewHint}</strong>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold text-[#252525] mb-1.5">Kode Verifikasi</label>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="6 digit kode reset"
                      className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm font-mono min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#252525] mb-1.5">Kata Sandi Baru</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetNewPwd}
                      onChange={(e) => setResetNewPwd(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm min-h-[44px]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="noko-btn w-full py-3 px-4 bg-[#F6D84A] border border-[#252525]/20 text-sm font-bold text-[#252525] min-h-[48px]"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* FIRST-RUN ADMIN SETUP */}
          {mode === 'bootstrap' && (
            <form onSubmit={handleBootstrapAdmin} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#252525]">Klaim Administrator Pertama</h2>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-xs font-semibold text-[#77736B] hover:text-[#252525]"
                >
                  Kembali
                </button>
              </div>
              <p className="text-xs text-[#77736B] leading-relaxed">
                Formulir ini hanya aktif satu kali sebelum ada admin terdaftar. Kredensial akan di-hash di server.
              </p>
              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Username Admin</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={bootUsername}
                  onChange={(e) => setBootUsername(e.target.value)}
                  placeholder="admin_nokohub"
                  className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Email Admin</label>
                <input
                  type="email"
                  required
                  value={bootEmail}
                  onChange={(e) => setBootEmail(e.target.value)}
                  placeholder="admin@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1">Kata Sandi Admin</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={bootPassword}
                  onChange={(e) => setBootPassword(e.target.value)}
                  placeholder="Min. 8 karakter"
                  className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm min-h-[44px]"
                />
              </div>
              {requiresPasscode && (
                <div>
                  <label className="block text-xs font-bold text-[#252525] mb-1">Kode Otorisasi Server</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#77736B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={bootPasscode}
                      onChange={(e) => setBootPasscode(e.target.value)}
                      placeholder="Masukkan ADMIN_BOOTSTRAP_PASSCODE"
                      className="w-full pl-10 pr-4 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm min-h-[44px]"
                    />
                  </div>
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="noko-btn w-full py-3 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_3px_0_rgba(37,37,37,0.14)] text-sm font-bold text-[#252525] min-h-[48px]"
              >
                {submitting ? 'Membuat Akun Admin...' : 'Aktifkan Akun Admin'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
