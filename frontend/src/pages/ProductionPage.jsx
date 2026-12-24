import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Factory, Plus, Pencil, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, toYMD } from '@/utils/format';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField, DateRangePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';

const WATER_TYPES = [
  { value: 'RO', label: 'Air RO' },
  { value: 'Alkaline', label: 'Air Alkaline' },
];

export function ProductionPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [waterFilter, setWaterFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    water_type: 'RO',
    quantity_gallons: 50,
    volume_liters: 950,
    tds_value: '12',
    ph_value: '7.2',
    source_water: 'Sumur Bor + RO',
    notes: '',
    production_date: toYMD(new Date()),
  });

  const loadProductions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.PRODUCTIONS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        water_type: waterFilter,
        start_date: startDate,
        end_date: endDate,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, waterFilter, startDate, endDate]);

  useEffect(() => {
    loadProductions();
  }, [loadProductions]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      water_type: 'RO',
      quantity_gallons: 50,
      volume_liters: 950,
      tds_value: '12',
      ph_value: '7.2',
      source_water: 'Sumur Bor + RO',
      notes: '',
      production_date: toYMD(new Date()),
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      water_type: r.water_type,
      quantity_gallons: r.quantity_gallons,
      volume_liters: r.volume_liters,
      tds_value: r.tds_value || '',
      ph_value: r.ph_value || '',
      source_water: r.source_water || '',
      notes: r.notes || '',
      production_date: toYMD(r.production_date),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.PRODUCTIONS.UPDATE(editingId), form);
        toast.success('Data produksi diperbarui');
      } else {
        await request.post(API_ENDPOINTS.PRODUCTIONS.CREATE, form);
        toast.success('Produksi harian berhasil dicatat');
      }
      setModalOpen(false);
      loadProductions();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Data Produksi?',
      message: `Data produksi ${r.water_type} (${r.quantity_gallons} galon) akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.PRODUCTIONS.DELETE(r.id));
          toast.success('Data produksi dihapus');
          loadProductions();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'production_date', label: 'Tanggal', render: (r) => formatDate(r.production_date) },
    {
      key: 'water_type',
      label: 'Jenis Air',
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
          {r.water_type}
        </span>
      ),
    },
    {
      key: 'quantity_gallons',
      label: 'Hasil Produksi',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.quantity_gallons} Galon</p>
          <p className="text-xs text-slate-500">{r.volume_liters} Liter</p>
        </div>
      ),
    },
    {
      key: 'quality',
      label: 'Kualitas (TDS / pH)',
      render: (r) => (
        <span className="text-xs text-slate-700">
          TDS: <strong>{r.tds_value ?? '-'}</strong> ppm • pH: <strong>{r.ph_value ?? '-'}</strong>
        </span>
      ),
    },
    { key: 'source_water', label: 'Sumber Air', render: (r) => r.source_water || '-' },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50">
            <Pencil className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => handleDelete(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50">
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
            <Factory className="w-5 h-5 text-brand-600" />
            Produksi Air Harian
          </h2>
          <p className="text-xs text-slate-500">Catat volume produksi RO & Alkaline beserta cek TDS dan pH</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Catat Produksi
        </button>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari sumber air / catatan..." />
        <SelectField
          options={WATER_TYPES}
          value={waterFilter}
          onChange={(v) => { setWaterFilter(v); setPage(1); }}
          placeholder="Semua Jenis Air"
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
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadProductions} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Produksi' : 'Catat Produksi Baru'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Jenis Air"
              options={WATER_TYPES}
              value={form.water_type}
              onChange={(v) => setForm((f) => ({ ...f, water_type: v, ph_value: v === 'Alkaline' ? '8.8' : '7.1' }))}
              required
            />
            <DatePickerField
              label="Tanggal Produksi"
              value={form.production_date}
              onChange={(v) => setForm((f) => ({ ...f, production_date: v }))}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jumlah Galon *</label>
              <input
                type="number"
                min="1"
                value={form.quantity_gallons}
                onChange={(e) => {
                  const q = Number(e.target.value);
                  setForm((f) => ({ ...f, quantity_gallons: q, volume_liters: q * 19 }));
                }}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Volume (Liter)</label>
              <input
                type="number"
                value={form.volume_liters}
                onChange={(e) => setForm((f) => ({ ...f, volume_liters: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">TDS (ppm)</label>
              <input
                type="number"
                step="0.1"
                value={form.tds_value}
                onChange={(e) => setForm((f) => ({ ...f, tds_value: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">pH Air</label>
              <input
                type="number"
                step="0.1"
                value={form.ph_value}
                onChange={(e) => setForm((f) => ({ ...f, ph_value: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Sumber Air & Catatan</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Catatan hasil produksi"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl">
              {saving ? 'Menyimpan...' : 'Simpan Produksi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
