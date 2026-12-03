import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Boxes, Upload } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateTime, getCountryFlag } from '../../lib/format';
import type { AdminLog, Category, InventoryItem, InventoryStatus, Product } from '../../types';

export function AdminInventoryPage() {
  const { showToast, confirm } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [history, setHistory] = useState<AdminLog[]>([]);
  const [stats, setStats] = useState({ total: 0, available: 0, reserved: 0, processing: 0, consumed: 0, removed: 0 });

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [source, setSource] = useState('authorized_sandbox');
  const [importStatus, setImportStatus] = useState<InventoryStatus>('available');
  const [bulkText, setBulkText] = useState('');
  const [importing, setImporting] = useState(false);

  const [filterStatus, setFilterStatus] = useState('all');

  const loadData = useCallback(async () => {
    try {
      const [catRes, prodRes, invRes] = await Promise.all([
        api.getAdminCategories(),
        api.getAdminProducts(),
        api.getAdminInventory('', filterStatus),
      ]);
      setCategories(catRes.categories);
      setProducts(prodRes.products);
      setItems(invRes.items);
      setStats(invRes.stats);
      setHistory(invRes.history);
      if (!selectedProductId && prodRes.products.length > 0) {
        setSelectedProductId(prodRes.products[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat inventaris.', 'error');
    }
  }, [filterStatus, selectedProductId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') return products;
    return products.filter((p) => p.category_id === selectedCategory);
  }, [products, selectedCategory]);

  const activeProduct = products.find((p) => p.id === selectedProductId);

  // Live parser stats
  const parsedStats = useMemo(() => {
    const rawLines = bulkText.split(/\r?\n/);
    const nonEmpty = rawLines.map((l) => l.trim()).filter(Boolean);
    const seen = new Set<string>();
    const validItems: string[] = [];
    let duplicateCount = 0;
    let invalidCount = 0;

    for (const line of nonEmpty) {
      if (line.length < 3 || line.length > 160) {
        invalidCount++;
        continue;
      }
      if (seen.has(line)) {
        duplicateCount++;
        continue;
      }
      seen.add(line);
      validItems.push(line);
    }

    return {
      totalLines: nonEmpty.length,
      validCount: validItems.length,
      duplicateCount,
      invalidCount,
      validItems,
    };
  }, [bulkText]);

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId) {
      showToast('Pilih produk terlebih dahulu.', 'error');
      return;
    }
    if (parsedStats.validItems.length === 0) {
      showToast('Tidak ada item valid untuk diimpor.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Konfirmasi Impor Inventaris Massal',
      message: `Impor ${parsedStats.validCount} unit ke produk "${activeProduct?.name}" (${activeProduct?.country})? Duplikat diabaikan (${parsedStats.duplicateCount}).`,
      confirmLabel: 'Ya, Impor Sekarang',
    });
    if (!ok) return;

    setImporting(true);
    try {
      const res = await api.importInventory({
        product_id: selectedProductId,
        items: parsedStats.validItems,
        source,
        status: importStatus,
      });
      showToast(
        `Impor selesai: ${res.inserted} masuk, ${res.duplicates} duplikat ditolak.`,
        'success'
      );
      setBulkText('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengimpor inventaris.', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 5 Inventory Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Stok', val: stats.total, bg: 'bg-white' },
          { label: 'Available', val: stats.available, bg: 'bg-[#B8E8BD]/55' },
          { label: 'Reserved', val: stats.reserved, bg: 'bg-[#F6D84A]/50' },
          { label: 'Consumed', val: stats.consumed, bg: 'bg-[#A9CEFF]/45' },
          { label: 'Removed', val: stats.removed, bg: 'bg-[#FF9EBA]/45' },
        ].map((s) => (
          <div key={s.label} className={`noko-card p-4 ${s.bg}`}>
            <p className="text-xs font-bold text-[#77736B]">{s.label}</p>
            <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums">{s.val}</p>
          </div>
        ))}
      </div>

      {/* Bulk Importer */}
      <form onSubmit={handleBulkImport} className="noko-card p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#252525] flex items-center gap-2">
              <Boxes className="w-5 h-5" /> Impor Inventaris Massal
            </h2>
            <p className="text-xs text-[#77736B] mt-1">
              Masukkan 1 referensi unit layanan uji atau voucher resmi per baris. Baris kosong dan duplikat otomatis disaring.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">Kategori</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Produk & Negara</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            >
              {filteredProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {getCountryFlag(p.country_code)} {p.name} ({p.country})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Sumber Inventaris</label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="authorized_sandbox"
              className="w-full px-3 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Status Awal</label>
            <select
              value={importStatus}
              onChange={(e) => setImportStatus(e.target.value as InventoryStatus)}
              className="w-full px-3 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            >
              <option value="available">available</option>
              <option value="reserved">reserved</option>
              <option value="processing">processing</option>
              <option value="consumed">consumed</option>
              <option value="removed">removed</option>
            </select>
          </div>
        </div>

        <div>
          <textarea
            rows={7}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'TEST-ITEM-001\nTEST-ITEM-002\nTEST-ITEM-003\nTEST-ITEM-004'}
            className="w-full p-4 rounded-[14px] border border-[#252525]/15 bg-[#F7F5EF]/50 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#F6D84A]"
          />

          {/* Live Counters */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
              <span>Total Baris: <strong>{parsedStats.totalLines}</strong></span>
              <span className="text-[#183B1D]">Valid: <strong>{parsedStats.validCount}</strong></span>
              <span className="text-[#77736B]">Duplikat: <strong>{parsedStats.duplicateCount}</strong></span>
              <span className="text-[#4D1426]">Tidak Valid: <strong>{parsedStats.invalidCount}</strong></span>
            </div>

            <button
              type="submit"
              disabled={importing || parsedStats.validCount === 0}
              className="noko-btn px-5 py-2.5 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)] text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 min-h-[44px]"
            >
              <Upload className="w-4 h-4" />
              {importing ? 'Mengimpor...' : `Impor ${parsedStats.validCount} Unit`}
            </button>
          </div>
        </div>
      </form>

      {/* Inventory Table & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 noko-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#252525]/10 bg-[#F7F5EF]/70 flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-[#252525]">Daftar Unit Inventaris</h3>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-1.5 rounded-[10px] border border-[#252525]/15 bg-white text-xs font-semibold"
            >
              <option value="all">Semua Status</option>
              <option value="available">available</option>
              <option value="reserved">reserved</option>
              <option value="processing">processing</option>
              <option value="consumed">consumed</option>
              <option value="removed">removed</option>
            </select>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#252525]/10 bg-[#F7F5EF]/40 text-xs font-bold text-[#77736B]">
                  <th className="py-3 px-4">Referensi Unit</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Sumber</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252525]/10">
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#252525]">{item.item_reference}</td>
                    <td className="py-2.5 px-4">
                      <span className="font-semibold">{item.product_name}</span>
                      <span className="text-xs text-[#77736B] ml-1.5">({item.country})</span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#77736B]">{item.source}</td>
                    <td className="py-2.5 px-4">
                      <select
                        value={item.status}
                        onChange={async (e) => {
                          await api.updateInventoryStatus(item.id, e.target.value);
                          showToast('Status inventaris diperbarui.', 'info');
                          loadData();
                        }}
                        className="px-2 py-1 rounded-[8px] border border-[#252525]/15 bg-[#F7F5EF] text-xs font-bold"
                      >
                        {['available', 'reserved', 'processing', 'consumed', 'removed'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 noko-card p-5">
          <h3 className="text-base font-bold text-[#252525] mb-3">Riwayat Impor & Stok</h3>
          <div className="space-y-3 max-h-[380px] overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-xs text-[#77736B]">Belum ada riwayat inventaris.</p>
            ) : (
              history.map((h) => (
                <div key={h.id} className="p-3 rounded-[12px] bg-[#F7F5EF] text-xs">
                  <p className="font-bold text-[#252525]">{h.reason}</p>
                  <p className="text-[#77736B] mt-1 font-mono tabular-nums">
                    {h.admin_username} · {formatDateTime(h.created_at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
