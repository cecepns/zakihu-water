import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, AlertTriangle, BellRing } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatNumber, formatRupiah } from '@/utils/format';
import { useAuth } from '@/hooks/useAuth';

export function DashboardPage() {
  const { user, isOwner } = useAuth();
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
    { to: '/penjualan', label: 'Penjualan', iconSrc: '/icons/penjualan.png', bg: 'from-sky-50 to-blue-50 border-sky-100', show: true },
    { to: '/warung', label: 'Titip Galon', iconSrc: '/icons/warung.png', bg: 'from-blue-50 to-indigo-50 border-blue-200', show: true },
    { to: '/poin', label: 'Poin & Reward', iconSrc: '/icons/poin.png', bg: 'from-amber-50 to-yellow-50 border-amber-200', show: true },
    { to: '/keuangan', label: 'Keuangan', iconSrc: '/icons/keuangan.png', bg: 'from-amber-50 to-yellow-50 border-amber-100', show: true },
    { to: '/stok-galon', label: 'Stok Galon', iconSrc: '/icons/stok.png', bg: 'from-indigo-50 to-blue-50 border-indigo-100', show: true },
    { to: '/produksi', label: 'Produksi Air', iconSrc: '/icons/produksi.png', bg: 'from-teal-50 to-emerald-50 border-teal-100', show: true },
    { to: '/mesin-ro', label: 'Mesin RO', iconSrc: '/icons/mesin.png', bg: 'from-blue-50 to-sky-50 border-blue-100', show: true },
    { to: '/absensi', label: 'Absensi GPS', iconSrc: '/icons/absensi.png', bg: 'from-emerald-50 to-green-50 border-emerald-100', show: true },
    { to: '/pelanggan', label: 'Pelanggan', iconSrc: '/icons/pelanggan.png', bg: 'from-cyan-50 to-sky-50 border-cyan-100', show: true },
    { to: '/karyawan', label: 'Karyawan', iconSrc: '/icons/karyawan.png', bg: 'from-purple-50 to-fuchsia-50 border-purple-100', show: isOwner },
    { to: '/laporan', label: 'Laporan', iconSrc: '/icons/laporan.png', bg: 'from-orange-50 to-amber-50 border-orange-100', show: true },
    { to: '/tabungan-cabang', label: 'Tabungan Cabang', iconSrc: '/icons/tabungan.png', bg: 'from-pink-50 to-rose-50 border-pink-100', show: isOwner },
    { to: '/pengawasan', label: 'Pengawasan', iconSrc: '/icons/pengawasan.png', bg: 'from-slate-50 to-gray-100 border-slate-200', show: isOwner },
    { to: '/pengaturan', label: 'Atur Harga', iconSrc: '/icons/pengaturan.png', bg: 'from-slate-50 to-sky-50 border-slate-200', show: isOwner },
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
    <div className="space-y-5">
      {/* Greeting Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">Assalamu&apos;alaikum,</p>
          <h2 className="text-xl font-extrabold text-[#0B3B8C]">
            {isOwner ? 'Dashboard Pemilik' : `Halo, ${user?.name}`}
          </h2>
          <p className="text-xs text-slate-500">
            Pantau kondisi {data?.settings?.depot_name || 'Zakihu Water'} secara real-time
          </p>
        </div>
        <Link
          to="/absensi"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#0B3B8C] to-[#0284C7] hover:opacity-95 text-white text-xs font-semibold rounded-xl shadow-md shadow-sky-600/20 transition-all self-start"
        >
          <Clock className="w-4 h-4" />
          Buka Absensi GPS
        </Link>
      </div>

      {/* Alarm Banner: Limit Poin Tercapai */}
      {data?.pointLimitReached > 0 && (
        <Link
          to="/poin"
          className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 hover:bg-rose-100/70 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-600 text-white animate-pulse shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="text-xs">
              <p className="font-extrabold text-sm">Alarm Limit Poin ({data.pointLimitReached} Siap Cashback)</p>
              <p className="text-rose-700">
                Ada {data.pointLimitReached} warung/pelanggan mencapai batas {formatNumber(data.pointLimit)} poin. Ketuk untuk beri cashback &amp; reset poin.
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-rose-700 shrink-0">Lihat →</span>
        </Link>
      )}

      {/* 4 Vibrant KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-emerald-50 to-green-100/70 rounded-2xl p-4 sm:p-5 border border-emerald-200/80 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2">
            <img src="/icons/absensi.png" alt="Galon Terjual" className="w-9 h-9 rounded-xl shadow-xs" />
            <p className="text-xs font-semibold text-emerald-800 leading-tight">Terjual Hari Ini</p>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {formatNumber(data?.gallonsToday)} <span className="text-sm font-bold text-emerald-700">galon</span>
          </p>
        </div>

        <div className="bg-gradient-to-br from-sky-50 to-blue-100/70 rounded-2xl p-4 sm:p-5 border border-sky-200/80 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2">
            <img src="/icons/penjualan.png" alt="Omzet" className="w-9 h-9 rounded-xl shadow-xs" />
            <p className="text-xs font-semibold text-[#0B3B8C] leading-tight">Omzet Hari Ini</p>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatRupiah(data?.revenueToday)}
          </p>
        </div>

        <div className="bg-gradient-to-br from-amber-50 to-orange-100/70 rounded-2xl p-4 sm:p-5 border border-amber-200/80 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2">
            <img src="/icons/keuangan.png" alt="Pengeluaran" className="w-9 h-9 rounded-xl shadow-xs" />
            <p className="text-xs font-semibold text-amber-900 leading-tight">Pengeluaran</p>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatRupiah(data?.expenseToday)}
          </p>
        </div>

        <div className="bg-gradient-to-br from-cyan-50 to-teal-100/70 rounded-2xl p-4 sm:p-5 border border-cyan-200/80 shadow-xs">
          <div className="flex items-center gap-2.5 mb-2">
            <img src="/icons/laporan.png" alt="Sisa Kas" className="w-9 h-9 rounded-xl shadow-xs" />
            <p className="text-xs font-semibold text-teal-900 leading-tight">Sisa Kas Hari Ini</p>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
            {formatRupiah(data?.cashToday)}
          </p>
        </div>
      </div>

      {/* Menu Pengelolaan Grid with Colorful PNG Icons */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-100 shadow-sm">
        <h3 className="text-base font-extrabold text-slate-900 mb-4">Menu Pengelolaan</h3>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {menuGrid.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl border bg-gradient-to-br ${item.bg} hover:shadow-md hover:-translate-y-0.5 transition-all text-center group`}
            >
              <img
                src={item.iconSrc}
                alt={item.label}
                className="w-12 h-12 object-contain drop-shadow-sm group-hover:scale-105 transition-transform"
              />
              <span className="text-xs font-bold text-slate-800 leading-tight">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Status Ringkas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs">
          <h4 className="text-sm font-bold text-slate-900 mb-3">Stok Galon Saat Ini</h4>
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-lg font-extrabold text-[#0B3B8C]">{data?.stock?.filled_count || 0}</p>
              <p className="text-[11px] text-sky-700 font-semibold">Galon Isi</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200">
              <p className="text-lg font-extrabold text-slate-700">{data?.stock?.empty_count || 0}</p>
              <p className="text-[11px] text-slate-600 font-semibold">Galon Kosong</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
              <p className="text-lg font-extrabold text-amber-700">{data?.stock?.damaged_count || 0}</p>
              <p className="text-[11px] text-amber-700 font-semibold">Rusak</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-100">
              <p className="text-lg font-extrabold text-rose-700">{data?.stock?.lost_count || 0}</p>
              <p className="text-[11px] text-rose-700 font-semibold">Hilang</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900 mb-3">Absensi &amp; Mesin Hari Ini</h4>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <span className="text-slate-700 font-medium">Karyawan Sudah Absen</span>
                <span className="font-extrabold text-emerald-700">
                  {data?.attendanceToday?.checkedIn || 0} / {data?.attendanceToday?.totalEmployees || 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs p-3 rounded-xl bg-sky-50/70 border border-sky-100">
                <span className="text-slate-700 font-medium">Izin / Koreksi Pending</span>
                <span className="font-extrabold text-amber-600">{data?.attendanceToday?.pendingRequests || 0}</span>
              </div>
              {data?.machineNeedService > 0 && (
                <div className="flex items-center gap-2 text-xs p-3 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{data.machineNeedService} mesin/filter perlu perawatan</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {isOwner && (
          <div className="bg-gradient-to-br from-[#0B3B8C] to-[#0284C7] rounded-2xl p-5 text-white shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-sky-100">Tabungan Cabang Baru</h4>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold">{savingsPct}%</span>
              </div>
              <p className="text-2xl font-extrabold">{formatRupiah(data?.branchSavings)}</p>
              <p className="text-xs text-sky-100 mt-0.5">
                Target: {formatRupiah(data?.branchSavingsTarget)}
              </p>
              <div className="w-full h-2.5 bg-white/20 rounded-full overflow-hidden mt-3">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all"
                  style={{ width: `${savingsPct}%` }}
                />
              </div>
            </div>
            <Link
              to="/tabungan-cabang"
              className="mt-4 text-xs font-bold text-white hover:underline inline-flex items-center gap-1"
            >
              Kelola Tabungan Cabang →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
