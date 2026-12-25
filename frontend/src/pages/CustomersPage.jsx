import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Contact, Plus, Pencil, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatNumber } from '@/utils/format';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';

export function CustomersPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', address: '', notes: '' });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.CUSTOMERS.LIST, {
        page,
        limit,
        search: debouncedSearch,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ name: '', phone: '', address: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      phone: r.phone || '',
      address: r.address || '',
      notes: r.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Nama pelanggan wajib diisi');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.CUSTOMERS.UPDATE(editingId), form);
        toast.success('Data pelanggan diperbarui');
      } else {
        await request.post(API_ENDPOINTS.CUSTOMERS.CREATE, form);
        toast.success('Pelanggan berhasil ditambahkan');
      }
      setModalOpen(false);
      loadCustomers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Pelanggan?',
      message: `Data pelanggan "${r.name}" akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.CUSTOMERS.DELETE(r.id));
          toast.success('Pelanggan dihapus');
          loadCustomers();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'name', label: 'Nama Pelanggan', render: (r) => <span className="font-bold text-slate-900">{r.name}</span> },
    { key: 'phone', label: 'No. HP / WA', render: (r) => r.phone || '-' },
    { key: 'address', label: 'Alamat', render: (r) => r.address || '-', cellClassName: 'whitespace-normal max-w-xs' },
    {
      key: 'points_balance',
      label: 'Poin Ecer',
      render: (r) => (r.id === 1 ? '-' : <span className="font-bold text-amber-600">{formatNumber(r.points_balance || 0)} pts</span>),
    },
    { key: 'notes', label: 'Catatan', render: (r) => r.notes || '-' },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50" title="Edit">
            <Pencil className="w-4 h-4" />
          </button>
          {r.id !== 1 && (
            <button type="button" onClick={() => handleDelete(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50" title="Hapus">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <Contact className="w-5 h-5 text-brand-600" />
            Data Pelanggan
          </h2>
          <p className="text-xs text-slate-500">Kelola daftar pelanggan tetap dan alamat pengantaran</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Tambah Pelanggan
        </button>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Cari nama, no HP, atau alamat..."
        />
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadCustomers} />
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Pelanggan' : 'Tambah Pelanggan Baru'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Pelanggan *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">No. HP / WhatsApp</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Alamat</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Contoh: Langganan RO 4 galon/minggu"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-60">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
