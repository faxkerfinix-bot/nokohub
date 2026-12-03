import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../lib/format';

export function NotificationCenter() {
  const { notifications, unreadCount, markNotificationRead } = useAuth();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="noko-btn relative min-h-[42px] min-w-[42px] flex items-center justify-center bg-white border border-[#252525]/15 hover:bg-[#F7F5EF] text-[#252525]"
        aria-label="Pusat Notifikasi"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#FF9EBA] border border-[#252525]/25 text-[#252525] text-[11px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[320px] sm:w-[360px] noko-card p-0 overflow-hidden z-[1200] shadow-[0_6px_0_rgba(37,37,37,0.12)]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#252525]/10 bg-[#F7F5EF]">
            <span className="text-sm font-bold text-[#252525]">Notifikasi</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markNotificationRead()}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#252525] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tandai semua dibaca
              </button>
            )}
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-[#252525]/10">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#77736B]">Belum ada notifikasi.</div>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => !n.is_read && markNotificationRead(n.id)}
                  className={`w-full text-left px-4 py-3 transition-colors hover:bg-[#F7F5EF]/70 ${
                    !n.is_read ? 'bg-[#F6D84A]/18' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#252525] leading-snug">{n.title}</p>
                    {!n.is_read && (
                      <span className="text-[11px] font-semibold text-[#252525] bg-[#F6D84A] px-1.5 py-0.5 rounded-md shrink-0">
                        Baru
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#77736B] leading-relaxed">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-[#77736B] font-mono tabular-nums">
                    {formatDateTime(n.created_at)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
