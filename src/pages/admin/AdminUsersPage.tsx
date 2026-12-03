import React, { useCallback, useEffect, useState } from 'react';
import { Eye, KeyRound, Search, ShieldOff, UserCheck, Wallet, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateOnly, formatDateTime, formatIDR } from '../../lib/format';
import type { Deposit, Order, ReferralEntry, UserProfile, WalletTransaction } from '../../types';

export function AdminUsersPage() {
  const { showToast, confirm } = useToast();
  const [users, setUsers] = useState<Array<UserProfile & { total_orders: number; approved_deposits: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [detail, setDetail] = useState<{
    user: UserProfile;
    orders: Order[];
    deposits: Deposit[];
    transactions: WalletTransaction[];
    referrals: ReferralEntry[];
  } | null>(null);

  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminUsers(search, statusFilter);
      setUsers(res.users);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat pengguna.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openDetail = async (id: string) => {
    try {
      const res = await api.getAdminUserDetail(id);
      setDetail(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat detail pengguna.', 'error');
    }
  };

  const handleToggleSuspend = async (u: UserProfile) => {
    const ok = await confirm({
      title: u.is_active ? `Tangguhkan ${u.username}?` : `Aktifkan kembali ${u.username}?`,
      message: u.is_active
        ? 'Pengguna tidak akan dapat masuk atau bertransaksi sampai diaktifkan kembali.'
        : 'Pengguna akan dapat mengakses akunnya kembali.',
      confirmLabel: u.is_active ? 'Ya, Tangguhkan' : 'Ya, Aktifkan',
      destructive: u.is_active,
    });
    if (!ok) return;
    try {
      await api.updateAdminUserStatus(u.id, !u.is_active);
      showToast(`Status akun ${u.username} diperbarui.`, 'success');
      await loadUsers();
      if (detail?.user.id === u.id) openDetail(u.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status akun.', 'error');
    }
  };

  const handleAdjustWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const amt = Number(adjustAmount);
    if (!Number.isInteger(amt) || amt === 0) {
      showToast('Masukkan nominal bilangan bulat selain nol (positif untuk tambah, negatif untuk kurang).', 'error');
      return;
    }
    if (adjustReason.trim().length < 3) {
      showToast('Alasan penyesuaian saldo wajib diisi.', 'error');
      return;
    }
    setAdjusting(true);
    try {
      await api.adjustUserWallet(detail.user.id, amt, adjustReason.trim(), crypto.randomUUID());
      showToast('Saldo pengguna berhasil disesuaikan.', 'success');
      setAdjustAmount('');
      setAdjustReason('');
      await Promise.all([loadUsers(), openDetail(detail.user.id)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyesuaikan saldo.', 'error');
    } finally {
      setAdjusting(false);
    }
  };

  const handleTriggerReset = async (u: UserProfile) => {
    const ok = await confirm({
      title: `Picu Reset Kata Sandi ${u.username}?`,
      message: 'Sistem akan membuat token reset kata sandi satu kali yang aman.',
      confirmLabel: 'Buat Token Reset',
    });
    if (!ok) return;
    try {
      const res = await api.triggerUserPasswordReset(u.id);
      showToast(
        res.resetCode ? `${res.message} Kode: ${res.resetCode}` : res.message,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memicu reset kata sandi.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="noko-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#77736B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari username atau email..."
            className="w-full pl-9 pr-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="suspended">Ditangguhkan</option>
        </select>
      </div>

      <div className="noko-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Memuat pengguna...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#252525]/10 bg-[#F7F5EF]/70 text-xs font-bold text-[#77736B]">
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4">Peran</th>
                  <th className="py-3 px-4 text-right">Saldo</th>
                  <th className="py-3 px-4 text-right">Pesanan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252525]/10">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F7F5EF]/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#252525]">{u.username}</p>
                      <p className="text-xs text-[#77736B]">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">{u.role}</td>
                    <td className="py-3 px-4 text-right font-extrabold font-mono tabular-nums">
                      {formatIDR(u.balance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{u.total_orders}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-[6px] text-xs font-bold ${
                          u.is_active ? 'bg-[#B8E8BD] text-[#183B1D]' : 'bg-[#FF9EBA] text-[#4D1426]'
                        }`}
                      >
                        {u.is_active ? 'Aktif' : 'Ditangguhkan'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(u.id)}
                          className="noko-btn px-2.5 py-1.5 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(u)}
                          className="noko-btn p-1.5 bg-[#F7F5EF] border border-[#252525]/15"
                          title={u.is_active ? 'Tangguhkan' : 'Aktifkan'}
                        >
                          {u.is_active ? (
                            <ShieldOff className="w-3.5 h-3.5 text-[#4D1426]" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5 text-[#183B1D]" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-[1600] bg-black/45 flex items-center justify-center p-4">
          <div className="noko-card max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setDetail(null)}
              className="absolute top-4 right-4 p-2 rounded-[10px] bg-[#F7F5EF] border border-[#252525]/15"
              aria-label="Tutup detail pengguna"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <h3 className="text-xl font-extrabold text-[#252525]">{detail.user.username}</h3>
              <p className="text-xs text-[#77736B] mt-0.5">
                {detail.user.email} · {detail.user.phone || 'Tanpa HP'} · Daftar {formatDateOnly(detail.user.created_at)}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-[12px] bg-[#F6D84A]/50">
                <p className="text-[11px] font-bold">SALDO</p>
                <p className="text-base font-extrabold font-mono tabular-nums">{formatIDR(detail.user.balance)}</p>
              </div>
              <div className="p-3 rounded-[12px] bg-[#F7F5EF]">
                <p className="text-[11px] font-bold text-[#77736B]">PESANAN</p>
                <p className="text-base font-extrabold font-mono">{detail.orders.length}</p>
              </div>
              <div className="p-3 rounded-[12px] bg-[#F7F5EF]">
                <p className="text-[11px] font-bold text-[#77736B]">DEPOSIT</p>
                <p className="text-base font-extrabold font-mono">{detail.deposits.length}</p>
              </div>
              <div className="p-3 rounded-[12px] bg-[#F7F5EF]">
                <p className="text-[11px] font-bold text-[#77736B]">REFERRAL</p>
                <p className="text-base font-extrabold font-mono">{detail.referrals.length}</p>
              </div>
            </div>

            {/* Wallet Adjustment Form */}
            <form onSubmit={handleAdjustWallet} className="p-4 rounded-[14px] bg-[#F7F5EF] border border-[#252525]/12 space-y-3">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4" /> Penyesuaian Saldo Dompet
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="number"
                  step={100}
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="Nominal (+/- mis. 10000 atau -5000)"
                  className="px-3 py-2 rounded-[10px] border border-[#252525]/15 bg-white text-sm font-mono min-h-[42px]"
                />
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Alasan wajib (tercatat di audit log)"
                  className="px-3 py-2 rounded-[10px] border border-[#252525]/15 bg-white text-sm min-h-[42px]"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleTriggerReset(detail.user)}
                  className="noko-btn px-3.5 py-2 bg-[#A9CEFF] border border-[#252525]/15 text-xs font-bold inline-flex items-center gap-1.5 min-h-[40px]"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Picu Reset Kata Sandi
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="noko-btn px-4 py-2 bg-[#F6D84A] border border-[#252525]/20 text-xs font-bold min-h-[40px]"
                >
                  {adjusting ? 'Menyimpan...' : 'Simpan Penyesuaian Saldo'}
                </button>
              </div>
            </form>

            {/* Recent Ledger */}
            <div>
              <h4 className="text-sm font-bold mb-2">Mutasi Saldo Terakhir</h4>
              <div className="max-h-48 overflow-y-auto divide-y divide-[#252525]/10 text-xs">
                {detail.transactions.map((t) => (
                  <div key={t.id} className="py-2 flex justify-between gap-3">
                    <span>{t.description}</span>
                    <span className="font-mono font-bold tabular-nums">
                      {t.amount >= 0 ? `+${formatIDR(t.amount)}` : formatIDR(t.amount)}
                    </span>
                  </div>
                ))}
                {detail.transactions.length === 0 && <p className="text-[#77736B] py-2">Belum ada mutasi.</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
