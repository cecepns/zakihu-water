import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Wallet, ArrowUpRight, ArrowDownRight } from 'lucide-react';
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

const TYPE_OPTIONS = [
  { value: 'masuk', label: 'Kas Masuk' },
  { value: 'keluar', label: 'Kas Keluar (Pengeluaran)' },
];

const PAYMENT_OPTIONS = [
  { value: 'tunai', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer' },
];

const CATEGORY_OPTIONS = [
  { value: 'Operasional', label: 'Operasional' },
  { value: 'Listrik & Air', label: 'Listrik & Air' },
  { value: 'Perawatan Mesin', label: 'Perawatan Mesin' },
  { value: 'Gaji Karyawan', label: 'Gaji Karyawan' },
  { value: 'Beli Galon / Tutup / Tisu', label: 'Beli Galon / Tutup / Tisu' },
  { value: 'Pemasukan Lainnya', label: 'Pemasukan Lainnya' },
];

export function FinancesPage() {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ totalIn: 0, totalOut: 0, balance: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [filters, setFilters] = useState({ type: '', payment_method: '', start_date: '', end_date: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    type: 'keluar',
    category: 'Operasional',
    description: '',
    amount: '',
    payment_method: 'tunai',
    transaction_date: toYMD(new Date()),
  });

  const loadFinances = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.FINANCES.LIST, {
        page,
        limit,
        search: debouncedSearch,
        ...filters,
      });
      setRows(res.data || []);
      setSummary(res.summary || { totalIn: 0, totalOut: 0, balance: 0 });
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, filters]);

  useEffect(() => {
    loadFinances();
  }, [loadFinances]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      type: 'keluar',
      category: 'Operasional',
      description: '',
      amount: '',
      payment_method: 'tunai',
      transaction_date: toYMD(new Date()),
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditingId(row.id);
    setForm({
      type: row.type,
      category: row.category,
      description: row.description,
      amount: Number(row.amount),
      payment_method: row.payment_method,
      transaction_date: toYMD(row.transaction_date),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.description.trim() || !form.amount || Number(form.amount) <= 0) {
      toast.error('Deskripsi dan nominal wajib diisi');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.FINANCES.UPDATE(editingId), form);
        toast.success('Catatan keuangan diperbarui');
      } else {
        await request.post(API_ENDPOINTS.FINANCES.CREATE, form);
        toast.success('Catatan keuangan disimpan');
      }
      setModalOpen(false);
      loadFinances();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirmToast({
      title: 'Hapus Catatan Keuangan?',
      message: `Catatan "${row.description}" (${formatRupiah(row.amount)}) akan dihapus permanen.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.FINANCES.DELETE(row.id));
          toast.success('Catatan berhasil dihapus');
          loadFinances();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'transaction_date',
      label: 'Tanggal',
      render: (r) => <span className="text-xs font-medium text-slate-600">{formatDate(r.transaction_date)}</span>,
    },
    {
      key: 'type',
      label: 'Tipe',
      render: (r) => <StatusBadge status={r.type} label={r.type === 'masuk' ? 'Kas Masuk' : 'Kas Keluar'} />,
    },
    {
      key: 'category',
      label: 'Kategori & Deskripsi',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.category}</p>
          <p className="text-xs text-slate-500 max-w-xs truncate">{r.description}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Nominal',
      render: (r) => (
        <span className={`font-bold ${r.type === 'masuk' ? 'text-emerald-600' : 'text-rose-600'}`}>
          {r.type === 'masuk' ? '+' : '-'} {formatRupiah(r.amount)}
        </span>
      ),
    },
    {
      key: 'payment_method',
      label: 'Metode',
      render: (r) => <span className="capitalize text-xs text-slate-600">{r.payment_method}</span>,
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleDelete(r)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-brand-600" />
            Keuangan & Kas Depo
          </h2>
          <p className="text-xs text-slate-500">Pantau kas masuk, pengeluaran operasional, dan saldo</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Catat Kas / Pengeluaran
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
            <ArrowUpRight className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Kas Masuk</p>
            <p className="text-lg font-extrabold text-emerald-600">{formatRupiah(summary.totalIn)}</p>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
            <ArrowDownRight className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Kas Keluar</p>
            <p className="text-lg font-extrabold text-rose-600">{formatRupiah(summary.totalOut)}</p>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-50 text-brand-600">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Saldo Bersih</p>
            <p className="text-lg font-extrabold text-slate-900">{formatRupiah(summary.balance)}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Cari kategori / deskripsi..."
        />
        <SelectField
          options={TYPE_OPTIONS}
          value={filters.type}
          onChange={(v) => {
            setFilters((f) => ({ ...f, type: v }));
            setPage(1);
          }}
          placeholder="Semua Tipe Kas"
          isClearable
        />
        <DateRangePickerField
          startDate={filters.start_date}
          endDate={filters.end_date}
          onChange={({ startDate: s, endDate: e }) => {
            setFilters((f) => ({ ...f, start_date: s, end_date: e }));
            setPage(1);
          }}
          placeholder="Rentang tanggal"
        />
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadFinances} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => {
            setLimit(l);
            setPage(1);
          }}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Catatan Keuangan' : 'Catat Keuangan Baru'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Tipe Kas"
              options={TYPE_OPTIONS}
              value={form.type}
              onChange={(v) => setForm((f) => ({ ...f, type: v }))}
              required
            />
            <SelectField
              label="Kategori"
              options={CATEGORY_OPTIONS}
              value={form.category}
              onChange={(v) => setForm((f) => ({ ...f, category: v }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nominal (Rp) *</label>
              <input
                type="number"
                min="1"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
                required
              />
            </div>
            <SelectField
              label="Metode Pembayaran"
              options={PAYMENT_OPTIONS}
              value={form.payment_method}
              onChange={(v) => setForm((f) => ({ ...f, payment_method: v }))}
              required
            />
          </div>

          <DatePickerField
            label="Tanggal Transaksi"
            value={form.transaction_date}
            onChange={(v) => setForm((f) => ({ ...f, transaction_date: v }))}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Deskripsi *</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Contoh: Beli tutup galon 500 pcs"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
