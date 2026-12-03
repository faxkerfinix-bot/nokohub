import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Filter, Search } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateTime, formatIDR, getCountryFlag, getOrderStatusMeta } from '../lib/format';
import { Link } from '../lib/router';
import type { Order } from '../types';

export function OrdersPage() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getOrders({ search, status, dateFrom, dateTo, page, limit: 10 });
      setOrders(res.orders);
      setTotalPages(res.totalPages);
      setTotal(res.total);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat riwayat pesanan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, dateFrom, dateTo, page, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[#252525]">Riwayat Pesanan</h1>
        <p className="text-sm text-[#77736B] mt-1">
          Lacak seluruh pesanan layanan Anda beserta status terbaru.
        </p>
      </div>

      {/* Filters */}
      <div className="noko-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#77736B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari ID pesanan atau produk..."
            className="w-full pl-9 pr-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>

        <div className="relative">
          <Filter className="w-4 h-4 text-[#77736B] absolute left-3 top-1/2 -translate-y-1/2" />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm font-medium min-h-[42px]"
          >
            <option value="all">Semua Status</option>
            <option value="pending">Menunggu</option>
            <option value="processing">Diproses</option>
            <option value="success">Sukses</option>
            <option value="failed">Gagal</option>
            <option value="cancelled">Dibatalkan</option>
            <option value="refunded">Dikembalikan</option>
          </select>
        </div>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          aria-label="Tanggal mulai"
          className="w-full px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          aria-label="Tanggal akhir"
          className="w-full px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="noko-card p-8 text-center text-sm text-[#77736B]">Memuat riwayat pesanan...</div>
      ) : orders.length === 0 ? (
        <div className="noko-card p-10 text-center">
          <p className="text-base font-bold text-[#252525]">Belum ada pesanan ditemukan</p>
          <p className="text-xs text-[#77736B] mt-1">Pesan layanan pertama Anda dari halaman Beranda.</p>
          <Link
            to="/"
            className="noko-btn mt-4 inline-flex px-5 py-2.5 bg-[#F6D84A] border border-[#252525]/20 text-sm font-bold text-[#252525]"
          >
            Lihat Katalog
          </Link>
        </div>
      ) : (
        <>
          {/* Mobile Compact Cards */}
          <div className="md:hidden space-y-3">
            {orders.map((o) => {
              const sm = getOrderStatusMeta(o.status);
              return (
                <div key={o.id} className="noko-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#77736B] truncate">#{o.id.slice(0, 8)}</p>
                      <h3 className="text-sm font-bold text-[#252525] mt-0.5">{o.product_name}</h3>
                      <p className="text-xs text-[#77736B] mt-0.5">
                        {getCountryFlag(o.country_code || '')} {o.country}
                      </p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-[8px] text-[11px] font-bold shrink-0 ${sm.bg} ${sm.text}`}>
                      {sm.label}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-[#252525]/10 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-[#252525]">{formatIDR(o.price)}</p>
                      <p className="text-[11px] text-[#77736B] font-mono tabular-nums">{formatDateTime(o.created_at)}</p>
                    </div>
                    <Link
                      to={`/orders/${o.id}`}
                      className="noko-btn px-3.5 py-2 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold text-[#252525] inline-flex items-center gap-1.5 min-h-[40px]"
                    >
                      Detail
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block noko-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#252525]/12 bg-[#F7F5EF]/80 text-xs font-bold text-[#77736B]">
                    <th className="py-3.5 px-4">ID Pesanan</th>
                    <th className="py-3.5 px-4">Produk</th>
                    <th className="py-3.5 px-4 text-right">Harga</th>
                    <th className="py-3.5 px-4">Tanggal</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252525]/10 text-sm">
                  {orders.map((o) => {
                    const sm = getOrderStatusMeta(o.status);
                    return (
                      <tr key={o.id} className="hover:bg-[#F7F5EF]/50 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-xs text-[#77736B]">{o.id.slice(0, 8)}...</td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#252525]">{o.product_name}</p>
                          <p className="text-xs text-[#77736B]">
                            {getCountryFlag(o.country_code || '')} {o.country}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold font-mono tabular-nums">
                          {formatIDR(o.price)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#77736B]">
                          {formatDateTime(o.created_at)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-block px-2.5 py-1 rounded-[8px] text-xs font-bold ${sm.bg} ${sm.text}`}>
                            {sm.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link
                            to={`/orders/${o.id}`}
                            className="noko-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold hover:bg-[#F6D84A]"
                          >
                            Detail
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between gap-4 pt-2">
            <p className="text-xs text-[#77736B] font-mono tabular-nums">
              Total {total} pesanan · Halaman {page} dari {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="noko-btn p-2 bg-white border border-[#252525]/15 disabled:opacity-40 min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="noko-btn p-2 bg-white border border-[#252525]/15 disabled:opacity-40 min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
