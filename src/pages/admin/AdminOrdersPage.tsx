import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { COUNTRIES_PRESET, formatDateTime, formatIDR, getOrderStatusMeta } from '../../lib/format';
import type { Order, Product } from '../../types';

export function AdminOrdersPage() {
  const { showToast, confirm } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [country, setCountry] = useState('all');
  const [productId, setProductId] = useState('all');
  const [dateFrom, setDateFrom] = useState('');

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, prodRes] = await Promise.all([
        api.getAdminOrders({ search, status, country, product_id: productId, dateFrom }),
        api.getAdminProducts(),
      ]);
      setOrders(ordRes.orders);
      setProducts(prodRes.products);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat pesanan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, country, productId, dateFrom, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleStatusChange = async (order: Order, newStatus: string) => {
    const ok = await confirm({
      title: 'Ubah Status Pesanan?',
      message: `Ubah status pesanan #${order.id.slice(0, 8)} menjadi "${newStatus}"?`,
      confirmLabel: 'Ubah Status',
    });
    if (!ok) return;
    setProcessingId(order.id);
    try {
      await api.updateAdminOrderStatus(order.id, newStatus, `Status diperbarui ke ${newStatus}`);
      showToast('Status pesanan berhasil diperbarui.', 'success');
      await loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRefund = async () => {
    if (!selectedOrder) return;
    if (refundReason.trim().length < 3) {
      showToast('Alasan refund minimal 3 karakter.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Proses Refund Idempoten?',
      message: `Kembalikan saldo ${formatIDR(selectedOrder.price)} kepada ${selectedOrder.username}? Tindakan ini tidak dapat digandakan.`,
      confirmLabel: 'Ya, Refund',
      destructive: true,
    });
    if (!ok) return;

    setProcessingId(selectedOrder.id);
    try {
      await api.refundAdminOrder(selectedOrder.id, refundReason.trim(), `refund_order_${selectedOrder.id}`);
      showToast('Refund berhasil diproses.', 'success');
      setSelectedOrder(null);
      setRefundReason('');
      await loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses refund.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="noko-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#77736B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID atau username..."
            className="w-full pl-9 pr-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        >
          <option value="all">Semua Status</option>
          <option value="pending">pending</option>
          <option value="processing">processing</option>
          <option value="success">success</option>
          <option value="failed">failed</option>
          <option value="cancelled">cancelled</option>
          <option value="refunded">refunded</option>
        </select>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        >
          <option value="all">Semua Negara</option>
          {COUNTRIES_PRESET.map((c) => (
            <option key={c.code} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={productId}
          onChange={(e) => setProductId(e.target.value)}
          className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        >
          <option value="all">Semua Produk</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
        />
      </div>

      {/* Table */}
      <div className="noko-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Memuat semua pesanan...</div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Tidak ada pesanan ditemukan.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#252525]/10 bg-[#F7F5EF]/70 text-xs font-bold text-[#77736B]">
                  <th className="py-3 px-4">ID / Waktu</th>
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252525]/10">
                {orders.map((o) => {
                  const sm = getOrderStatusMeta(o.status);
                  return (
                    <tr key={o.id} className="hover:bg-[#F7F5EF]/40">
                      <td className="py-3 px-4 font-mono text-xs">
                        <p className="font-bold text-[#252525]">{o.id.slice(0, 8)}...</p>
                        <p className="text-[#77736B]">{formatDateTime(o.created_at)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#252525]">{o.username}</p>
                        <p className="text-xs text-[#77736B]">{o.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold">{o.product_name}</p>
                        <p className="text-xs text-[#77736B]">
                          {o.country} · <span className="font-mono">{o.item_reference || '-'}</span>
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold font-mono tabular-nums">
                        {formatIDR(o.price)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-[6px] text-xs font-bold ${sm.bg} ${sm.text}`}>
                          {sm.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2">
                          {(o.status === 'pending' || o.status === 'processing') && (
                            <>
                              <button
                                type="button"
                                disabled={processingId === o.id}
                                onClick={() => handleStatusChange(o, 'success')}
                                className="noko-btn px-2.5 py-1.5 bg-[#B8E8BD] border border-[#252525]/15 text-xs font-bold text-[#183B1D]"
                              >
                                Sukses
                              </button>
                              <button
                                type="button"
                                disabled={processingId === o.id}
                                onClick={() => handleStatusChange(o, 'failed')}
                                className="noko-btn px-2.5 py-1.5 bg-[#FF9EBA]/70 border border-[#252525]/15 text-xs font-bold text-[#4D1426]"
                              >
                                Gagal
                              </button>
                            </>
                          )}
                          {o.status !== 'refunded' && o.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(o)}
                              className="noko-btn px-2.5 py-1.5 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Refund Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[1600] bg-black/45 flex items-center justify-center p-4">
          <div className="noko-card max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#252525]">Refund Pesanan #{selectedOrder.id.slice(0, 8)}</h3>
            <p className="text-xs text-[#77736B]">
              Pengguna: <strong>{selectedOrder.username}</strong> · Nominal:{' '}
              <strong className="font-mono">{formatIDR(selectedOrder.price)}</strong>
            </p>
            <div>
              <label className="block text-xs font-bold mb-1">Alasan Refund (Wajib)</label>
              <textarea
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Contoh: Unit layanan gagal terhubung ke gateway"
                className="w-full p-3 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedOrder(null);
                  setRefundReason('');
                }}
                className="noko-btn px-4 py-2 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold min-h-[40px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingId === selectedOrder.id}
                onClick={handleRefund}
                className="noko-btn px-4 py-2 bg-[#FF9EBA] border border-[#252525]/20 text-xs font-bold text-[#4D1426] min-h-[40px]"
              >
                Proses Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
