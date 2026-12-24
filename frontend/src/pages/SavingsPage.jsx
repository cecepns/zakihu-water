import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { PiggyBank, Plus, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatRupiah, toYMD } from '@/utils/format';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField, DateRangePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const SAVING_TYPES = [
  { value: 'setoran', label: 'Setoran Tabungan' },
  { value: 'penarikan', label: 'Penarikan Dana' },
];

export function SavingsPage() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ accumulated: 0, target: 25000000 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [typeFilter, setTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    type: 'setoran',
    amount: '',
    description: '',
    saving_date: toYMD(new Date()),
  });

  const loadSavings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.SAVINGS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        type: typeFilter,
        start_date: startDate,
        end_date: endDate,
      });
      setRows(res.data || []);
      setSummary(res.summary || { accumulated: 0, target: 25000000 });
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, typeFilter, startDate, endDate]);

  useEffect(() => {
    loadSavings();
  }, [loadSavings]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.post(API_ENDPOINTS.SAVINGS.CREATE, form);
      toast.success('Tabungan cabang berhasil dicatat');
      setModalOpen(false);
      loadSavings();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Catatan Tabungan?',
      message: `Catatan "${r.description}" (${formatRupiah(r.amount)}) akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.SAVINGS.DELETE(r.id));
          toast.success('Catatan dihapus');
          loadSavings();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const pct = Math.min(100, Math.round((summary.accumulated / (summary.target || 1)) * 100));

  const columns = [
    { key: 'saving_date', label: 'Tanggal', render: (r) => formatDate(r.saving_date) },
    { key: 'type', label: 'Jenis', render: (r) => <StatusBadge status={r.type} label={r.type === 'setoran' ? 'Setoran' : 'Penarikan'} /> },
    { key: 'description', label: 'Keterangan' },
    {
      key: 'amount',
      label: 'Nominal',
      render: (r) => (
        <span className={`font-bold ${r.type === 'setoran' ? 'text-emerald-600' : 'text-rose-600'}`}>
          {r.type === 'setoran' ? '+' : '-'} {formatRupiah(r.amount)}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <button type="button" onClick={() => handleDelete(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50">
          <Trash2 className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <PiggyBank className="w-5 h-5 text-brand-600" />
            Tabungan Cabang Baru
          </h2>
          <p className="text-xs text-slate-500">Akumulasi dana khusus pembukaan cabang baru Zakihu Water</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({ type: 'setoran', amount: '', description: '', saving_date: toYMD(new Date()) });
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Catat Tabungan
        </button>
      </div>

      <div className="bg-gradient-to-r from-brand-700 to-cyan-600 rounded-2xl p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-sky-100 font-medium">Dana Terkumpul Saat Ini</p>
            <p className="text-3xl font-extrabold mt-1">{formatRupiah(summary.accumulated)}</p>
            <p className="text-xs text-sky-100 mt-1">Target Pembukaan Cabang: {formatRupiah(summary.target)}</p>
          </div>
          <div className="text-left sm:text-right">
            <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-sm font-bold">{pct}% Tercapai</span>
          </div>
        </div>
        <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden mt-4">
          <div className="h-full bg-white rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari keterangan..." />
        <SelectField options={SAVING_TYPES} value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }} placeholder="Semua Jenis" isClearable />
        <DateRangePickerField
          startDate={startDate}
          endDate={endDate}
          onChange={({ startDate: s, endDate: e }) => {
            setStartDate(s);
            setEndDate(e);
            setPage(1);
          }}
          placeholder="Rentang tanggal"
        />
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadSavings} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Tabungan Cabang">
        <form onSubmit={handleSubmit} className="space-y-4">
          <SelectField label="Jenis" options={SAVING_TYPES} value={form.type} onChange={(v) => setForm((f) => ({ ...f, type: v }))} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nominal (Rp) *</label>
              <input type="number" min="1" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
            </div>
            <DatePickerField label="Tanggal" value={form.saving_date} onChange={(v) => setForm((f) => ({ ...f, saving_date: v }))} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Keterangan *</label>
            <input type="text" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Contoh: Sisihan omzet mingguan" className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
