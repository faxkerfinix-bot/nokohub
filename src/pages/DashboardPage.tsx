import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Megaphone,
  Plus,
  Search,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { SupportPopup } from '../components/SupportPopup';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { formatDateTime, formatIDR, getCountryFlag, getOrderStatusMeta } from '../lib/format';
import { Link, useRouter } from '../lib/router';
import type { Category, ClientDashboardData, Product } from '../types';

export function DashboardPage() {
  const { user, settings, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { navigate } = useRouter();

  const [dashboard, setDashboard] = useState<ClientDashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [hideBalance, setHideBalance] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [orderModalProduct, setOrderModalProduct] = useState<Product | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, dashRes] = await Promise.all([api.getCatalog(), api.getDashboard()]);
      setCategories(catRes.categories);
      setProducts(catRes.products);
      setDashboard(dashRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat dasbor.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const countries = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.country, p.country_code);
    }
    return Array.from(map.entries()).map(([name, code]) => ({ name, code }));
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category_id !== selectedCategory) return false;
      if (selectedCountry !== 'all' && p.country !== selectedCountry) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategory, selectedCountry, searchQuery]);

  const handleConfirmOrder = async () => {
    if (!orderModalProduct) return;
    setOrdering(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.createOrder(orderModalProduct.id, idempotencyKey);
      showToast('Pesanan berhasil dibuat dan sedang diproses!', 'success');
      setOrderModalProduct(null);
      await Promise.all([refreshUser(), loadData()]);
      navigate(`/orders/${res.order_id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat pesanan.', 'error');
    } finally {
      setOrdering(false);
    }
  };

  const currentBalance = dashboard?.stats.balance ?? user?.balance ?? 0;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#252525] tracking-tight">
            Halo, {user?.username}
          </h1>
          <p className="mt-1 text-sm text-[#77736B]">
            Kelola saldo, pesan layanan digital resmi, dan pantau transaksi Anda secara langsung.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSupportModalOpen(true)}
          className="noko-btn self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#252525]/15 text-xs font-bold text-[#252525] hover:bg-[#F7F5EF] min-h-[44px]"
        >
          <Headphones className="w-4 h-4" />
          Dukungan Pelanggan
        </button>
      </section>

      {/* 4 Statistic Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: SALDO */}
        <div className="noko-card p-4 sm:p-5 bg-[#F6D84A] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-[#252525]/80">SALDO</span>
            <button
              type="button"
              onClick={() => setHideBalance((h) => !h)}
              className="p-1.5 rounded-[8px] bg-white/60 hover:bg-white text-[#252525]"
              aria-label={hideBalance ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
            >
              {hideBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          </div>
          <div className="mt-3">
            <p className="text-xl sm:text-2xl font-extrabold text-[#252525] font-mono tabular-nums truncate">
              {loading ? '...' : hideBalance ? 'Rp••••••' : formatIDR(currentBalance)}
            </p>
            <Link
              to="/deposit"
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#252525] text-white text-xs font-bold hover:opacity-90 min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              Deposit
            </Link>
          </div>
        </div>

        {/* Card 2: PESANAN */}
        <div className="noko-card p-4 sm:p-5 bg-[#A9CEFF]/45 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-[#142D4C]">PESANAN</span>
            <ShoppingBag className="w-4 h-4 text-[#142D4C]" />
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-extrabold text-[#252525] font-mono tabular-nums">
              {loading ? '—' : dashboard?.stats.total_orders ?? 0}
            </p>
            <p className="mt-1 text-xs text-[#77736B]">Total pesanan Anda</p>
          </div>
        </div>

        {/* Card 3: SUCCESS */}
        <div className="noko-card p-4 sm:p-5 bg-[#B8E8BD]/55 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-[#183B1D]">SUCCESS</span>
            <CheckCircle2 className="w-4 h-4 text-[#183B1D]" />
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-extrabold text-[#252525] font-mono tabular-nums">
              {loading ? '—' : dashboard?.stats.success_orders ?? 0}
            </p>
            <p className="mt-1 text-xs text-[#77736B]">Pesanan selesai</p>
          </div>
        </div>

        {/* Card 4: REFERRAL */}
        <div className="noko-card p-4 sm:p-5 bg-[#FF9EBA]/45 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wide text-[#4D1426]">REFERRAL</span>
            <Users className="w-4 h-4 text-[#4D1426]" />
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-extrabold text-[#252525] font-mono tabular-nums">
              {loading ? '—' : dashboard?.stats.qualified_referrals ?? 0}
            </p>
            <Link to="/referral" className="mt-1 inline-block text-xs font-semibold text-[#252525] hover:underline">
              Lihat program referral
            </Link>
          </div>
        </div>
      </section>

      {/* Announcements */}
      {(settings.announcement_title || settings.announcement_body) && (
        <section className="noko-card-soft p-4 sm:p-5 bg-white flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-[12px] bg-[#A9CEFF] border border-[#252525]/15 flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#142D4C]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#252525]">
              {settings.announcement_title || 'Pengumuman NOKOHUB'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#77736B] leading-relaxed">
              {settings.announcement_body}
            </p>
          </div>
        </section>
      )}

      {/* Product Catalog */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#252525]">Katalog Layanan Digital</h2>
            <p className="text-xs text-[#77736B] mt-0.5">
              Pilih kategori dan negara untuk memesan unit layanan resmi secara instan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#77736B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari layanan atau negara..."
                className="w-full sm:w-56 pl-9 pr-3 py-2 rounded-[12px] border border-[#252525]/15 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[42px]"
              />
            </div>

            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="px-3 py-2 rounded-[12px] border border-[#252525]/15 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F6D84A] min-h-[42px]"
              aria-label="Filter negara"
            >
              <option value="all">Semua Negara</option>
              {countries.map((c) => (
                <option key={c.name} value={c.name}>
                  {getCountryFlag(c.code)} {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Interactive Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`noko-btn px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border min-h-[40px] ${
              selectedCategory === 'all'
                ? 'bg-[#252525] text-white border-[#252525]'
                : 'bg-white text-[#77736B] border-[#252525]/15 hover:text-[#252525]'
            }`}
          >
            Semua Kategori
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`noko-btn px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border min-h-[40px] ${
                selectedCategory === cat.id
                  ? 'bg-[#252525] text-white border-[#252525]'
                  : 'bg-white text-[#77736B] border-[#252525]/15 hover:text-[#252525]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* 2-col Mobile, 3-4 col Desktop Grid */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="noko-card p-4 h-48 animate-pulse bg-white/70" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="noko-card-soft p-8 text-center">
            <p className="text-sm font-semibold text-[#252525]">Tidak ada layanan yang sesuai filter.</p>
            <p className="text-xs text-[#77736B] mt-1">Coba pilih kategori atau negara lain.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {filteredProducts.map((product) => {
              const outOfStock = product.available_stock <= 0;
              return (
                <article
                  key={product.id}
                  className="noko-card p-3.5 sm:p-5 flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-2xl leading-none" aria-hidden="true">
                        {getCountryFlag(product.country_code)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-[8px] text-[11px] font-bold whitespace-nowrap ${
                          outOfStock ? 'bg-[#FF9EBA]/60 text-[#4D1426]' : 'bg-[#B8E8BD]/75 text-[#183B1D]'
                        }`}
                      >
                        {outOfStock ? 'Stok Habis' : `Stok ${product.available_stock}`}
                      </span>
                    </div>

                    <h3 className="mt-3 text-sm sm:text-base font-bold text-[#252525] leading-snug line-clamp-2">
                      {product.name}
                    </h3>

                    <p className="mt-1 text-[11px] sm:text-xs text-[#77736B] truncate">
                      {product.category_name} · {product.country}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#252525]/10">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-[11px] text-[#77736B]">Harga</span>
                      <span className="text-sm sm:text-base font-extrabold text-[#252525] font-mono tabular-nums">
                        {formatIDR(product.price)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => setOrderModalProduct(product)}
                      className={`noko-btn mt-3 w-full py-2 px-3 text-xs sm:text-sm font-bold border min-h-[42px] ${
                        outOfStock
                          ? 'bg-[#ECE8DC] text-[#77736B] border-[#252525]/10 cursor-not-allowed'
                          : 'bg-[#F6D84A] text-[#252525] border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)] hover:bg-[#f2cf2e]'
                      }`}
                    >
                      {outOfStock ? 'Habis' : 'Pesan'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Transactions */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="noko-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#252525]">Pesanan Terbaru</h2>
            <Link to="/orders" className="text-xs font-bold text-[#252525] hover:underline flex items-center gap-1">
              Semua Riwayat <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {!dashboard?.recentOrders?.length ? (
            <p className="text-xs text-[#77736B] py-4">Belum ada pesanan yang dibuat.</p>
          ) : (
            <div className="divide-y divide-[#252525]/10">
              {dashboard.recentOrders.map((o) => {
                const sm = getOrderStatusMeta(o.status);
                return (
                  <Link
                    key={o.id}
                    to={`/orders/${o.id}`}
                    className="py-3 flex items-center justify-between gap-3 hover:bg-[#F7F5EF]/60 px-2 -mx-2 rounded-[10px] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#252525] truncate">{o.product_name}</p>
                      <p className="text-xs text-[#77736B] font-mono tabular-nums mt-0.5">
                        {o.country} · {formatDateTime(o.created_at)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-[#252525]">{formatIDR(o.price)}</p>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${sm.bg} ${sm.text}`}>
                        {sm.label}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="noko-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#252525]">Mutasi Saldo Terkini</h2>
            <Link to="/deposit" className="text-xs font-bold text-[#252525] hover:underline flex items-center gap-1">
              Isi Saldo <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {!dashboard?.recentTransactions?.length ? (
            <p className="text-xs text-[#77736B] py-4">Belum ada mutasi dompet.</p>
          ) : (
            <div className="divide-y divide-[#252525]/10">
              {dashboard.recentTransactions.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#252525] truncate">{tx.description}</p>
                    <p className="text-xs text-[#77736B] font-mono tabular-nums mt-0.5">
                      {formatDateTime(tx.created_at)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                      tx.amount >= 0 ? 'text-[#183B1D]' : 'text-[#4D1426]'
                    }`}
                  >
                    {tx.amount >= 0 ? `+${formatIDR(tx.amount)}` : formatIDR(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Order Confirmation Modal */}
      {orderModalProduct && (
        <div className="fixed inset-0 z-[1600] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="noko-card max-w-md w-full p-6 relative">
            <button
              type="button"
              onClick={() => !ordering && setOrderModalProduct(null)}
              className="absolute top-4 right-4 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-[10px] border border-[#252525]/15 bg-[#F7F5EF]"
              aria-label="Tutup modal pesanan"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-lg font-extrabold text-[#252525]">Konfirmasi Pemesanan</h3>
            <p className="mt-1 text-xs text-[#77736B]">
              Periksa detail layanan dan saldo Anda sebelum mengonfirmasi pesanan.
            </p>

            <div className="mt-4 p-4 rounded-[14px] bg-[#F7F5EF] border border-[#252525]/12 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#77736B]">Layanan</span>
                <span className="font-bold text-[#252525] text-right">{orderModalProduct.name}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#77736B]">Negara</span>
                <span className="font-semibold text-[#252525]">
                  {getCountryFlag(orderModalProduct.country_code)} {orderModalProduct.country}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#77736B]">Harga</span>
                <span className="font-extrabold font-mono tabular-nums text-[#252525]">
                  {formatIDR(orderModalProduct.price)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#252525]/10 flex justify-between gap-3">
                <span className="text-[#77736B] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" /> Saldo Anda
                </span>
                <span className="font-bold font-mono tabular-nums text-[#252525]">
                  {formatIDR(currentBalance)}
                </span>
              </div>
            </div>

            {currentBalance < orderModalProduct.price && (
              <div className="mt-3 p-3 rounded-[12px] bg-[#FF9EBA]/50 border border-[#252525]/15 text-xs font-semibold text-[#4D1426] flex items-center justify-between gap-2">
                <span>Saldo tidak mencukupi.</span>
                <Link
                  to="/deposit"
                  onClick={() => setOrderModalProduct(null)}
                  className="underline font-bold text-[#252525]"
                >
                  Isi Saldo
                </Link>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={ordering}
                onClick={() => setOrderModalProduct(null)}
                className="noko-btn px-4 py-2.5 text-sm font-semibold bg-[#F7F5EF] border border-[#252525]/15 min-h-[44px]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={ordering || currentBalance < orderModalProduct.price}
                onClick={handleConfirmOrder}
                className="noko-btn px-5 py-2.5 text-sm font-bold bg-[#F6D84A] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.14)] text-[#252525] hover:bg-[#f2cf2e] disabled:opacity-50 min-h-[44px]"
              >
                {ordering ? 'Memproses...' : 'Konfirmasi Pesanan'}
              </button>
            </div>
          </div>
        </div>
      )}

      <SupportPopup manualOpen={supportModalOpen} onCloseManual={() => setSupportModalOpen(false)} />
    </div>
  );
}
