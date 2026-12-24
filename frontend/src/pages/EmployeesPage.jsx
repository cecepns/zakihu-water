import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Users, Plus, Pencil, Trash2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const ROLE_OPTIONS = [
  { value: 'employee', label: 'Karyawan (Operasional)' },
  { value: 'owner', label: 'Pemilik / Admin' },
];

const ACTIVE_OPTIONS = [
  { value: 1, label: 'Aktif' },
  { value: 0, label: 'Nonaktif' },
];

export function EmployeesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    username: '',
    phone: '',
    email: '',
    role: 'employee',
    position: 'Operator Depo',
    password: '',
    is_active: 1,
  });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.EMPLOYEES.LIST, {
        page,
        limit,
        search: debouncedSearch,
        role: roleFilter,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, roleFilter]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      name: '',
      username: '',
      phone: '',
      email: '',
      role: 'employee',
      position: 'Operator Depo',
      password: 'password123',
      is_active: 1,
    });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      username: r.username,
      phone: r.phone || '',
      email: r.email || '',
      role: r.role,
      position: r.position || '',
      password: '',
      is_active: r.is_active,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.EMPLOYEES.UPDATE(editingId), form);
        toast.success('Data karyawan diperbarui');
      } else {
        await request.post(API_ENDPOINTS.EMPLOYEES.CREATE, form);
        toast.success('Karyawan berhasil ditambahkan');
      }
      setModalOpen(false);
      loadEmployees();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Karyawan?',
      message: `Akun "${r.name}" akan dihapus permanen.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.EMPLOYEES.DELETE(r.id));
          toast.success('Karyawan dihapus');
          loadEmployees();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'name',
      label: 'Nama & Jabatan',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.name}</p>
          <p className="text-xs text-slate-500">{r.position}</p>
        </div>
      ),
    },
    { key: 'username', label: 'Username', render: (r) => <span className="font-mono text-xs">{r.username}</span> },
    { key: 'phone', label: 'No. HP', render: (r) => r.phone || '-' },
    {
      key: 'role',
      label: 'Hak Akses',
      render: (r) => <StatusBadge status={r.role === 'owner' ? 'koreksi' : 'izin'} label={r.role === 'owner' ? 'Pemilik' : 'Karyawan'} />,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => <StatusBadge status={r.is_active ? 'hadir' : 'dibatalkan'} label={r.is_active ? 'Aktif' : 'Nonaktif'} />,
    },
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
            <Users className="w-5 h-5 text-brand-600" />
            Manajemen Karyawan
          </h2>
          <p className="text-xs text-slate-500">Kelola akun karyawan dan hak akses operasional</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Tambah Karyawan
        </button>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari nama, username, HP..." />
        <SelectField options={ROLE_OPTIONS} value={roleFilter} onChange={(v) => { setRoleFilter(v); setPage(1); }} placeholder="Semua Hak Akses" isClearable />
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadEmployees} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Lengkap *</label>
              <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Username *</label>
              <input type="text" value={form.username} disabled={!!editingId} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl disabled:bg-slate-50" required />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">No. HP / WhatsApp</label>
              <input type="text" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jabatan</label>
              <input type="text" value={form.position} onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField label="Hak Akses" options={ROLE_OPTIONS} value={form.role} onChange={(v) => setForm((f) => ({ ...f, role: v }))} required />
            {editingId ? (
              <SelectField label="Status Akun" options={ACTIVE_OPTIONS} value={form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} required />
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password *</label>
                <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
              </div>
            )}
          </div>

          {editingId && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Password Baru (Kosongkan jika tidak diubah)</label>
              <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
