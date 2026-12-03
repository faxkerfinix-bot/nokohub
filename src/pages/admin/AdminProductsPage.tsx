import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Power, Trash2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { COUNTRIES_PRESET, formatIDR, getCountryFlag } from '../../lib/format';
import type { Category, Product } from '../../types';

export function AdminProductsPage() {
  const { showToast, confirm } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [country, setCountry] = useState('Indonesia');
  const [countryCode, setCountryCode] = useState('ID');
  const [price, setPrice] = useState('5000');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([api.getAdminProducts(), api.getAdminCategories()]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
      if (!categoryId && catRes.categories.length > 0) {
        setCategoryId(catRes.categories[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat produk.', 'error');
    } finally {
      setLoading(false);
    }
  }, [categoryId, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setCountry('Indonesia');
    setCountryCode('ID');
    setPrice('5000');
    setDescription('');
    setIsActive(true);
  };

  const handleCountryChange = (selectedCountry: string) => {
    setCountry(selectedCountry);
    const preset = COUNTRIES_PRESET.find((c) => c.name === selectedCountry);
    if (preset) setCountryCode(preset.code);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    if (!Number.isInteger(numericPrice) || numericPrice < 0) {
      showToast('Harga harus berupa bilangan bulat IDR yang valid.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        category_id: categoryId,
        country,
        country_code: countryCode,
        price: numericPrice,
        description,
        is_active: isActive,
      };
      if (editing) {
        await api.updateProduct(editing.id, payload);
        showToast('Produk berhasil diperbarui.', 'success');
      } else {
        await api.createProduct(payload);
        showToast('Produk baru berhasil ditambahkan.', 'success');
      }
      resetForm();
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan produk.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p: Product) => {
    try {
      await api.updateProduct(p.id, { is_active: !p.is_active });
      showToast(`Produk ${p.name} ${!p.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const handleDelete = async (p: Product) => {
    const ok = await confirm({
      title: `Hapus Produk "${p.name}"?`,
      message: 'Produk yang sudah memiliki pesanan tidak dapat dihapus permanen.',
      confirmLabel: 'Hapus Produk',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteProduct(p.id);
      showToast('Produk dihapus.', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus produk.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleSubmit} className="lg:col-span-4 noko-card p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#252525]">{editing ? 'Edit Produk' : 'Tambah Produk'}</h2>
          {editing && (
            <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#77736B] hover:underline">
              Batal
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">1. Nama Produk</label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="SMS Test Route ID-02"
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">2. Kategori</label>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">3. Negara</label>
          <select
            value={country}
            onChange={(e) => handleCountryChange(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          >
            {COUNTRIES_PRESET.map((c) => (
              <option key={c.code} value={c.name}>
                {getCountryFlag(c.code)} {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">4. Harga (IDR)</label>
          <input
            type="number"
            required
            min={0}
            step={100}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm font-mono tabular-nums min-h-[42px]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">5. Deskripsi</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi layanan resmi"
            className="w-full px-3.5 py-2 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
          />
        </div>

        <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="w-4 h-4 accent-[#252525]"
          />
          6. Produk Aktif
        </label>

        <button
          type="submit"
          disabled={saving}
          className="noko-btn w-full py-2.5 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)] text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Menyimpan...' : editing ? 'Perbarui Produk' : 'Simpan Produk'}
        </button>
      </form>

      <div className="lg:col-span-8 noko-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#252525]/10 bg-[#F7F5EF]/70">
          <h2 className="text-base font-bold text-[#252525]">Katalog Produk & Harga Negara</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Memuat produk...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#252525]/10 bg-[#F7F5EF]/50 text-xs font-bold text-[#77736B]">
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Negara</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                  <th className="py-3 px-4 text-right">Stok</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252525]/10">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F7F5EF]/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#252525]">{p.name}</p>
                      <p className="text-xs text-[#77736B]">{p.category_name}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {getCountryFlag(p.country_code)} {p.country}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold font-mono tabular-nums">
                      {formatIDR(p.price)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                      {p.available_stock}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${
                          p.is_active ? 'bg-[#B8E8BD] text-[#183B1D]' : 'bg-[#FF9EBA] text-[#4D1426]'
                        }`}
                      >
                        {p.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(p);
                            setName(p.name);
                            setCategoryId(p.category_id);
                            setCountry(p.country);
                            setCountryCode(p.country_code);
                            setPrice(String(p.price));
                            setDescription(p.description);
                            setIsActive(p.is_active);
                          }}
                          className="noko-btn p-1.5 bg-[#F7F5EF] border border-[#252525]/15 hover:bg-[#F6D84A]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(p)}
                          className="noko-btn p-1.5 bg-[#F7F5EF] border border-[#252525]/15 hover:bg-[#A9CEFF]"
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="noko-btn p-1.5 bg-[#FF9EBA]/50 border border-[#252525]/15 hover:bg-[#FF9EBA]"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-[#4D1426]" />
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
    </div>
  );
}
