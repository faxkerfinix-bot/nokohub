import { useCallback, useEffect, useState } from 'react';
import { Award, Check, Copy, Gift, Users, Wallet } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateTime, formatIDR } from '../lib/format';
import type { ReferralEntry } from '../types';

export function ReferralPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    referral_code: string;
    total_invited: number;
    qualified_referrals: number;
    pending_rewards: number;
    total_earnings: number;
    history: ReferralEntry[];
  } | null>(null);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const loadReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReferrals();
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data referral.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  const referralLink = data ? `${window.location.origin}/register?ref=${data.referral_code}` : '';

  const copyText = async (text: string, type: 'code' | 'link') => {
    await navigator.clipboard.writeText(text);
    setCopied(type);
    showToast(type === 'code' ? 'Kode referral disalin!' : 'Tautan referral disalin!', 'success');
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#252525]">Program Referral NOKOHUB</h1>
        <p className="text-sm text-[#77736B] mt-1">
          Dapatkan bonus saldo Rp6.000 untuk setiap undangan yang memenuhi syarat kualifikasi.
        </p>
      </div>

      {/* Referral Code Card */}
      <div className="noko-card p-5 sm:p-6 bg-[#F6D84A] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#252525]/80">KODE REFERRAL ANDA</p>
          <p className="mt-1 text-2xl sm:text-3xl font-extrabold font-mono tracking-wider text-[#252525]">
            {loading ? '...' : data?.referral_code}
          </p>
          <p className="mt-1.5 text-xs text-[#252525]/80 break-all font-mono">{referralLink}</p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!data}
            onClick={() => data && copyText(data.referral_code, 'code')}
            className="noko-btn px-4 py-2.5 bg-white border border-[#252525]/20 text-xs font-bold text-[#252525] inline-flex items-center gap-2 min-h-[44px]"
          >
            {copied === 'code' ? <Check className="w-4 h-4 text-[#183B1D]" /> : <Copy className="w-4 h-4" />}
            Salin Kode
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => data && copyText(referralLink, 'link')}
            className="noko-btn px-4 py-2.5 bg-[#252525] text-white text-xs font-bold inline-flex items-center gap-2 min-h-[44px]"
          >
            {copied === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            Salin Tautan Undangan
          </button>
        </div>
      </div>

      {/* 4 Referral Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="noko-card p-4">
          <div className="flex items-center justify-between text-xs font-bold text-[#77736B]">
            <span>TOTAL DIUNDANG</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold font-mono tabular-nums">{data?.total_invited ?? 0}</p>
        </div>
        <div className="noko-card p-4 bg-[#B8E8BD]/40">
          <div className="flex items-center justify-between text-xs font-bold text-[#183B1D]">
            <span>TERKUALIFIKASI</span>
            <Award className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-extrabold font-mono tabular-nums">{data?.qualified_referrals ?? 0}</p>
        </div>
        <div className="noko-card p-4 bg-[#A9CEFF]/40">
          <div className="flex items-center justify-between text-xs font-bold text-[#142D4C]">
            <span>BONUS TERTUNDA</span>
            <Gift className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums">
            {formatIDR(data?.pending_rewards ?? 0)}
          </p>
        </div>
        <div className="noko-card p-4 bg-[#FF9EBA]/40">
          <div className="flex items-center justify-between text-xs font-bold text-[#4D1426]">
            <span>TOTAL PENDAPATAN</span>
            <Wallet className="w-4 h-4" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono tabular-nums">
            {formatIDR(data?.total_earnings ?? 0)}
          </p>
        </div>
      </div>

      {/* Rules + History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 noko-card p-5 space-y-3">
          <h2 className="text-base font-bold text-[#252525]">Syarat Bonus Rp6.000</h2>
          <ol className="space-y-2.5 text-xs sm:text-sm text-[#77736B] list-decimal list-inside leading-relaxed">
            <li>Pengguna baru mendaftar menggunakan kode atau tautan referral Anda.</li>
            <li>Pengguna undangan melakukan deposit terverifikasi minimal Rp10.000.</li>
            <li>Pengguna undangan menyelesaikan minimal 2 pesanan berstatus Sukses.</li>
            <li>Bonus Rp6.000 hanya diberikan satu kali per pengguna terundang dan langsung masuk ke mutasi saldo.</li>
          </ol>
        </div>

        <div className="lg:col-span-7 noko-card p-5">
          <h2 className="text-base font-bold text-[#252525] mb-4">Riwayat Referral</h2>
          {loading ? (
            <p className="text-sm text-[#77736B] py-6 text-center">Memuat riwayat referral...</p>
          ) : !data?.history?.length ? (
            <p className="text-sm text-[#77736B] py-8 text-center">
              Belum ada pengguna yang mendaftar dengan kode referral Anda.
            </p>
          ) : (
            <div className="divide-y divide-[#252525]/10">
              {data.history.map((r) => (
                <div key={r.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#252525]">{r.referred_username}</p>
                    <p className="text-xs text-[#77736B] mt-0.5 font-mono tabular-nums">
                      Deposit: {r.has_verified_deposit ? 'Terverifikasi' : 'Belum'} · Pesanan Sukses: {r.success_orders}/2
                    </p>
                    <p className="text-[11px] text-[#77736B] font-mono tabular-nums mt-0.5">
                      Bergabung {formatDateTime(r.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold font-mono tabular-nums text-[#252525]">
                      {formatIDR(r.reward_amount)}
                    </p>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${
                        r.status === 'rewarded'
                          ? 'bg-[#B8E8BD] text-[#183B1D]'
                          : 'bg-[#F6D84A] text-[#252525]'
                      }`}
                    >
                      {r.status === 'rewarded' ? 'Dikreditkan' : 'Menunggu Syarat'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
