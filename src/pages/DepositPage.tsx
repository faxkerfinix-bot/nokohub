import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Copy, QrCode, RefreshCw, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateTime, formatIDR, getDepositStatusMeta } from '../lib/format';
import type { Deposit } from '../types';

const PRESET_AMOUNTS = [10000, 25000, 50000, 100000, 250000];

export function DepositPage() {
  const { settings, refreshUser } = useAuth();
  const { showToast, confirm } = useToast();
  const [amountInput, setAmountInput] = useState('10000');
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [copiedTotal, setCopiedTotal] = useState(false);
  const [qrisLoadError, setQrisLoadError] = useState(false);

  const qrisSrc = settings.qris_image_url || '/foto.jpg';

  useEffect(() => {
    setQrisLoadError(false);
  }, [qrisSrc]);

  const loadDeposits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDeposits();
      setDeposits(res.deposits);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat riwayat deposit.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  // Live countdown ticker every second when there is an active pending deposit
  useEffect(() => {
    const hasPending = deposits.some((d) => d.status === 'pending');
    if (!hasPending) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const justExpired = deposits.some(
        (d) => d.status === 'pending' && new Date(d.expires_at).getTime() <= current
      );
      if (justExpired) {
        loadDeposits();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [deposits, loadDeposits]);

  const activePending = deposits.find(
    (d) => d.status === 'pending' && new Date(d.expires_at).getTime() > nowMs
  );

  const handleCreateDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amountInput.replace(/\D/g, ''));
    if (!numericAmount || numericAmount < 10000) {
      showToast('Minimal deposit adalah Rp10.000.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.createDeposit(numericAmount);
      showToast('Permintaan deposit QRIS dibuat. Selesaikan pembayaran dalam 5 menit.', 'success');
      await loadDeposits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat deposit.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelDeposit = async (id: string) => {
    const ok = await confirm({
      title: 'Batalkan Permintaan Deposit?',
      message: 'Permintaan deposit kode unik ini akan dibatalkan.',
      confirmLabel: 'Ya, Batalkan',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.cancelDeposit(id);
      showToast('Permintaan deposit dibatalkan.', 'info');
      await loadDeposits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membatalkan deposit.', 'error');
    }
  };

  const copyAmount = async (val: number) => {
    await navigator.clipboard.writeText(String(val));
    setCopiedTotal(true);
    showToast('Total nominal transfer disalin.', 'success');
    setTimeout(() => setCopiedTotal(false), 2000);
  };

  const formatCountdown = (expiresAt: string) => {
    const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
    const m = String(Math.floor(diffSec / 60)).padStart(2, '0');
    const s = String(diffSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#252525]">Deposit Saldo Dompet</h1>
          <p className="text-sm text-[#77736B] mt-1">
            Isi saldo menggunakan QRIS dengan kode unik otomatis (minimal Rp10.000).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadDeposits();
            refreshUser();
          }}
          className="noko-btn p-2.5 bg-white border border-[#252525]/15 hover:bg-[#F7F5EF] min-h-[42px] min-w-[42px] flex items-center justify-center"
          aria-label="Muat ulang deposit"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create Form or Active QRIS Invoice */}
        <div className="lg:col-span-5">
          {activePending ? (
            <div className="noko-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-[8px] bg-[#F6D84A] text-xs font-bold text-[#252525]">
                  Menunggu Pembayaran QRIS
                </span>
                <span className="flex items-center gap-1.5 text-sm font-extrabold font-mono tabular-nums text-[#4D1426] bg-[#FF9EBA]/50 px-2.5 py-1 rounded-[8px]">
                  <Clock className="w-3.5 h-3.5" />
                  {formatCountdown(activePending.expires_at)}
                </span>
              </div>

              {/* QRIS Image from /foto.jpg */}
              <div className="p-4 rounded-[16px] bg-[#F7F5EF] border border-[#252525]/15 flex flex-col items-center">
                {!qrisLoadError ? (
                  <img
                    src={qrisSrc}
                    alt="QRIS Pembayaran NOKOHUB"
                    referrerPolicy="no-referrer"
                    onError={() => setQrisLoadError(true)}
                    className="w-full max-w-[260px] aspect-square object-contain rounded-[12px] bg-white border border-[#252525]/10 p-2"
                  />
                ) : (
                  <div className="w-full max-w-[260px] aspect-square rounded-[12px] bg-white border border-dashed border-[#252525]/25 flex flex-col items-center justify-center p-5 text-center">
                    <QrCode className="w-12 h-12 text-[#252525]" />
                    <p className="mt-3 text-xs font-bold text-[#252525]">QRIS foto.jpg</p>
                    <p className="mt-1 text-[11px] text-[#77736B]">
                      Letakkan berkas <span className="font-mono">foto.jpg</span> di folder publik atau unggah melalui Pengaturan Admin.
                    </p>
                  </div>
                )}
                <p className="mt-2.5 text-[11px] text-[#77736B] text-center">
                  Pindai kode QRIS di atas dan transfer sesuai nominal total persis hingga 3 digit terakhir.
                </p>
              </div>

              <div className="p-4 rounded-[14px] bg-[#F6D84A]/25 border border-[#252525]/15 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#77736B]">Nominal Deposit</span>
                  <span className="font-semibold font-mono tabular-nums">{formatIDR(activePending.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#77736B]">Kode Unik</span>
                  <span className="font-semibold font-mono tabular-nums">+{formatIDR(activePending.unique_code)}</span>
                </div>
                <div className="pt-2 border-t border-[#252525]/15 flex items-center justify-between gap-2">
                  <span className="font-bold text-[#252525]">Total Transfer</span>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold font-mono tabular-nums text-[#252525]">
                      {formatIDR(activePending.total_amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyAmount(activePending.total_amount)}
                      className="noko-btn p-1.5 bg-white border border-[#252525]/15"
                      aria-label="Salin total nominal"
                    >
                      {copiedTotal ? <Check className="w-4 h-4 text-[#183B1D]" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#77736B] leading-relaxed">
                Saldo hanya akan ditambahkan setelah pembayaran diverifikasi oleh sistem atau administrator.
              </p>

              <button
                type="button"
                onClick={() => handleCancelDeposit(activePending.id)}
                className="noko-btn w-full py-2.5 px-4 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold text-[#4D1426] hover:bg-[#FF9EBA]/40 flex items-center justify-center gap-2 min-h-[44px]"
              >
                <XCircle className="w-4 h-4" />
                Batalkan Deposit Ini
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreateDeposit} className="noko-card p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#252525]">Buat Permintaan Deposit</h2>
                <p className="text-xs text-[#77736B] mt-1">
                  Sistem akan menambahkan kode unik Rp1–Rp111 secara otomatis dengan batas waktu 5 menit.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-2">Nominal Cepat</label>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(String(amt))}
                      className={`noko-btn py-2 px-2 text-xs font-bold font-mono tabular-nums border min-h-[40px] ${
                        Number(amountInput) === amt
                          ? 'bg-[#252525] text-white border-[#252525]'
                          : 'bg-[#F7F5EF] text-[#252525] border-[#252525]/12 hover:bg-[#ECE8DC]'
                      }`}
                    >
                      {formatIDR(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#252525] mb-1.5">Nominal Deposit (IDR)</label>
                <input
                  type="number"
                  min={10000}
                  step={1000}
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full px-4 py-3 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-base font-extrabold font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[48px]"
                />
                <p className="mt-1.5 text-[11px] text-[#77736B]">Minimal deposit Rp10.000.</p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="noko-btn w-full py-3 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_3px_0_rgba(37,37,37,0.14)] text-sm font-bold text-[#252525] hover:bg-[#f2cf2e] disabled:opacity-60 min-h-[48px]"
              >
                {submitting ? 'Membuat Kode Unik...' : 'Lanjutkan ke Pembayaran QRIS'}
              </button>
            </form>
          )}
        </div>

        {/* Right: Deposit History */}
        <div className="lg:col-span-7 noko-card p-5 sm:p-6">
          <h2 className="text-base font-bold text-[#252525] mb-4">Riwayat Deposit</h2>

          {loading ? (
            <p className="text-sm text-[#77736B] py-6 text-center">Memuat riwayat deposit...</p>
          ) : deposits.length === 0 ? (
            <p className="text-sm text-[#77736B] py-8 text-center">Belum ada permintaan deposit.</p>
          ) : (
            <div className="divide-y divide-[#252525]/10">
              {deposits.map((d) => {
                const sm = getDepositStatusMeta(d.status);
                return (
                  <div key={d.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold font-mono tabular-nums text-[#252525]">
                          {formatIDR(d.total_amount)}
                        </span>
                        <span className="text-xs text-[#77736B] font-mono tabular-nums">
                          ({formatIDR(d.amount)} + Rp{d.unique_code})
                        </span>
                      </div>
                      <p className="text-xs text-[#77736B] font-mono tabular-nums mt-1">
                        {formatDateTime(d.created_at)} · ID {d.id.slice(0, 8)}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-[8px] text-[11px] font-bold shrink-0 ${sm.bg} ${sm.text}`}>
                      {sm.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
