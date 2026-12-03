import { useEffect, useState } from 'react';
import { ExternalLink, Headphones, MessageCircle, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DISMISS_STORAGE_KEY = 'nokohub_support_dismissed_date';

function getLocalDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function SupportPopup({
  manualOpen,
  onCloseManual,
}: {
  manualOpen?: boolean;
  onCloseManual?: () => void;
}) {
  const { settings } = useAuth();
  const [autoOpen, setAutoOpen] = useState(false);
  const [dontShowToday, setDontShowToday] = useState(false);

  const hasSupportLinks = Boolean(settings.support_whatsapp || settings.support_telegram);
  const isOpen = Boolean(manualOpen || autoOpen);

  useEffect(() => {
    if (!hasSupportLinks) return;
    try {
      const dismissedDate = localStorage.getItem(DISMISS_STORAGE_KEY);
      const today = getLocalDateKey();
      if (dismissedDate === today) return;

      const timer = setTimeout(() => {
        setAutoOpen(true);
      }, 2500);
      return () => clearTimeout(timer);
    } catch {
      // ignore storage failure
    }
  }, [hasSupportLinks]);

  const handleClose = () => {
    if (dontShowToday) {
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, getLocalDateKey());
      } catch {
        // ignore
      }
    }
    setAutoOpen(false);
    onCloseManual?.();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1500] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="noko-card max-w-md w-full p-6 relative shadow-[0_6px_0_rgba(37,37,37,0.16)]">
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 right-4 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[10px] border border-[#252525]/15 bg-[#F7F5EF] hover:bg-[#ECE8DC] text-[#252525]"
          aria-label="Tutup popup dukungan"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 rounded-[14px] bg-[#A9CEFF] border border-[#252525]/15 flex items-center justify-center">
          <Headphones className="w-6 h-6 text-[#252525]" />
        </div>

        <h3 className="mt-4 text-xl font-bold text-[#252525]">Dukungan Pelanggan NOKOHUB</h3>
        <p className="mt-1.5 text-sm text-[#77736B] leading-relaxed">
          Butuh bantuan verifikasi deposit atau pertanyaan layanan? Hubungi kanal dukungan resmi kami di bawah ini.
        </p>

        <div className="mt-5 space-y-3">
          {settings.support_whatsapp ? (
            <a
              href={settings.support_whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="noko-btn w-full flex items-center justify-between px-4 py-3 bg-[#B8E8BD] border border-[#252525]/15 text-[#183B1D] font-bold text-sm hover:brightness-95 min-h-[48px]"
            >
              <span className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5" />
                Buka Dukungan WhatsApp
              </span>
              <ExternalLink className="w-4 h-4" />
            </a>
          ) : null}

          {settings.support_telegram ? (
            <a
              href={settings.support_telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="noko-btn w-full flex items-center justify-between px-4 py-3 bg-[#A9CEFF] border border-[#252525]/15 text-[#142D4C] font-bold text-sm hover:brightness-95 min-h-[48px]"
            >
              <span className="flex items-center gap-2.5">
                <Send className="w-5 h-5" />
                Buka Dukungan Telegram
              </span>
              <ExternalLink className="w-4 h-4" />
            </a>
          ) : null}

          {!hasSupportLinks && (
            <div className="p-4 rounded-[14px] bg-[#F7F5EF] border border-[#252525]/12 text-xs text-[#77736B]">
              Tautan dukungan WhatsApp dan Telegram belum dikonfigurasi oleh administrator di menu Pengaturan Situs.
            </div>
          )}
        </div>

        <label className="mt-5 flex items-center gap-2.5 cursor-pointer select-none text-xs text-[#77736B]">
          <input
            type="checkbox"
            checked={dontShowToday}
            onChange={(e) => setDontShowToday(e.target.checked)}
            className="w-4 h-4 rounded accent-[#252525]"
          />
          <span>Jangan tampilkan lagi hari ini</span>
        </label>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="noko-btn px-5 py-2.5 text-sm font-bold bg-[#F6D84A] border border-[#252525]/20 text-[#252525] hover:bg-[#f2cf2e] min-h-[44px]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
