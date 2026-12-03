import { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  CreditCard,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatIDR } from '../../lib/format';
import type { AdminStatsData } from '../../types';

function SimpleBarChart({
  data,
  valueKey,
  label,
  color,
  formatVal,
}: {
  data: Array<Record<string, string | number>>;
  valueKey: string;
  label: string;
  color: string;
  formatVal: (n: number) => string;
}) {
  if (!data.length) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-[#77736B] bg-[#F7F5EF]/60 rounded-[14px]">
        Belum ada data untuk rentang waktu ini.
      </div>
    );
  }

  const max = Math.max(1, ...data.map((d) => Number(d[valueKey] || 0)));

  return (
    <div className="space-y-3">
      <div className="h-52 flex items-end gap-2 px-2 pt-4 pb-2 bg-[#F7F5EF]/60 rounded-[14px] border border-[#252525]/10 overflow-x-auto">
        {data.map((d, idx) => {
          const val = Number(d[valueKey] || 0);
          const pct = Math.max(6, Math.round((val / max) * 100));
          return (
            <div key={`${d.label}_${idx}`} className="flex-1 min-w-[34px] flex flex-col items-center gap-1.5 group">
              <span className="text-[10px] font-mono tabular-nums text-[#252525] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                {formatVal(val)}
              </span>
              <div className="w-full h-36 flex items-end justify-center">
                <div
                  style={{ height: `${pct}%`, backgroundColor: color }}
                  title={`${d.label}: ${formatVal(val)}`}
                  className="w-full max-w-[36px] rounded-t-[8px] border border-[#252525]/20 transition-all duration-200 group-hover:brightness-95"
                />
              </div>
              <span className="text-[10px] font-mono text-[#77736B] truncate max-w-[54px]">{String(d.label).slice(-5)}</span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-[#77736B] font-medium">{label}</p>
    </div>
  );
}

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [days, setDays] = useState(30);
  const [chartTab, setChartTab] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [data, setData] = useState<AdminStatsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminStats(days);
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat statistik admin.', 'error');
    } finally {
      setLoading(false);
    }
  }, [days, showToast]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const kpis = data?.kpis;
  const kpiCards = [
    { label: 'Total Pengguna', value: kpis?.total_users ?? 0, icon: Users, bg: 'bg-white' },
    { label: 'Total Deposit Disetujui', value: formatIDR(kpis?.total_deposits ?? 0), icon: CreditCard, bg: 'bg-[#A9CEFF]/45' },
    { label: 'Total Pesanan', value: kpis?.total_orders ?? 0, icon: ShoppingBag, bg: 'bg-white' },
    { label: 'Pesanan Sukses', value: kpis?.successful_orders ?? 0, icon: CheckCircle2, bg: 'bg-[#B8E8BD]/55' },
    { label: 'Pesanan Gagal', value: kpis?.failed_orders ?? 0, icon: XCircle, bg: 'bg-[#FF9EBA]/45' },
    { label: 'Total Pendapatan', value: formatIDR(kpis?.total_revenue ?? 0), icon: TrendingUp, bg: 'bg-[#F6D84A]' },
    { label: 'Total Refund', value: formatIDR(kpis?.total_refunds ?? 0), icon: RotateCcw, bg: 'bg-white' },
    { label: 'Inventaris Tersedia', value: kpis?.available_inventory ?? 0, icon: Boxes, bg: 'bg-white' },
  ];

  const activeSeries = data ? data.charts[chartTab] : [];

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#77736B]">Statistik langsung dari basis data transaksi NOKOHUB.</p>
        <div className="flex items-center gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`noko-btn px-3.5 py-2 text-xs font-bold border min-h-[38px] ${
                days === d ? 'bg-[#252525] text-white border-[#252525]' : 'bg-white text-[#252525] border-[#252525]/15'
              }`}
            >
              {d} Hari
            </button>
          ))}
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className={`noko-card p-4 sm:p-5 ${c.bg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#77736B]">{c.label}</span>
                <Icon className="w-4 h-4 text-[#252525]" />
              </div>
              <p className="mt-2.5 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#252525] truncate">
                {loading ? '...' : c.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 noko-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#252525]">Grafik Pendapatan & Volume Pesanan</h2>
            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#F7F5EF] border border-[#252525]/10">
              {(['daily', 'weekly', 'monthly'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setChartTab(t)}
                  className={`px-3 py-1 text-xs font-bold rounded-[8px] transition-colors ${
                    chartTab === t ? 'bg-white text-[#252525] shadow-sm' : 'text-[#77736B]'
                  }`}
                >
                  {t === 'daily' ? 'Harian' : t === 'weekly' ? 'Mingguan' : 'Bulanan'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SimpleBarChart
              data={activeSeries}
              valueKey="revenue"
              label="Pendapatan Sukses (IDR)"
              color="#F6D84A"
              formatVal={(v) => formatIDR(v)}
            />
            <SimpleBarChart
              data={activeSeries}
              valueKey="orders"
              label="Volume Pesanan"
              color="#A9CEFF"
              formatVal={(v) => `${v} ord`}
            />
          </div>
        </div>

        <div className="lg:col-span-4 noko-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[#252525]">Pertumbuhan Pengguna</h2>
          <SimpleBarChart
            data={data?.charts.userGrowth || []}
            valueKey="users"
            label={`Pendaftaran baru (${days} hari)`}
            color="#B8E8BD"
            formatVal={(v) => `${v} user`}
          />
        </div>
      </div>
    </div>
  );
}
