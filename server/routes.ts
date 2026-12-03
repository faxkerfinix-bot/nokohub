import type { Express, NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import {
  createNotification,
  db,
  expirePendingDeposits,
  hashPassword,
  qualifyAndAwardReferral,
  verifyPassword,
  withTransaction,
} from './db.ts';
import { emitToAdmins, emitToAll, emitToUser, registerSseClient } from './realtime.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'nokohub_session';

interface AuthUser {
  id: string;
  username: string;
  email: string;
  phone: string;
  role: 'client' | 'admin';
  balance: number;
  referral_code: string;
  referred_by: string | null;
  is_active: boolean;
  created_at: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

function hashToken(raw: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex');
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'));

  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=604800',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'));

  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAuthenticatedUser(req: Request): AuthUser | null {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT p.id, p.username, p.email, p.phone, p.role, p.balance, p.referral_code, p.referred_by, p.is_active, p.created_at, s.expires_at
       FROM sessions s
       JOIN profiles p ON p.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | (Omit<AuthUser, 'is_active'> & { is_active: number; expires_at: string })
    | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    phone: row.phone || '',
    role: row.role,
    balance: row.balance,
    referral_code: row.referral_code,
    referred_by: row.referred_by,
    is_active: row.is_active === 1,
    created_at: row.created_at,
  };
}

function verifyMutationOriginOrHeader(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest') return next();

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return next();
    } catch {
      // invalid origin
    }
  }

  return res.status(403).json({ error: 'Permintaan tidak tervalidasi.' });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  }
  if (!user.is_active) {
    return res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan.' });
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = getAuthenticatedUser(req);
  if (!user || !user.is_active || user.role !== 'admin') {
    return res.status(403).json({ error: 'Anda tidak memiliki akses' });
  }
  req.authUser = user;
  next();
}

function generateReferralCode(): string {
  return 'NOKO-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}

function createSessionForUser(req: Request, res: Response, userId: string) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt
  );
  setSessionCookie(req, res, rawToken);
}

function sanitizeUrlSetting(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // ignore
  }
  return '';
}

export function registerApiRoutes(app: Express) {
  app.use('/api', verifyMutationOriginOrHeader);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'preview-express-sqlite' });
  });

  app.get('/api/public/settings', (_req, res) => {
    const rows = db.prepare('SELECT setting_key, setting_value FROM site_settings').all() as Array<{
      setting_key: string;
      setting_value: string;
    }>;
    const settings: Record<string, string> = {};
    for (const r of rows) {
      settings[r.setting_key] = r.setting_value;
    }
    res.json(settings);
  });

  app.get('/api/catalog', (_req, res) => {
    const categories = db
      .prepare('SELECT id, name, description, is_active, created_at FROM categories WHERE is_active = 1 ORDER BY name ASC')
      .all()
      .map((c: Record<string, unknown>) => ({ ...c, is_active: c.is_active === 1 }));

    const products = db
      .prepare(
        `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.country, p.country_code, p.price, p.description, p.is_active, p.created_at,
                COALESCE(SUM(CASE WHEN i.status = 'available' THEN 1 ELSE 0 END), 0) AS available_stock
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN inventory_items i ON i.product_id = p.id
         WHERE p.is_active = 1 AND c.is_active = 1
         GROUP BY p.id
         ORDER BY p.country ASC, p.name ASC`
      )
      .all()
      .map((p: Record<string, unknown>) => ({ ...p, is_active: p.is_active === 1 }));

    res.json({ categories, products });
  });

  // Auth Bootstrap Status
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM profiles WHERE role = 'admin'").get() as { cnt: number };
    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE || '';
    res.json({
      needsAdminSetup: adminCount.cnt === 0,
      requiresPasscode: envPasscode.length > 0,
    });
  });

  // One-time Admin Setup
  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const { username, email, password, passcode } = req.body || {};
    const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM profiles WHERE role = 'admin'").get() as { cnt: number };
    if (adminCount.cnt > 0) {
      return res.status(409).json({ error: 'Akun admin sudah terdaftar.' });
    }

    const envPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE || '';
    if (envPasscode.length > 0) {
      const provided = String(passcode || '');
      const a = Buffer.from(envPasscode);
      const b = Buffer.from(provided);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ error: 'Kode otorisasi admin tidak sesuai.' });
      }
    }

    const cleanUsername = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    if (cleanUsername.length < 3 || !cleanEmail.includes('@') || cleanPassword.length < 8) {
      return res.status(400).json({ error: 'Username min. 3 karakter, email valid, dan kata sandi min. 8 karakter.' });
    }

    const dup = db
      .prepare('SELECT 1 FROM profiles WHERE username = ? OR email = ?')
      .get(cleanUsername, cleanEmail);
    if (dup) {
      return res.status(409).json({ error: 'Username atau email sudah digunakan.' });
    }

    const userId = crypto.randomUUID();
    const refCode = generateReferralCode();
    const pwdHash = hashPassword(cleanPassword);

    withTransaction(() => {
      const recheck = db.prepare("SELECT COUNT(*) AS cnt FROM profiles WHERE role = 'admin'").get() as { cnt: number };
      if (recheck.cnt > 0) throw new Error('ADMIN_EXISTS');

      db.prepare(
        `INSERT INTO profiles (id, username, email, phone, password_hash, role, balance, referral_code, is_active)
         VALUES (?, ?, ?, '', ?, 'admin', 0, ?, 1)`
      ).run(userId, cleanUsername, cleanEmail, pwdHash, refCode);
    });

    createSessionForUser(req, res, userId);
    const user = db
      .prepare('SELECT id, username, email, phone, role, balance, referral_code, referred_by, is_active, created_at FROM profiles WHERE id = ?')
      .get(userId) as Record<string, unknown>;
    res.status(201).json({ user: { ...user, is_active: user.is_active === 1 } });
  });

  // Register (Strictly client role)
  app.post('/api/auth/register', (req, res) => {
    const { username, email, phone, password, confirmPassword, referralCode } = req.body || {};
    const cleanUsername = String(username || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();
    const cleanPassword = String(password || '');
    const cleanConfirm = String(confirmPassword || '');
    const cleanRef = String(referralCode || '').trim().toUpperCase();

    if (cleanUsername.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, _, ., -).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Format email tidak valid.' });
    }
    if (cleanPassword.length < 8) {
      return res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
    }
    if (cleanPassword !== cleanConfirm) {
      return res.status(400).json({ error: 'Konfirmasi kata sandi tidak cocok.' });
    }

    const existingUser = db.prepare('SELECT id FROM profiles WHERE username = ?').get(cleanUsername);
    if (existingUser) {
      return res.status(409).json({ error: 'Username sudah terdaftar.' });
    }
    const existingEmail = db.prepare('SELECT id FROM profiles WHERE email = ?').get(cleanEmail);
    if (existingEmail) {
      return res.status(409).json({ error: 'Email sudah terdaftar.' });
    }

    let referrerId: string | null = null;
    if (cleanRef) {
      const refOwner = db
        .prepare('SELECT id FROM profiles WHERE referral_code = ? AND is_active = 1')
        .get(cleanRef) as { id: string } | undefined;
      if (!refOwner) {
        return res.status(400).json({ error: 'Kode referral tidak ditemukan.' });
      }
      referrerId = refOwner.id;
    }

    const userId = crypto.randomUUID();
    const myRefCode = generateReferralCode();
    const pwdHash = hashPassword(cleanPassword);

    withTransaction(() => {
      db.prepare(
        `INSERT INTO profiles (id, username, email, phone, password_hash, role, balance, referral_code, referred_by, is_active)
         VALUES (?, ?, ?, ?, ?, 'client', 0, ?, ?, 1)`
      ).run(userId, cleanUsername, cleanEmail, cleanPhone, pwdHash, myRefCode, referrerId);

      if (referrerId) {
        db.prepare(
          `INSERT INTO referrals (id, referrer_id, referred_user_id, reward_amount, status)
           VALUES (?, ?, ?, 6000, 'pending')`
        ).run(crypto.randomUUID(), referrerId, userId);
      }
    });

    createNotification(
      userId,
      'Selamat Datang di NOKOHUB',
      'Akun Anda berhasil dibuat. Lakukan deposit QRIS mulai Rp10.000 untuk memesan layanan.'
    );
    if (referrerId) {
      createNotification(
        referrerId,
        'Undangan Referral Baru',
        `${cleanUsername} telah mendaftar menggunakan kode referral Anda.`
      );
    }

    createSessionForUser(req, res, userId);
    const user = db
      .prepare('SELECT id, username, email, phone, role, balance, referral_code, referred_by, is_active, created_at FROM profiles WHERE id = ?')
      .get(userId) as Record<string, unknown>;
    res.status(201).json({ user: { ...user, is_active: user.is_active === 1 } });
  });

  // Login
  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body || {};
    const cleanId = String(identifier || '').trim();
    const cleanPwd = String(password || '');

    if (!cleanId || !cleanPwd) {
      return res.status(400).json({ error: 'Email/username dan kata sandi wajib diisi.' });
    }

    const row = db
      .prepare('SELECT * FROM profiles WHERE email = ? OR username = ? LIMIT 1')
      .get(cleanId.toLowerCase(), cleanId) as
      | (Omit<AuthUser, 'is_active'> & { password_hash: string; is_active: number })
      | undefined;

    if (!row || !verifyPassword(cleanPwd, row.password_hash)) {
      return res.status(401).json({ error: 'Email/username atau kata sandi salah.' });
    }

    if (row.is_active !== 1) {
      return res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
    }

    createSessionForUser(req, res, row.id);
    res.json({
      user: {
        id: row.id,
        username: row.username,
        email: row.email,
        phone: row.phone || '',
        role: row.role,
        balance: row.balance,
        referral_code: row.referral_code,
        referred_by: row.referred_by,
        is_active: true,
        created_at: row.created_at,
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const cookies = parseCookies(req);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Password Reset Request & Confirm (Preview flow with one-time token)
  app.post('/api/auth/reset-password/request', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email wajib diisi.' });

    const user = db.prepare('SELECT id, username FROM profiles WHERE email = ?').get(email) as
      | { id: string; username: string }
      | undefined;

    if (!user) {
      return res.json({
        ok: true,
        message: 'Jika email terdaftar, instruksi reset kata sandi telah dibuat.',
      });
    }

    const rawCode = crypto.randomInt(100000, 999999).toString();
    const tokenHash = hashToken(rawCode);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    db.prepare('INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      user.id,
      tokenHash,
      expiresAt
    );

    createNotification(
      user.id,
      'Permintaan Reset Kata Sandi',
      'Permintaan reset kata sandi telah dicatat. Gunakan kode verifikasi Anda untuk mengatur ulang sandi.'
    );

    res.json({
      ok: true,
      message: 'Kode reset kata sandi berhasil dibuat (berlaku 15 menit).',
      previewResetHint: rawCode,
    });
  });

  app.post('/api/auth/reset-password/confirm', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !token || newPassword.length < 8) {
      return res.status(400).json({ error: 'Email, kode reset, dan kata sandi baru (min. 8 karakter) wajib diisi.' });
    }

    const user = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email) as { id: string } | undefined;
    if (!user) return res.status(400).json({ error: 'Kode reset tidak valid atau kedaluwarsa.' });

    const tokenHash = hashToken(token);
    const resetRow = db
      .prepare('SELECT * FROM password_resets WHERE user_id = ? AND token_hash = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1')
      .get(user.id, tokenHash) as { id: string; expires_at: string } | undefined;

    if (!resetRow || new Date(resetRow.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ error: 'Kode reset tidak valid atau kedaluwarsa.' });
    }

    const newHash = hashPassword(newPassword);
    withTransaction(() => {
      db.prepare('UPDATE profiles SET password_hash = ? WHERE id = ?').run(newHash, user.id);
      db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(resetRow.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    });

    res.json({ ok: true, message: 'Kata sandi berhasil diperbarui. Silakan masuk kembali.' });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Tidak terautentikasi.' });
    res.json({ user });
  });

  // Profile Management
  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const username = String(req.body?.username || user.username).trim();
    const phone = String(req.body?.phone ?? user.phone).trim();

    if (username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      return res.status(400).json({ error: 'Username minimal 3 karakter (huruf, angka, _, ., -).' });
    }

    const conflict = db
      .prepare('SELECT id FROM profiles WHERE username = ? AND id <> ?')
      .get(username, user.id);
    if (conflict) {
      return res.status(409).json({ error: 'Username sudah digunakan pengguna lain.' });
    }

    db.prepare('UPDATE profiles SET username = ?, phone = ? WHERE id = ?').run(username, phone, user.id);
    const updated = db
      .prepare('SELECT id, username, email, phone, role, balance, referral_code, referred_by, is_active, created_at FROM profiles WHERE id = ?')
      .get(user.id) as Record<string, unknown>;
    res.json({ user: { ...updated, is_active: updated.is_active === 1 } });
  });

  app.post('/api/profile/change-password', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Konfirmasi kata sandi tidak cocok.' });
    }

    const row = db.prepare('SELECT password_hash FROM profiles WHERE id = ?').get(user.id) as { password_hash: string };
    if (!verifyPassword(String(currentPassword), row.password_hash)) {
      return res.status(400).json({ error: 'Kata sandi saat ini salah.' });
    }

    db.prepare('UPDATE profiles SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), user.id);
    res.json({ ok: true, message: 'Kata sandi berhasil diubah.' });
  });

  // Client Dashboard
  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
    expirePendingDeposits();
    const user = req.authUser!;
    const freshProfile = db.prepare('SELECT balance FROM profiles WHERE id = ?').get(user.id) as { balance: number };
    const totalOrders = (db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ?').get(user.id) as { cnt: number }).cnt;
    const successOrders = (
      db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ? AND status = 'success'").get(user.id) as { cnt: number }
    ).cnt;
    const referralCount = (
      db.prepare("SELECT COUNT(*) AS cnt FROM referrals WHERE referrer_id = ? AND status = 'rewarded'").get(user.id) as { cnt: number }
    ).cnt;

    const recentOrders = db
      .prepare(
        `SELECT o.id, o.product_id, p.name AS product_name, p.country, p.country_code, o.price, o.status, o.created_at
         FROM orders o
         JOIN products p ON p.id = o.product_id
         WHERE o.user_id = ?
         ORDER BY o.created_at DESC
         LIMIT 5`
      )
      .all(user.id);

    const recentTransactions = db
      .prepare(
        `SELECT id, amount, type, reference_id, description, created_at
         FROM wallet_transactions
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT 6`
      )
      .all(user.id);

    res.json({
      stats: {
        balance: freshProfile.balance,
        total_orders: totalOrders,
        success_orders: successOrders,
        qualified_referrals: referralCount,
      },
      recentOrders,
      recentTransactions,
    });
  });

  // Client Orders (Atomic Creation + History + Details + Cancel)
  app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const productId = String(req.body?.product_id || '').trim();
    const idempotencyKey = String(req.body?.idempotency_key || '').trim();

    if (!productId || idempotencyKey.length < 4) {
      return res.status(400).json({ error: 'Data pesanan tidak valid.' });
    }

    try {
      const result = withTransaction(() => {
        const existing = db.prepare('SELECT id, status, price FROM orders WHERE idempotency_key = ?').get(idempotencyKey) as
          | { id: string; status: string; price: number }
          | undefined;
        if (existing) {
          return { order_id: existing.id, status: existing.status, price: existing.price, idempotent: true };
        }

        const profile = db.prepare('SELECT balance, is_active FROM profiles WHERE id = ?').get(user.id) as
          | { balance: number; is_active: number }
          | undefined;
        if (!profile || profile.is_active !== 1) {
          throw new Error('Akun tidak aktif.');
        }

        const product = db
          .prepare(
            `SELECT p.*, c.is_active AS cat_active
             FROM products p
             JOIN categories c ON c.id = p.category_id
             WHERE p.id = ?`
          )
          .get(productId) as
          | { id: string; name: string; country: string; price: number; is_active: number; cat_active: number }
          | undefined;

        if (!product || product.is_active !== 1 || product.cat_active !== 1) {
          throw new Error('Produk sedang tidak aktif.');
        }

        if (profile.balance < product.price) {
          throw new Error('Saldo tidak mencukupi.');
        }

        const inv = db
          .prepare("SELECT id, item_reference FROM inventory_items WHERE product_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1")
          .get(productId) as { id: string; item_reference: string } | undefined;

        if (!inv) {
          throw new Error('Stok tidak tersedia.');
        }

        const now = new Date().toISOString();
        const orderId = crypto.randomUUID();

        db.prepare("UPDATE inventory_items SET status = 'reserved', reserved_by = ?, reserved_at = ? WHERE id = ?").run(
          user.id,
          now,
          inv.id
        );
        db.prepare('UPDATE profiles SET balance = balance - ? WHERE id = ?').run(product.price, user.id);

        db.prepare(
          `INSERT INTO orders (id, user_id, product_id, inventory_item_id, price, status, idempotency_key, created_at)
           VALUES (?, ?, ?, ?, ?, 'processing', ?, ?)`
        ).run(orderId, user.id, productId, inv.id, product.price, idempotencyKey, now);

        db.prepare(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, reason, created_at)
           VALUES (?, ?, NULL, 'processing', ?, 'Pesanan dibuat dan unit layanan direservasi', ?)`
        ).run(crypto.randomUUID(), orderId, user.id, now);

        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
           VALUES (?, ?, ?, 'order', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          user.id,
          -product.price,
          orderId,
          `Pembelian layanan: ${product.name} (${product.country})`,
          `order_tx_${idempotencyKey}`,
          now
        );

        return {
          order_id: orderId,
          status: 'processing',
          price: product.price,
          product_name: product.name,
        };
      });

      if (!result.idempotent) {
        createNotification(user.id, 'Pesanan Dibuat', `Pesanan ${result.product_name} sedang diproses.`);
        emitToUser(user.id, 'order_update', { id: result.order_id, status: 'processing' });
        emitToAdmins('admin_order_update', { id: result.order_id, status: 'processing' });
      }

      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi gangguan server.';
      const status = msg.includes('Saldo') || msg.includes('Stok') || msg.includes('tidak aktif') ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 10));
    const offset = (page - 1) * limit;

    const conditions = ['o.user_id = ?'];
    const params: (string | number)[] = [user.id];

    if (search) {
      conditions.push('(o.id LIKE ? OR p.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status && status !== 'all') {
      conditions.push('o.status = ?');
      params.push(status);
    }
    if (dateFrom) {
      conditions.push('date(o.created_at) >= date(?)');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('date(o.created_at) <= date(?)');
      params.push(dateTo);
    }

    const where = conditions.join(' AND ');
    const total = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM orders o JOIN products p ON p.id = o.product_id WHERE ${where}`).get(...params) as {
        cnt: number;
      }
    ).cnt;

    const orders = db
      .prepare(
        `SELECT o.id, o.product_id, p.name AS product_name, p.country, p.country_code, o.price, o.status, o.created_at, o.completed_at
         FROM orders o
         JOIN products p ON p.id = o.product_id
         WHERE ${where}
         ORDER BY o.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    res.json({ orders, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  });

  app.get('/api/orders/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const orderId = req.params.id;
    const order = db
      .prepare(
        `SELECT o.*, p.name AS product_name, p.country, p.country_code, c.name AS category_name, i.item_reference
         FROM orders o
         JOIN products p ON p.id = o.product_id
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN inventory_items i ON i.id = o.inventory_item_id
         WHERE o.id = ?`
      )
      .get(orderId) as Record<string, unknown> | undefined;

    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    if (order.user_id !== user.id && user.role !== 'admin') {
      return res.status(403).json({ error: 'Anda tidak memiliki akses' });
    }

    const history = db
      .prepare(
        `SELECT h.*, pr.username AS changed_by_username
         FROM order_status_history h
         LEFT JOIN profiles pr ON pr.id = h.changed_by
         WHERE h.order_id = ?
         ORDER BY h.created_at ASC`
      )
      .all(orderId);

    const safeItemRef =
      order.status === 'success' || order.status === 'processing' || user.role === 'admin'
        ? order.item_reference
        : null;

    res.json({
      order: { ...order, item_reference: safeItemRef },
      history,
    });
  });

  app.post('/api/orders/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const orderId = String(req.params.id);
    const reason = String(req.body?.reason || 'Dibatalkan oleh pengguna').trim();

    try {
      const updated = withTransaction(() => {
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
          | { id: string; user_id: string; price: number; status: string; inventory_item_id: string | null }
          | undefined;

        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (order.user_id !== user.id && user.role !== 'admin') {
          throw new Error('Anda tidak memiliki akses');
        }
        if (order.status !== 'pending' && order.status !== 'processing') {
          throw new Error('Transaksi sudah diproses.');
        }

        const idemKey = `cancel_refund_${order.id}`;
        if (db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(idemKey)) {
          throw new Error('Transaksi sudah diproses.');
        }

        const now = new Date().toISOString();
        db.prepare("UPDATE orders SET status = 'cancelled', completed_at = ? WHERE id = ?").run(now, order.id);
        if (order.inventory_item_id) {
          db.prepare("UPDATE inventory_items SET status = 'available', reserved_by = NULL, reserved_at = NULL WHERE id = ?").run(
            order.inventory_item_id
          );
        }
        db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(order.price, order.user_id);
        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
           VALUES (?, ?, ?, 'refund', ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), order.user_id, order.price, order.id, 'Pengembalian dana pembatalan pesanan', idemKey, now);

        db.prepare(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, reason, created_at)
           VALUES (?, ?, ?, 'cancelled', ?, ?, ?)`
        ).run(crypto.randomUUID(), order.id, order.status, user.id, reason, now);

        return { order_id: order.id, user_id: order.user_id, status: 'cancelled' };
      });

      createNotification(updated.user_id, 'Pesanan Dibatalkan', 'Pesanan dibatalkan dan saldo telah dikembalikan.');
      emitToUser(updated.user_id, 'order_update', { id: updated.order_id, status: 'cancelled' });
      emitToAdmins('admin_order_update', { id: updated.order_id, status: 'cancelled' });

      res.json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi gangguan server.';
      res.status(400).json({ error: msg });
    }
  });

  // Deposits (Unique code 1..111, 5 min expiration)
  app.post('/api/deposits', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const amount = Number(req.body?.amount);

    if (!Number.isInteger(amount) || amount < 10000) {
      return res.status(400).json({ error: 'Minimal deposit adalah Rp10.000 (bilangan bulat).' });
    }
    if (amount > 100000000) {
      return res.status(400).json({ error: 'Nominal deposit melebihi batas maksimum transaksi.' });
    }

    expirePendingDeposits();

    try {
      const deposit = withTransaction(() => {
        const now = new Date();
        const nowIso = now.toISOString();
        const activeRows = db
          .prepare("SELECT unique_code FROM deposits WHERE status = 'pending' AND expires_at > ?")
          .all(nowIso) as Array<{ unique_code: number }>;
        const usedCodes = new Set(activeRows.map((r) => r.unique_code));

        const availableCodes: number[] = [];
        for (let c = 1; c <= 111; c++) {
          if (!usedCodes.has(c)) availableCodes.push(c);
        }
        if (availableCodes.length === 0) {
          throw new Error('Antrean kode unik sedang penuh, silakan coba beberapa saat lagi.');
        }

        const uniqueCode = availableCodes[crypto.randomInt(0, availableCodes.length)];
        const totalAmount = amount + uniqueCode;
        const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
        const depositId = crypto.randomUUID();

        db.prepare(
          `INSERT INTO deposits (id, user_id, amount, unique_code, total_amount, status, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`
        ).run(depositId, user.id, amount, uniqueCode, totalAmount, expiresAt, nowIso);

        return {
          id: depositId,
          user_id: user.id,
          amount,
          unique_code: uniqueCode,
          total_amount: totalAmount,
          status: 'pending',
          expires_at: expiresAt,
          created_at: nowIso,
        };
      });

      emitToAdmins('admin_deposit_update', deposit);
      res.status(201).json({ deposit });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat permintaan deposit.' });
    }
  });

  app.get('/api/deposits', requireAuth, (req: AuthedRequest, res) => {
    expirePendingDeposits();
    const user = req.authUser!;
    const deposits = db
      .prepare('SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(user.id);
    res.json({ deposits });
  });

  app.post('/api/deposits/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const depositId = req.params.id;
    const dep = db.prepare('SELECT * FROM deposits WHERE id = ? AND user_id = ?').get(depositId, user.id) as
      | { id: string; status: string }
      | undefined;

    if (!dep) return res.status(404).json({ error: 'Deposit tidak ditemukan.' });
    if (dep.status !== 'pending') return res.status(400).json({ error: 'Transaksi sudah diproses.' });

    db.prepare("UPDATE deposits SET status = 'cancelled' WHERE id = ?").run(dep.id);
    emitToUser(user.id, 'deposit_update', { id: dep.id, status: 'cancelled' });
    emitToAdmins('admin_deposit_update', { id: dep.id, status: 'cancelled' });
    res.json({ ok: true });
  });

  // Referrals
  app.get('/api/referrals', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const history = db
      .prepare(
        `SELECT r.id, r.reward_amount, r.status, r.rewarded_at, r.created_at, p.username AS referred_username,
                (SELECT COUNT(*) FROM orders o WHERE o.user_id = r.referred_user_id AND o.status = 'success') AS success_orders,
                EXISTS (SELECT 1 FROM deposits d WHERE d.user_id = r.referred_user_id AND d.status = 'approved' AND d.amount >= 10000) AS has_verified_deposit
         FROM referrals r
         JOIN profiles p ON p.id = r.referred_user_id
         WHERE r.referrer_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(user.id)
      .map((r: Record<string, unknown>) => ({
        ...r,
        status: String(r.status || 'pending'),
        has_verified_deposit: r.has_verified_deposit === 1,
      }));

    const totalInvited = history.length;
    const qualifiedCount = history.filter((r) => r.status === 'rewarded').length;
    const pendingRewards = history.filter((r) => r.status !== 'rewarded').length * 6000;
    const totalEarnings = qualifiedCount * 6000;

    res.json({
      referral_code: user.referral_code,
      total_invited: totalInvited,
      qualified_referrals: qualifiedCount,
      pending_rewards: pendingRewards,
      total_earnings: totalEarnings,
      history,
    });
  });

  // Notifications & Real-Time SSE
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40')
      .all(user.id)
      .map((n: Record<string, unknown>) => ({ ...n, is_read: n.is_read === 1 }));
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    res.json({ notifications, unreadCount });
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = req.body?.id ? String(req.body.id) : null;
    if (id) {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, user.id);
    } else {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
    }
    res.json({ ok: true });
  });

  app.get('/api/realtime/stream', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const clientId = crypto.randomUUID();
    registerSseClient(clientId, user.id, user.role, res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
    });
  });

  // ==========================================================================
  // ADMIN ROUTES (Protected by requireAdmin)
  // ==========================================================================
  app.use('/api/admin', requireAdmin);

  app.get('/api/admin/stats', (req, res) => {
    expirePendingDeposits();
    const days = Math.min(365, Math.max(7, Number(req.query.days) || 30));

    const totalUsers = (db.prepare('SELECT COUNT(*) AS cnt FROM profiles').get() as { cnt: number }).cnt;
    const totalDeposits = (
      db.prepare("SELECT COALESCE(SUM(total_amount), 0) AS total FROM deposits WHERE status = 'approved'").get() as {
        total: number;
      }
    ).total;
    const totalOrders = (db.prepare('SELECT COUNT(*) AS cnt FROM orders').get() as { cnt: number }).cnt;
    const successfulOrders = (
      db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'success'").get() as { cnt: number }
    ).cnt;
    const failedOrders = (
      db.prepare("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'failed'").get() as { cnt: number }
    ).cnt;
    const totalRevenue = (
      db.prepare("SELECT COALESCE(SUM(price), 0) AS total FROM orders WHERE status = 'success'").get() as { total: number }
    ).total;
    const totalRefunds = (
      db.prepare("SELECT COALESCE(SUM(price), 0) AS total FROM orders WHERE status = 'refunded'").get() as { total: number }
    ).total;
    const availableInventory = (
      db.prepare("SELECT COUNT(*) AS cnt FROM inventory_items WHERE status = 'available'").get() as { cnt: number }
    ).cnt;

    const dailyRevenue = db
      .prepare(
        `SELECT date(created_at) AS label,
                COALESCE(SUM(CASE WHEN status = 'success' THEN price ELSE 0 END), 0) AS revenue,
                COUNT(*) AS orders
         FROM orders
         WHERE datetime(created_at) >= datetime('now', ?)
         GROUP BY date(created_at)
         ORDER BY label ASC`
      )
      .all(`-${days} days`);

    const weeklyRevenue = db
      .prepare(
        `SELECT strftime('%Y-W%W', created_at) AS label,
                COALESCE(SUM(CASE WHEN status = 'success' THEN price ELSE 0 END), 0) AS revenue,
                COUNT(*) AS orders
         FROM orders
         WHERE datetime(created_at) >= datetime('now', ?)
         GROUP BY strftime('%Y-W%W', created_at)
         ORDER BY label ASC`
      )
      .all(`-${days} days`);

    const monthlyRevenue = db
      .prepare(
        `SELECT strftime('%Y-%m', created_at) AS label,
                COALESCE(SUM(CASE WHEN status = 'success' THEN price ELSE 0 END), 0) AS revenue,
                COUNT(*) AS orders
         FROM orders
         GROUP BY strftime('%Y-%m', created_at)
         ORDER BY label ASC
         LIMIT 12`
      )
      .all();

    const userGrowth = db
      .prepare(
        `SELECT date(created_at) AS label, COUNT(*) AS users
         FROM profiles
         WHERE datetime(created_at) >= datetime('now', ?)
         GROUP BY date(created_at)
         ORDER BY label ASC`
      )
      .all(`-${days} days`);

    res.json({
      kpis: {
        total_users: totalUsers,
        total_deposits: totalDeposits,
        total_orders: totalOrders,
        successful_orders: successfulOrders,
        failed_orders: failedOrders,
        total_revenue: totalRevenue,
        total_refunds: totalRefunds,
        available_inventory: availableInventory,
      },
      charts: {
        daily: dailyRevenue,
        weekly: weeklyRevenue,
        monthly: monthlyRevenue,
        userGrowth,
      },
    });
  });

  // Categories CRUD
  app.get('/api/admin/categories', (_req, res) => {
    const categories = db
      .prepare(
        `SELECT c.*, COUNT(p.id) AS product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.created_at DESC`
      )
      .all()
      .map((c: Record<string, unknown>) => ({ ...c, is_active: c.is_active === 1 }));
    res.json({ categories });
  });

  app.post('/api/admin/categories', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const isActive = req.body?.is_active !== false ? 1 : 0;
    if (name.length < 2) return res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });

    const exists = db.prepare('SELECT 1 FROM categories WHERE name = ?').get(name);
    if (exists) return res.status(409).json({ error: 'Nama kategori sudah ada.' });

    const id = crypto.randomUUID();
    db.prepare('INSERT INTO categories (id, name, description, is_active) VALUES (?, ?, ?, ?)').run(
      id,
      name,
      description,
      isActive
    );
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'create_category',
      'category',
      id,
      name
    );
    res.status(201).json({ id });
  });

  app.patch('/api/admin/categories/:id', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const id = String(req.params.id);
    const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
      | { id: string; name: string; description: string; is_active: number }
      | undefined;
    if (!cat) return res.status(404).json({ error: 'Kategori tidak ditemukan.' });

    const name = String(req.body?.name ?? cat.name).trim();
    const description = String(req.body?.description ?? cat.description).trim();
    const isActive = typeof req.body?.is_active === 'boolean' ? (req.body.is_active ? 1 : 0) : cat.is_active;

    if (name.length < 2) return res.status(400).json({ error: 'Nama kategori minimal 2 karakter.' });

    db.prepare('UPDATE categories SET name = ?, description = ?, is_active = ? WHERE id = ?').run(
      name,
      description,
      isActive,
      id
    );
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'update_category',
      'category',
      id,
      `Update kategori ${name}`
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/categories/:id', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const id = String(req.params.id);
    const activeRefs = db.prepare('SELECT COUNT(*) AS cnt FROM products WHERE category_id = ?').get(id) as { cnt: number };
    if (activeRefs.cnt > 0) {
      return res.status(400).json({
        error: 'Kategori masih memiliki referensi produk. Pindahkan atau hapus produk terkait terlebih dahulu.',
      });
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'delete_category',
      'category',
      id,
      'Hapus kategori'
    );
    res.json({ ok: true });
  });

  // Products CRUD
  app.get('/api/admin/products', (_req, res) => {
    const products = db
      .prepare(
        `SELECT p.*, c.name AS category_name,
                COALESCE(SUM(CASE WHEN i.status = 'available' THEN 1 ELSE 0 END), 0) AS available_stock,
                COUNT(i.id) AS total_stock
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN inventory_items i ON i.product_id = p.id
         GROUP BY p.id
         ORDER BY p.country ASC, p.name ASC`
      )
      .all()
      .map((p: Record<string, unknown>) => ({ ...p, is_active: p.is_active === 1 }));
    res.json({ products });
  });

  app.post('/api/admin/products', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const { category_id, name, country, country_code, price, description, is_active } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanCountry = String(country || '').trim();
    const cleanCode = String(country_code || 'ID').trim().toUpperCase().slice(0, 2);
    const numPrice = Number(price);

    if (!category_id || cleanName.length < 2 || !cleanCountry || !Number.isInteger(numPrice) || numPrice < 0) {
      return res.status(400).json({ error: 'Lengkapi kategori, nama produk, negara, dan harga IDR valid.' });
    }

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO products (id, category_id, name, country, country_code, price, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, category_id, cleanName, cleanCountry, cleanCode, numPrice, String(description || '').trim(), is_active !== false ? 1 : 0);

    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'create_product',
      'product',
      id,
      `${cleanName} (${cleanCountry}) Rp${numPrice}`
    );
    res.status(201).json({ id });
  });

  app.patch('/api/admin/products/:id', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const id = String(req.params.id);
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!prod) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

    const categoryId = String(req.body?.category_id ?? prod.category_id);
    const name = String(req.body?.name ?? prod.name).trim();
    const country = String(req.body?.country ?? prod.country).trim();
    const countryCode = String(req.body?.country_code ?? prod.country_code).trim().toUpperCase().slice(0, 2);
    const price = req.body?.price !== undefined ? Number(req.body.price) : Number(prod.price);
    const description = String(req.body?.description ?? prod.description).trim();
    const isActive = typeof req.body?.is_active === 'boolean' ? (req.body.is_active ? 1 : 0) : Number(prod.is_active);

    if (name.length < 2 || !country || !Number.isInteger(price) || price < 0) {
      return res.status(400).json({ error: 'Data produk atau harga tidak valid.' });
    }

    db.prepare(
      `UPDATE products
       SET category_id = ?, name = ?, country = ?, country_code = ?, price = ?, description = ?, is_active = ?
       WHERE id = ?`
    ).run(categoryId, name, country, countryCode, price, description, isActive, id);

    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'update_product',
      'product',
      id,
      `${name} (${country}) Rp${price}`
    );
    res.json({ ok: true });
  });

  app.delete('/api/admin/products/:id', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const id = String(req.params.id);
    const orderCount = (db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE product_id = ?').get(id) as { cnt: number }).cnt;
    if (orderCount > 0) {
      return res.status(400).json({
        error: 'Produk memiliki riwayat pesanan. Nonaktifkan produk alih-alih menghapus permanen.',
      });
    }
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'delete_product',
      'product',
      id,
      'Hapus produk'
    );
    res.json({ ok: true });
  });

  // Bulk Inventory Management
  app.get('/api/admin/inventory', (req, res) => {
    const productId = String(req.query.product_id || '').trim();
    const status = String(req.query.status || '').trim();

    const conditions: string[] = [];
    const params: string[] = [];
    if (productId) {
      conditions.push('i.product_id = ?');
      params.push(productId);
    }
    if (status && status !== 'all') {
      conditions.push('i.status = ?');
      params.push(status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = db
      .prepare(
        `SELECT i.*, p.name AS product_name, p.country, c.name AS category_name
         FROM inventory_items i
         JOIN products p ON p.id = i.product_id
         JOIN categories c ON c.id = p.category_id
         ${where}
         ORDER BY i.created_at DESC
         LIMIT 200`
      )
      .all(...params);

    const statsRow = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END), 0) AS available,
           COALESCE(SUM(CASE WHEN status = 'reserved' THEN 1 ELSE 0 END), 0) AS reserved,
           COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END), 0) AS processing,
           COALESCE(SUM(CASE WHEN status = 'consumed' THEN 1 ELSE 0 END), 0) AS consumed,
           COALESCE(SUM(CASE WHEN status = 'removed' THEN 1 ELSE 0 END), 0) AS removed
         FROM inventory_items`
      )
      .get();

    const history = db
      .prepare(
        `SELECT l.*, p.username AS admin_username
         FROM admin_logs l
         JOIN profiles p ON p.id = l.admin_id
         WHERE l.action IN ('import_inventory', 'update_inventory')
         ORDER BY l.created_at DESC
         LIMIT 30`
      )
      .all();

    res.json({ items, stats: statsRow, history });
  });

  app.post('/api/admin/inventory/import', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const { product_id, items, source, status } = req.body || {};
    const allowedStatuses = ['available', 'reserved', 'processing', 'consumed', 'removed'];
    const cleanStatus = allowedStatuses.includes(status) ? status : 'available';
    const cleanSource = String(source || 'authorized_pool').trim() || 'authorized_pool';

    if (!product_id || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Pilih produk dan masukkan minimal 1 item inventaris.' });
    }

    const prod = db.prepare('SELECT id, name FROM products WHERE id = ?').get(product_id) as
      | { id: string; name: string }
      | undefined;
    if (!prod) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

    let inserted = 0;
    let duplicates = 0;
    let invalid = 0;

    withTransaction(() => {
      const checkStmt = db.prepare('SELECT 1 FROM inventory_items WHERE product_id = ? AND item_reference = ?');
      const insertStmt = db.prepare(
        'INSERT INTO inventory_items (id, product_id, item_reference, source, status) VALUES (?, ?, ?, ?, ?)'
      );
      const seenInBatch = new Set<string>();

      for (const raw of items) {
        const ref = String(raw || '').trim();
        if (!ref) continue;
        if (ref.length < 3 || ref.length > 160) {
          invalid++;
          continue;
        }
        if (seenInBatch.has(ref) || checkStmt.get(product_id, ref)) {
          duplicates++;
          continue;
        }
        seenInBatch.add(ref);
        insertStmt.run(crypto.randomUUID(), product_id, ref, cleanSource, cleanStatus);
        inserted++;
      }

      db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        admin.id,
        'import_inventory',
        'product',
        product_id,
        `Impor massal ${prod.name}: ${inserted} masuk, ${duplicates} duplikat, ${invalid} tidak valid`
      );
    });

    res.status(201).json({ inserted, duplicates, invalid });
  });

  app.patch('/api/admin/inventory/:id', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const id = String(req.params.id);
    const status = String(req.body?.status || '');
    const allowed = ['available', 'reserved', 'processing', 'consumed', 'removed'];
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Status inventaris tidak valid.' });

    db.prepare('UPDATE inventory_items SET status = ? WHERE id = ?').run(status, id);
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'update_inventory',
      'inventory_item',
      id,
      `Ubah status ke ${status}`
    );
    res.json({ ok: true });
  });

  // Admin Orders Management
  app.get('/api/admin/orders', (req, res) => {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const country = String(req.query.country || '').trim();
    const productId = String(req.query.product_id || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();

    const conditions: string[] = [];
    const params: string[] = [];

    if (search) {
      conditions.push('(o.id LIKE ? OR pr.username LIKE ? OR pr.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    if (status && status !== 'all') {
      conditions.push('o.status = ?');
      params.push(status);
    }
    if (country && country !== 'all') {
      conditions.push('p.country = ?');
      params.push(country);
    }
    if (productId && productId !== 'all') {
      conditions.push('o.product_id = ?');
      params.push(productId);
    }
    if (dateFrom) {
      conditions.push('date(o.created_at) >= date(?)');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('date(o.created_at) <= date(?)');
      params.push(dateTo);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orders = db
      .prepare(
        `SELECT o.*, pr.username, pr.email, p.name AS product_name, p.country, p.country_code, i.item_reference
         FROM orders o
         JOIN profiles pr ON pr.id = o.user_id
         JOIN products p ON p.id = o.product_id
         LEFT JOIN inventory_items i ON i.id = o.inventory_item_id
         ${where}
         ORDER BY o.created_at DESC
         LIMIT 200`
      )
      .all(...params);

    res.json({ orders });
  });

  app.patch('/api/admin/orders/:id/status', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const orderId = String(req.params.id);
    const newStatus = String(req.body?.status || '').trim();
    const reason = String(req.body?.reason || '').trim();

    const allowedTransitions: Record<string, string[]> = {
      pending: ['processing', 'success', 'failed', 'cancelled'],
      processing: ['success', 'failed', 'cancelled'],
      failed: ['processing'],
      success: [],
      cancelled: [],
      refunded: [],
    };

    try {
      const info = withTransaction(() => {
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
          | { id: string; user_id: string; status: string; price: number; inventory_item_id: string | null }
          | undefined;
        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (!allowedTransitions[order.status]?.includes(newStatus)) {
          throw new Error(`Transisi status dari ${order.status} ke ${newStatus} tidak diizinkan.`);
        }

        const now = new Date().toISOString();
        const completedAt = ['success', 'failed', 'cancelled'].includes(newStatus) ? now : null;

        db.prepare('UPDATE orders SET status = ?, completed_at = COALESCE(?, completed_at) WHERE id = ?').run(
          newStatus,
          completedAt,
          order.id
        );

        if (order.inventory_item_id) {
          if (newStatus === 'success') {
            db.prepare("UPDATE inventory_items SET status = 'consumed', consumed_at = ? WHERE id = ?").run(
              now,
              order.inventory_item_id
            );
          } else if (newStatus === 'cancelled') {
            db.prepare("UPDATE inventory_items SET status = 'available', reserved_by = NULL, reserved_at = NULL WHERE id = ?").run(
              order.inventory_item_id
            );
          } else if (newStatus === 'processing') {
            db.prepare("UPDATE inventory_items SET status = 'processing' WHERE id = ?").run(order.inventory_item_id);
          }
        }

        if (newStatus === 'cancelled') {
          const idemKey = `cancel_refund_${order.id}`;
          if (!db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(idemKey)) {
            db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(order.price, order.user_id);
            db.prepare(
              `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
               VALUES (?, ?, ?, 'refund', ?, ?, ?, ?)`
            ).run(crypto.randomUUID(), order.user_id, order.price, order.id, 'Refund pembatalan pesanan oleh admin', idemKey, now);
          }
        }

        db.prepare(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), order.id, order.status, newStatus, admin.id, reason || `Diubah admin ke ${newStatus}`, now);

        db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          admin.id,
          'update_order_status',
          'order',
          order.id,
          `${order.status} -> ${newStatus}${reason ? ': ' + reason : ''}`
        );

        return { order_id: order.id, user_id: order.user_id, status: newStatus };
      });

      if (newStatus === 'success') {
        qualifyAndAwardReferral(info.user_id);
      }

      createNotification(info.user_id, 'Status Pesanan Diperbarui', `Status pesanan Anda kini: ${newStatus}.`);
      emitToUser(info.user_id, 'order_update', { id: info.order_id, status: newStatus });
      res.json(info);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui status.' });
    }
  });

  app.post('/api/admin/orders/:id/refund', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const orderId = String(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    const idempotencyKey = String(req.body?.idempotency_key || `refund_order_${orderId}`).trim();

    if (reason.length < 3) {
      return res.status(400).json({ error: 'Alasan refund wajib diisi (min. 3 karakter).' });
    }

    try {
      const refunded = withTransaction(() => {
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
          | { id: string; user_id: string; price: number; status: string; inventory_item_id: string | null }
          | undefined;
        if (!order) throw new Error('Pesanan tidak ditemukan.');
        if (order.status === 'refunded' || order.status === 'cancelled') {
          throw new Error('Transaksi sudah diproses.');
        }

        const existingRefund = db
          .prepare("SELECT 1 FROM wallet_transactions WHERE idempotency_key = ? OR (type = 'refund' AND reference_id = ?)")
          .get(idempotencyKey, order.id);
        if (existingRefund) {
          throw new Error('Transaksi sudah diproses.');
        }

        const now = new Date().toISOString();
        db.prepare("UPDATE orders SET status = 'refunded', completed_at = ? WHERE id = ?").run(now, order.id);
        db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(order.price, order.user_id);

        if (order.inventory_item_id) {
          db.prepare("UPDATE inventory_items SET status = 'removed' WHERE id = ? AND status IN ('reserved', 'processing')").run(
            order.inventory_item_id
          );
        }

        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
           VALUES (?, ?, ?, 'refund', ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), order.user_id, order.price, order.id, `Refund pesanan: ${reason}`, idempotencyKey, now);

        db.prepare(
          `INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, reason, created_at)
           VALUES (?, ?, ?, 'refunded', ?, ?, ?)`
        ).run(crypto.randomUUID(), order.id, order.status, admin.id, reason, now);

        db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          admin.id,
          'refund_order',
          'order',
          order.id,
          reason
        );

        return { order_id: order.id, user_id: order.user_id, status: 'refunded', amount: order.price };
      });

      createNotification(
        refunded.user_id,
        'Refund Berhasil',
        `Dana Rp${refunded.amount.toLocaleString('id-ID')} telah dikembalikan ke saldo Anda.`
      );
      emitToUser(refunded.user_id, 'order_update', { id: refunded.order_id, status: 'refunded' });
      res.json(refunded);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses refund.' });
    }
  });

  // Admin Deposits Approval & Correction
  app.get('/api/admin/deposits', (_req, res) => {
    expirePendingDeposits();
    const deposits = db
      .prepare(
        `SELECT d.*, p.username, p.email, ap.username AS approved_by_username
         FROM deposits d
         JOIN profiles p ON p.id = d.user_id
         LEFT JOIN profiles ap ON ap.id = d.approved_by
         ORDER BY d.created_at DESC
         LIMIT 200`
      )
      .all();
    res.json({ deposits });
  });

  app.post('/api/admin/deposits/:id/approve', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const depositId = String(req.params.id);
    const reason = String(req.body?.reason || 'Pembayaran QRIS terverifikasi').trim();
    expirePendingDeposits();

    try {
      const result = withTransaction(() => {
        const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as
          | { id: string; user_id: string; total_amount: number; unique_code: number; status: string }
          | undefined;
        if (!dep) throw new Error('Deposit tidak ditemukan.');
        if (dep.status === 'expired') throw new Error('Deposit sudah kedaluwarsa.');
        if (dep.status !== 'pending') throw new Error('Transaksi sudah diproses.');

        const idemKey = `deposit_approve_${dep.id}`;
        if (db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(idemKey)) {
          throw new Error('Transaksi sudah diproses.');
        }

        const now = new Date().toISOString();
        db.prepare("UPDATE deposits SET status = 'approved', approved_at = ?, approved_by = ? WHERE id = ?").run(
          now,
          admin.id,
          dep.id
        );
        db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(dep.total_amount, dep.user_id);

        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
           VALUES (?, ?, ?, 'deposit', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          dep.user_id,
          dep.total_amount,
          dep.id,
          `Deposit QRIS disetujui (kode unik Rp${dep.unique_code})`,
          idemKey,
          now
        );

        db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          admin.id,
          'approve_deposit',
          'deposit',
          dep.id,
          reason
        );

        return dep;
      });

      qualifyAndAwardReferral(result.user_id);
      createNotification(
        result.user_id,
        'Deposit Disetujui',
        `Saldo Rp${result.total_amount.toLocaleString('id-ID')} telah ditambahkan ke dompet Anda.`
      );
      emitToUser(result.user_id, 'deposit_update', { id: result.id, status: 'approved' });
      res.json({ ok: true, status: 'approved' });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyetujui deposit.' });
    }
  });

  app.post('/api/admin/deposits/:id/reject', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const depositId = String(req.params.id);
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) return res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });

    const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as
      | { id: string; user_id: string; status: string }
      | undefined;
    if (!dep) return res.status(404).json({ error: 'Deposit tidak ditemukan.' });
    if (dep.status !== 'pending') return res.status(400).json({ error: 'Transaksi sudah diproses.' });

    withTransaction(() => {
      db.prepare("UPDATE deposits SET status = 'rejected' WHERE id = ?").run(dep.id);
      db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        admin.id,
        'reject_deposit',
        'deposit',
        dep.id,
        reason
      );
    });

    createNotification(dep.user_id, 'Deposit Ditolak', `Permintaan deposit ditolak: ${reason}`);
    emitToUser(dep.user_id, 'deposit_update', { id: dep.id, status: 'rejected' });
    res.json({ ok: true, status: 'rejected' });
  });

  app.post('/api/admin/deposits/:id/correct', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const depositId = String(req.params.id);
    const targetStatus = String(req.body?.status || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (!['pending', 'approved', 'rejected', 'expired', 'cancelled'].includes(targetStatus)) {
      return res.status(400).json({ error: 'Status deposit tidak valid.' });
    }
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Alasan koreksi status wajib diisi.' });
    }

    try {
      const result = withTransaction(() => {
        const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as
          | { id: string; user_id: string; total_amount: number; unique_code: number; status: string }
          | undefined;
        if (!dep) throw new Error('Deposit tidak ditemukan.');
        if (dep.status === targetStatus) throw new Error('Status sudah sama dengan target koreksi.');

        const now = new Date().toISOString();
        const creditKey = `deposit_approve_${dep.id}`;
        const alreadyCredited = Boolean(db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(creditKey));

        if (targetStatus === 'approved' && !alreadyCredited) {
          db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(dep.total_amount, dep.user_id);
          db.prepare(
            `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
             VALUES (?, ?, ?, 'deposit', ?, ?, ?, ?)`
          ).run(
            crypto.randomUUID(),
            dep.user_id,
            dep.total_amount,
            dep.id,
            `Koreksi deposit disetujui: ${reason}`,
            creditKey,
            now
          );
          db.prepare("UPDATE deposits SET status = 'approved', approved_at = ?, approved_by = ? WHERE id = ?").run(
            now,
            admin.id,
            dep.id
          );
        } else if (dep.status === 'approved' && targetStatus !== 'approved') {
          const revokeKey = `deposit_revoke_${dep.id}_${Date.now()}`;
          const prof = db.prepare('SELECT balance FROM profiles WHERE id = ?').get(dep.user_id) as { balance: number };
          if (prof.balance < dep.total_amount) {
            throw new Error('Saldo pengguna tidak mencukupi untuk membatalkan kredit deposit ini.');
          }
          db.prepare('UPDATE profiles SET balance = balance - ? WHERE id = ?').run(dep.total_amount, dep.user_id);
          db.prepare(
            `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
             VALUES (?, ?, ?, 'admin_adjustment', ?, ?, ?, ?)`
          ).run(
            crypto.randomUUID(),
            dep.user_id,
            -dep.total_amount,
            dep.id,
            `Koreksi pembatalan deposit: ${reason}`,
            revokeKey,
            now
          );
          db.prepare('UPDATE deposits SET status = ? WHERE id = ?').run(targetStatus, dep.id);
        } else {
          db.prepare('UPDATE deposits SET status = ? WHERE id = ?').run(targetStatus, dep.id);
        }

        db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          admin.id,
          'correct_deposit_status',
          'deposit',
          dep.id,
          `${dep.status} -> ${targetStatus}: ${reason}`
        );

        return { dep, targetStatus };
      });

      if (targetStatus === 'approved') {
        qualifyAndAwardReferral(result.dep.user_id);
      }
      createNotification(
        result.dep.user_id,
        'Status Deposit Dikoreksi',
        `Status deposit diubah ke ${targetStatus}: ${reason}`
      );
      emitToUser(result.dep.user_id, 'deposit_update', { id: result.dep.id, status: targetStatus });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengoreksi deposit.' });
    }
  });

  // Admin User Management
  app.get('/api/admin/users', (req, res) => {
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || 'all').trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (search) {
      conditions.push('(p.username LIKE ? OR p.email LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (status === 'active') {
      conditions.push('p.is_active = 1');
    } else if (status === 'suspended') {
      conditions.push('p.is_active = 0');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const users = db
      .prepare(
        `SELECT p.id, p.username, p.email, p.phone, p.role, p.balance, p.referral_code, p.is_active, p.created_at,
                (SELECT COUNT(*) FROM orders o WHERE o.user_id = p.id) AS total_orders,
                (SELECT COUNT(*) FROM deposits d WHERE d.user_id = p.id AND d.status = 'approved') AS approved_deposits
         FROM profiles p
         ${where}
         ORDER BY p.created_at DESC
         LIMIT 200`
      )
      .all(...params)
      .map((u: Record<string, unknown>) => ({ ...u, is_active: u.is_active === 1 }));

    res.json({ users });
  });

  app.get('/api/admin/users/:id', (req, res) => {
    const id = req.params.id;
    const user = db
      .prepare('SELECT id, username, email, phone, role, balance, referral_code, referred_by, is_active, created_at FROM profiles WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });

    const orders = db
      .prepare(
        `SELECT o.id, p.name AS product_name, p.country, o.price, o.status, o.created_at
         FROM orders o JOIN products p ON p.id = o.product_id
         WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 30`
      )
      .all(id);
    const deposits = db.prepare('SELECT * FROM deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(id);
    const transactions = db
      .prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(id);
    const referrals = db
      .prepare(
        `SELECT r.*, p.username AS referred_username
         FROM referrals r JOIN profiles p ON p.id = r.referred_user_id
         WHERE r.referrer_id = ? ORDER BY r.created_at DESC`
      )
      .all(id);

    res.json({
      user: { ...user, is_active: user.is_active === 1 },
      orders,
      deposits,
      transactions,
      referrals,
    });
  });

  app.patch('/api/admin/users/:id/status', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const targetId = String(req.params.id);
    const isActive = Boolean(req.body?.is_active);
    const reason = String(req.body?.reason || (isActive ? 'Reaktivasi akun' : 'Suspensi akun')).trim();

    if (targetId === admin.id && !isActive) {
      return res.status(400).json({ error: 'Tidak dapat menangguhkan akun admin Anda sendiri.' });
    }

    withTransaction(() => {
      db.prepare('UPDATE profiles SET is_active = ? WHERE id = ?').run(isActive ? 1 : 0, targetId);
      if (!isActive) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
      }
      db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        admin.id,
        isActive ? 'reactivate_user' : 'suspend_user',
        'profile',
        targetId,
        reason
      );
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:id/adjust-wallet', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const targetId = String(req.params.id);
    const amount = Number(req.body?.amount);
    const reason = String(req.body?.reason || '').trim();
    const idempotencyKey = String(req.body?.idempotency_key || crypto.randomUUID()).trim();

    if (!Number.isInteger(amount) || amount === 0) {
      return res.status(400).json({ error: 'Nominal penyesuaian harus bilangan bulat selain nol.' });
    }
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Alasan penyesuaian saldo wajib diisi.' });
    }

    try {
      const updated = withTransaction(() => {
        if (db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(idempotencyKey)) {
          throw new Error('Transaksi penyesuaian ini sudah diproses.');
        }

        const profile = db.prepare('SELECT balance FROM profiles WHERE id = ?').get(targetId) as { balance: number } | undefined;
        if (!profile) throw new Error('Pengguna tidak ditemukan.');
        if (profile.balance + amount < 0) throw new Error('Saldo tidak mencukupi untuk pengurangan tersebut.');

        const now = new Date().toISOString();
        db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(amount, targetId);
        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at)
           VALUES (?, ?, ?, 'admin_adjustment', ?, ?, ?, ?)`
        ).run(crypto.randomUUID(), targetId, amount, targetId, `Penyesuaian admin: ${reason}`, idempotencyKey, now);

        db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
          crypto.randomUUID(),
          admin.id,
          'adjust_wallet',
          'profile',
          targetId,
          `${reason} (${amount >= 0 ? '+' : ''}${amount})`
        );

        return { new_balance: profile.balance + amount };
      });

      createNotification(
        targetId,
        'Penyesuaian Saldo',
        `Saldo Anda disesuaikan ${amount >= 0 ? '+' : '-'}Rp${Math.abs(amount).toLocaleString('id-ID')}: ${reason}`
      );
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyesuaikan saldo.' });
    }
  });

  app.post('/api/admin/users/:id/reset-password', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const targetId = String(req.params.id);
    const target = db.prepare('SELECT id, username, email FROM profiles WHERE id = ?').get(targetId) as
      | { id: string; username: string; email: string }
      | undefined;
    if (!target) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });

    const rawCode = crypto.randomInt(100000, 999999).toString();
    const tokenHash = hashToken(rawCode);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.prepare('INSERT INTO password_resets (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      target.id,
      tokenHash,
      expiresAt
    );
    db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
      crypto.randomUUID(),
      admin.id,
      'trigger_password_reset',
      'profile',
      target.id,
      'Memicu token reset kata sandi aman'
    );

    createNotification(
      target.id,
      'Reset Kata Sandi Dipicu Admin',
      'Administrator telah membuat permintaan reset kata sandi untuk akun Anda.'
    );

    res.json({
      ok: true,
      message: `Token reset kata sandi satu kali untuk ${target.username} telah dibuat (berlaku 30 menit).`,
      resetCode: rawCode,
    });
  });

  // Reports & Audit Logs
  app.get('/api/admin/logs', (_req, res) => {
    const logs = db
      .prepare(
        `SELECT l.*, p.username AS admin_username
         FROM admin_logs l
         JOIN profiles p ON p.id = l.admin_id
         ORDER BY l.created_at DESC
         LIMIT 200`
      )
      .all();
    res.json({ logs });
  });

  app.get('/api/admin/reports', (req, res) => {
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();

    const orderConds: string[] = [];
    const params: string[] = [];
    if (dateFrom) {
      orderConds.push('date(o.created_at) >= date(?)');
      params.push(dateFrom);
    }
    if (dateTo) {
      orderConds.push('date(o.created_at) <= date(?)');
      params.push(dateTo);
    }
    const where = orderConds.length > 0 ? `WHERE ${orderConds.join(' AND ')}` : '';

    const byCountry = db
      .prepare(
        `SELECT p.country, p.country_code,
                COUNT(o.id) AS total_orders,
                COALESCE(SUM(CASE WHEN o.status = 'success' THEN 1 ELSE 0 END), 0) AS success_orders,
                COALESCE(SUM(CASE WHEN o.status = 'success' THEN o.price ELSE 0 END), 0) AS revenue
         FROM orders o
         JOIN products p ON p.id = o.product_id
         ${where}
         GROUP BY p.country, p.country_code
         ORDER BY revenue DESC`
      )
      .all(...params);

    const recentWallet = db
      .prepare(
        `SELECT w.*, p.username
         FROM wallet_transactions w
         JOIN profiles p ON p.id = w.user_id
         ORDER BY w.created_at DESC
         LIMIT 100`
      )
      .all();

    res.json({ byCountry, recentWallet });
  });

  // Site Settings + Announcement Broadcast
  app.put('/api/admin/settings', (req: AuthedRequest, res) => {
    const admin = req.authUser!;
    const body = req.body || {};

    const allowedKeys = [
      'announcement_title',
      'announcement_body',
      'qris_image_url',
      'support_whatsapp',
      'support_telegram',
      'brand_tagline',
    ];

    withTransaction(() => {
      const upsert = db.prepare(
        `INSERT INTO site_settings (id, setting_key, setting_value, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = datetime('now')`
      );

      for (const key of allowedKeys) {
        if (body[key] !== undefined) {
          let val = String(body[key]);
          if (['qris_image_url', 'support_whatsapp', 'support_telegram'].includes(key)) {
            val = sanitizeUrlSetting(val);
          } else {
            val = val.trim();
          }
          upsert.run(crypto.randomUUID(), key, val);
        }
      }

      db.prepare('INSERT INTO admin_logs (id, admin_id, action, target_type, target_id, reason) VALUES (?, ?, ?, ?, ?, ?)').run(
        crypto.randomUUID(),
        admin.id,
        'update_site_settings',
        'site_settings',
        'global',
        'Memperbarui pengaturan situs & dukungan'
      );
    });

    if (body.broadcastAnnouncement && body.announcement_title && body.announcement_body) {
      const users = db.prepare("SELECT id FROM profiles WHERE role = 'client' AND is_active = 1").all() as Array<{
        id: string;
      }>;
      for (const u of users) {
        createNotification(u.id, String(body.announcement_title).trim(), String(body.announcement_body).trim());
      }
    }

    emitToAll('settings_update', { ok: true });
    res.json({ ok: true });
  });
}
