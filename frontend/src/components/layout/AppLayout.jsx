import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingCart,
  Wallet,
  Package,
  Factory,
  Cog,
  Users,
  Contact,
  Store,
  Award,
  Clock,
  History,
  FileBarChart2,
  PiggyBank,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  User,
  ChevronDown,
  Plus,
  Home,
  ReceiptText,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export function AppLayout() {
  const { user, logout, isOwner } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/absensi', label: 'Absensi GPS', icon: Clock, show: true },
    { to: '/riwayat-absensi', label: 'Riwayat Absensi', icon: History, show: true },
    { to: '/penjualan', label: 'Penjualan', icon: ShoppingCart, show: true },
    { to: '/warung', label: 'Titip Galon Warung', icon: Store, show: true },
    { to: '/poin', label: 'Poin & Reward', icon: Award, show: true },
    { to: '/pelanggan', label: 'Pelanggan', icon: Contact, show: true },
    { to: '/keuangan', label: 'Keuangan', icon: Wallet, show: true },
    { to: '/stok-galon', label: 'Stok Galon', icon: Package, show: true },
    { to: '/produksi', label: 'Produksi Air', icon: Factory, show: true },
    { to: '/mesin-ro', label: 'Mesin RO & Alkaline', icon: Cog, show: true },
    { to: '/karyawan', label: 'Karyawan', icon: Users, show: isOwner },
    { to: '/laporan', label: 'Laporan', icon: FileBarChart2, show: true },
    { to: '/tabungan-cabang', label: 'Tabungan Cabang', icon: PiggyBank, show: isOwner },
    { to: '/pengawasan', label: 'Pengawasan', icon: ShieldCheck, show: isOwner },
    { to: '/pengaturan', label: 'Pengaturan Harga', icon: Settings, show: isOwner },
  ].filter((item) => item.show);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-white border-r border-slate-200 flex flex-col transition-all duration-300 ease-in-out no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <img src="/logo.png" alt="Zakihu Water" className="w-9 h-9 object-contain shrink-0" />
            {!collapsed && (
              <div className="truncate">
                <h1 className="text-sm font-extrabold text-slate-900 tracking-tight leading-tight">
                  ZAKIHU WATER
                </h1>
                <p className="text-[11px] text-slate-500 truncate">Sistem Kontrol Depo</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            title={collapsed ? 'Perluas menu' : 'Ciutkan menu'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  } ${collapsed ? 'lg:justify-center lg:px-2' : ''}`
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* User Profile & Logout */}
        <div className="p-3 border-t border-slate-100">
          {!collapsed && (
            <div className="px-3 py-2 mb-2 rounded-xl bg-slate-50 border border-slate-100">
              <p className="text-xs font-bold text-slate-900 truncate">{user?.name}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {isOwner ? 'Admin / Pemilik' : user?.position || 'Karyawan'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors ${
              collapsed ? 'lg:justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 h-16 bg-gradient-to-r from-[#0B3B8C] via-[#0369A1] to-[#0284C7] text-white px-4 sm:px-6 flex items-center justify-between shadow-md no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="p-2 -ml-2 rounded-xl text-white/90 hover:bg-white/15 lg:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="w-8 h-8 rounded-xl bg-white p-0.5 flex items-center justify-center shadow-xs">
                <img src="/logo.png" alt="Zakihu Water" className="w-full h-full object-contain" />
              </div>
              <span className="text-sm font-extrabold tracking-tight text-white">ZAKIHU WATER</span>
            </div>
            <div className="hidden lg:block">
              <p className="text-[11px] text-sky-100">Selamat datang kembali,</p>
              <p className="text-sm font-bold text-white">{user?.name}</p>
            </div>
          </div>

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((o) => !o)}
              className="inline-flex items-center gap-2 p-1 pr-2.5 rounded-full border border-white/25 bg-white/15 hover:bg-white/25 transition-colors"
              aria-label="Menu Profil"
            >
              <div className="w-8 h-8 rounded-full bg-white text-[#0B3B8C] flex items-center justify-center shadow-xs">
                <User className="w-4 h-4" />
              </div>
              <span className="hidden sm:inline text-xs font-semibold text-white max-w-[120px] truncate">
                {user?.name}
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-white/80 transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 text-slate-800">
                <div className="px-4 py-2.5 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-900 truncate">{user?.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {isOwner ? 'Admin / Pemilik' : user?.position || 'Karyawan'}
                  </p>
                </div>
                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      handleLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Keluar
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation with Center Floating + Button */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 h-16 flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.06)] no-print">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 w-16 py-1 rounded-xl text-[11px] font-semibold transition-colors ${
                isActive ? 'text-[#0B3B8C]' : 'text-slate-500'
              }`
            }
          >
            <Home className="w-5 h-5" />
            <span>Beranda</span>
          </NavLink>

          <NavLink
            to="/penjualan"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 w-16 py-1 rounded-xl text-[11px] font-semibold transition-colors ${
                isActive ? 'text-[#0B3B8C]' : 'text-slate-500'
              }`
            }
          >
            <ReceiptText className="w-5 h-5" />
            <span>Transaksi</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setQuickAddOpen((o) => !o)}
            className="-mt-7 w-14 h-14 rounded-full bg-gradient-to-br from-[#0B3B8C] to-[#0284C7] text-white shadow-lg shadow-sky-700/30 border-4 border-white flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Aksi Cepat"
          >
            <Plus className={`w-7 h-7 transition-transform ${quickAddOpen ? 'rotate-45' : ''}`} />
          </button>

          <NavLink
            to="/laporan"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 w-16 py-1 rounded-xl text-[11px] font-semibold transition-colors ${
                isActive ? 'text-[#0B3B8C]' : 'text-slate-500'
              }`
            }
          >
            <FileBarChart2 className="w-5 h-5" />
            <span>Laporan</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className={`flex flex-col items-center justify-center gap-0.5 w-16 py-1 rounded-xl text-[11px] font-semibold transition-colors ${
              profileOpen ? 'text-[#0B3B8C]' : 'text-slate-500'
            }`}
          >
            <User className="w-5 h-5" />
            <span>Akun</span>
          </button>
        </nav>

        {/* Quick Action Sheet from Center + Button */}
        {quickAddOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs no-print" onClick={() => setQuickAddOpen(false)}>
            <div
              className="w-full max-w-md bg-white rounded-t-3xl p-5 pb-8 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-2" />
              <p className="text-sm font-extrabold text-slate-900 text-center">Aksi Cepat</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => { setQuickAddOpen(false); navigate('/penjualan'); }}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-sky-50 border border-sky-100 text-left"
                >
                  <img src="/icons/penjualan.png" alt="Penjualan" className="w-9 h-9 rounded-xl" />
                  <span className="text-xs font-bold text-slate-800">Input Penjualan</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setQuickAddOpen(false); navigate('/warung'); }}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-blue-50 border border-blue-100 text-left"
                >
                  <img src="/icons/warung.png" alt="Warung" className="w-9 h-9 rounded-xl" />
                  <span className="text-xs font-bold text-slate-800">Titip Galon Warung</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setQuickAddOpen(false); navigate('/absensi'); }}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-50 border border-emerald-100 text-left"
                >
                  <img src="/icons/absensi.png" alt="Absensi" className="w-9 h-9 rounded-xl" />
                  <span className="text-xs font-bold text-slate-800">Absensi GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setQuickAddOpen(false); navigate('/keuangan'); }}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-amber-50 border border-amber-100 text-left"
                >
                  <img src="/icons/keuangan.png" alt="Keuangan" className="w-9 h-9 rounded-xl" />
                  <span className="text-xs font-bold text-slate-800">Catat Keuangan</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
