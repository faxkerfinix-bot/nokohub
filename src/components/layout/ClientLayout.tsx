import React, { useState } from 'react';
import { History, Home, Plus, ShieldCheck, User, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Link, useRouter } from '../../lib/router';
import { NotificationCenter } from '../NotificationCenter';
import { SupportPopup } from '../SupportPopup';

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { path } = useRouter();
  const [supportOpen, setSupportOpen] = useState(false);

  const navItems = [
    { label: 'Beranda', to: '/', icon: Home, match: (p: string) => p === '/' },
    { label: 'Riwayat', to: '/orders', icon: History, match: (p: string) => p.startsWith('/orders') },
    { label: 'Deposit', to: '/deposit', icon: Plus, match: (p: string) => p.startsWith('/deposit'), emphasized: true },
    { label: 'Referral', to: '/referral', icon: Users, match: (p: string) => p.startsWith('/referral') },
    { label: 'Profil', to: '/profile', icon: User, match: (p: string) => p.startsWith('/profile') },
  ];

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#252525] flex flex-col">
      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-40 bg-[#F7F5EF]/95 backdrop-blur-md border-b border-[#252525]/10">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <Link
            to="/"
            className="text-xl font-extrabold tracking-tight text-[#252525] whitespace-nowrap shrink-0 font-['Plus_Jakarta_Sans']"
          >
            NOKOHUB
          </Link>

          {/* Zone 2: Desktop nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#77736B]">
            {navItems.map((item) => {
              const active = item.match(path);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'text-[#252525] border-[#252525]'
                      : 'border-transparent hover:text-[#252525]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className="noko-btn hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-[#A9CEFF] border border-[#252525]/15 text-[#142D4C] hover:brightness-95 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <ShieldCheck className="w-4 h-4" />
                Panel Admin
              </Link>
            )}
            <NotificationCenter />
          </div>
        </div>
      </header>

      {/* Main Centered Container */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        {children}
      </main>

      {/* Fixed Bottom Navigation (Mobile / Touch) */}
      <nav className="noko-bottom-nav md:hidden bg-white border-t border-[#252525]/15 shadow-[0_-4px_16px_rgba(37,37,37,0.06)]">
        <div className="grid grid-cols-5 items-center h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.match(path);
            if (item.emphasized) {
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex flex-col items-center justify-center min-h-[48px] -mt-3"
                >
                  <span
                    className={`w-11 h-11 rounded-[14px] flex items-center justify-center border border-[#252525]/20 shadow-[0_2px_0_rgba(37,37,37,0.16)] transition-transform ${
                      active ? 'bg-[#F6D84A] scale-105' : 'bg-[#F6D84A]/90'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-[#252525] stroke-[2.5]" />
                  </span>
                  <span
                    className={`text-[10px] mt-0.5 whitespace-nowrap ${
                      active ? 'font-bold text-[#252525]' : 'font-medium text-[#77736B]'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            }
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center min-h-[44px] py-1 rounded-[10px] transition-colors ${
                  active ? 'text-[#252525]' : 'text-[#77736B]'
                }`}
              >
                <span
                  className={`p-1 rounded-[8px] transition-colors ${
                    active ? 'bg-[#F6D84A]/50' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className={`text-[10px] mt-0.5 whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Support Popup (Homepage auto-check) */}
      {path === '/' && <SupportPopup manualOpen={supportOpen} onCloseManual={() => setSupportOpen(false)} />}
    </div>
  );
}
