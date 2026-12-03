import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateTime, formatIDR, getDepositStatusMeta } from '../../lib/format';
import type { Deposit } from '../../types';

export function AdminDepositsPage() {
  const { showToast, confirm } = useToast();
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [loading, setLoading] = useState(true);

  const [actionModal, setActionModal] = useState<{
    deposit: Deposit;
    mode: 'reject' | 'correct';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [targetStatus, setTargetStatus] = useState('approved');
  const [submitting, setSubmitting] = useState(false);

  const loadDeposits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminDeposits();
      setDeposits(res.deposits);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat deposit.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const handleApprove = async (dep: Deposit) => {
    const ok = await confirm({
      title: 'Setujui Deposit QRIS?',
      message: `Kreditkan saldo ${formatIDR(dep.total_amount)} ke akun ${dep.username}? Pastikan dana dengan kode unik Rp${dep.unique_code} sudah masuk.`,
      confirmLabel: 'Ya, Setujui & Kreditkan',
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      await api.approveDeposit(dep.id, 'Pembayaran QRIS terverifikasi');
      showToast(`Deposit ${dep.username} sebesar ${formatIDR(dep.total_amount)} disetujui!`, 'success');
      await loadDeposits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyetujui deposit.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleModalSubmit = async () => {
    if (!actionModal) return;
    if (reason.trim().length < 3) {
      showToast('Alasan wajib diisi (min. 3 karakter).', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (actionModal.mode === 'reject') {
        await api.rejectDeposit(actionModal.deposit.id, reason.trim());
        showToast('Deposit ditolak.', 'info');
      } else {
        await api.correctDeposit(actionModal.deposit.id, targetStatus, reason.trim());
        showToast('Status deposit dikoreksi.', 'success');
      }
      setActionModal(null);
      setReason('');
      await loadDeposits();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses tindakan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[#77736B]">
          Verifikasi transfer QRIS sesuai nominal total (termasuk kode unik Rp1–Rp111).
        </p>
        <button
          type="button"
          onClick={loadDeposits}
          className="noko-btn p-2.5 bg-white border border-[#252525]/15 min-h-[42px] min-w-[42px] flex items-center justify-center"
          aria-label="Segarkan"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="noko-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Memuat daftar deposit...</div>
        ) : deposits.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Belum ada permintaan deposit.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#252525]/10 bg-[#F7F5EF]/70 text-xs font-bold text-[#77736B]">
                  <th className="py-3 px-4">ID Deposit</th>
                  <th className="py-3 px-4">Pengguna</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Kode Unik</th>
                  <th className="py-3 px-4 text-right">Total Transfer</th>
                  <th className="py-3 px-4">Dibuat / Kedaluwarsa</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252525]/10">
                {deposits.map((d) => {
                  const sm = getDepositStatusMeta(d.status);
                  return (
                    <tr key={d.id} className="hover:bg-[#F7F5EF]/40">
                      <td className="py-3 px-4 font-mono text-xs text-[#77736B]">{d.id.slice(0, 8)}...</td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-[#252525]">{d.username}</p>
                        <p className="text-xs text-[#77736B]">{d.email}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatIDR(d.amount)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">+{d.unique_code}</td>
                      <td className="py-3 px-4 text-right font-extrabold font-mono tabular-nums text-[#252525]">
                        {formatIDR(d.total_amount)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-[#77736B]">
                        <p>{formatDateTime(d.created_at)}</p>
                        <p>Exp: {formatDateTime(d.expires_at)}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-[6px] text-xs font-bold ${sm.bg} ${sm.text}`}>
                          {sm.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {d.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleApprove(d)}
                                className="noko-btn px-2.5 py-1.5 bg-[#B8E8BD] border border-[#252525]/15 text-xs font-bold text-[#183B1D] inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionModal({ deposit: d, mode: 'reject' });
                                  setReason('');
                                }}
                                className="noko-btn px-2.5 py-1.5 bg-[#FF9EBA]/70 border border-[#252525]/15 text-xs font-bold text-[#4D1426] inline-flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" />
                                Tolak
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActionModal({ deposit: d, mode: 'correct' });
                              setTargetStatus(d.status);
                              setReason('');
                            }}
                            className="noko-btn px-2.5 py-1.5 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold inline-flex items-center gap-1"
                            title="Koreksi Status"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            Koreksi
                          </button>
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

      {/* Reject / Correct Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-[1600] bg-black/45 flex items-center justify-center p-4">
          <div className="noko-card max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#252525]">
              {actionModal.mode === 'reject' ? 'Tolak Permintaan Deposit' : 'Koreksi Status Deposit'}
            </h3>
            <p className="text-xs text-[#77736B]">
              Pengguna: <strong>{actionModal.deposit.username}</strong> · Total:{' '}
              <strong className="font-mono">{formatIDR(actionModal.deposit.total_amount)}</strong>
            </p>

            {actionModal.mode === 'correct' && (
              <div>
                <label className="block text-xs font-bold mb-1">Status Baru</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
                >
                  {['pending', 'approved', 'rejected', 'expired', 'cancelled'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">Alasan (Wajib Tercatat di Audit Log)</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Tuliskan alasan verifikasi atau koreksi..."
                className="w-full p-3 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="noko-btn px-4 py-2 bg-[#F7F5EF] border border-[#252525]/15 text-xs font-bold min-h-[40px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleModalSubmit}
                className="noko-btn px-4 py-2 bg-[#F6D84A] border border-[#252525]/20 text-xs font-bold text-[#252525] min-h-[40px]"
              >
                Simpan Tindakan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
