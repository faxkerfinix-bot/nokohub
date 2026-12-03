-- NOKOHUB V5 — Safe Initial Seed Data (Authorized Test & Verification Services Only)

INSERT INTO public.categories (id, name, description, is_active) VALUES
  ('11111111-1111-1111-1111-111111111101', 'Pengujian SMS Resmi', 'Layanan sandbox dan pengujian rute SMS terotorisasi untuk aplikasi milik operator.', TRUE),
  ('11111111-1111-1111-1111-111111111102', 'API Verifikasi', 'Token verifikasi API terotorisasi dan pengujian integrasi webhook internal.', TRUE),
  ('11111111-1111-1111-1111-111111111103', 'Voucher Layanan Digital', 'Inventaris kredit dan lisensi layanan digital resmi per wilayah.', TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.products (id, category_id, name, country, country_code, price, description, is_active) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'SMS Test Route ID-01', 'Indonesia', 'ID', 4500, 'Unit pengujian pengiriman & penerima SMS sandbox terotorisasi region Indonesia.', TRUE),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111101', 'SMS Test Route US-01', 'Amerika Serikat', 'US', 7500, 'Unit pengujian SMS gateway resmi untuk aplikasi sandbox Amerika Serikat.', TRUE),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111101', 'SMS Test Route BR-01', 'Brasil', 'BR', 6500, 'Unit pengujian rute verifikasi aplikasi internal wilayah Brasil.', TRUE),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111102', 'Auth API Token CA-01', 'Kanada', 'CA', 8000, 'Kunci sesi API verifikasi terotorisasi untuk lingkungan staging Kanada.', TRUE),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111102', 'Auth API Token MY-01', 'Malaysia', 'MY', 5000, 'Kunci sesi API verifikasi resmi untuk region Malaysia.', TRUE),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', 'Auth API Token SA-01', 'Arab Saudi', 'SA', 9500, 'Kunci sesi API verifikasi terotorisasi region Arab Saudi.', TRUE),
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111103', 'Cloud Credit Voucher CN', 'China', 'CN', 12000, 'Voucher kredit layanan digital dan sandbox region China.', TRUE),
  ('22222222-2222-2222-2222-222222222208', '11111111-1111-1111-1111-111111111103', 'Cloud Credit Voucher JP', 'Jepang', 'JP', 15000, 'Voucher kredit layanan digital resmi region Jepang.', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.inventory_items (product_id, item_reference, source, status) VALUES
  ('22222222-2222-2222-2222-222222222201', 'TEST-ID-001', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222201', 'TEST-ID-002', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222201', 'TEST-ID-003', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222202', 'TEST-US-001', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222202', 'TEST-US-002', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222203', 'TEST-BR-001', 'authorized_sandbox', 'available'),
  ('22222222-2222-2222-2222-222222222204', 'TEST-CA-001', 'authorized_api', 'available'),
  ('22222222-2222-2222-2222-222222222205', 'TEST-MY-001', 'authorized_api', 'available'),
  ('22222222-2222-2222-2222-222222222206', 'TEST-SA-001', 'authorized_api', 'available'),
  ('22222222-2222-2222-2222-222222222207', 'TEST-CN-001', 'digital_voucher', 'available')
ON CONFLICT (product_id, item_reference) DO NOTHING;

INSERT INTO public.site_settings (setting_key, setting_value) VALUES
  ('announcement_title', 'Selamat Datang di NOKOHUB'),
  ('announcement_body', 'Sistem deposit QRIS kode unik dan layanan pengujian resmi aktif 24 jam. Hubungi dukungan jika membutuhkan bantuan verifikasi.'),
  ('qris_image_url', '/foto.jpg'),
  ('support_whatsapp', ''),
  ('support_telegram', ''),
  ('brand_tagline', 'Marketplace Layanan Digital Modern')
ON CONFLICT (setting_key) DO NOTHING;
