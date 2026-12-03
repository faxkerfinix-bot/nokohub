import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  ChevronDown,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link, useRouter } from '../../lib/router';
import { NotificationCenter } from '../NotificationCenter';

const ADMIN_NAV = [
  { label: 'Ringkasan', to: '/admin', icon: LayoutDashboard, exact: true },
  { label: 'Kategori', to: '/admin/categories', icon: FolderTree },
  { label: 'Produk & Harga', to: '/admin/products', icon: Package },
  { label: 'Inventaris Massal', to: '/admin/inventory', icon: Boxes },
  { label: 'Pesanan', to: '/admin/orders', icon: ShoppingBag },
  { label: 'Deposit', to: '/admin/deposits', icon: CreditCard },
  { label: 'Pengguna', to: '/admin/users', icon: Users },
  { label: 'Laporan & Audit', to: '/admin/reports', icon: BarChart3 },
  { label: 'Pengaturan', to: '/admin/settings', icon: Settings },
];

export function AdminLayout({ children, title }: { children: React.ReactNode; title: string }) {
  const { user, logout } = useAuth();
  const { path, navigate } = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#252525]/12">
      <div className="px-5 h-16 flex items-center justify-between border-b border-[#252525]/10">
        <Link to="/admin" className="text-xl font-extrabold tracking-tight text-[#252525] font-['Plus_Jakarta_Sans']">
          NOKOHUB
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-2 rounded-lg hover:bg-[#F7F5EF]"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-[#252525]/10 bg-[#F7F5EF]/60">
        <p className="text-xs font-semibold text-[#77736B]">Panel Administrator</p>
        <p className="text-sm font-bold text-[#252525] truncate mt-0.5">{user?.username}</p>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          const active = item.exact ? path === item.to : path.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-sm font-semibold transition-colors min-h-[44px] ${
                active
                  ? 'bg-[#F6D84A] text-[#252525] border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.12)]'
                  : 'text-[#77736B] hover:bg-[#F7F5EF] hover:text-[#252525]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#252525]/10 space-y-2">
        <Link
          to="/"
          onClick={() => setDrawerOpen(false)}
          className="noko-btn w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold bg-[#A9CEFF] border border-[#252525]/15 text-[#142D4C] hover:brightness-95 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Ke Dashboard Klien
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#252525] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[1400] lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-[270px] max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#252525]/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-[10px] border border-[#252525]/15 bg-[#F7F5EF]"
              aria-label="Buka menu admin"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-[#252525] truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationCenter />
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((p) => !p)}
                className="noko-btn flex items-center gap-2 px-3 py-2 bg-[#F7F5EF] border border-[#252525]/15 text-sm font-semibold text-[#252525] min-h-[42px]"
              >
                <span className="hidden sm:inline max-w-[120px] truncate">{user?.username}</span>
                <ChevronDown className="w-4 h-4 text-[#77736B]" />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 noko-card p-1.5 z-50">
                  <Link
                    to="/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="block px-3 py-2 rounded-[10px] text-sm font-medium hover:bg-[#F7F5EF]"
                  >
                    Profil Saya
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-sm font-semibold text-[#4D1426] hover:bg-[#FF9EBA]/40"
                  >
                    <LogOut className="w-4 h-4" />
                    Keluar
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
