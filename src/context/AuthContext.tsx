import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { NotificationItem, SiteSettings, UserProfile } from '../types';
import { useToast } from './ToastContext';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  needsAdminSetup: boolean;
  requiresPasscode: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  settings: SiteSettings;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  markNotificationRead: (id?: string) => Promise<void>;
  logout: () => Promise<void>;
  setUserState: (user: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settings, setSettings] = useState<SiteSettings>({ qris_image_url: '/foto.jpg' });

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.getPublicSettings();
      setSettings(s);
    } catch {
      // keep defaults
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore if logged out
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const [me, boot] = await Promise.all([api.getMe(), api.getBootstrapStatus()]);
      setUser(me);
      setNeedsAdminSetup(boot.needsAdminSetup);
      setRequiresPasscode(boot.requiresPasscode);
      if (me) {
        await refreshNotifications();
      } else {
        setNotifications([]);
        setUnreadCount(0);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshUser();
    refreshSettings();
  }, [refreshUser, refreshSettings]);

  // Real-Time Subscription (Supabase Realtime OR Express SSE)
  useEffect(() => {
    if (!user) return;

    if (isSupabaseConfigured && supabase) {
      const sb = supabase;
      const channel = sb
        .channel(`nokohub-user-${user.id}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          (payload) => {
            const newNotif = payload.new as NotificationItem;
            setNotifications((prev) => (prev.some((n) => n.id === newNotif.id) ? prev : [newNotif, ...prev]));
            setUnreadCount((c) => c + 1);
            showToast(`${newNotif.title}: ${newNotif.message}`, 'info');
            refreshUser();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'deposits', filter: `user_id=eq.${user.id}` },
          () => {
            refreshUser();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` },
          () => {
            refreshUser();
          }
        )
        .subscribe();

      return () => {
        sb.removeChannel(channel);
      };
    }

    const evtSource = new EventSource('/api/realtime/stream', { withCredentials: true });
    const onNotif = (e: MessageEvent) => {
      try {
        const item = JSON.parse(e.data) as NotificationItem;
        setNotifications((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
        setUnreadCount((c) => c + 1);
        showToast(`${item.title}: ${item.message}`, 'info');
        refreshUser();
      } catch {
        // ignore malformed
      }
    };
    const onStateChange = () => {
      refreshUser();
    };
    const onSettingsChange = () => {
      refreshSettings();
    };

    evtSource.addEventListener('notification', onNotif);
    evtSource.addEventListener('deposit_update', onStateChange);
    evtSource.addEventListener('order_update', onStateChange);
    evtSource.addEventListener('settings_update', onSettingsChange);

    return () => {
      evtSource.close();
    };
  }, [user?.id, showToast, refreshUser, refreshSettings]);

  const markNotificationRead = async (id?: string) => {
    await api.markNotificationsRead(id);
    if (id) {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } else {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    }
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        needsAdminSetup,
        requiresPasscode,
        notifications,
        unreadCount,
        settings,
        refreshUser,
        refreshNotifications,
        refreshSettings,
        markNotificationRead,
        logout,
        setUserState: setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
