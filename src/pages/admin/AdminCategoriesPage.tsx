import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Power, Trash2 } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { formatDateOnly } from '../../lib/format';
import type { Category } from '../../types';

export function AdminCategoriesPage() {
  const { showToast, confirm } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminCategories();
      setCategories(res.categories);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat kategori.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const resetForm = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateCategory(editing.id, { name, description, is_active: isActive });
        showToast('Kategori berhasil diperbarui.', 'success');
      } else {
        await api.createCategory({ name, description, is_active: isActive });
        showToast('Kategori baru berhasil ditambahkan.', 'success');
      }
      resetForm();
      await loadCategories();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan kategori.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (cat: Category) => {
    try {
      await api.updateCategory(cat.id, { is_active: !cat.is_active });
      showToast(`Kategori ${cat.name} ${!cat.is_active ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
      await loadCategories();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  const handleDelete = async (cat: Category) => {
    const ok = await confirm({
      title: `Hapus Kategori "${cat.name}"?`,
      message: 'Kategori yang masih memiliki produk terkait tidak dapat dihapus sebelum produk dipindahkan.',
      confirmLabel: 'Hapus Kategori',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteCategory(cat.id);
      showToast('Kategori berhasil dihapus.', 'success');
      await loadCategories();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus kategori.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form onSubmit={handleSubmit} className="lg:col-span-4 noko-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#252525]">
            {editing ? 'Edit Kategori' : 'Tambah Kategori'}
          </h2>
          {editing && (
            <button type="button" onClick={resetForm} className="text-xs font-semibold text-[#77736B] hover:underline">
              Batal Edit
            </button>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Nama Kategori</label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Pengujian SMS Resmi"
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[44px]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Deskripsi</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Penjelasan singkat layanan dalam kategori ini"
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="w-4 h-4 accent-[#252525]"
          />
          Kategori Aktif
        </label>

        <button
          type="submit"
          disabled={saving}
          className="noko-btn w-full py-2.5 px-4 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)] text-sm font-bold inline-flex items-center justify-center gap-2 min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Buat Kategori'}
        </button>
      </form>

      <div className="lg:col-span-8 noko-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[#252525]/10 bg-[#F7F5EF]/70">
          <h2 className="text-base font-bold text-[#252525]">Daftar Kategori</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#77736B]">Memuat kategori...</div>
        ) : (
          <div className="divide-y divide-[#252525]/10">
            {categories.map((cat) => (
              <div key={cat.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-[#252525]">{cat.name}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${
                        cat.is_active ? 'bg-[#B8E8BD] text-[#183B1D]' : 'bg-[#FF9EBA] text-[#4D1426]'
                      }`}
                    >
                      {cat.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#77736B]">{cat.description || '-'}</p>
                  <p className="mt-1 text-[11px] font-mono text-[#77736B]">
                    {cat.product_count ?? 0} produk · Dibuat {formatDateOnly(cat.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(cat);
                      setName(cat.name);
                      setDescription(cat.description);
                      setIsActive(cat.is_active);
                    }}
                    className="noko-btn p-2 bg-[#F7F5EF] border border-[#252525]/15 hover:bg-[#F6D84A]"
                    title="Edit"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(cat)}
                    className="noko-btn p-2 bg-[#F7F5EF] border border-[#252525]/15 hover:bg-[#A9CEFF]"
                    title={cat.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(cat)}
                    className="noko-btn p-2 bg-[#FF9EBA]/50 border border-[#252525]/15 hover:bg-[#FF9EBA]"
                    title="Hapus"
                  >
                    <Trash2 className="w-4 h-4 text-[#4D1426]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
