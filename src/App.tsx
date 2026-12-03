/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { AdminLayout } from './components/layout/AdminLayout';
import { ClientLayout } from './components/layout/ClientLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Link, RouterProvider, useRouter } from './lib/router';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { DepositPage } from './pages/DepositPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReferralPage } from './pages/ReferralPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDepositsPage } from './pages/admin/AdminDepositsPage';
import { AdminInventoryPage } from './pages/admin/AdminInventoryPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';

function AppRoutes() {
  const { user, loading } = useAuth();
  const { path } = useRouter();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] flex items-center justify-center p-6">
        <div className="noko-card px-8 py-6 text-center">
          <p className="text-lg font-extrabold tracking-tight text-[#252525]">NOKOHUB</p>
          <p className="mt-1 text-xs text-[#77736B]">Memuat sesi Anda...</p>
        </div>
      </div>
    );
  }

  // Auth routes
  if (path === '/login') return <AuthPage initialMode="login" />;
  if (path === '/register') return <AuthPage initialMode="register" />;
  if (path === '/forgot-password') return <AuthPage initialMode="reset" />;

  // Protected: Require authenticated user for client & admin routes
  if (!user) {
    return <AuthPage initialMode="login" />;
  }

  // Protected Admin routes (/admin/*)
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (user.role !== 'admin') {
      return (
        <ClientLayout>
          <div className="noko-card max-w-md mx-auto p-8 text-center space-y-3 mt-10">
            <h1 className="text-xl font-extrabold text-[#4D1426]">Anda tidak memiliki akses</h1>
            <p className="text-sm text-[#77736B]">
              Halaman administrasi hanya dapat diakses oleh akun dengan peran Administrator terotorisasi.
            </p>
            <Link
              to="/"
              className="noko-btn inline-flex px-5 py-2.5 bg-[#F6D84A] border border-[#252525]/20 text-sm font-bold text-[#252525]"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </ClientLayout>
      );
    }

    if (path === '/admin') {
      return (
        <AdminLayout title="Ringkasan Dasbor">
          <AdminDashboardPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/categories') {
      return (
        <AdminLayout title="Manajemen Kategori">
          <AdminCategoriesPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/products') {
      return (
        <AdminLayout title="Manajemen Produk & Harga">
          <AdminProductsPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/inventory') {
      return (
        <AdminLayout title="Impor Inventaris Massal">
          <AdminInventoryPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/orders') {
      return (
        <AdminLayout title="Manajemen Pesanan">
          <AdminOrdersPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/deposits') {
      return (
        <AdminLayout title="Persetujuan Deposit">
          <AdminDepositsPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/users') {
      return (
        <AdminLayout title="Manajemen Pengguna">
          <AdminUsersPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/reports') {
      return (
        <AdminLayout title="Laporan & Log Audit">
          <AdminReportsPage />
        </AdminLayout>
      );
    }
    if (path === '/admin/settings') {
      return (
        <AdminLayout title="Pengaturan Situs">
          <AdminSettingsPage />
        </AdminLayout>
      );
    }
  }

  // Client Routes
  if (path === '/') {
    return (
      <ClientLayout>
        <DashboardPage />
      </ClientLayout>
    );
  }
  if (path === '/orders') {
    return (
      <ClientLayout>
        <OrdersPage />
      </ClientLayout>
    );
  }
  if (path.startsWith('/orders/')) {
    const orderId = path.slice('/orders/'.length);
    return (
      <ClientLayout>
        <OrderDetailPage orderId={orderId} />
      </ClientLayout>
    );
  }
  if (path === '/deposit') {
    return (
      <ClientLayout>
        <DepositPage />
      </ClientLayout>
    );
  }
  if (path === '/referral') {
    return (
      <ClientLayout>
        <ReferralPage />
      </ClientLayout>
    );
  }
  if (path === '/profile') {
    return (
      <ClientLayout>
        <ProfilePage />
      </ClientLayout>
    );
  }

  return (
    <ClientLayout>
      <div className="noko-card max-w-md mx-auto p-8 text-center space-y-3 mt-10">
        <h1 className="text-xl font-extrabold">Halaman Tidak Ditemukan</h1>
        <p className="text-sm text-[#77736B]">Rute yang Anda tuju tidak tersedia.</p>
        <Link
          to="/"
          className="noko-btn inline-flex px-5 py-2.5 bg-[#F6D84A] border border-[#252525]/20 text-sm font-bold text-[#252525]"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </ClientLayout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <RouterProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </RouterProvider>
    </ToastProvider>
  );
}
