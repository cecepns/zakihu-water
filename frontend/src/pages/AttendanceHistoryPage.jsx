import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  History,
  MapPin,
  Camera,
  Download,
  Printer,
  ExternalLink,
  ArrowLeft,
  Pencil,
  Trash2,
} from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { exportToCsv, formatDate, formatTimeOnly, getUploadUrl, toYMD } from '@/utils/format';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField, DateRangePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const STATUS_OPTIONS = [
  { value: 'hadir', label: 'Hadir' },
  { value: 'terlambat', label: 'Terlambat' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'alpha', label: 'Alpha' },
  { value: 'koreksi', label: 'Koreksi' },
];

export function AttendanceHistoryPage() {
  const { isOwner } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [employeeOption, setEmployeeOption] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [photoPreview, setPhotoPreview] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({
    attendance_date: '',
    clock_in_time: '',
    clock_out_time: '',
    status: 'hadir',
    notes: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAttendances = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.ATTENDANCE.LIST, {
        page,
        limit,
        search: debouncedSearch,
        status: statusFilter,
        user_id: employeeOption?.value || '',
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
  }, [page, limit, debouncedSearch, statusFilter, employeeOption, startDate, endDate]);

  useEffect(() => {
    loadAttendances();
  }, [loadAttendances]);

  const loadEmployeeOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.EMPLOYEES.LIST, { search: inputValue, limit: 20 });
      return (res.data || []).map((u) => ({ value: u.id, label: `${u.name} (${u.position})` }));
    } catch {
      return [];
    }
  };

  const handleExport = () => {
    exportToCsv(
      `riwayat-absensi-zakihu-water.csv`,
      ['Tanggal', 'Karyawan', 'Masuk', 'Pulang', 'Jarak Masuk (m)', 'Status', 'Catatan'],
      rows.map((r) => [
        r.attendance_date,
        r.employee_name,
        formatTimeOnly(r.clock_in_time),
        formatTimeOnly(r.clock_out_time),
        r.clock_in_distance_m ?? '-',
        r.status,
        r.notes || '-',
      ])
    );
  };

  const openEdit = (r) => {
    const extractTime = (dt) => {
      if (!dt) return '';
      const str = String(dt);
      const match = str.match(/(\d{2}:\d{2})/);
      return match ? match[1] : '';
    };
    setEditModal(r);
    setEditForm({
      attendance_date: toYMD(r.attendance_date),
      clock_in_time: extractTime(r.clock_in_time),
      clock_out_time: extractTime(r.clock_out_time),
      status: r.status || 'hadir',
      notes: r.notes || '',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await request.put(API_ENDPOINTS.ATTENDANCE.UPDATE(editModal.id), editForm);
      toast.success('Data absensi berhasil diperbarui');
      setEditModal(null);
      loadAttendances();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = (r) => {
    confirmToast({
      title: 'Hapus Data Absensi?',
      message: `Data absensi ${r.employee_name} tanggal ${formatDate(r.attendance_date)} akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.ATTENDANCE.DELETE(r.id));
          toast.success('Data absensi berhasil dihapus');
          loadAttendances();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    { key: 'attendance_date', label: 'Tanggal', render: (r) => formatDate(r.attendance_date) },
    {
      key: 'employee_name',
      label: 'Karyawan',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.employee_name}</p>
          <p className="text-xs text-slate-500">{r.position}</p>
        </div>
      ),
    },
    {
      key: 'clock_in_time',
      label: 'Masuk / Pulang',
      render: (r) => (
        <div className="text-xs">
          <p>
            Masuk: <strong className="text-emerald-700">{formatTimeOnly(r.clock_in_time)}</strong>
          </p>
          <p>
            Pulang: <strong className="text-amber-700">{formatTimeOnly(r.clock_out_time)}</strong>
          </p>
        </div>
      ),
    },
    {
      key: 'gps',
      label: 'Lokasi GPS & Selfie',
      render: (r) => (
        <div className="flex items-center gap-2 text-xs">
          {r.clock_in_lat && (
            <a
              href={`https://maps.google.com/?q=${r.clock_in_lat},${r.clock_in_lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 text-brand-700 hover:bg-sky-100"
            >
              <MapPin className="w-3.5 h-3.5" />
              {r.clock_in_distance_m ?? 0}m
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {r.clock_in_photo && (
            <button
              type="button"
              onClick={() =>
                setPhotoPreview({ url: getUploadUrl(r.clock_in_photo), title: `Selfie Masuk - ${r.employee_name}` })
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <Camera className="w-3.5 h-3.5" />
              Foto
            </button>
          )}
        </div>
      ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'notes', label: 'Catatan', render: (r) => <span className="text-xs text-slate-600">{r.notes || '-'}</span> },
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-brand-600" />
            Riwayat Absensi Karyawan
          </h2>
          <p className="text-xs text-slate-500">Rekap kehadiran, bukti foto selfie, dan titik lokasi GPS</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/absensi"
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Absensi
          </Link>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl"
          >
            <Download className="w-3.5 h-3.5" />
            Excel/CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Cari nama / catatan..."
        />
        {isOwner && (
          <SelectField
            loadOptions={loadEmployeeOptions}
            value={employeeOption}
            onChange={(opt) => {
              setEmployeeOption(opt);
              setPage(1);
            }}
            placeholder="Filter Karyawan..."
            isClearable
          />
        )}
        <SelectField
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          placeholder="Semua Status"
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
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadAttendances} />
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

      <Modal open={!!photoPreview} onClose={() => setPhotoPreview(null)} title={photoPreview?.title || 'Foto Selfie'}>
        {photoPreview && <img src={photoPreview.url} alt="Bukti Selfie" className="w-full rounded-xl object-cover max-h-96" />}
      </Modal>

      <Modal
        open={!!editModal}
        onClose={() => setEditModal(null)}
        title={`Edit Absensi: ${editModal?.employee_name || ''}`}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePickerField
              label="Tanggal"
              value={editForm.attendance_date}
              onChange={(v) => setEditForm((f) => ({ ...f, attendance_date: v }))}
              required
            />
            <SelectField
              label="Status"
              options={STATUS_OPTIONS}
              value={editForm.status}
              onChange={(v) => setEditForm((f) => ({ ...f, status: v }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jam Masuk</label>
              <input
                type="time"
                value={editForm.clock_in_time}
                onChange={(e) => setEditForm((f) => ({ ...f, clock_in_time: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jam Pulang</label>
              <input
                type="time"
                value={editForm.clock_out_time}
                onChange={(e) => setEditForm((f) => ({ ...f, clock_out_time: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan</label>
            <input
              type="text"
              value={editForm.notes}
              onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditModal(null)}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl disabled:opacity-60"
            >
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
