import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateTime, formatIDR, getCountryFlag } from '../../lib/format';
import type { AdminLog, WalletTransaction } from '../../types';

export function AdminReportsPage() {
  const { showToast } = useToast();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [byCountry, setByCountry] = useState<
    Array<{ country: string; country_code: string; total_orders: number; success_orders: number; revenue: number }>
  >([]);
  const [recentWallet, setRecentWallet] = useState<WalletTransaction[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);

  const loadReports = useCallback(async () => {
    try {
      const [repRes, logRes] = await Promise.all([api.getAdminReports(dateFrom, dateTo), api.getAdminLogs()]);
      setByCountry(repRes.byCountry);
      setRecentWallet(repRes.recentWallet);
      setLogs(logRes.logs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat laporan.', 'error');
    }
  }, [dateFrom, dateTo, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportCsv = () => {
    const header = ['Negara', 'Total Pesanan', 'Pesanan Sukses', 'Pendapatan (IDR)'];
    const rows = byCountry.map((r) => [r.country, r.total_orders, r.success_orders, r.revenue]);
    const csv = [header, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nokohub-laporan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="noko-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="noko-btn px-4 py-2 bg-[#F6D84A] border border-[#252525]/20 text-xs font-bold inline-flex items-center gap-2 min-h-[42px]"
        >
          <Download className="w-4 h-4" />
          Unduh Laporan CSV
        </button>
      </div>

      {/* Country Breakdown */}
      <div className="noko-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#252525]/10 bg-[#F7F5EF]/70">
          <h2 className="text-base font-bold text-[#252525]">Pendapatan per Negara</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#252525]/10 text-xs font-bold text-[#77736B]">
                <th className="py-3 px-4">Negara</th>
                <th className="py-3 px-4 text-right">Total Pesanan</th>
                <th className="py-3 px-4 text-right">Pesanan Sukses</th>
                <th className="py-3 px-4 text-right">Pendapatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252525]/10">
              {byCountry.map((r) => (
                <tr key={r.country}>
                  <td className="py-3 px-4 font-bold">
                    {getCountryFlag(r.country_code)} {r.country}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.total_orders}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{r.success_orders}</td>
                  <td className="py-3 px-4 text-right font-extrabold font-mono tabular-nums">{formatIDR(r.revenue)}</td>
                </tr>
              ))}
              {byCountry.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-[#77736B]">
                    Belum ada transaksi pesanan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Audit Logs */}
        <div className="noko-card p-5">
          <h2 className="text-base font-bold text-[#252525] mb-3">Log Audit Administrator</h2>
          <div className="max-h-96 overflow-y-auto divide-y divide-[#252525]/10 text-xs">
            {logs.map((l) => (
              <div key={l.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#252525]">
                    {l.admin_username} · {l.action}
                  </span>
                  <span className="font-mono text-[#77736B] tabular-nums">{formatDateTime(l.created_at)}</span>
                </div>
                <p className="text-[#77736B]">{l.reason}</p>
              </div>
            ))}
            {logs.length === 0 && <p className="text-[#77736B] py-4">Belum ada log audit.</p>}
          </div>
        </div>

        {/* Global Wallet Ledger */}
        <div className="noko-card p-5">
          <h2 className="text-base font-bold text-[#252525] mb-3">Buku Besar Mutasi Dompet</h2>
          <div className="max-h-96 overflow-y-auto divide-y divide-[#252525]/10 text-xs">
            {recentWallet.map((w) => (
              <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-[#252525] truncate">
                    {w.username} · {w.type}
                  </p>
                  <p className="text-[#77736B] truncate">{w.description}</p>
                  <p className="font-mono text-[11px] text-[#77736B] tabular-nums">{formatDateTime(w.created_at)}</p>
                </div>
                <span
                  className={`font-mono font-extrabold tabular-nums shrink-0 ${
                    w.amount >= 0 ? 'text-[#183B1D]' : 'text-[#4D1426]'
                  }`}
                >
                  {w.amount >= 0 ? `+${formatIDR(w.amount)}` : formatIDR(w.amount)}
                </span>
              </div>
            ))}
            {recentWallet.length === 0 && <p className="text-[#77736B] py-4">Belum ada mutasi dompet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
