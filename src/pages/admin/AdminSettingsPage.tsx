import React, { useEffect, useState } from 'react';
import { QrCode, Save, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';

export function AdminSettingsPage() {
  const { settings, refreshSettings } = useAuth();
  const { showToast } = useToast();

  const [brandTagline, setBrandTagline] = useState(settings.brand_tagline || '');
  const [announcementTitle, setAnnouncementTitle] = useState(settings.announcement_title || '');
  const [announcementBody, setAnnouncementBody] = useState(settings.announcement_body || '');
  const [qrisImageUrl, setQrisImageUrl] = useState(settings.qris_image_url || '/foto.jpg');
  const [supportWhatsapp, setSupportWhatsapp] = useState(settings.support_whatsapp || '');
  const [supportTelegram, setSupportTelegram] = useState(settings.support_telegram || '');
  const [broadcastAnnouncement, setBroadcastAnnouncement] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBrandTagline(settings.brand_tagline || '');
    setAnnouncementTitle(settings.announcement_title || '');
    setAnnouncementBody(settings.announcement_body || '');
    setQrisImageUrl(settings.qris_image_url || '/foto.jpg');
    setSupportWhatsapp(settings.support_whatsapp || '');
    setSupportTelegram(settings.support_telegram || '');
  }, [settings]);

  const handleQrisFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file QRIS maksimal 2MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setQrisImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSiteSettings({
        brand_tagline: brandTagline,
        announcement_title: announcementTitle,
        announcement_body: announcementBody,
        qris_image_url: qrisImageUrl,
        support_whatsapp: supportWhatsapp,
        support_telegram: supportTelegram,
        broadcastAnnouncement,
      });
      await refreshSettings();
      setBroadcastAnnouncement(false);
      showToast('Pengaturan situs berhasil disimpan.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
      {/* QRIS Configuration */}
      <div className="noko-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <QrCode className="w-5 h-5" />
          <h2 className="text-base font-bold text-[#252525]">Gambar QRIS Deposit</h2>
        </div>
        <p className="text-xs text-[#77736B]">
          Secara default menggunakan <span className="font-mono">/foto.jpg</span>. Anda dapat mengunggah gambar QRIS langsung atau mengisi URL gambar.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-4 flex justify-center p-3 rounded-[14px] bg-[#F7F5EF] border border-[#252525]/15">
            {qrisImageUrl ? (
              <img
                src={qrisImageUrl}
                alt="Preview QRIS"
                referrerPolicy="no-referrer"
                className="w-36 h-36 object-contain rounded-[10px] bg-white"
              />
            ) : (
              <div className="w-36 h-36 flex items-center justify-center text-xs text-[#77736B]">Belum ada gambar</div>
            )}
          </div>

          <div className="sm:col-span-8 space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">Path atau URL QRIS</label>
              <input
                type="text"
                value={qrisImageUrl}
                onChange={(e) => setQrisImageUrl(e.target.value)}
                placeholder="/foto.jpg"
                className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm font-mono min-h-[42px]"
              />
            </div>

            <label className="noko-btn inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#252525]/15 text-xs font-bold cursor-pointer hover:bg-[#F7F5EF] min-h-[40px]">
              <Upload className="w-4 h-4" />
              Unggah Gambar QRIS (JPG/PNG)
              <input type="file" accept="image/*" onChange={handleQrisFileUpload} className="hidden" />
            </label>
          </div>
        </div>
      </div>

      {/* Announcements & Tagline */}
      <div className="noko-card p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#252525]">Pengumuman & Identitas Situs</h2>
        <div>
          <label className="block text-xs font-bold mb-1">Tagline Situs</label>
          <input
            type="text"
            value={brandTagline}
            onChange={(e) => setBrandTagline(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">Judul Pengumuman</label>
          <input
            type="text"
            value={announcementTitle}
            onChange={(e) => setAnnouncementTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">Isi Pengumuman</label>
          <textarea
            rows={3}
            value={announcementBody}
            onChange={(e) => setAnnouncementBody(e.target.value)}
            className="w-full p-3.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm"
          />
        </div>
        <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={broadcastAnnouncement}
            onChange={(e) => setBroadcastAnnouncement(e.target.checked)}
            className="w-4 h-4 accent-[#252525]"
          />
          Kirim sebagai notifikasi real-time ke seluruh klien aktif saat menyimpan
        </label>
      </div>

      {/* Support Links */}
      <div className="noko-card p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#252525]">Tautan Dukungan Pelanggan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">URL Dukungan WhatsApp</label>
            <input
              type="url"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              placeholder="https://wa.me/628..."
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">URL Dukungan Telegram</label>
            <input
              type="url"
              value={supportTelegram}
              onChange={(e) => setSupportTelegram(e.target.value)}
              placeholder="https://t.me/username_dukungan"
              className="w-full px-3.5 py-2.5 rounded-[12px] border border-[#252525]/15 bg-[#F7F5EF]/60 text-sm min-h-[42px]"
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="noko-btn px-6 py-3 bg-[#F6D84A] border border-[#252525]/20 shadow-[0_3px_0_rgba(37,37,37,0.14)] text-sm font-bold inline-flex items-center gap-2 min-h-[48px]"
      >
        <Save className="w-4 h-4" />
        {saving ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}
      </button>
    </form>
  );
}
