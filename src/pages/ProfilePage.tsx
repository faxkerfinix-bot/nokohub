import React, { useState } from 'react';
import { KeyRound, LogOut, Save, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateOnly, formatIDR } from '../lib/format';
import { Link, useRouter } from '../lib/router';

export function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { showToast, confirm } = useToast();
  const { navigate } = useRouter();

  const [username, setUsername] = useState(user?.username || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  if (!user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile({ username, phone });
      await refreshUser();
      showToast('Profil berhasil diperbarui.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui profil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await api.changePassword({ currentPassword, newPassword, confirmPassword });
      showToast('Kata sandi berhasil diperbarui.', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah kata sandi.', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Keluar dari Akun?',
      message: 'Anda harus masuk kembali untuk mengakses saldo dan pesanan.',
      confirmLabel: 'Keluar',
    });
    if (!ok) return;
    await logout();
    navigate('/login', true);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#252525]">Profil Pengguna</h1>
          <p className="text-sm text-[#77736B] mt-1">Kelola informasi akun dan keamanan kata sandi Anda.</p>
        </div>

        <div className="flex items-center gap-2.5">
          {user.role === 'admin' && (
            <Link
              to="/admin"
              className="noko-btn px-4 py-2.5 bg-[#A9CEFF] border border-[#252525]/15 text-xs font-bold text-[#142D4C] inline-flex items-center gap-2 min-h-[44px]"
            >
              <ShieldCheck className="w-4 h-4" />
              Panel Admin
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="noko-btn px-4 py-2.5 bg-[#FF9EBA] border border-[#252525]/20 text-xs font-bold text-[#4D1426] inline-flex items-center gap-2 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </div>

      {/* Account Summary */}
      <div className="noko-card p-5 sm:p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <p className="text-xs text-[#77736B]">Saldo Saat Ini</p>
          <p className="text-lg font-extrabold font-mono tabular-nums mt-1">{formatIDR(user.balance)}</p>
        </div>
        <div>
          <p className="text-xs text-[#77736B]">Kode Referral</p>
          <p className="text-base font-bold font-mono mt-1">{user.referral_code}</p>
        </div>
        <div>
          <p className="text-xs text-[#77736B]">Tanggal Daftar</p>
          <p className="text-sm font-semibold font-mono tabular-nums mt-1">{formatDateOnly(user.created_at)}</p>
        </div>
        <div>
          <p className="text-xs text-[#77736B]">Status Akun</p>
          <span
            className={`inline-block mt-1 px-2.5 py-0.5 rounded-[6px] text-xs font-bold ${
              user.is_active ? 'bg-[#B8E8BD] text-[#183B1D]' : 'bg-[#FF9EBA] text-[#4D1426]'
            }`}
          >
            {user.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Edit Profile */}
        <form onSubmit={handleSaveProfile} className="noko-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#252525]" />
            <h2 className="text-base font-bold text-[#252525]">Informasi Akun</h2>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/10 bg-[#F7F5EF] text-sm text-[#77736B] min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Username</label>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-white text-sm min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Nomor Telepon</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-white text-sm min-h-[44px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="noko-btn w-full py-2.5 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)] text-sm font-bold text-[#252525] inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </form>

        {/* Change Password */}
        <form onSubmit={handleChangePassword} className="noko-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#252525]" />
            <h2 className="text-base font-bold text-[#252525]">Ubah Kata Sandi</h2>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Kata Sandi Saat Ini</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-white text-sm min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Kata Sandi Baru</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-white text-sm min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#252525] mb-1">Konfirmasi Kata Sandi Baru</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-white text-sm min-h-[44px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingPwd}
            className="noko-btn w-full py-2.5 px-4 bg-[#A9CEFF] border border-[#252525]/20 text-sm font-bold text-[#142D4C] inline-flex items-center justify-center gap-2 min-h-[44px]"
          >
            <KeyRound className="w-4 h-4" />
            {savingPwd ? 'Memperbarui...' : 'Perbarui Kata Sandi'}
          </button>
        </form>
      </div>
    </div>
  );
}
