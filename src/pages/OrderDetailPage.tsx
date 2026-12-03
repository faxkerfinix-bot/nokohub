import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateTime, formatIDR, getCountryFlag, getOrderStatusMeta } from '../lib/format';
import { Link } from '../lib/router';
import type { Order, OrderHistoryEntry } from '../types';

export function OrderDetailPage({ orderId }: { orderId: string }) {
  const { refreshUser } = useAuth();
  const { showToast, confirm } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<OrderHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getOrderDetails(orderId);
      setOrder(res.order);
      setHistory(res.history);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat detail pesanan.', 'error');
    } finally {
      setLoading(false);
    }
  }, [orderId, showToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleCopyRef = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    showToast('Referensi layanan disalin.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    const ok = await confirm({
      title: 'Batalkan Pesanan?',
      message: 'Saldo sebesar ' + formatIDR(order.price) + ' akan dikembalikan otomatis ke dompet Anda.',
      confirmLabel: 'Ya, Batalkan',
      destructive: true,
    });
    if (!ok) return;
    setCancelling(true);
    try {
      await api.cancelOrder(order.id, 'Dibatalkan oleh pengguna');
      showToast('Pesanan dibatalkan dan saldo dikembalikan.', 'success');
      await Promise.all([loadDetail(), refreshUser()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membatalkan pesanan.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return <div className="noko-card p-8 text-center text-sm text-[#77736B]">Memuat detail pesanan...</div>;
  }

  if (!order) {
    return (
      <div className="noko-card p-8 text-center">
        <p className="text-base font-bold text-[#252525]">Pesanan tidak ditemukan</p>
        <Link to="/orders" className="mt-3 inline-block text-sm font-bold underline">
          Kembali ke Riwayat
        </Link>
      </div>
    );
  }

  const sm = getOrderStatusMeta(order.status);

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <Link
        to="/orders"
        className="inline-flex items-center gap-2 text-sm font-bold text-[#77736B] hover:text-[#252525]"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali ke Riwayat Pesanan
      </Link>

      <div className="noko-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#252525]/10">
          <div>
            <p className="text-xs font-mono text-[#77736B]">ID PESANAN: {order.id}</p>
            <h1 className="text-xl font-extrabold text-[#252525] mt-1">{order.product_name}</h1>
            <p className="text-xs text-[#77736B] mt-0.5">
              {order.category_name} · {getCountryFlag(order.country_code || '')} {order.country}
            </p>
          </div>
          <span className={`self-start px-3 py-1.5 rounded-[10px] text-xs font-bold ${sm.bg} ${sm.text}`}>
            {sm.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-[14px] bg-[#F7F5EF]">
            <p className="text-xs text-[#77736B]">Harga Layanan</p>
            <p className="text-base font-extrabold font-mono tabular-nums mt-1">{formatIDR(order.price)}</p>
          </div>
          <div className="p-3.5 rounded-[14px] bg-[#F7F5EF]">
            <p className="text-xs text-[#77736B]">Tanggal Dibuat</p>
            <p className="text-sm font-semibold font-mono tabular-nums mt-1">{formatDateTime(order.created_at)}</p>
          </div>
          <div className="p-3.5 rounded-[14px] bg-[#F7F5EF]">
            <p className="text-xs text-[#77736B]">Tanggal Selesai</p>
            <p className="text-sm font-semibold font-mono tabular-nums mt-1">{formatDateTime(order.completed_at)}</p>
          </div>
        </div>

        {order.item_reference && (
          <div className="p-4 rounded-[14px] bg-[#B8E8BD]/45 border border-[#252525]/15 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#183B1D]">Referensi Unit Layanan</p>
              <p className="text-base font-extrabold font-mono text-[#252525] mt-0.5 break-all">
                {order.item_reference}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyRef(order.item_reference!)}
              className="noko-btn px-3.5 py-2 bg-white border border-[#252525]/15 text-xs font-bold flex items-center gap-1.5 shrink-0 min-h-[40px]"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>
        )}

        {(order.status === 'pending' || order.status === 'processing') && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelOrder}
              className="noko-btn inline-flex items-center gap-2 px-4 py-2.5 bg-[#FF9EBA] border border-[#252525]/20 text-xs font-bold text-[#4D1426] hover:brightness-95 min-h-[44px]"
            >
              <XCircle className="w-4 h-4" />
              {cancelling ? 'Membatalkan...' : 'Batalkan Pesanan'}
            </button>
          </div>
        )}
      </div>

      {/* Status History */}
      <div className="noko-card p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#252525] mb-4">Riwayat Perubahan Status</h2>
        {history.length === 0 ? (
          <p className="text-xs text-[#77736B]">Belum ada catatan riwayat.</p>
        ) : (
          <div className="space-y-3">
            {history.map((h) => {
              const meta = getOrderStatusMeta(h.new_status);
              return (
                <div key={h.id} className="p-3.5 rounded-[12px] bg-[#F7F5EF] flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${meta.bg} ${meta.text}`}>
                        {meta.label}
                      </span>
                      {h.old_status && (
                        <span className="text-xs text-[#77736B]">dari {getOrderStatusMeta(h.old_status).label}</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[#252525]">{h.reason || 'Pembaruan status'}</p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#77736B] shrink-0">
                    {formatDateTime(h.created_at)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
