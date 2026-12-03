export type UserRole = 'client' | 'admin';

export type OrderStatus = 'pending' | 'processing' | 'success' | 'failed' | 'cancelled' | 'refunded';
export type DepositStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'cancelled';
export type InventoryStatus = 'available' | 'reserved' | 'processing' | 'consumed' | 'removed';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  balance: number;
  referral_code: string;
  referred_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
  product_count?: number;
}

export interface Product {
  id: string;
  category_id: string;
  category_name?: string;
  name: string;
  country: string;
  country_code: string;
  price: number;
  description: string;
  is_active: boolean;
  available_stock: number;
  total_stock?: number;
  created_at: string;
}

export interface Order {
  id: string;
  user_id: string;
  username?: string;
  email?: string;
  product_id: string;
  product_name?: string;
  category_name?: string;
  country?: string;
  country_code?: string;
  inventory_item_id: string | null;
  item_reference?: string | null;
  price: number;
  status: OrderStatus;
  idempotency_key: string;
  created_at: string;
  completed_at: string | null;
}

export interface OrderHistoryEntry {
  id: string;
  order_id: string;
  old_status: string | null;
  new_status: string;
  changed_by: string | null;
  changed_by_username?: string | null;
  reason: string;
  created_at: string;
}

export interface Deposit {
  id: string;
  user_id: string;
  username?: string;
  email?: string;
  amount: number;
  unique_code: number;
  total_amount: number;
  status: DepositStatus;
  expires_at: string;
  approved_at: string | null;
  approved_by: string | null;
  approved_by_username?: string | null;
  created_at: string;
}

export interface WalletTransaction {
  id: string;
  user_id: string;
  username?: string;
  amount: number;
  type: 'deposit' | 'order' | 'refund' | 'referral_bonus' | 'admin_adjustment';
  reference_id: string | null;
  description: string;
  created_at: string;
}

export interface ReferralEntry {
  id: string;
  referred_username: string;
  reward_amount: number;
  status: 'pending' | 'qualified' | 'rewarded';
  rewarded_at: string | null;
  created_at: string;
  success_orders: number;
  has_verified_deposit: boolean;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface InventoryItem {
  id: string;
  product_id: string;
  product_name?: string;
  country?: string;
  category_name?: string;
  item_reference: string;
  source: string;
  status: InventoryStatus;
  reserved_by: string | null;
  reserved_at: string | null;
  consumed_at: string | null;
  created_at: string;
}

export interface AdminLog {
  id: string;
  admin_id: string;
  admin_username?: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  created_at: string;
}

export interface SiteSettings {
  announcement_title?: string;
  announcement_body?: string;
  qris_image_url?: string;
  support_whatsapp?: string;
  support_telegram?: string;
  brand_tagline?: string;
}

export interface ClientDashboardData {
  stats: {
    balance: number;
    total_orders: number;
    success_orders: number;
    qualified_referrals: number;
  };
  recentOrders: Order[];
  recentTransactions: WalletTransaction[];
}

export interface AdminStatsData {
  kpis: {
    total_users: number;
    total_deposits: number;
    total_orders: number;
    successful_orders: number;
    failed_orders: number;
    total_revenue: number;
    total_refunds: number;
    available_inventory: number;
  };
  charts: {
    daily: Array<{ label: string; revenue: number; orders: number }>;
    weekly: Array<{ label: string; revenue: number; orders: number }>;
    monthly: Array<{ label: string; revenue: number; orders: number }>;
    userGrowth: Array<{ label: string; users: number }>;
  };
}
