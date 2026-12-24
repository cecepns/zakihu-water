import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Cog, Plus, Wrench, History, Pencil, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatRupiah, toYMD } from '@/utils/format';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const MACHINE_TYPES = [
  { value: 'RO', label: 'Mesin RO' },
  { value: 'Alkaline', label: 'Mesin Alkaline' },
  { value: 'Filter', label: 'Filter Sedimen / Carbon' },
  { value: 'UV', label: 'Lampu UV' },
];

const STATUS_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'perlu_servis', label: 'Perlu Servis' },
  { value: 'dalam_perawatan', label: 'Dalam Perawatan' },
];

export function MachinesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    machine_type: 'RO',
    brand_model: '',
    status: 'normal',
    maintenance_interval_days: 30,
    last_maintenance_date: toYMD(new Date()),
    next_maintenance_date: toYMD(new Date()),
    notes: '',
  });

  const [serviceModal, setServiceModal] = useState(null);
  const [serviceForm, setServiceForm] = useState({ action_type: 'Cuci / Ganti Filter', description: '', cost: '', maintenance_date: toYMD(new Date()) });

  const [logsModal, setLogsModal] = useState(null);
  const [logs, setLogs] = useState([]);

  const loadMachines = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.MACHINES.LIST, {
        page,
        limit,
        search: debouncedSearch,
        machine_type: typeFilter,
        status: statusFilter,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, typeFilter, statusFilter]);

  useEffect(() => {
    loadMachines();
  }, [loadMachines]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      name: '',
      machine_type: 'RO',
      brand_model: '',
      status: 'normal',
      maintenance_interval_days: 30,
      last_maintenance_date: toYMD(new Date()),
      next_maintenance_date: toYMD(new Date(Date.now() + 30 * 86400000)),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      machine_type: r.machine_type,
      brand_model: r.brand_model || '',
      status: r.status,
      maintenance_interval_days: r.maintenance_interval_days,
      last_maintenance_date: toYMD(r.last_maintenance_date),
      next_maintenance_date: toYMD(r.next_maintenance_date),
      notes: r.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.MACHINES.UPDATE(editingId), form);
        toast.success('Data mesin diperbarui');
      } else {
        await request.post(API_ENDPOINTS.MACHINES.CREATE, form);
        toast.success('Mesin baru ditambahkan');
      }
      setModalOpen(false);
      loadMachines();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleServiceSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.post(API_ENDPOINTS.MACHINES.MAINTENANCE(serviceModal.id), {
        ...serviceForm,
        cost: Number(serviceForm.cost || 0),
      });
      toast.success('Perawatan mesin berhasil dicatat');
      setServiceModal(null);
      loadMachines();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Mesin / Filter?',
      message: `Data "${r.name}" beserta riwayat perawatannya akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.MACHINES.DELETE(r.id));
          toast.success('Mesin berhasil dihapus');
          loadMachines();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const openLogs = async (machine) => {
    setLogsModal(machine);
    try {
      const res = await request.get(API_ENDPOINTS.MACHINES.LOGS(machine.id));
      setLogs(res.data || []);
    } catch {
      setLogs([]);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Nama Mesin / Filter',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.name}</p>
          <p className="text-xs text-slate-500">{r.machine_type} • {r.brand_model || '-'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} label={r.status.replace('_', ' ')} />,
    },
    {
      key: 'schedule',
      label: 'Jadwal Perawatan',
      render: (r) => (
        <div className="text-xs">
          <p className="text-slate-600">Terakhir: {formatDate(r.last_maintenance_date)}</p>
          <p className="font-semibold text-brand-700">Berikutnya: {formatDate(r.next_maintenance_date)}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setServiceModal(r);
              setServiceForm({ action_type: 'Cuci / Ganti Filter', description: '', cost: '', maintenance_date: toYMD(new Date()) });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          >
            <Wrench className="w-3.5 h-3.5" />
            Servis
          </button>
          <button type="button" onClick={() => openLogs(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50" title="Riwayat">
            <History className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50" title="Edit">
            <Pencil className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => handleDelete(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50" title="Hapus">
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
            <Cog className="w-5 h-5 text-brand-600" />
            Mesin RO & Alkaline
          </h2>
          <p className="text-xs text-slate-500">Jadwal filter, perawatan membran RO, dan mesin Alkaline</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Tambah Mesin / Filter
        </button>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari nama mesin..." />
        <SelectField options={MACHINE_TYPES} value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }} placeholder="Semua Tipe" isClearable />
        <SelectField options={STATUS_OPTIONS} value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} placeholder="Semua Status" isClearable />
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadMachines} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Mesin / Filter' : 'Tambah Mesin / Filter'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Mesin / Filter *</label>
            <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Tipe" options={MACHINE_TYPES} value={form.machine_type} onChange={(v) => setForm((f) => ({ ...f, machine_type: v }))} required />
            <SelectField label="Status" options={STATUS_OPTIONS} value={form.status} onChange={(v) => setForm((f) => ({ ...f, status: v }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Merk / Model</label>
              <input type="text" value={form.brand_model} onChange={(e) => setForm((f) => ({ ...f, brand_model: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Interval Servis (Hari)</label>
              <input type="number" min="1" value={form.maintenance_interval_days} onChange={(e) => setForm((f) => ({ ...f, maintenance_interval_days: Number(e.target.value) }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DatePickerField label="Servis Terakhir" value={form.last_maintenance_date} onChange={(v) => setForm((f) => ({ ...f, last_maintenance_date: v }))} />
            <DatePickerField label="Jadwal Berikutnya" value={form.next_maintenance_date} onChange={(v) => setForm((f) => ({ ...f, next_maintenance_date: v }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!serviceModal} onClose={() => setServiceModal(null)} title={`Catat Perawatan: ${serviceModal?.name}`}>
        <form onSubmit={handleServiceSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tindakan Perawatan *</label>
            <input type="text" value={serviceForm.action_type} onChange={(e) => setServiceForm((f) => ({ ...f, action_type: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Biaya (Rp)</label>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={serviceForm.cost}
                onChange={(e) => setServiceForm((f) => ({ ...f, cost: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <DatePickerField label="Tanggal Servis" value={serviceForm.maintenance_date} onChange={(v) => setServiceForm((f) => ({ ...f, maintenance_date: v }))} required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Keterangan</label>
            <input type="text" value={serviceForm.description} onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setServiceModal(null)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-xl">Simpan Servis</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!logsModal} onClose={() => setLogsModal(null)} title={`Riwayat Perawatan: ${logsModal?.name}`}>
        <div className="space-y-3">
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">Belum ada riwayat perawatan</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{l.action_type}</span>
                  <span>{formatDate(l.maintenance_date)}</span>
                </div>
                <p className="text-slate-600 mt-1">{l.description || '-'}</p>
                <p className="text-slate-500 mt-1">Biaya: {formatRupiah(l.cost)} • Oleh: {l.performed_by_name || '-'}</p>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
