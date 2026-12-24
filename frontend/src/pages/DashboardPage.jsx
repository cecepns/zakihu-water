import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Droplets,
  Wallet,
  Receipt,
  TrendingUp,
  ShoppingCart,
  Package,
  Factory,
  Cog,
  Users,
  FileBarChart2,
  PiggyBank,
  ShieldCheck,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatNumber, formatRupiah } from '@/utils/format';
import { useAuth } from '@/hooks/useAuth';

export function DashboardPage() {
  const { isOwner } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.DASHBOARD);
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const menuGrid = [
    { to: '/penjualan', label: 'Penjualan', icon: ShoppingCart, color: 'text-sky-600 bg-sky-50', show: true },
    { to: '/keuangan', label: 'Keuangan', icon: Wallet, color: 'text-cyan-600 bg-cyan-50', show: true },
    { to: '/stok-galon', label: 'Stok Galon', icon: Package, color: 'text-indigo-600 bg-indigo-50', show: true },
    { to: '/produksi', label: 'Produksi', icon: Factory, color: 'text-teal-600 bg-teal-50', show: true },
    { to: '/mesin-ro', label: 'Mesin RO', icon: Cog, color: 'text-blue-600 bg-blue-50', show: true },
    { to: '/absensi', label: 'Absensi GPS', icon: Clock, color: 'text-emerald-600 bg-emerald-50', show: true },
    { to: '/karyawan', label: 'Karyawan', icon: Users, color: 'text-violet-600 bg-violet-50', show: isOwner },
    { to: '/laporan', label: 'Laporan', icon: FileBarChart2, color: 'text-amber-600 bg-amber-50', show: true },
    { to: '/tabungan-cabang', label: 'Tabungan Cabang', icon: PiggyBank, color: 'text-pink-600 bg-pink-50', show: isOwner },
    { to: '/pengawasan', label: 'Pengawasan', icon: ShieldCheck, color: 'text-slate-700 bg-slate-100', show: isOwner },
  ].filter((m) => m.show);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl border border-slate-100 animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white rounded-2xl border border-slate-100 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center">
        <p className="text-sm font-semibold text-rose-600">{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-3 px-4 py-2 text-xs font-semibold bg-brand-600 text-white rounded-xl"
        >
          Muat Ulang
        </button>
      </div>
    );
  }

  const savingsPct = Math.min(
    100,
    Math.round(((data?.branchSavings || 0) / (data?.branchSavingsTarget || 1)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">
            {isOwner ? 'Dashboard Pemilik' : 'Dashboard Operasional'}
          </h2>
          <p className="text-xs text-slate-500">
            Pantau kondisi {data?.settings?.depot_name || 'Zakihu Water'} secara real-time
          </p>
        </div>
        <Link
          to="/absensi"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-colors self-start"
        >
          <Clock className="w-4 h-4" />
          Buka Absensi GPS
        </Link>
      </div>

      {/* 4 KPI Cards matching client dashboard screenshot */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
            <Droplets className="w-5 h-5" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {formatNumber(data?.gallonsToday)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Galon terjual hari ini</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
            <Wallet className="w-5 h-5" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatNumber(data?.revenueToday)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Omzet hari ini (Rp)</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
            <Receipt className="w-5 h-5" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatNumber(data?.expenseToday)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pengeluaran hari ini (Rp)</p>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3">
            <TrendingUp className="w-5 h-5" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatNumber(data?.cashToday)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sisa kas hari ini (Rp)</p>
        </div>
      </div>

      {/* Menu Pengelolaan Grid */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-xs">
        <h3 className="text-base font-bold text-slate-900 mb-4">Menu Pengelolaan</h3>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
          {menuGrid.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-brand-200 hover:shadow-md transition-all text-center group"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.color} group-hover:scale-105 transition-transform`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-700 leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Status Ringkas: Stok Galon, Absensi, Mesin & Tabungan Cabang */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Stok Galon Saat Ini</h4>
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="p-3 rounded-xl bg-sky-50">
              <p className="text-lg font-extrabold text-sky-700">{data?.stock?.filled_count || 0}</p>
              <p className="text-[11px] text-sky-600 font-medium">Galon Isi</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-100">
              <p className="text-lg font-extrabold text-slate-700">{data?.stock?.empty_count || 0}</p>
              <p className="text-[11px] text-slate-600 font-medium">Galon Kosong</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50">
              <p className="text-lg font-extrabold text-amber-700">{data?.stock?.damaged_count || 0}</p>
              <p className="text-[11px] text-amber-600 font-medium">Rusak</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50">
              <p className="text-lg font-extrabold text-rose-700">{data?.stock?.lost_count || 0}</p>
              <p className="text-[11px] text-rose-600 font-medium">Hilang</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">Absensi & Mesin Hari Ini</h4>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50">
                <span className="text-slate-600">Karyawan Sudah Absen</span>
                <span className="font-bold text-slate-900">
                  {data?.attendanceToday?.checkedIn || 0} / {data?.attendanceToday?.totalEmployees || 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50">
                <span className="text-slate-600">Pengajuan Izin / Koreksi Pending</span>
                <span className="font-bold text-amber-600">{data?.attendanceToday?.pendingRequests || 0}</span>
              </div>
              {data?.machineNeedService > 0 && (
                <div className="flex items-center gap-2 text-xs p-2.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{data.machineNeedService} mesin/filter perlu perawatan</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {isOwner && (
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-slate-900">Tabungan Cabang Baru</h4>
                <span className="text-xs font-bold text-brand-600">{savingsPct}%</span>
              </div>
              <p className="text-xl font-extrabold text-slate-900">{formatRupiah(data?.branchSavings)}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Target: {formatRupiah(data?.branchSavingsTarget)}
              </p>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mt-3">
                <div
                  className="h-full bg-gradient-to-r from-brand-500 to-cyan-500 rounded-full transition-all"
                  style={{ width: `${savingsPct}%` }}
                />
              </div>
            </div>
            <Link
              to="/tabungan-cabang"
              className="mt-4 text-xs font-semibold text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"
            >
              Kelola Tabungan Cabang →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
