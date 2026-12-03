# NOKOHUB V5 — Digital Services Marketplace

NOKOHUB adalah marketplace layanan digital modern (pengujian SMS resmi, API verifikasi terotorisasi, dan voucher layanan digital) dengan antarmuka berbahasa Indonesia, mata uang IDR (`Rp`), desain Soft Neobrutalism, dan arsitektur siap produksi untuk **Supabase**, **GitHub**, dan **Vercel**.

## Fitur Utama

- **Client Experience (Mobile-First + Desktop maks. 1200px)**:
  - Autentikasi & sesi persisten (Daftar dengan kode referral opsional, Login, Reset Kata Sandi, Profil).
  - Dasbor saldo IDR (sembunyi/tampilkan saldo, pintasan deposit), statistik pesanan & referral real-time.
  - Katalog produk berbasis kategori & 8 negara dengan stok real-time dan konfirmasi pemesanan atomik.
  - Deposit QRIS (`/foto.jpg` atau unggahan admin) dengan kode unik anti-tabrakan (`Rp1`–`Rp111`) dan batas waktu otomatis 5 menit.
  - Sistem Referral (`Rp6.000` setelah undangan deposit terverifikasi ≥ `Rp10.000` dan menyelesaikan ≥ 2 pesanan).
  - Pusat notifikasi real-time & popup dukungan pelanggan (*"Jangan tampilkan lagi hari ini"*).
- **Admin Dashboard (`/admin/*`)**:
  - Kontrol akses berbasis peran sisi server (`role = 'admin'`).
  - KPI real-time & grafik pendapatan (Harian, Mingguan, Bulanan), volume pesanan, dan pertumbuhan pengguna.
  - Manajemen Kategori, Produk (harga independen per negara), Impor Inventaris Massal (validasi baris, deteksi duplikat, riwayat stok), Pesanan (transisi status & refund idempoten), Persetujuan Deposit, Manajemen Pengguna (suspend/aktif, penyesuaian saldo beralasan), Laporan & Log Audit, serta Pengaturan Situs.

## Menjalankan di Preview Lokal

1. Salin `.env.example` menjadi `.env` (opsional di preview; jika variabel Supabase kosong, server Express menggunakan database SQLite persisten bawaan Node 22 + SSE real-time).
2. Letakkan gambar QRIS Anda di `public/foto.jpg` atau unggah langsung melalui menu **Admin > Pengaturan**.
3. Jalankan:
   ```bash
   npm install
   npm run dev
   ```
4. Pada kunjungan pertama tanpa admin, buka `/login` atau `/admin` untuk mengklaim akun Admin pertama melalui formulir setup satu kali yang aman.

## Deploy ke Supabase & Vercel

1. **Supabase**:
   - Buat proyek baru di [Supabase](https://supabase.com).
   - Jalankan migrasi SQL secara berurutan di SQL Editor:
     1. `supabase/migrations/001_schema.sql`
     2. `supabase/migrations/002_rls_and_functions.sql`
     3. `supabase/migrations/003_seed.sql`
   - Aktifkan Supabase Auth (Email/Password) dan tetapkan peran `admin` untuk akun administrator melalui SQL Editor (`UPDATE public.profiles SET role = 'admin' WHERE email = 'admin@domain.com';`).
2. **GitHub & Vercel**:
   - Push repositori ke GitHub.
   - Hubungkan repositori ke Vercel (`Build Command: npm run build`, `Output Directory: dist`).
   - Tambahkan Environment Variables di Vercel:
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
   - `vercel.json` sudah dikonfigurasi untuk SPA routing di seluruh rute klien maupun `/admin/*`.
