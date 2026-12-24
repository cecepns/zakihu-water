import { useEffect, useState, useCallback } from 'react';
import { FileBarChart2, Download, Printer } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { exportToCsv, formatDate, formatNumber, formatRupiah } from '@/utils/format';
import { SelectField } from '@/components/ui/SelectField';
import { DateRangePickerField } from '@/components/ui/DatePickerField';
import { StatusBadge } from '@/components/ui/StatusBadge';

const PERIOD_OPTIONS = [
  { value: 'daily', label: 'Laporan Harian (Hari Ini)' },
  { value: 'weekly', label: 'Laporan Mingguan (7 Hari Terakhir)' },
  { value: 'monthly', label: 'Laporan Bulanan (Bulan Ini)' },
];

export function ReportsPage() {
  const [period, setPeriod] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS, {
        period,
        start_date: startDate,
        end_date: endDate,
      });
      setReport(res.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExport = () => {
    if (!report?.dailyBreakdown?.length) return;
    exportToCsv(
      `laporan-zakihu-water-${period}.csv`,
      ['Tanggal', 'Galon Terjual', 'Omzet (Rp)'],
      report.dailyBreakdown.map((d) => [d.date, d.gallons, d.revenue])
    );
  };

  const targetRev = report?.targets?.monthlyRevenueTarget || 12000000;
  const revPct = Math.min(100, Math.round(((report?.sales?.totalRevenue || 0) / targetRev) * 100));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-brand-600" />
            Laporan Otomatis Pemilik
          </h2>
          <p className="text-xs text-slate-500">Rekap harian, mingguan, bulanan, laba bersih & target</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
          >
            <Download className="w-4 h-4" />
            Export Excel/CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl"
          >
            <Printer className="w-4 h-4" />
            Cetak / PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3 no-print">
        <SelectField options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
        <DateRangePickerField
          startDate={startDate}
          endDate={endDate}
          onChange={({ startDate: s, endDate: e }) => {
            setStartDate(s);
            setEndDate(e);
          }}
          placeholder="Rentang tanggal kustom (opsional)"
        />
      </div>

      {loading ? (
        <div className="h-64 bg-white rounded-2xl border border-slate-100 animate-pulse" />
      ) : error ? (
        <div className="bg-white rounded-2xl p-6 text-center text-rose-600 text-sm">{error}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
              <p className="text-xs text-slate-500">Total Omzet</p>
              <p className="text-xl font-extrabold text-slate-900 mt-1">{formatRupiah(report?.sales?.totalRevenue)}</p>
              <p className="text-[11px] text-slate-500 mt-1">{formatNumber(report?.sales?.totalGallons)} galon terjual</p>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
              <p className="text-xs text-slate-500">Biaya Operasional</p>
              <p className="text-xl font-extrabold text-rose-600 mt-1">{formatRupiah(report?.finances?.totalExpense)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Total pengeluaran periode</p>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
              <p className="text-xs text-slate-500">Laba Bersih</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">{formatRupiah(report?.finances?.netProfit)}</p>
              <p className="text-[11px] text-slate-500 mt-1">Pemasukan - Operasional</p>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
              <p className="text-xs text-slate-500">Produksi Air</p>
              <p className="text-xl font-extrabold text-brand-700 mt-1">{formatNumber(report?.productions?.totalProducedGallons)} Galon</p>
              <p className="text-[11px] text-slate-500 mt-1">{formatNumber(report?.productions?.totalLiters)} Liter</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Perbandingan Target & Realisasi Omzet</h3>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-600">Realisasi: {formatRupiah(report?.sales?.totalRevenue)}</span>
                <span className="font-bold text-brand-700">{revPct}% dari {formatRupiah(targetRev)}</span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-brand-600 rounded-full" style={{ width: `${revPct}%` }} />
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between text-xs">
                <span className="text-slate-600">Dana Terkumpul Cabang Baru</span>
                <span className="font-bold text-slate-900">{formatRupiah(report?.targets?.branchSavingsCollected)}</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Rincian Penjualan Per Tanggal</h3>
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                {report?.dailyBreakdown?.length ? (
                  report.dailyBreakdown.map((d) => (
                    <div key={d.date} className="py-2 flex items-center justify-between text-xs">
                      <span className="text-slate-600">{formatDate(d.date)}</span>
                      <span className="font-semibold text-slate-800">{d.gallons} galon</span>
                      <span className="font-bold text-emerald-600">{formatRupiah(d.revenue)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 py-6 text-center">Belum ada transaksi pada periode ini</p>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Riwayat Transaksi Diedit / Dibatalkan</h3>
            {report?.editedOrCancelled?.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-left text-slate-500 uppercase">
                      <th className="px-3 py-2">Invoice</th>
                      <th className="px-3 py-2">Pelanggan</th>
                      <th className="px-3 py-2">Qty</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.editedOrCancelled.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 font-bold">{t.invoice_no}</td>
                        <td className="px-3 py-2">{t.customer_name}</td>
                        <td className="px-3 py-2">{t.quantity}</td>
                        <td className="px-3 py-2">{formatRupiah(t.total_amount)}</td>
                        <td className="px-3 py-2"><StatusBadge status={t.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Tidak ada transaksi yang diedit atau dibatalkan.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
