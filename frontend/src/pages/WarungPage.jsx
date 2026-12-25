import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Store, Plus, Pencil, Trash2, ArrowLeftRight, MapPin, ExternalLink } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatNumber, formatRupiah, toYMD } from '@/utils/format';
import { getHighAccuracyPosition } from '@/utils/gps';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DatePickerField, DateRangePickerField } from '@/components/ui/DatePickerField';
import { DepotLocationMap } from '@/components/ui/DepotLocationMap';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const RECEIVABLE_OPTIONS = [
  { value: '1', label: 'Hanya yang Ada Piutang' },
];

const TX_TYPE_OPTIONS = [
  { value: 'titip', label: 'Titip Galon ke Warung (Belum Poin)' },
  { value: 'jual', label: 'Catat Penjualan Warung (+ Poin Otomatis)' },
  { value: 'bayar', label: 'Setoran / Bayar Piutang Warung' },
  { value: 'kembali_kosong', label: 'Pengembalian Galon Kosong' },
];

const LEVEL_COLORS = {
  Bronze: 'bg-amber-100 text-amber-800 border-amber-200',
  Silver: 'bg-slate-100 text-slate-700 border-slate-300',
  Gold: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  Platinum: 'bg-sky-100 text-[#0B3B8C] border-sky-300',
};

export function WarungPage() {
  const { isOwner } = useAuth();
  const [activeTab, setActiveTab] = useState('warungs'); // 'warungs' | 'riwayat'
  const [summary, setSummary] = useState({ totalWarungs: 0, totalConsigned: 0, totalSold: 0, totalStockFilled: 0, totalReceivable: 0 });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [receivableFilter, setReceivableFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Warung CRUD Modal (Owner)
  const [warungModal, setWarungModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [warungForm, setWarungForm] = useState({
    name: '',
    owner_name: '',
    phone: '',
    address: '',
    price_per_gallon: 5000,
    latitude: -6.2,
    longitude: 106.8166667,
  });

  // Consignment / Sales / Payment / Empty Return Modal
  const [txModal, setTxModal] = useState(null); // warung row
  const [txForm, setTxForm] = useState({
    type: 'titip',
    quantity: 10,
    paid_amount: '',
    notes: '',
    transaction_date: toYMD(new Date()),
  });

  // History Tab State
  const [txRows, setTxRows] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txError, setTxError] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [txStartDate, setTxStartDate] = useState('');
  const [txEndDate, setTxEndDate] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txLimit, setTxLimit] = useState(10);
  const [txPagination, setTxPagination] = useState({ total: 0, totalPages: 1 });

  const loadWarungs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.WARUNGS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        has_receivable: receivableFilter,
      });
      setSummary(res.summary || {});
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, receivableFilter]);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    setTxError('');
    try {
      const res = await request.get(API_ENDPOINTS.WARUNGS.TRANSACTIONS, {
        page: txPage,
        limit: txLimit,
        search: debouncedSearch,
        type: txTypeFilter,
        start_date: txStartDate,
        end_date: txEndDate,
      });
      setTxRows(res.data || []);
      setTxPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setTxError(getErrorMessage(err));
    } finally {
      setTxLoading(false);
    }
  }, [txPage, txLimit, debouncedSearch, txTypeFilter, txStartDate, txEndDate]);

  useEffect(() => {
    if (activeTab === 'warungs') loadWarungs();
    else loadTransactions();
  }, [activeTab, loadWarungs, loadTransactions]);

  const openCreateWarung = () => {
    setEditingId(null);
    setGpsAccuracy(null);
    setWarungForm({ name: '', owner_name: '', phone: '', address: '', price_per_gallon: 5000, latitude: -6.2, longitude: 106.8166667 });
    setWarungModal(true);
  };

  const openEditWarung = (r) => {
    setEditingId(r.id);
    setGpsAccuracy(null);
    setWarungForm({
      name: r.name,
      owner_name: r.owner_name || '',
      phone: r.phone || '',
      address: r.address || '',
      price_per_gallon: Number(r.price_per_gallon || 5000),
      latitude: r.latitude || -6.2,
      longitude: r.longitude || 106.8166667,
    });
    setWarungModal(true);
  };

  const detectWarungGps = async () => {
    setDetectingGps(true);
    try {
      const pos = await getHighAccuracyPosition({ maxWaitMs: 3500, targetAccuracy: 15 });
      setWarungForm((f) => ({ ...f, latitude: pos.latitude, longitude: pos.longitude }));
      setGpsAccuracy(pos.accuracy);
      toast.success(`GPS warung terkunci (±${pos.accuracy}m)`);
    } catch (err) {
      toast.error(`Gagal mendeteksi GPS: ${err.message}`);
    } finally {
      setDetectingGps(false);
    }
  };

  const handleSaveWarung = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await request.put(API_ENDPOINTS.WARUNGS.UPDATE(editingId), warungForm);
        toast.success('Data warung diperbarui');
      } else {
        await request.post(API_ENDPOINTS.WARUNGS.CREATE, warungForm);
        toast.success('Mitra warung berhasil ditambahkan');
      }
      setWarungModal(false);
      loadWarungs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWarung = (r) => {
    confirmToast({
      title: 'Hapus Mitra Warung?',
      message: `Data warung "${r.name}" beserta riwayat transaksinya akan dihapus.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.WARUNGS.DELETE(r.id));
          toast.success('Warung dihapus');
          loadWarungs();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const openTxModal = (warung, defaultType = 'titip') => {
    setTxModal(warung);
    setTxForm({
      type: defaultType,
      quantity: defaultType === 'bayar' ? 0 : 5,
      paid_amount: defaultType === 'bayar' ? Number(warung.receivable_balance || 0) : '',
      notes: '',
      transaction_date: toYMD(new Date()),
    });
  };

  const handleTxSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await request.post(API_ENDPOINTS.WARUNGS.TRANSACTIONS, {
        warung_id: txModal.id,
        type: txForm.type,
        quantity: Number(txForm.quantity || 0),
        paid_amount: Number(txForm.paid_amount || 0),
        notes: txForm.notes,
        transaction_date: txForm.transaction_date,
      });
      toast.success(res.message || 'Transaksi warung dicatat');
      setTxModal(null);
      loadWarungs();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Warung & Lokasi',
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5">
            <p className="font-bold text-slate-900">{r.name}</p>
            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${LEVEL_COLORS[r.level] || LEVEL_COLORS.Bronze}`}>
              {r.level}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {r.owner_name || '-'} • {formatRupiah(r.price_per_gallon)}/galon
          </p>
          {r.latitude && r.longitude && (
            <a
              href={`https://maps.google.com/?q=${r.latitude},${r.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-brand-600 hover:underline mt-0.5"
            >
              <MapPin className="w-3 h-3" /> GPS Warung <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>
      ),
    },
    {
      key: 'consigned',
      label: 'Total Titipan',
      render: (r) => (
        <div className="text-xs">
          <p className="font-bold text-slate-900">{formatNumber(r.total_consigned)} Galon</p>
          <p className="text-slate-500">Di warung: <strong>{Number(r.stock_filled || 0) + Number(r.stock_empty || 0)}</strong></p>
        </div>
      ),
    },
    {
      key: 'stock',
      label: 'Sisa Isi & Kosong (Laku)',
      render: (r) => (
        <div className="text-xs">
          <p>Sisa Isi: <strong className="text-[#0B3B8C]">{r.stock_filled} galon</strong></p>
          <p>Kosong (Laku): <strong className="text-amber-700">{r.stock_empty} galon</strong></p>
        </div>
      ),
    },
    {
      key: 'sales',
      label: 'Terjual & Piutang',
      render: (r) => (
        <div className="text-xs">
          <p>Terjual: <strong className="text-emerald-700">{r.total_sold} galon</strong></p>
          <p>
            Piutang:{' '}
            <strong className={Number(r.receivable_balance) > 0 ? 'text-rose-600' : 'text-slate-600'}>
              {formatRupiah(r.receivable_balance)}
            </strong>
          </p>
        </div>
      ),
    },
    {
      key: 'points_balance',
      label: 'Poin',
      render: (r) => <span className="font-extrabold text-amber-600">{formatNumber(r.points_balance)} pts</span>,
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openTxModal(r, 'titip')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-sky-50 text-[#0B3B8C] hover:bg-sky-100"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Catat
          </button>
          {isOwner && (
            <>
              <button type="button" onClick={() => openEditWarung(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50">
                <Pencil className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => handleDeleteWarung(r)} className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50">
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const txColumns = [
    { key: 'transaction_date', label: 'Tanggal', render: (r) => formatDate(r.transaction_date) },
    { key: 'warung_name', label: 'Warung', render: (r) => <span className="font-bold text-slate-900">{r.warung_name}</span> },
    {
      key: 'type',
      label: 'Jenis',
      render: (r) => <StatusBadge status={r.type === 'jual' ? 'hadir' : r.type === 'bayar' ? 'setoran' : 'izin'} label={r.type.replace('_', ' ').toUpperCase()} />,
    },
    { key: 'quantity', label: 'Qty', render: (r) => (r.quantity > 0 ? `${r.quantity} Galon` : '-') },
    {
      key: 'amount',
      label: 'Tagihan / Setoran',
      render: (r) => (
        <div className="text-xs">
          {Number(r.total_amount) > 0 && <p>Nilai: <strong>{formatRupiah(r.total_amount)}</strong></p>}
          {Number(r.paid_amount) > 0 && <p className="text-emerald-600">Setor: <strong>{formatRupiah(r.paid_amount)}</strong></p>}
        </div>
      ),
    },
    {
      key: 'points_earned',
      label: 'Poin',
      render: (r) => (r.points_earned > 0 ? <span className="font-bold text-amber-600">+{r.points_earned}</span> : '-'),
    },
    { key: 'notes', label: 'Catatan', render: (r) => r.notes || '-' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0B3B8C] flex items-center gap-2">
            <Store className="w-5 h-5 text-brand-600" />
            Titip Galon Warung
          </h2>
          <p className="text-xs text-slate-500">Kelola konsinyasi galon warung, piutang setoran, galon kosong &amp; poin</p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={openCreateWarung}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#0B3B8C] to-[#0284C7] text-white text-sm font-semibold rounded-xl shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tambah Warung
          </button>
        )}
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-sky-50 to-blue-100/70 rounded-2xl p-4 border border-sky-200/80">
          <p className="text-xs font-semibold text-[#0B3B8C]">Warung Terdaftar</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalWarungs}</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-50 to-green-100/70 rounded-2xl p-4 border border-emerald-200/80">
          <p className="text-xs font-semibold text-emerald-800">Stok Isi di Warung</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalStockFilled} <span className="text-xs font-bold">galon</span></p>
        </div>
        <div className="bg-gradient-to-br from-amber-50 to-orange-100/70 rounded-2xl p-4 border border-amber-200/80">
          <p className="text-xs font-semibold text-amber-900">Total Terjual</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatNumber(summary.totalSold)} <span className="text-xs font-bold">galon</span></p>
        </div>
        <div className="bg-gradient-to-br from-rose-50 to-pink-100/70 rounded-2xl p-4 border border-rose-200/80">
          <p className="text-xs font-semibold text-rose-800">Piutang Warung</p>
          <p className="text-xl font-extrabold text-rose-700 mt-1 truncate">{formatRupiah(summary.totalReceivable)}</p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex p-1 bg-slate-200/70 rounded-2xl gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('warungs')}
          className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-center truncate ${
            activeTab === 'warungs' ? 'bg-white text-[#0B3B8C] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Daftar Mitra Warung
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('riwayat')}
          className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-center truncate ${
            activeTab === 'riwayat' ? 'bg-white text-[#0B3B8C] shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Riwayat Transaksi
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); setTxPage(1); }} placeholder="Cari nama warung / catatan..." />
        {activeTab === 'warungs' ? (
          <SelectField options={RECEIVABLE_OPTIONS} value={receivableFilter} onChange={(v) => { setReceivableFilter(v); setPage(1); }} placeholder="Semua Warung" isClearable />
        ) : (
          <>
            <SelectField options={TX_TYPE_OPTIONS} value={txTypeFilter} onChange={(v) => { setTxTypeFilter(v); setTxPage(1); }} placeholder="Semua Jenis Transaksi" isClearable />
            <DateRangePickerField
              startDate={txStartDate}
              endDate={txEndDate}
              onChange={({ startDate: s, endDate: e }) => { setTxStartDate(s); setTxEndDate(e); setTxPage(1); }}
              placeholder="Rentang tanggal"
            />
          </>
        )}
      </div>

      {activeTab === 'warungs' ? (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <DataTable
            columns={columns}
            data={rows}
            loading={loading}
            error={error}
            onRetry={loadWarungs}
            renderMobileCard={(r) => (
              <div className="p-4 rounded-2xl border border-slate-100 bg-slate-50/70 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="font-extrabold text-slate-900 text-sm">{r.name}</p>
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${LEVEL_COLORS[r.level] || LEVEL_COLORS.Bronze}`}>
                        {r.level}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {r.owner_name || '-'} • {formatRupiah(r.price_per_gallon)}/galon
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-amber-600">{formatNumber(r.points_balance)} pts</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-white p-2.5 rounded-xl border border-slate-100 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-500">Total Titipan</p>
                    <p className="font-extrabold text-slate-900">{formatNumber(r.total_consigned)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-[#0B3B8C]">Sisa Isi</p>
                    <p className="font-extrabold text-[#0B3B8C]">{r.stock_filled}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-amber-700">Kosong (Laku)</p>
                    <p className="font-extrabold text-amber-700">{r.stock_empty}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span>
                    Terjual: <strong className="text-emerald-700">{r.total_sold}</strong> • Di warung:{' '}
                    <strong>{Number(r.stock_filled || 0) + Number(r.stock_empty || 0)}</strong>
                  </span>
                  <span className={Number(r.receivable_balance) > 0 ? 'font-bold text-rose-600' : 'text-slate-500'}>
                    Piutang: {formatRupiah(r.receivable_balance)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => openTxModal(r, 'titip')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-100 text-[#0B3B8C]"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Catat
                  </button>
                  {isOwner && (
                    <>
                      <button type="button" onClick={() => openEditWarung(r)} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700">
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDeleteWarung(r)} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-600">
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          />
          <Pagination page={page} totalPages={pagination.totalPages} total={pagination.total} limit={limit} onPageChange={setPage} onLimitChange={(l) => { setLimit(l); setPage(1); }} />
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
          <DataTable columns={txColumns} data={txRows} loading={txLoading} error={txError} onRetry={loadTransactions} />
          <Pagination page={txPage} totalPages={txPagination.totalPages} total={txPagination.total} limit={txLimit} onPageChange={setTxPage} onLimitChange={(l) => { setTxLimit(l); setTxPage(1); }} />
        </div>
      )}

      {/* Modal Tambah / Edit Warung (Owner) */}
      <Modal
        open={warungModal}
        onClose={() => setWarungModal(false)}
        title={editingId ? 'Edit Mitra Warung' : 'Tambah Mitra Warung'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveWarung} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Warung *</label>
              <input type="text" value={warungForm.name} onChange={(e) => setWarungForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Pemilik</label>
              <input type="text" value={warungForm.owner_name} onChange={(e) => setWarungForm((f) => ({ ...f, owner_name: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">No. HP / WA</label>
              <input type="text" value={warungForm.phone} onChange={(e) => setWarungForm((f) => ({ ...f, phone: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Harga Khusus Warung (Rp/Galon)</label>
              <input type="number" min="0" value={warungForm.price_per_gallon} onChange={(e) => setWarungForm((f) => ({ ...f, price_per_gallon: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Alamat Warung</label>
            <input type="text" value={warungForm.address} onChange={(e) => setWarungForm((f) => ({ ...f, address: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
          </div>

          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-sky-900">Titik Lokasi GPS Warung</span>
                <p className="text-[11px] text-sky-700">
                  Klik peta atau geser marker jika titik kurang sesuai
                  {gpsAccuracy !== null && ` • Akurasi: ±${gpsAccuracy}m`}
                </p>
              </div>
              <button
                type="button"
                disabled={detectingGps}
                onClick={detectWarungGps}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg disabled:opacity-60 shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" />
                {detectingGps ? 'Mengunci GPS...' : 'Ambil GPS Presisi'}
              </button>
            </div>
            <DepotLocationMap
              latitude={warungForm.latitude}
              longitude={warungForm.longitude}
              showRadius={false}
              editable
              height="220px"
              onChange={({ latitude, longitude }) => setWarungForm((f) => ({ ...f, latitude, longitude }))}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
                <input
                  type="number"
                  step="0.0000001"
                  value={warungForm.latitude}
                  onChange={(e) => setWarungForm((f) => ({ ...f, latitude: e.target.value }))}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
                <input
                  type="number"
                  step="0.0000001"
                  value={warungForm.longitude}
                  onChange={(e) => setWarungForm((f) => ({ ...f, longitude: e.target.value }))}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWarungModal(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">{saving ? 'Menyimpan...' : 'Simpan Warung'}</button>
          </div>
        </form>
      </Modal>

      {/* Modal Catat Transaksi Warung */}
      <Modal
        open={!!txModal}
        onClose={() => setTxModal(null)}
        title={`Transaksi: ${txModal?.name || ''}`}
        subtitle={`Stok Isi: ${txModal?.stock_filled || 0} • Kosong: ${txModal?.stock_empty || 0} • Piutang: ${formatRupiah(txModal?.receivable_balance || 0)}`}
      >
        <form onSubmit={handleTxSubmit} className="space-y-4">
          <SelectField
            label="Jenis Transaksi"
            options={TX_TYPE_OPTIONS}
            value={txForm.type}
            onChange={(v) => setTxForm((f) => ({ ...f, type: v }))}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {txForm.type !== 'bayar' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jumlah Galon *</label>
                <input
                  type="number"
                  min="1"
                  value={txForm.quantity}
                  onChange={(e) => setTxForm((f) => ({ ...f, quantity: e.target.value }))}
                  className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                  required
                />
              </div>
            )}
            {(txForm.type === 'jual' || txForm.type === 'bayar') && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  {txForm.type === 'jual' ? 'Uang Disetor Sekarang (Rp)' : 'Nominal Pembayaran (Rp) *'}
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={txForm.paid_amount}
                  onChange={(e) => setTxForm((f) => ({ ...f, paid_amount: e.target.value }))}
                  className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
                  required={txForm.type === 'bayar'}
                />
              </div>
            )}
            <DatePickerField label="Tanggal" value={txForm.transaction_date} onChange={(v) => setTxForm((f) => ({ ...f, transaction_date: v }))} required />
          </div>

          {txForm.type === 'jual' && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs flex justify-between">
              <span>Total Tagihan ({txForm.quantity || 0} × {formatRupiah(txModal?.price_per_gallon)}):</span>
              <strong className="text-[#0B3B8C]">{formatRupiah((Number(txForm.quantity) || 0) * Number(txModal?.price_per_gallon || 5000))}</strong>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan</label>
            <input type="text" value={txForm.notes} onChange={(e) => setTxForm((f) => ({ ...f, notes: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModal(null)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">{saving ? 'Menyimpan...' : 'Simpan Transaksi'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
