import { useEffect, useState, useCallback } from 'react';
import { ShieldCheck } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDateTime } from '@/utils/format';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DateRangePickerField } from '@/components/ui/DatePickerField';
import { StatusBadge } from '@/components/ui/StatusBadge';

const MODULE_OPTIONS = [
  { value: 'penjualan', label: 'Penjualan' },
  { value: 'keuangan', label: 'Keuangan' },
  { value: 'stok_galon', label: 'Stok Galon' },
  { value: 'produksi', label: 'Produksi' },
  { value: 'mesin_ro', label: 'Mesin RO & Alkaline' },
  { value: 'absensi', label: 'Absensi' },
  { value: 'absensi_koreksi', label: 'Koreksi Absensi' },
  { value: 'tabungan_cabang', label: 'Tabungan Cabang' },
];

export function MonitoringPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [employeeOption, setEmployeeOption] = useState(null);
  const [moduleFilter, setModuleFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.ACTIVITY_LOGS, {
        page,
        limit,
        search: debouncedSearch,
        user_id: employeeOption?.value || '',
        module: moduleFilter,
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
  }, [page, limit, debouncedSearch, employeeOption, moduleFilter, startDate, endDate]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const loadEmployeeOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.EMPLOYEES.LIST, { search: inputValue, limit: 20 });
      return (res.data || []).map((u) => ({ value: u.id, label: `${u.name} (${u.position})` }));
    } catch {
      return [];
    }
  };

  const columns = [
    { key: 'created_at', label: 'Waktu', render: (r) => <span className="text-xs text-slate-600">{formatDateTime(r.created_at)}</span> },
    { key: 'user_name', label: 'Pengguna', render: (r) => <span className="font-semibold text-slate-900">{r.user_name}</span> },
    { key: 'module', label: 'Modul', render: (r) => <span className="capitalize text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100">{r.module.replace('_', ' ')}</span> },
    { key: 'action', label: 'Aksi', render: (r) => <StatusBadge status={r.action === 'CANCEL' || r.action === 'DELETE' ? 'dibatalkan' : 'hadir'} label={r.action} /> },
    { key: 'description', label: 'Aktivitas', cellClassName: 'whitespace-normal min-w-[240px]' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-brand-600" />
          Pengawasan Aktivitas
        </h2>
        <p className="text-xs text-slate-500">Audit trail lengkap aktivitas karyawan, edit, dan pembatalan transaksi</p>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari aktivitas..." />
        <SelectField
          loadOptions={loadEmployeeOptions}
          value={employeeOption}
          onChange={(opt) => { setEmployeeOption(opt); setPage(1); }}
          placeholder="Filter Karyawan..."
          isClearable
        />
        <SelectField options={MODULE_OPTIONS} value={moduleFilter} onChange={(v) => { setModuleFilter(v); setPage(1); }} placeholder="Semua Modul" isClearable />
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
        <DataTable columns={columns} data={rows} loading={loading} error={error} onRetry={loadLogs} />
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
          onLimitChange={(l) => { setLimit(l); setPage(1); }}
        />
      </div>
    </div>
  );
}
