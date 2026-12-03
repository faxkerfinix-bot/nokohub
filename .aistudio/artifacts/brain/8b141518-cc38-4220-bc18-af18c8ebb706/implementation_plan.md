# NOKOHUB V5 — Full-Stack Digital Services Marketplace

NOKOHUB adalah marketplace layanan digital (pengujian SMS resmi, API verifikasi terotorisasi, dan inventaris voucher/layanan digital) dengan antarmuka berbahasa Indonesia dan mata uang IDR (`Rp`). Aplikasi ini dirancang mobile-first dengan gaya visual Soft Neobrutalism serta siap dijalankan langsung di preview maupun dideploy ke Supabase, GitHub, dan Vercel.

## User Review & Critical Decisions

> [!IMPORTANT]
> Seluruh keputusan klarifikasi Anda telah dikunci menjadi spesifikasi utama di bawah ini. Mohon tinjau poin aset QRIS (`foto.jpg`) dan akses admin awal sebelum melanjutkan ke pembangunan.

- **Arsitektur Backend Ganda (Terkonfirmasi)**: Menggunakan integrasi penuh `@supabase/supabase-js` (Auth, PostgreSQL, RLS, RPC, Realtime) ketika kredensial Supabase tersedia, dan otomatis menjalankan backend Express + database relasional persisten + Server-Sent Events (SSE) di lingkungan preview sehingga seluruh transaksi, deposit, inventaris, dan notifikasi bekerja penuh tanpa menunggu konfigurasi eksternal.
- **Bahasa & Mata Uang (Terkonfirmasi)**: Seluruh antarmuka klien dan admin menggunakan Bahasa Indonesia dengan pemformatan rupiah (`Rp`) dan aritmetika desimal/integer presisi tinggi.
- **QRIS Deposit dari `foto.jpg` (Terkonfirmasi)**: Halaman deposit akan menampilkan gambar QRIS dari `/foto.jpg` beserta total nominal unik. Karena berkas `foto.jpg` belum ditemukan di direktori kerja saat ini, halaman Pengaturan Admin juga menyediakan unggah/ganti gambar QRIS dan tampilan fallback yang rapi agar antarmuka tetap utuh sampai Anda meletakkan `foto.jpg` di folder publik atau mengunggahnya melalui panel admin.
- **Katalog Awal & Ruang Lingkup Layanan (Default Direkomendasikan)**: Mengisi kategori awal yang sah (*Pengujian SMS Resmi*, *API Verifikasi*, dan *Voucher Layanan Digital*) untuk 8 negara (*Indonesia, Amerika Serikat, Brasil, Kanada, Malaysia, Arab Saudi, China, Jepang*) dengan referensi inventaris uji terotorisasi—tanpa menyertakan layanan penyewaan nomor atau penerimaan OTP untuk aplikasi pihak ketiga seperti WhatsApp/Telegram.

---

## 1. Overview & Core Concept

- **Fungsi Utama**: Platform transaksi layanan digital berbasis saldo dompet internal (*wallet*) dengan pemesanan atomik, deposit kode unik otomatis kedaluwarsa 5 menit, program referral bertingkat syarat, notifikasi real-time, serta panel administrasi penuh untuk manajemen kategori, produk per negara, impor inventaris massal, persetujuan deposit, manajemen pengguna, laporan keuangan, dan log audit.
- **Target Pengguna**:
  - **Klien / Developer**: Mengelola saldo, melakukan deposit QRIS kode unik, memesan layanan digital per negara, memantau riwayat status pesanan, serta mengundang pengguna via kode referral.
  - **Administrator**: Mengontrol katalog, harga per negara, stok massal, validasi pembayaran deposit, refund idempoten, penyesuaian saldo beralasan, serta memantau metrik pendapatan dan audit keamanan.
- **Nilai Utama**: Integritas finansial sisi server (anti-double-spending dan anti-race condition) dipadukan dengan pengalaman mobile yang cepat, jelas, dan mudah dinavigasi satu tangan.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Autentikasi & Sesi Persisten**: Pengguna mendaftar (username unik, email unik, nomor HP opsional, kata sandi, konfirmasi kata sandi, kode referral opsional) tanpa verifikasi SMS OTP. Login mempertahankan sesi hingga keluar atau kedaluwarsa, dengan dukungan reset kata sandi dan proteksi rute klien vs admin.
2. **Dasbor Klien & Pemesanan Atomik**: Setelah login, klien melihat 4 kartu statistik (Saldo dengan toggle sembunyi/tampilkan + pintasan Deposit, Total Pesanan, Pesanan Sukses, Referral), sambutan, kategori layanan, katalog produk (2 kolom di mobile, 3–4 kolom di desktop), transaksi terbaru, pengumuman, dan tautan dukungan. Klik *Pesan* membuka modal konfirmasi (nama produk, harga, saldo saat ini), lalu server memvalidasi saldo, mengunci 1 unit inventaris secara atomik, memotong saldo, dan mengarahkan ke detail pesanan.
3. **Deposit Kode Unik & QRIS `foto.jpg`**: Klien memasukkan nominal minimal `Rp10.000`. Backend mengalokasikan kode unik `Rp1`–`Rp111` yang tidak bertabrakan dengan deposit aktif lain, menetapkan waktu kedaluwarsa 5 menit dengan hitung mundur langsung, dan menampilkan QRIS `foto.jpg` serta total transfer presisi (mis. `Rp10.037`).
4. **Referral & Notifikasi Real-Time**: Setiap klien memiliki kode referral unik. Bonus `Rp6.000` dikreditkan otomatis saat pengguna undangan menyelesaikan deposit terverifikasi minimal `Rp10.000` dan minimal 2 pesanan selesai. Pusat notifikasi real-time menampilkan jumlah belum dibaca dan pembaruan status pesanan, deposit, refund, referral, serta pengumuman admin.
5. **Popup Dukungan Pelanggan**: Menampilkan tautan WhatsApp dan Telegram yang diatur admin, dengan kotak centang *"Jangan tampilkan lagi hari ini"* yang menyimpan tanggal lokal di `localStorage` agar muncul kembali keesokan harinya.
6. **Panel Admin Terpisah**: Layout sidebar kiri pada desktop dan laci (*drawer*) responsif pada mobile dengan header atas berisi notifikasi dan dropdown profil admin. Mendukung CRUD kategori (blokir hapus jika masih ada produk aktif), CRUD produk per negara, impor inventaris massal berbasis textarea (penghitung baris langsung, valid, duplikat, tidak valid + dialog konfirmasi), persetujuan/koreksi deposit, manajemen pesanan + refund idempoten, manajemen pengguna + penyesuaian saldo, grafik pendapatan/volume/pertumbuhan, laporan, log audit, dan pengaturan situs.

### Visual Identity & Theme (Soft Neobrutalism)

- **Aesthetic Direction**: Fintech marketplace modern bergaya Soft Neobrutalism—sudut membulat ramah (`16px`–`22px` pada kartu, `10px`–`14px` pada tombol), tipografi tegas, garis tepi halus (`1px solid #252525/15`), dan bayangan offset lembut yang selektif tanpa gradasi berlebihan.
- **Color Palette & Tokens**:
  - `--bg-canvas`: `#F7F5EF` (60% latar utama hangat netral)
  - `--bg-card`: `#FFFFFF` (30% permukaan struktural bersih)
  - `--text-primary`: `#252525` & `--text-muted`: `#77736B`
  - Aksentuasi fungsional & kategori (10% budget): Kuning Utama `#F6D84A` (CTA utama & sorotan saldo), Biru Lembut `#A9CEFF` (metrik pesanan & aksi sekunder), Merah Muda Lembut `#FF9EBA` (peringatan/referral/sorotan), Hijau Lembut `#B8E8BD` (status sukses & stok tersedia). Status semantik selalu berpasangan dengan label teks dan ikon (tidak pernah mengandalkan warna saja).
- **Typography & Hierarchy**:
  - Display & Judul: `Plus Jakarta Sans` (SemiBold 600–700, `text-wrap: balance` pada tajuk utama)
  - Teks Tubuh: `DM Sans` (Regular 400 / Medium 500, ukuran nyaman 14px–16px)
  - Data Finansial, ID Transaksi & Kode Unik: `JetBrains Mono` dengan `font-variant-numeric: tabular-nums` agar seluruh angka rupiah, tabel, dan hitung mundur sejajar presisi.
- **Layout, Ergonomics & Hygiene**:
  - **Desktop**: Kontainer klien terpusat maks `1200px`; admin memakai sidebar tetap `260px` + area kerja lebar penuh.
  - **Mobile**: Konten lebar penuh tanpa luapan horizontal, grid produk 2 kolom, kartu ringkas pengganti tabel lebar pada riwayat, target sentuh minimal `44×44px`.
  - **Navigasi Bawah Tetap**: `position: fixed; bottom: 0; left: 0; width: 100%; z-index: 1000;` dengan `padding-bottom: env(safe-area-inset-bottom)` berisi 5 menu (*Beranda*, *Riwayat*, *Deposit* dengan ikon plus menonjol, *Referral*, *Profil*), tinggi kompak agar seluruh elemen sticky di mobile tetap di bawah 15% tinggi layar, serta padding bawah memadai pada konten utama.
  - **Disiplin Anti-Clutter**: Metadata menggunakan teks bersih berpemisah `·` tanpa tumpukan pill dekoratif, tanpa titik status berkedip dekoratif, tanpa batas kiri tebal (`border-l-4`), dan kartu satu tingkat elevasi.

---

## 3. Key Product Decisions & Trade-Offs

- **Strategi Backend Ganda (Supabase + Express Preview Fallback)**
  - *Pendekatan*: Abstraksi lapisan data di frontend yang berkomunikasi ke Supabase (via `@supabase/supabase-js` + RLS + RPC) saat variabel lingkungan Supabase aktif, dan berkomunikasi ke server Express + database persisten lokal + SSE saat dijalankan di preview tanpa konfigurasi Supabase.
  - *Alasan*: Memenuhi syarat deploy produksi ke Supabase/Vercel sekaligus menjamin aplikasi langsung berfungsi penuh untuk seluruh alur autentikasi, transaksi atomik, dan real-time saat pratinjau di AI Studio.
  - *Alternatif*: Memaksa Supabase-only akan membuat preview tidak bisa diuji sebelum kunci proyek dimasukkan.

- **Aritmetika Finansial Integer / Numeric & Kunci Idempoten**
  - *Pendekatan*: Menyimpan seluruh nominal rupiah sebagai `NUMERIC(14,2)` di PostgreSQL (dan integer satuan rupiah di lapisan TypeScript/SQLite preview) serta mewajibkan `idempotency_key` pada pembuatan pesanan, refund, dan penyesuaian saldo.
  - *Alasan*: Menghilangkan kesalahan pembulatan floating-point dan mencegah pemotongan saldo ganda atau pengembalian dana ganda akibat klik berulang atau gangguan jaringan.

- **Bootstrap Admin Aman Tanpa Kata Sandi Terbuka**
  - *Pendekatan*: Pendaftaran publik selalu menetapkan peran `client`. Akun `admin` pertama diklaim melalui formulir setup admin satu kali di server (atau di-hash via variabel lingkungan / skrip seed SQL di Supabase) dan terkunci setelah ada admin aktif.
  - *Alasan*: Mencegah eskalasi hak akses dari sisi klien serta menghindari penyematan kata sandi statis di kode sumber.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    NOKOHUB SPA (React + Vite + Tailwind)                │
│  ┌──────────────────────────────┐  ┌─────────────────────────────────┐  │
│  │ Client Shell (max-w-1200px)  │  │ Admin Shell (Sidebar + Drawer)  │  │
│  │ Beranda · Riwayat · Deposit  │  │ KPI · Kategori · Produk · Stok  │  │
│  │ Referral · Profil · OrderID  │  │ Order · Deposit · User · Audit  │  │
│  └──────────────┬───────────────┘  └────────────────┬────────────────┘  │
│                 └──────────────────┬────────────────┘                   │
│                                    ▼                                    │
│                   ┌────────────────────────────────┐                    │
│                   │  Unified Data & Realtime Client│                    │
│                   └───────┬────────────────┬───────┘                    │
└───────────────────────────┼────────────────┼────────────────────────────┘
                            │                │
         (Env Supabase Ada) │                │ (Mode Preview Lokal)
                            ▼                ▼
┌───────────────────────────────┐    ┌────────────────────────────────────┐
│ Supabase Cloud (Production)   │    │ Express API Server (Port 3000)     │
│ · Supabase Auth + JWT         │    │ · Auth scrypt + Bearer Session     │
│ · PostgreSQL (12 Tables + RLS)│    │ · Atomic SQLite Transactions       │
│ · Atomic RPC Functions        │    │ · Real-time Notification SSE Bus   │
│ · Supabase Realtime Channels  │    │ · Same Financial & RBAC Guards     │
└───────────────────────────────┘    └────────────────────────────────────┘
```

### Data Model & Core Entities

Skema basis data relasional mencakup 12 tabel inti yang identik strukturnya antara migrasi SQL Supabase dan database preview:

1. `profiles` — ID, username unik, email unik, telepon, peran (`client`/`admin`), saldo (`numeric`), `referral_code` unik, `referred_by`, `is_active`, `created_at`.
2. `categories` — ID, nama, deskripsi, `is_active`, `created_at`.
3. `products` — ID, `category_id`, nama, negara (`country`), kode/bendera, harga (`numeric`), deskripsi, `is_active`, `created_at`.
4. `inventory_items` — ID, `product_id`, `item_reference` unik per produk/global, sumber (`source`), status (`available`, `reserved`, `processing`, `consumed`, `removed`), `reserved_by`, `reserved_at`, `consumed_at`, `created_at`.
5. `orders` — ID, `user_id`, `product_id`, `inventory_item_id`, harga snapshot (`numeric`), status (`pending`, `processing`, `success`, `failed`, `cancelled`, `refunded`), `idempotency_key` unik, `created_at`, `completed_at`.
6. `order_status_history` — ID, `order_id`, `old_status`, `new_status`, `changed_by`, `reason`, `created_at`.
7. `deposits` — ID, `user_id`, `amount`, `unique_code` (1–111), `total_amount`, status (`pending`, `approved`, `rejected`, `expired`, `cancelled`), `expires_at`, `approved_at`, `approved_by`, `created_at`.
8. `wallet_transactions` — ID, `user_id`, `amount`, `type` (`deposit`, `order`, `refund`, `referral_bonus`, `admin_adjustment`), `reference_id`, `description`, `idempotency_key`, `created_at`.
9. `referrals` — ID, `referrer_id`, `referred_user_id` unik, `reward_amount` (`6000`), status (`pending`, `qualified`, `rewarded`), `rewarded_at`, `created_at`.
10. `notifications` — ID, `user_id`, judul, pesan, tipe, `is_read`, `created_at`.
11. `admin_logs` — ID, `admin_id`, aksi, `target_type`, `target_id`, `reason`, `created_at`.
12. `site_settings` — ID, `setting_key` unik (pengumuman, tautan WhatsApp, tautan Telegram, gambar QRIS `/foto.jpg`), `setting_value`, `updated_at`.

### Security Safeguards & Atomic Backend Functions

- **Perlindungan Kredensial & Sesi**: Kunci rahasia server dan kredensial service role tidak pernah diekspos ke bundle browser (`VITE_*` hanya untuk URL & kunci publik anon); sesi dikelola dengan token terverifikasi server serta hash kata sandi `scrypt` pada mode preview.
- **Kontrol Akses Berlapis (RBAC & RLS)**: Setiap rute `/api/admin/*` dan kebijakan RLS PostgreSQL memvalidasi peran `admin` di sisi server; klien hanya dapat membaca data miliknya sendiri dan dilarang mengubah saldo, peran, status deposit, atau inventaris secara langsung.
- **Transaksi Atomik & Idempoten**: Seluruh 13 fungsi backend wajib (`create_order`, `cancel_order`, `complete_order`, `refund_order`, `create_deposit`, `approve_deposit`, `reject_deposit`, `expire_deposits`, `adjust_wallet`, `qualify_referral`, `award_referral_reward`, `import_inventory`, `get_dashboard_statistics`) menjalankan penguncian baris/transaksi atomik, validasi state machine status, pencegahan duplikasi refund/approval, dan pencatatan otomatis ke `wallet_transactions` serta `admin_logs`.
- **Validasi Input & Proteksi Data**: Seluruh query SQL terparameterisasi, input inventaris massal memfilter duplikat dan baris kosong sebelum impor, dan informasi sensitif (kata sandi/isi inventaris mentah) disensor dari notifikasi maupun respons pengguna tidak berwenang.

### Deployment Deliverables

- Skrip migrasi SQL lengkap untuk Supabase (12 tabel, indeks, constraint unik, RLS policy, fungsi RPC PostgreSQL atomik, trigger/publikasi Realtime, dan seed data aman).
- Konfigurasi routing SPA Vercel (`vercel.json`) agar rute klien dan `/admin/*` tidak mengalami 404 saat di-refresh.
- Dokumentasi `.env.example` dan `README.md` terstruktur untuk alur GitHub, Supabase, dan Vercel.
