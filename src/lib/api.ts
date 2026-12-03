import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AdminLog,
  AdminStatsData,
  Category,
  ClientDashboardData,
  Deposit,
  InventoryItem,
  NotificationItem,
  Order,
  OrderHistoryEntry,
  Product,
  ReferralEntry,
  SiteSettings,
  UserProfile,
  WalletTransaction,
} from '../types';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-Requested-With'] = 'XMLHttpRequest';
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi gangguan server.');
  }
  return data as T;
}

export const api = {
  isSupabase: isSupabaseConfigured,

  async getBootstrapStatus(): Promise<{ needsAdminSetup: boolean; requiresPasscode: boolean }> {
    if (isSupabaseConfigured) return { needsAdminSetup: false, requiresPasscode: false };
    return request('/api/auth/bootstrap-status');
  },

  async bootstrapAdmin(payload: { username: string; email: string; password: string; passcode?: string }): Promise<{ user: UserProfile }> {
    return request('/api/auth/bootstrap-admin', { method: 'POST', body: JSON.stringify(payload) });
  },

  async getMe(): Promise<UserProfile | null> {
    if (isSupabaseConfigured && supabase) {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return null;
      const { data, error } = await supabase.from('profiles').select('*').eq('id', authData.user.id).single();
      if (error || !data) return null;
      return data as UserProfile;
    }
    try {
      const res = await request<{ user: UserProfile }>('/api/auth/me');
      return res.user;
    } catch {
      return null;
    }
  },

  async login(identifier: string, password: string): Promise<UserProfile> {
    if (isSupabaseConfigured && supabase) {
      let email = identifier.trim();
      if (!email.includes('@')) {
        const { data: found } = await supabase.from('profiles').select('email').eq('username', email).maybeSingle();
        if (!found?.email) throw new Error('Username atau kata sandi salah.');
        email = found.email;
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) throw new Error('Email/username atau kata sandi salah.');
      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();
      if (profErr || !profile) throw new Error('Profil tidak ditemukan.');
      if (!profile.is_active) {
        await supabase.auth.signOut();
        throw new Error('Akun Anda sedang dinonaktifkan oleh administrator.');
      }
      return profile as UserProfile;
    }
    const res = await request<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    return res.user;
  },

  async register(payload: {
    username: string;
    email: string;
    phone?: string;
    password: string;
    confirmPassword: string;
    referralCode?: string;
  }): Promise<UserProfile> {
    if (isSupabaseConfigured && supabase) {
      if (payload.password !== payload.confirmPassword) {
        throw new Error('Konfirmasi kata sandi tidak cocok.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        options: {
          data: {
            username: payload.username.trim(),
            phone: payload.phone?.trim() || '',
            referral_code: payload.referralCode?.trim().toUpperCase() || '',
          },
        },
      });
      if (error || !data.user) throw new Error(error?.message || 'Pendaftaran gagal.');
      const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
      return profile as UserProfile;
    }
    const res = await request<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.user;
  },

  async logout(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      return;
    }
    await request('/api/auth/logout', { method: 'POST' });
  },

  async requestPasswordReset(email: string): Promise<{ message: string; previewResetHint?: string }> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw new Error(error.message);
      return { message: 'Tautan reset kata sandi telah dikirim ke email Anda.' };
    }
    return request('/api/auth/reset-password/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async confirmPasswordReset(payload: { email: string; token: string; newPassword: string }): Promise<{ message: string }> {
    return request('/api/auth/reset-password/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateProfile(payload: { username: string; phone: string }): Promise<UserProfile> {
    if (isSupabaseConfigured && supabase) {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) throw new Error('Tidak terautentikasi.');
      const { data, error } = await supabase
        .from('profiles')
        .update({ username: payload.username.trim(), phone: payload.phone.trim() })
        .eq('id', authData.user.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as UserProfile;
    }
    const res = await request<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.user;
  },

  async changePassword(payload: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      if (payload.newPassword !== payload.confirmPassword) {
        throw new Error('Konfirmasi kata sandi tidak cocok.');
      }
      const { error } = await supabase.auth.updateUser({ password: payload.newPassword });
      if (error) throw new Error(error.message);
      return;
    }
    await request('/api/profile/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getPublicSettings(): Promise<SiteSettings> {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.from('site_settings').select('setting_key, setting_value');
      const map: Record<string, string> = {};
      for (const row of data || []) {
        map[row.setting_key] = row.setting_value;
      }
      return map;
    }
    return request('/api/public/settings');
  },

  async getCatalog(): Promise<{ categories: Category[]; products: Product[] }> {
    if (isSupabaseConfigured && supabase) {
      const [{ data: categories }, { data: products }] = await Promise.all([
        supabase.from('categories').select('*').eq('is_active', true).order('name'),
        supabase.from('catalog_products').select('*').order('country'),
      ]);
      return {
        categories: (categories || []) as Category[],
        products: (products || []) as Product[],
      };
    }
    return request('/api/catalog');
  },

  async getDashboard(): Promise<ClientDashboardData> {
    if (isSupabaseConfigured && supabase) {
      const { data: stats } = await supabase.rpc('get_dashboard_statistics');
      const [{ data: recentOrders }, { data: recentTransactions }] = await Promise.all([
        supabase
          .from('orders')
          .select('*, products(name, country, country_code)')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('wallet_transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(6),
      ]);
      return {
        stats: stats || { balance: 0, total_orders: 0, success_orders: 0, qualified_referrals: 0 },
        recentOrders: (recentOrders || []).map((o: Record<string, unknown>) => ({
          ...o,
          product_name: (o.products as Record<string, string> | undefined)?.name,
          country: (o.products as Record<string, string> | undefined)?.country,
          country_code: (o.products as Record<string, string> | undefined)?.country_code,
        })) as Order[],
        recentTransactions: (recentTransactions || []) as WalletTransaction[],
      };
    }
    return request('/api/dashboard');
  },

  async createOrder(productId: string, idempotencyKey: string): Promise<{ order_id: string; status: string }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('create_order', {
        p_product_id: productId,
        p_idempotency_key: idempotencyKey,
      });
      if (error) throw new Error(error.message);
      return data as { order_id: string; status: string };
    }
    return request('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ product_id: productId, idempotency_key: idempotencyKey }),
    });
  },

  async getOrders(params: {
    search?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }): Promise<{ orders: Order[]; total: number; page: number; totalPages: number }> {
    if (isSupabaseConfigured && supabase) {
      const page = params.page || 1;
      const limit = params.limit || 10;
      let q = supabase
        .from('orders')
        .select('*, products(name, country, country_code)', { count: 'exact' })
        .order('created_at', { ascending: false });
      if (params.status && params.status !== 'all') q = q.eq('status', params.status);
      if (params.dateFrom) q = q.gte('created_at', params.dateFrom);
      if (params.dateTo) q = q.lte('created_at', `${params.dateTo}T23:59:59`);
      if (params.search) q = q.ilike('id', `%${params.search}%`);
      const { data, count, error } = await q.range((page - 1) * limit, page * limit - 1);
      if (error) throw new Error(error.message);
      const mapped = (data || []).map((o: Record<string, unknown>) => ({
        ...o,
        product_name: (o.products as Record<string, string> | undefined)?.name,
        country: (o.products as Record<string, string> | undefined)?.country,
        country_code: (o.products as Record<string, string> | undefined)?.country_code,
      })) as Order[];
      return {
        orders: mapped,
        total: count || 0,
        page,
        totalPages: Math.max(1, Math.ceil((count || 0) / limit)),
      };
    }
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.status) sp.set('status', params.status);
    if (params.dateFrom) sp.set('dateFrom', params.dateFrom);
    if (params.dateTo) sp.set('dateTo', params.dateTo);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    return request(`/api/orders?${sp.toString()}`);
  },

  async getOrderDetails(id: string): Promise<{ order: Order; history: OrderHistoryEntry[] }> {
    if (isSupabaseConfigured && supabase) {
      const [{ data: order, error }, { data: history }] = await Promise.all([
        supabase.from('orders').select('*, products(name, country, country_code, categories(name))').eq('id', id).single(),
        supabase.from('order_status_history').select('*').eq('order_id', id).order('created_at', { ascending: true }),
      ]);
      if (error || !order) throw new Error('Pesanan tidak ditemukan.');
      return {
        order: {
          ...order,
          product_name: order.products?.name,
          country: order.products?.country,
          country_code: order.products?.country_code,
          category_name: order.products?.categories?.name,
        } as Order,
        history: (history || []) as OrderHistoryEntry[],
      };
    }
    return request(`/api/orders/${id}`);
  },

  async cancelOrder(id: string, reason?: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.rpc('cancel_order', { p_order_id: id, p_reason: reason || 'Dibatalkan pengguna' });
      if (error) throw new Error(error.message);
      return;
    }
    await request(`/api/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });
  },

  async createDeposit(amount: number): Promise<{ deposit: Deposit }> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.rpc('create_deposit', { p_amount: amount });
      if (error) throw new Error(error.message);
      return { deposit: data as Deposit };
    }
    return request('/api/deposits', { method: 'POST', body: JSON.stringify({ amount }) });
  },

  async getDeposits(): Promise<{ deposits: Deposit[] }> {
    if (isSupabaseConfigured && supabase) {
      await supabase.rpc('expire_deposits');
      const { data, error } = await supabase.from('deposits').select('*').order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return { deposits: (data || []) as Deposit[] };
    }
    return request('/api/deposits');
  },

  async cancelDeposit(id: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from('deposits').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw new Error(error.message);
      return;
    }
    await request(`/api/deposits/${id}/cancel`, { method: 'POST' });
  },

  async getReferrals(): Promise<{
    referral_code: string;
    total_invited: number;
    qualified_referrals: number;
    pending_rewards: number;
    total_earnings: number;
    history: ReferralEntry[];
  }> {
    if (isSupabaseConfigured && supabase) {
      const { data: auth } = await supabase.auth.getUser();
      const { data: prof } = await supabase.from('profiles').select('referral_code').eq('id', auth.user!.id).single();
      const { data: refs } = await supabase.from('referrals').select('*').eq('referrer_id', auth.user!.id);
      const list = (refs || []) as ReferralEntry[];
      const qualified = list.filter((r) => r.status === 'rewarded').length;
      return {
        referral_code: prof?.referral_code || '',
        total_invited: list.length,
        qualified_referrals: qualified,
        pending_rewards: (list.length - qualified) * 6000,
        total_earnings: qualified * 6000,
        history: list,
      };
    }
    return request('/api/referrals');
  },

  async getNotifications(): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(40);
      const list = (data || []) as NotificationItem[];
      return { notifications: list, unreadCount: list.filter((n) => !n.is_read).length };
    }
    return request('/api/notifications');
  },

  async markNotificationsRead(id?: string): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      if (id) {
        await supabase.from('notifications').update({ is_read: true }).eq('id', id);
      } else {
        const { data: auth } = await supabase.auth.getUser();
        if (auth.user) await supabase.from('notifications').update({ is_read: true }).eq('user_id', auth.user.id);
      }
      return;
    }
    await request('/api/notifications/read', { method: 'POST', body: JSON.stringify({ id }) });
  },

  // =========================================================================
  // ADMIN API
  // =========================================================================
  async getAdminStats(days = 30): Promise<AdminStatsData> {
    return request(`/api/admin/stats?days=${days}`);
  },

  async getAdminCategories(): Promise<{ categories: Category[] }> {
    return request('/api/admin/categories');
  },
  async createCategory(payload: { name: string; description: string; is_active: boolean }) {
    return request('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) });
  },
  async updateCategory(id: string, payload: Partial<Category>) {
    return request(`/api/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  async deleteCategory(id: string) {
    return request(`/api/admin/categories/${id}`, { method: 'DELETE' });
  },

  async getAdminProducts(): Promise<{ products: Product[] }> {
    return request('/api/admin/products');
  },
  async createProduct(payload: Partial<Product>) {
    return request('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
  },
  async updateProduct(id: string, payload: Partial<Product>) {
    return request(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  async deleteProduct(id: string) {
    return request(`/api/admin/products/${id}`, { method: 'DELETE' });
  },

  async getAdminInventory(productId?: string, status?: string): Promise<{
    items: InventoryItem[];
    stats: { total: number; available: number; reserved: number; processing: number; consumed: number; removed: number };
    history: AdminLog[];
  }> {
    const sp = new URLSearchParams();
    if (productId) sp.set('product_id', productId);
    if (status) sp.set('status', status);
    return request(`/api/admin/inventory?${sp.toString()}`);
  },
  async importInventory(payload: { product_id: string; items: string[]; source: string; status: string }): Promise<{
    inserted: number;
    duplicates: number;
    invalid: number;
  }> {
    return request('/api/admin/inventory/import', { method: 'POST', body: JSON.stringify(payload) });
  },
  async updateInventoryStatus(id: string, status: string) {
    return request(`/api/admin/inventory/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
  },

  async getAdminOrders(params: Record<string, string>): Promise<{ orders: Order[] }> {
    const sp = new URLSearchParams(params);
    return request(`/api/admin/orders?${sp.toString()}`);
  },
  async updateAdminOrderStatus(id: string, status: string, reason: string) {
    return request(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reason }) });
  },
  async refundAdminOrder(id: string, reason: string, idempotency_key: string) {
    return request(`/api/admin/orders/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify({ reason, idempotency_key }),
    });
  },

  async getAdminDeposits(): Promise<{ deposits: Deposit[] }> {
    return request('/api/admin/deposits');
  },
  async approveDeposit(id: string, reason?: string) {
    return request(`/api/admin/deposits/${id}/approve`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  async rejectDeposit(id: string, reason: string) {
    return request(`/api/admin/deposits/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
  },
  async correctDeposit(id: string, status: string, reason: string) {
    return request(`/api/admin/deposits/${id}/correct`, { method: 'POST', body: JSON.stringify({ status, reason }) });
  },

  async getAdminUsers(search?: string, status?: string): Promise<{
    users: Array<UserProfile & { total_orders: number; approved_deposits: number }>;
  }> {
    const sp = new URLSearchParams();
    if (search) sp.set('search', search);
    if (status) sp.set('status', status);
    return request(`/api/admin/users?${sp.toString()}`);
  },
  async getAdminUserDetail(id: string): Promise<{
    user: UserProfile;
    orders: Order[];
    deposits: Deposit[];
    transactions: WalletTransaction[];
    referrals: ReferralEntry[];
  }> {
    return request(`/api/admin/users/${id}`);
  },
  async updateAdminUserStatus(id: string, is_active: boolean, reason?: string) {
    return request(`/api/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ is_active, reason }) });
  },
  async adjustUserWallet(id: string, amount: number, reason: string, idempotency_key: string) {
    return request(`/api/admin/users/${id}/adjust-wallet`, {
      method: 'POST',
      body: JSON.stringify({ amount, reason, idempotency_key }),
    });
  },
  async triggerUserPasswordReset(id: string): Promise<{ ok: boolean; message: string; resetCode?: string }> {
    return request(`/api/admin/users/${id}/reset-password`, { method: 'POST' });
  },

  async getAdminLogs(): Promise<{ logs: AdminLog[] }> {
    return request('/api/admin/logs');
  },
  async getAdminReports(dateFrom?: string, dateTo?: string): Promise<{
    byCountry: Array<{ country: string; country_code: string; total_orders: number; success_orders: number; revenue: number }>;
    recentWallet: WalletTransaction[];
  }> {
    const sp = new URLSearchParams();
    if (dateFrom) sp.set('dateFrom', dateFrom);
    if (dateTo) sp.set('dateTo', dateTo);
    return request(`/api/admin/reports?${sp.toString()}`);
  },
  async updateSiteSettings(payload: SiteSettings & { broadcastAnnouncement?: boolean }) {
    return request('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
  },
};
