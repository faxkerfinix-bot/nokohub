-- NOKOHUB V5 — Row Level Security & Atomic Backend Functions

-- Helper: Check if current authenticated user is an active admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$;

-- Enable RLS on all 12 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

CREATE POLICY "profiles_update_own_safe" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
    AND balance = (SELECT balance FROM public.profiles WHERE id = auth.uid())
    AND is_active = (SELECT is_active FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "profiles_admin_update" ON public.profiles
  FOR UPDATE USING (public.is_admin());

-- CATEGORIES policies
CREATE POLICY "categories_select_active_or_admin" ON public.categories
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

CREATE POLICY "categories_admin_write" ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- PRODUCTS policies
CREATE POLICY "products_select_active_or_admin" ON public.products
  FOR SELECT USING (is_active = TRUE OR public.is_admin());

CREATE POLICY "products_admin_write" ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- INVENTORY_ITEMS policies (Clients NEVER read raw inventory directly)
CREATE POLICY "inventory_admin_only" ON public.inventory_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ORDERS policies
CREATE POLICY "orders_select_own_or_admin" ON public.orders
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- ORDER_STATUS_HISTORY policies
CREATE POLICY "order_history_select_own_or_admin" ON public.order_status_history
  FOR SELECT USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()
    )
  );

-- DEPOSITS policies
CREATE POLICY "deposits_select_own_or_admin" ON public.deposits
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- WALLET_TRANSACTIONS policies
CREATE POLICY "wallet_tx_select_own_or_admin" ON public.wallet_transactions
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

-- REFERRALS policies
CREATE POLICY "referrals_select_own_or_admin" ON public.referrals
  FOR SELECT USING (referrer_id = auth.uid() OR referred_user_id = auth.uid() OR public.is_admin());

-- NOTIFICATIONS policies
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_update_own_read" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ADMIN_LOGS policies
CREATE POLICY "admin_logs_admin_only" ON public.admin_logs
  FOR SELECT USING (public.is_admin());

-- SITE_SETTINGS policies
CREATE POLICY "site_settings_public_read" ON public.site_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "site_settings_admin_write" ON public.site_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- ATOMIC BACKEND RPC FUNCTIONS
-- ============================================================================

-- 1. expire_deposits
CREATE OR REPLACE FUNCTION public.expire_deposits()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
  v_row RECORD;
BEGIN
  FOR v_row IN
    SELECT id, user_id, total_amount
    FROM public.deposits
    WHERE status = 'pending' AND expires_at <= NOW()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.deposits SET status = 'expired' WHERE id = v_row.id;
    INSERT INTO public.notifications (user_id, title, message)
    VALUES (
      v_row.user_id,
      'Deposit Kedaluwarsa',
      'Permintaan deposit Rp' || TO_CHAR(v_row.total_amount, 'FM999,999,999') || ' telah melewati batas waktu 5 menit.'
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

-- 2. qualify_referral & 3. award_referral_reward
CREATE OR REPLACE FUNCTION public.qualify_referral(p_referred_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref public.referrals%ROWTYPE;
  v_has_deposit BOOLEAN;
  v_success_orders INTEGER;
BEGIN
  SELECT * INTO v_ref FROM public.referrals WHERE referred_user_id = p_referred_user_id FOR UPDATE;
  IF NOT FOUND OR v_ref.status = 'rewarded' THEN
    RETURN FALSE;
  END IF;

  IF v_ref.referrer_id = v_ref.referred_user_id THEN
    RETURN FALSE;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.deposits
    WHERE user_id = p_referred_user_id AND status = 'approved' AND amount >= 10000
  ) INTO v_has_deposit;

  SELECT COUNT(*) INTO v_success_orders
  FROM public.orders
  WHERE user_id = p_referred_user_id AND status = 'success';

  IF v_has_deposit AND v_success_orders >= 2 THEN
    UPDATE public.referrals SET status = 'qualified' WHERE id = v_ref.id AND status = 'pending';
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.award_referral_reward(p_referred_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref public.referrals%ROWTYPE;
  v_idem TEXT;
BEGIN
  PERFORM public.qualify_referral(p_referred_user_id);

  SELECT * INTO v_ref FROM public.referrals WHERE referred_user_id = p_referred_user_id FOR UPDATE;
  IF NOT FOUND OR v_ref.status <> 'qualified' THEN
    RETURN FALSE;
  END IF;

  v_idem := 'ref_reward_' || v_ref.id::TEXT;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE idempotency_key = v_idem) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.profiles
  SET balance = balance + v_ref.reward_amount
  WHERE id = v_ref.referrer_id;

  UPDATE public.referrals
  SET status = 'rewarded', rewarded_at = NOW()
  WHERE id = v_ref.id;

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (
    v_ref.referrer_id,
    v_ref.reward_amount,
    'referral_bonus',
    v_ref.id,
    'Bonus referral Rp6.000 berhasil dikreditkan',
    v_idem
  );

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (
    v_ref.referrer_id,
    'Bonus Referral Dikreditkan',
    'Selamat! Bonus referral Rp6.000 telah ditambahkan ke saldo Anda.'
  );

  RETURN TRUE;
END;
$$;

-- 4. create_order (Atomic balance check + inventory reservation + ledger)
CREATE OR REPLACE FUNCTION public.create_order(p_product_id UUID, p_idempotency_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.orders%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_cat_active BOOLEAN;
  v_inv public.inventory_items%ROWTYPE;
  v_order_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF p_idempotency_key IS NULL OR LENGTH(TRIM(p_idempotency_key)) < 4 THEN
    RAISE EXCEPTION 'Kunci idempotensi tidak valid';
  END IF;

  SELECT * INTO v_existing FROM public.orders WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN JSONB_BUILD_OBJECT('order_id', v_existing.id, 'status', v_existing.status, 'idempotent', TRUE);
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Akun tidak aktif atau tidak ditemukan';
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = p_product_id;
  IF NOT FOUND OR NOT v_product.is_active THEN
    RAISE EXCEPTION 'Produk sedang tidak aktif';
  END IF;

  SELECT is_active INTO v_cat_active FROM public.categories WHERE id = v_product.category_id;
  IF NOT COALESCE(v_cat_active, FALSE) THEN
    RAISE EXCEPTION 'Produk sedang tidak aktif';
  END IF;

  IF v_profile.balance < v_product.price THEN
    RAISE EXCEPTION 'Saldo tidak mencukupi';
  END IF;

  SELECT * INTO v_inv
  FROM public.inventory_items
  WHERE product_id = p_product_id AND status = 'available'
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stok tidak tersedia';
  END IF;

  UPDATE public.inventory_items
  SET status = 'reserved', reserved_by = v_uid, reserved_at = NOW()
  WHERE id = v_inv.id;

  UPDATE public.profiles
  SET balance = balance - v_product.price
  WHERE id = v_uid;

  INSERT INTO public.orders (user_id, product_id, inventory_item_id, price, status, idempotency_key)
  VALUES (v_uid, p_product_id, v_inv.id, v_product.price, 'processing', p_idempotency_key)
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_status_history (order_id, old_status, new_status, changed_by, reason)
  VALUES (v_order_id, NULL, 'processing', v_uid, 'Pesanan dibuat dan inventaris direservasi');

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (
    v_uid,
    -v_product.price,
    'order',
    v_order_id,
    'Pembelian layanan: ' || v_product.name || ' (' || v_product.country || ')',
    'order_tx_' || p_idempotency_key
  );

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (
    v_uid,
    'Pesanan Dibuat',
    'Pesanan ' || v_product.name || ' sedang diproses.'
  );

  RETURN JSONB_BUILD_OBJECT('order_id', v_order_id, 'status', 'processing', 'price', v_product.price);
END;
$$;

-- 5. complete_order (Admin only)
CREATE OR REPLACE FUNCTION public.complete_order(p_order_id UUID, p_reason TEXT DEFAULT 'Layanan selesai diproses')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_order public.orders%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan';
  END IF;

  IF v_order.status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  UPDATE public.orders SET status = 'success', completed_at = NOW() WHERE id = v_order.id;

  IF v_order.inventory_item_id IS NOT NULL THEN
    UPDATE public.inventory_items
    SET status = 'consumed', consumed_at = NOW()
    WHERE id = v_order.inventory_item_id;
  END IF;

  INSERT INTO public.order_status_history (order_id, old_status, new_status, changed_by, reason)
  VALUES (v_order.id, v_order.status, 'success', v_admin, COALESCE(NULLIF(TRIM(p_reason), ''), 'Pesanan selesai'));

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'complete_order', 'order', v_order.id::TEXT, COALESCE(p_reason, 'Pesanan selesai'));

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (v_order.user_id, 'Pesanan Selesai', 'Pesanan Anda telah berstatus sukses.');

  PERFORM public.award_referral_reward(v_order.user_id);

  RETURN JSONB_BUILD_OBJECT('order_id', v_order.id, 'status', 'success');
END;
$$;

-- 6. cancel_order
CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID, p_reason TEXT DEFAULT 'Dibatalkan')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders%ROWTYPE;
  v_idem TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan';
  END IF;

  IF v_order.user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF v_order.status NOT IN ('pending', 'processing') THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  v_idem := 'cancel_refund_' || v_order.id::TEXT;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE idempotency_key = v_idem) THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  UPDATE public.orders SET status = 'cancelled', completed_at = NOW() WHERE id = v_order.id;

  IF v_order.inventory_item_id IS NOT NULL THEN
    UPDATE public.inventory_items
    SET status = 'available', reserved_by = NULL, reserved_at = NULL
    WHERE id = v_order.inventory_item_id;
  END IF;

  UPDATE public.profiles SET balance = balance + v_order.price WHERE id = v_order.user_id;

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (v_order.user_id, v_order.price, 'refund', v_order.id, 'Pengembalian dana pembatalan pesanan', v_idem);

  INSERT INTO public.order_status_history (order_id, old_status, new_status, changed_by, reason)
  VALUES (v_order.id, v_order.status, 'cancelled', v_uid, COALESCE(NULLIF(TRIM(p_reason), ''), 'Pesanan dibatalkan'));

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (v_order.user_id, 'Pesanan Dibatalkan', 'Pesanan dibatalkan dan saldo telah dikembalikan.');

  RETURN JSONB_BUILD_OBJECT('order_id', v_order.id, 'status', 'cancelled');
END;
$$;

-- 7. refund_order (Admin only, strict idempotency)
CREATE OR REPLACE FUNCTION public.refund_order(p_order_id UUID, p_reason TEXT, p_idempotency_key TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_order public.orders%ROWTYPE;
  v_idem TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF LENGTH(TRIM(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Alasan refund wajib diisi';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan';
  END IF;

  IF v_order.status IN ('refunded', 'cancelled') THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  v_idem := COALESCE(NULLIF(TRIM(p_idempotency_key), ''), 'refund_order_' || v_order.id::TEXT);
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE idempotency_key = v_idem OR (type = 'refund' AND reference_id = v_order.id)) THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  UPDATE public.orders SET status = 'refunded', completed_at = NOW() WHERE id = v_order.id;
  UPDATE public.profiles SET balance = balance + v_order.price WHERE id = v_order.user_id;

  IF v_order.inventory_item_id IS NOT NULL THEN
    UPDATE public.inventory_items
    SET status = 'removed'
    WHERE id = v_order.inventory_item_id AND status IN ('reserved', 'processing');
  END IF;

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (v_order.user_id, v_order.price, 'refund', v_order.id, 'Refund pesanan: ' || p_reason, v_idem);

  INSERT INTO public.order_status_history (order_id, old_status, new_status, changed_by, reason)
  VALUES (v_order.id, v_order.status, 'refunded', v_admin, p_reason);

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'refund_order', 'order', v_order.id::TEXT, p_reason);

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (v_order.user_id, 'Refund Berhasil', 'Dana pesanan telah dikembalikan ke saldo Anda.');

  RETURN JSONB_BUILD_OBJECT('order_id', v_order.id, 'status', 'refunded');
END;
$$;

-- 8. create_deposit (Non-colliding unique code 1..111, 5 minute expiration)
CREATE OR REPLACE FUNCTION public.create_deposit(p_amount NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code INTEGER;
  v_deposit_id UUID;
  v_expires TIMESTAMPTZ;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF p_amount IS NULL OR p_amount < 10000 OR p_amount <> TRUNC(p_amount) THEN
    RAISE EXCEPTION 'Minimal deposit adalah Rp10.000';
  END IF;

  PERFORM public.expire_deposits();
  PERFORM pg_advisory_xact_lock(90421);

  SELECT c INTO v_code
  FROM generate_series(1, 111) AS c
  WHERE c NOT IN (
    SELECT unique_code FROM public.deposits WHERE status = 'pending' AND expires_at > NOW()
  )
  ORDER BY RANDOM()
  LIMIT 1;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'Antrean kode unik sedang penuh, silakan coba sesaat lagi';
  END IF;

  v_expires := NOW() + INTERVAL '5 minutes';

  INSERT INTO public.deposits (user_id, amount, unique_code, total_amount, status, expires_at)
  VALUES (v_uid, p_amount, v_code, p_amount + v_code, 'pending', v_expires)
  RETURNING id INTO v_deposit_id;

  RETURN JSONB_BUILD_OBJECT(
    'id', v_deposit_id,
    'amount', p_amount,
    'unique_code', v_code,
    'total_amount', p_amount + v_code,
    'expires_at', v_expires
  );
END;
$$;

-- 9. approve_deposit (Admin only, atomic credit + referral check)
CREATE OR REPLACE FUNCTION public.approve_deposit(p_deposit_id UUID, p_reason TEXT DEFAULT 'Pembayaran terverifikasi')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_dep public.deposits%ROWTYPE;
  v_idem TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  PERFORM public.expire_deposits();

  SELECT * INTO v_dep FROM public.deposits WHERE id = p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deposit tidak ditemukan';
  END IF;

  IF v_dep.status = 'expired' THEN
    RAISE EXCEPTION 'Deposit sudah kedaluwarsa';
  END IF;

  IF v_dep.status <> 'pending' THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  v_idem := 'deposit_approve_' || v_dep.id::TEXT;
  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE idempotency_key = v_idem) THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  UPDATE public.deposits
  SET status = 'approved', approved_at = NOW(), approved_by = v_admin
  WHERE id = v_dep.id;

  UPDATE public.profiles
  SET balance = balance + v_dep.total_amount
  WHERE id = v_dep.user_id;

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (
    v_dep.user_id,
    v_dep.total_amount,
    'deposit',
    v_dep.id,
    'Deposit QRIS disetujui (kode unik Rp' || v_dep.unique_code || ')',
    v_idem
  );

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'approve_deposit', 'deposit', v_dep.id::TEXT, COALESCE(p_reason, 'Disetujui'));

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (
    v_dep.user_id,
    'Deposit Disetujui',
    'Saldo Rp' || TO_CHAR(v_dep.total_amount, 'FM999,999,999') || ' telah ditambahkan ke dompet Anda.'
  );

  PERFORM public.award_referral_reward(v_dep.user_id);

  RETURN JSONB_BUILD_OBJECT('deposit_id', v_dep.id, 'status', 'approved');
END;
$$;

-- 10. reject_deposit
CREATE OR REPLACE FUNCTION public.reject_deposit(p_deposit_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_dep public.deposits%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF LENGTH(TRIM(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Alasan penolakan wajib diisi';
  END IF;

  SELECT * INTO v_dep FROM public.deposits WHERE id = p_deposit_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Deposit tidak ditemukan';
  END IF;

  IF v_dep.status <> 'pending' THEN
    RAISE EXCEPTION 'Transaksi sudah diproses';
  END IF;

  UPDATE public.deposits SET status = 'rejected' WHERE id = v_dep.id;

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'reject_deposit', 'deposit', v_dep.id::TEXT, p_reason);

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (v_dep.user_id, 'Deposit Ditolak', 'Permintaan deposit ditolak: ' || p_reason);

  RETURN JSONB_BUILD_OBJECT('deposit_id', v_dep.id, 'status', 'rejected');
END;
$$;

-- 11. adjust_wallet
CREATE OR REPLACE FUNCTION public.adjust_wallet(p_user_id UUID, p_amount NUMERIC, p_reason TEXT, p_idempotency_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF LENGTH(TRIM(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Alasan penyesuaian saldo wajib diisi';
  END IF;

  IF EXISTS (SELECT 1 FROM public.wallet_transactions WHERE idempotency_key = p_idempotency_key) THEN
    RETURN JSONB_BUILD_OBJECT('idempotent', TRUE);
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengguna tidak ditemukan';
  END IF;

  IF v_profile.balance + p_amount < 0 THEN
    RAISE EXCEPTION 'Saldo tidak mencukupi untuk pengurangan tersebut';
  END IF;

  UPDATE public.profiles SET balance = balance + p_amount WHERE id = p_user_id;

  INSERT INTO public.wallet_transactions (user_id, amount, type, reference_id, description, idempotency_key)
  VALUES (p_user_id, p_amount, 'admin_adjustment', p_user_id, 'Penyesuaian admin: ' || p_reason, p_idempotency_key);

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'adjust_wallet', 'profile', p_user_id::TEXT, p_reason || ' (' || p_amount::TEXT || ')');

  INSERT INTO public.notifications (user_id, title, message)
  VALUES (p_user_id, 'Penyesuaian Saldo', 'Admin menyesuaikan saldo Anda: ' || p_reason);

  RETURN JSONB_BUILD_OBJECT('user_id', p_user_id, 'new_balance', v_profile.balance + p_amount);
END;
$$;

-- 12. import_inventory
CREATE OR REPLACE FUNCTION public.import_inventory(
  p_product_id UUID,
  p_items TEXT[],
  p_source TEXT DEFAULT 'authorized_pool',
  p_status TEXT DEFAULT 'available'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := auth.uid();
  v_item TEXT;
  v_inserted INTEGER := 0;
  v_duplicates INTEGER := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF p_status NOT IN ('available', 'reserved', 'processing', 'consumed', 'removed') THEN
    RAISE EXCEPTION 'Status inventaris tidak valid';
  END IF;

  FOREACH v_item IN ARRAY p_items LOOP
    v_item := TRIM(v_item);
    IF v_item <> '' THEN
      BEGIN
        INSERT INTO public.inventory_items (product_id, item_reference, source, status)
        VALUES (p_product_id, v_item, COALESCE(NULLIF(TRIM(p_source), ''), 'authorized_pool'), p_status);
        v_inserted := v_inserted + 1;
      EXCEPTION WHEN unique_violation THEN
        v_duplicates := v_duplicates + 1;
      END;
    END IF;
  END LOOP;

  INSERT INTO public.admin_logs (admin_id, action, target_type, target_id, reason)
  VALUES (v_admin, 'import_inventory', 'product', p_product_id::TEXT, 'Impor massal: ' || v_inserted || ' item');

  RETURN JSONB_BUILD_OBJECT('inserted', v_inserted, 'duplicates', v_duplicates);
END;
$$;

-- 13. get_dashboard_statistics
CREATE OR REPLACE FUNCTION public.get_dashboard_statistics(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses';
  END IF;

  IF NOT public.is_admin() THEN
    RETURN JSONB_BUILD_OBJECT(
      'balance', (SELECT balance FROM public.profiles WHERE id = v_uid),
      'total_orders', (SELECT COUNT(*) FROM public.orders WHERE user_id = v_uid),
      'success_orders', (SELECT COUNT(*) FROM public.orders WHERE user_id = v_uid AND status = 'success'),
      'qualified_referrals', (SELECT COUNT(*) FROM public.referrals WHERE referrer_id = v_uid AND status = 'rewarded')
    );
  END IF;

  RETURN JSONB_BUILD_OBJECT(
    'total_users', (SELECT COUNT(*) FROM public.profiles),
    'total_deposits', (SELECT COALESCE(SUM(total_amount), 0) FROM public.deposits WHERE status = 'approved'),
    'total_orders', (SELECT COUNT(*) FROM public.orders),
    'successful_orders', (SELECT COUNT(*) FROM public.orders WHERE status = 'success'),
    'failed_orders', (SELECT COUNT(*) FROM public.orders WHERE status = 'failed'),
    'total_revenue', (SELECT COALESCE(SUM(price), 0) FROM public.orders WHERE status = 'success'),
    'total_refunds', (SELECT COALESCE(SUM(price), 0) FROM public.orders WHERE status = 'refunded'),
    'available_inventory', (SELECT COUNT(*) FROM public.inventory_items WHERE status = 'available')
  );
END;
$$;
