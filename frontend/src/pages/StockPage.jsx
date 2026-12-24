import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Package, Plus, Pencil, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, toYMD } from '@/utils/format';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField, DateRangePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';

const MOVEMENT_OPTIONS = [
  { value: 'pengisian', label: 'Pengisian Galon (Kosong → Isi)' },
  { value: 'kosong_masuk', label: 'Tambah Galon Kosong Baru' },
  { value: 'rusak', label: 'Catat Galon Rusak' },
  { value: 'hilang', label: 'Catat Galon Hilang' },
  { value: 'penyesuaian', label: 'Penyesuaian Manual (Opname)' },
];

export function StockPage() {
  const { isOwner } = useAuth();
  const [summary, setSummary] = useState({ empty_count: 0, filled_count: 0, damaged_count: 0, lost_count: 0 });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [movementFilter, setMovementFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    movement_type: 'pengisian',
    quantity: 10,
    notes: '',
    movement_date: toYMD(new Date()),
    empty_count: 0,
    filled_count: 0,
    damaged_count: 0,
    lost_count: 0,
  });

  const loadStock = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.STOCK.LIST, {
        page,
        limit,
        search: debouncedSearch,
        movement_type: movementFilter,
        start_date: startDate,
        end_date: endDate,
      });
      setSummary(res.summary || { empty_count: 0, filled_count: 0, damaged_count: 0, lost_count: 0 });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, movementFilter, startDate, endDate]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const openAdjust = () => {
    setEditingId(null);
    setForm({
      movement_type: 'pengisian',
      quantity: 10,
      notes: '',
      movement_date: toYMD(new Date()),
      empty_count: summary.empty_count,
      filled_count: summary.filled_count,
      damaged_count: summary.damaged_count,
      lost_count: summary.lost_count,
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      movement_type: r.movement_type,
      quantity: r.quantity,
      notes: r.notes || '',
      movement_date: toYMD(r.movement_date),
      empty_count: summary.empty_count,
      filled_count: summary.filled_count,
      damaged_count: summary.damaged_count,
      lost_count: summary.lost_count,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.STOCK.UPDATE(editingId), {
          movement_type: form.movement_type,
          quantity: form.quantity,
          notes: form.notes,
          movement_date: form.movement_date,
        });
        toast.success('Riwayat stok berhasil diperbarui');
      } else {
        await request.post(API_ENDPOINTS.STOCK.ADJUST, form);
        toast.success('Stok galon berhasil diperbarui');
      }
      setModalOpen(false);
      loadStock();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Riwayat Stok?',
      message: `Mutasi ${r.movement_type.replace('_', ' ')} (${r.quantity} galon) akan dihapus dan stok disesuaikan.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.STOCK.DELETE(r.id));
          toast.success('Riwayat stok berhasil dihapus');
          loadStock();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'movement_date', label: 'Tanggal', render: (r) => formatDate(r.movement_date) },
    {
      key: 'movement_type',
      label: 'Jenis Mutasi',
      render: (r) => <span className="font-semibold capitalize text-slate-800">{r.movement_type.replace('_', ' ')}</span>,
    },
    { key: 'quantity', label: 'Jumlah', render: (r) => <span className="font-bold">{r.quantity} Galon</span> },
    { key: 'notes', label: 'Keterangan', render: (r) => r.notes || '-' },
    { key: 'created_by_name', label: 'Petugas', render: (r) => r.created_by_name || '-' },
    ...(isOwner
      ? [
          {
            key: 'actions',
            label: 'Aksi',
            render: (r) => (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEdit(r)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50"
                  title="Edit"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  title="Hapus"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-brand-600" />
            Stok Galon
          </h2>
          <p className="text-xs text-slate-500">Pantau galon kosong, isi, rusak, dan hilang</p>
        </div>
        <button
          type="button"
          onClick={openAdjust}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Update Stok Galon
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 border border-sky-100 shadow-xs">
          <p className="text-xs font-medium text-sky-600">Galon Isi (Siap Jual)</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.filled_count}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Galon Kosong</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.empty_count}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-amber-100 shadow-xs">
          <p className="text-xs font-medium text-amber-600">Galon Rusak</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">{summary.damaged_count}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-rose-100 shadow-xs">
          <p className="text-xs font-medium text-rose-600">Galon Hilang</p>
          <p className="text-2xl font-extrabold text-rose-700 mt-1">{summary.lost_count}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Cari keterangan mutasi..."
        />
        <SelectField
          options={MOVEMENT_OPTIONS}
          value={movementFilter}
          onChange={(v) => {
            setMovementFilter(v);
            setPage(1);
          }}
          placeholder="Semua Jenis Mutasi"
          isClearable
        />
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
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadStock} />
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Riwayat Stok Galon' : 'Update Stok Galon'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            label="Jenis Mutasi"
            options={MOVEMENT_OPTIONS}
            value={form.movement_type}
            onChange={(v) => setForm((f) => ({ ...f, movement_type: v }))}
            required
          />

          {form.movement_type === 'penyesuaian' ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Galon Isi</label>
                <input
                  type="number"
                  value={form.filled_count}
                  onChange={(e) => setForm((f) => ({ ...f, filled_count: Number(e.target.value) }))}
                  className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Galon Kosong</label>
                <input
                  type="number"
                  value={form.empty_count}
                  onChange={(e) => setForm((f) => ({ ...f, empty_count: Number(e.target.value) }))}
                  className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Rusak</label>
                <input
                  type="number"
                  value={form.damaged_count}
                  onChange={(e) => setForm((f) => ({ ...f, damaged_count: Number(e.target.value) }))}
                  className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Hilang</label>
                <input
                  type="number"
                  value={form.lost_count}
                  onChange={(e) => setForm((f) => ({ ...f, lost_count: Number(e.target.value) }))}
                  className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jumlah Galon *</label>
              <input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                required
              />
            </div>
          )}

          <DatePickerField
            label="Tanggal"
            value={form.movement_date}
            onChange={(v) => setForm((f) => ({ ...f, movement_date: v }))}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Keterangan</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Catatan mutasi stok"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl"
            >
              {saving ? 'Menyimpan...' : 'Simpan Stok'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
