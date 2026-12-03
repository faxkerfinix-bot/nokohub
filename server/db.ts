import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { emitToAdmins, emitToUser } from './realtime.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'nokohub.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client', 'admin')),
      balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
      referral_code TEXT NOT NULL UNIQUE,
      referred_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      country TEXT NOT NULL,
      country_code TEXT NOT NULL DEFAULT 'ID',
      price INTEGER NOT NULL CHECK (price >= 0),
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      item_reference TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'authorized_pool',
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'processing', 'consumed', 'removed')),
      reserved_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      reserved_at TEXT,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, item_reference)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      inventory_item_id TEXT REFERENCES inventory_items(id) ON DELETE SET NULL,
      price INTEGER NOT NULL CHECK (price >= 0),
      status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('pending', 'processing', 'success', 'failed', 'cancelled', 'refunded')),
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deposits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK (amount >= 10000),
      unique_code INTEGER NOT NULL CHECK (unique_code BETWEEN 1 AND 111),
      total_amount INTEGER NOT NULL CHECK (total_amount = amount + unique_code),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired', 'cancelled')),
      expires_at TEXT NOT NULL,
      approved_at TEXT,
      approved_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('deposit', 'order', 'refund', 'referral_bonus', 'admin_adjustment')),
      reference_id TEXT,
      description TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referrer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      referred_user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      reward_amount INTEGER NOT NULL DEFAULT 6000,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'qualified', 'rewarded')),
      rewarded_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (referrer_id <> referred_user_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_logs (
      id TEXT PRIMARY KEY,
      admin_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();
}

function seedInitialData() {
  const catCount = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number };
  if (catCount.cnt === 0) {
    const insertCat = db.prepare('INSERT INTO categories (id, name, description, is_active) VALUES (?, ?, ?, 1)');
    insertCat.run('11111111-1111-1111-1111-111111111101', 'Pengujian SMS Resmi', 'Layanan sandbox dan pengujian rute SMS terotorisasi untuk aplikasi milik operator.');
    insertCat.run('11111111-1111-1111-1111-111111111102', 'API Verifikasi', 'Token verifikasi API terotorisasi dan pengujian integrasi webhook internal.');
    insertCat.run('11111111-1111-1111-1111-111111111103', 'Voucher Layanan Digital', 'Inventaris kredit dan lisensi layanan digital resmi per wilayah.');

    const insertProd = db.prepare('INSERT INTO products (id, category_id, name, country, country_code, price, description, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
    const productsSeed = [
      ['22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'SMS Test Route ID-01', 'Indonesia', 'ID', 4500, 'Unit pengujian pengiriman & penerima SMS sandbox terotorisasi region Indonesia.'],
      ['22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'SMS Test Route US-01', 'Amerika Serikat', 'US', 7500, 'Unit pengujian SMS gateway resmi untuk aplikasi sandbox Amerika Serikat.'],
      ['22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111101', 'SMS Test Route BR-01', 'Brasil', 'BR', 6500, 'Unit pengujian rute verifikasi aplikasi internal wilayah Brasil.'],
      ['22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111102', 'Auth API Token CA-01', 'Kanada', 'CA', 8000, 'Kunci sesi API verifikasi terotorisasi untuk lingkungan staging Kanada.'],
      ['22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111102', 'Auth API Token MY-01', 'Malaysia', 'MY', 5000, 'Kunci sesi API verifikasi resmi untuk region Malaysia.'],
      ['22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', 'Auth API Token SA-01', 'Arab Saudi', 'SA', 9500, 'Kunci sesi API verifikasi terotorisasi region Arab Saudi.'],
      ['22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111103', 'Cloud Credit Voucher CN', 'China', 'CN', 12000, 'Voucher kredit layanan digital dan sandbox region China.'],
      ['22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111103', 'Cloud Credit Voucher JP', 'Jepang', 'JP', 15000, 'Voucher kredit layanan digital resmi region Jepang.'],
    ];
    for (const p of productsSeed) {
      insertProd.run(...p);
    }

    const insertInv = db.prepare('INSERT INTO inventory_items (id, product_id, item_reference, source, status) VALUES (?, ?, ?, ?, ?)');
    const invSeed = [
      ['22222222-2222-2222-2222-222222222201', 'TEST-ID-001', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222201', 'TEST-ID-002', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222201', 'TEST-ID-003', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222201', 'TEST-ID-004', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222202', 'TEST-US-001', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222202', 'TEST-US-002', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222203', 'TEST-BR-001', 'authorized_sandbox', 'available'],
      ['22222222-2222-2222-2222-222222222204', 'TEST-CA-001', 'authorized_api', 'available'],
      ['22222222-2222-2222-2222-222222222205', 'TEST-MY-001', 'authorized_api', 'available'],
      ['22222222-2222-2222-2222-222222222206', 'TEST-SA-001', 'authorized_api', 'available'],
      ['22222222-2222-2222-2222-222222222207', 'TEST-CN-001', 'digital_voucher', 'available'],
    ];
    for (const i of invSeed) {
      insertInv.run(crypto.randomUUID(), ...i);
    }
  }

  const insertSetting = db.prepare('INSERT OR IGNORE INTO site_settings (id, setting_key, setting_value) VALUES (?, ?, ?)');
  const defaultSettings = [
    ['announcement_title', 'Selamat Datang di NOKOHUB'],
    ['announcement_body', 'Sistem deposit QRIS kode unik dan layanan pengujian resmi aktif 24 jam. Hubungi dukungan jika membutuhkan bantuan verifikasi.'],
    ['qris_image_url', '/foto.jpg'],
    ['support_whatsapp', ''],
    ['support_telegram', ''],
    ['brand_tagline', 'Marketplace Layanan Digital Modern'],
  ];
  for (const [k, v] of defaultSettings) {
    insertSetting.run(crypto.randomUUID(), k, v);
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function createNotification(userId: string, title: string, message: string) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO notifications (id, user_id, title, message, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(
    id,
    userId,
    title,
    message,
    createdAt
  );
  const notif = { id, user_id: userId, title, message, is_read: false, created_at: createdAt };
  emitToUser(userId, 'notification', notif);
  return notif;
}

export function expirePendingDeposits(): number {
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare("SELECT id, user_id, total_amount FROM deposits WHERE status = 'pending' AND expires_at <= ?")
    .all(nowIso) as Array<{ id: string; user_id: string; total_amount: number }>;

  if (expired.length === 0) return 0;

  withTransaction(() => {
    const upd = db.prepare("UPDATE deposits SET status = 'expired' WHERE id = ? AND status = 'pending'");
    for (const dep of expired) {
      upd.run(dep.id);
    }
  });

  for (const dep of expired) {
    createNotification(
      dep.user_id,
      'Deposit Kedaluwarsa',
      `Permintaan deposit Rp${dep.total_amount.toLocaleString('id-ID')} telah melewati batas waktu 5 menit.`
    );
    emitToUser(dep.user_id, 'deposit_update', { id: dep.id, status: 'expired' });
    emitToAdmins('admin_deposit_update', { id: dep.id, status: 'expired' });
  }
  return expired.length;
}

export function qualifyAndAwardReferral(referredUserId: string) {
  const ref = db.prepare('SELECT * FROM referrals WHERE referred_user_id = ?').get(referredUserId) as
    | { id: string; referrer_id: string; referred_user_id: string; reward_amount: number; status: string }
    | undefined;

  if (!ref || ref.status === 'rewarded' || ref.referrer_id === ref.referred_user_id) {
    return false;
  }

  const approvedDep = db
    .prepare("SELECT 1 FROM deposits WHERE user_id = ? AND status = 'approved' AND amount >= 10000 LIMIT 1")
    .get(referredUserId);
  const successOrders = db
    .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ? AND status = 'success'")
    .get(referredUserId) as { cnt: number };

  if (!approvedDep || successOrders.cnt < 2) {
    return false;
  }

  const idemKey = `ref_reward_${ref.id}`;
  const awarded = withTransaction(() => {
    const existingTx = db.prepare('SELECT 1 FROM wallet_transactions WHERE idempotency_key = ?').get(idemKey);
    if (existingTx) return false;

    const currentRef = db.prepare('SELECT status FROM referrals WHERE id = ?').get(ref.id) as { status: string } | undefined;
    if (!currentRef || currentRef.status === 'rewarded') return false;

    const now = new Date().toISOString();
    db.prepare('UPDATE profiles SET balance = balance + ? WHERE id = ?').run(ref.reward_amount, ref.referrer_id);
    db.prepare("UPDATE referrals SET status = 'rewarded', rewarded_at = ? WHERE id = ?").run(now, ref.id);
    db.prepare(
      "INSERT INTO wallet_transactions (id, user_id, amount, type, reference_id, description, idempotency_key, created_at) VALUES (?, ?, ?, 'referral_bonus', ?, ?, ?, ?)"
    ).run(
      crypto.randomUUID(),
      ref.referrer_id,
      ref.reward_amount,
      ref.id,
      'Bonus referral Rp6.000 berhasil dikreditkan',
      idemKey,
      now
    );
    return true;
  });

  if (awarded) {
    createNotification(
      ref.referrer_id,
      'Bonus Referral Dikreditkan',
      'Selamat! Bonus referral Rp6.000 telah ditambahkan ke saldo Anda.'
    );
  }
  return awarded;
}
