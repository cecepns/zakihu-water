import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, ShoppingCart } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDate, formatRupiah, toYMD } from '@/utils/format';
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

const WATER_OPTIONS = [
  { value: 'RO', label: 'Air RO (Rp 5.000)' },
  { value: 'Alkaline', label: 'Air Alkaline (Rp 7.000)' },
];

const PAYMENT_OPTIONS = [
  { value: 'tunai', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer' },
];

const TX_TYPE_OPTIONS = [
  { value: 'ambil_di_depo', label: 'Ambil di Depo' },
  { value: 'antar_pelanggan', label: 'Antar Pelanggan' },
];

const STATUS_OPTIONS = [
  { value: 'selesai', label: 'Selesai' },
  { value: 'diedit', label: 'Diedit' },
  { value: 'dibatalkan', label: 'Dibatalkan' },
];

const INITIAL_FORM = {
  customerOption: { value: 1, label: 'Pelanggan Umum' },
  customer_name: 'Pelanggan Umum',
  water_type: 'RO',
  quantity: 1,
  price_per_gallon: 5000,
  payment_method: 'tunai',
  transaction_type: 'ambil_di_depo',
  sale_date: toYMD(new Date()),
  notes: '',
};

export function SalesPage() {
  const { isOwner } = useAuth();
  const [prices, setPrices] = useState({ ro: 5000, alkaline: 7000 });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [filters, setFilters] = useState({ payment_method: '', transaction_type: '', status: '', start_date: '', end_date: '' });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadSales = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await request.get(API_ENDPOINTS.SALES.LIST, {
        page,
        limit,
        search: debouncedSearch,
        ...filters,
      });
      setRows(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, filters]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  useEffect(() => {
    request
      .get(API_ENDPOINTS.SETTINGS)
      .then((res) => {
        if (res.data) {
          setPrices({
            ro: Number(res.data.default_ro_price || 5000),
            alkaline: Number(res.data.default_alkaline_price || 7000),
          });
        }
      })
      .catch(() => {});
  }, []);

  // API-connected searchable customer dropdown
  const loadCustomerOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.CUSTOMERS.LIST, { search: inputValue, limit: 20 });
      return (res.data || []).map((c) => ({
        value: c.id,
        label: c.phone && c.phone !== '-' ? `${c.name} (${c.phone})` : c.name,
        rawName: c.name,
      }));
    } catch {
      return [];
    }
  };

  const handleCreateCustomer = async (inputName) => {
    const cleanName = String(inputName || '').trim();
    if (!cleanName) return;
    try {
      const res = await request.post(API_ENDPOINTS.CUSTOMERS.CREATE, { name: cleanName });
      const created = res.data;
      const newOption = { value: created.id, label: created.name, rawName: created.name };
      setForm((f) => ({
        ...f,
        customerOption: newOption,
        customer_name: created.name,
      }));
      toast.success(`Pelanggan "${created.name}" ditambahkan`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...INITIAL_FORM, price_per_gallon: prices.ro, sale_date: toYMD(new Date()) });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditingId(row.id);
    setForm({
      customerOption: row.customer_id ? { value: row.customer_id, label: row.customer_name, rawName: row.customer_name } : null,
      customer_name: row.customer_name,
      water_type: row.water_type,
      quantity: row.quantity,
      price_per_gallon: Number(row.price_per_gallon),
      payment_method: row.payment_method,
      transaction_type: row.transaction_type,
      sale_date: toYMD(row.sale_date),
      notes: row.notes || '',
    });
    setModalOpen(true);
  };

  const handleWaterTypeChange = (val) => {
    setForm((f) => ({
      ...f,
      water_type: val,
      price_per_gallon: val === 'Alkaline' ? prices.alkaline : prices.ro,
    }));
  };

  const waterOptions = [
    { value: 'RO', label: `Air RO (${formatRupiah(prices.ro)})` },
    { value: 'Alkaline', label: `Air Alkaline (${formatRupiah(prices.alkaline)})` },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.quantity || Number(form.quantity) <= 0) {
      toast.error('Jumlah galon minimal 1');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        customer_id: form.customerOption?.value || null,
        customer_name: form.customerOption?.rawName || form.customer_name || 'Pelanggan Umum',
        water_type: form.water_type,
        quantity: Number(form.quantity),
        price_per_gallon: Number(form.price_per_gallon),
        payment_method: form.payment_method,
        transaction_type: form.transaction_type,
        sale_date: form.sale_date,
        notes: form.notes,
      };
      if (editingId) {
        await request.put(API_ENDPOINTS.SALES.UPDATE(editingId), payload);
        toast.success('Transaksi berhasil diperbarui');
      } else {
        const res = await request.post(API_ENDPOINTS.SALES.CREATE, payload);
        toast.success(res.message || 'Transaksi penjualan berhasil disimpan');
      }
      setModalOpen(false);
      loadSales();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCancelSale = (row) => {
    confirmToast({
      title: isOwner ? 'Hapus Transaksi Permanen?' : 'Batalkan Transaksi?',
      message: isOwner
        ? `Transaksi ${row.invoice_no} (${row.quantity} galon) akan dihapus permanen dari database.`
        : `Transaksi ${row.invoice_no} (${row.quantity} galon) akan dibatalkan dan dicatat di pengawasan.`,
      confirmText: isOwner ? 'Ya, Hapus' : 'Ya, Batalkan',
      onConfirm: async () => {
        try {
          const res = await request.delete(API_ENDPOINTS.SALES.DELETE(row.id));
          toast.success(res.message || (isOwner ? 'Transaksi dihapus' : 'Transaksi dibatalkan'));
          loadSales();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const columns = [
    {
      key: 'invoice_no',
      label: 'Invoice & Tanggal',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.invoice_no}</p>
          <p className="text-xs text-slate-500">{formatDate(r.sale_date)}</p>
        </div>
      ),
    },
    {
      key: 'customer_name',
      label: 'Pelanggan',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800">{r.customer_name}</p>
          <p className="text-xs text-slate-500">
            {r.transaction_type === 'antar_pelanggan' ? 'Antar Pelanggan' : 'Ambil di Depo'}
          </p>
        </div>
      ),
    },
    {
      key: 'quantity',
      label: 'Galon',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.quantity} Galon</p>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700">
            {r.water_type}
          </span>
        </div>
      ),
    },
    {
      key: 'total_amount',
      label: 'Total & Bayar',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{formatRupiah(r.total_amount)}</p>
          <p className="text-xs text-slate-500 capitalize">{r.payment_method}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (r) =>
        r.status !== 'dibatalkan' || isOwner ? (
          <div className="flex items-center gap-1.5">
            {r.status !== 'dibatalkan' && (
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-sky-50"
                title="Edit"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCancelSale(r)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
              title={isOwner ? 'Hapus Permanen' : 'Batalkan'}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-brand-600" />
            Penjualan Galon
          </h2>
          <p className="text-xs text-slate-500">Catat transaksi galon RO & Alkaline harian</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Input Penjualan
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Cari invoice / pelanggan..."
        />
        <SelectField
          options={PAYMENT_OPTIONS}
          value={filters.payment_method}
          onChange={(v) => {
            setFilters((f) => ({ ...f, payment_method: v }));
            setPage(1);
          }}
          placeholder="Semua Pembayaran"
          isClearable
        />
        <SelectField
          options={TX_TYPE_OPTIONS}
          value={filters.transaction_type}
          onChange={(v) => {
            setFilters((f) => ({ ...f, transaction_type: v }));
            setPage(1);
          }}
          placeholder="Semua Jenis"
          isClearable
        />
        <SelectField
          options={STATUS_OPTIONS}
          value={filters.status}
          onChange={(v) => {
            setFilters((f) => ({ ...f, status: v }));
            setPage(1);
          }}
          placeholder="Semua Status"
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

      {/* Table (Desktop) & Card List (Mobile) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
        <DataTable
          columns={columns}
          data={rows}
          loading={loading}
          error={error}
          onRetry={loadSales}
          renderMobileCard={(r) => (
            <div className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-[#0B3B8C]">{r.invoice_no}</p>
                  <p className="text-sm font-bold text-slate-900">{r.customer_name}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatDate(r.sale_date)} • {r.transaction_type === 'antar_pelanggan' ? 'Antar Pelanggan' : 'Ambil di Depo'}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-100 text-[#0B3B8C]">
                    {r.quantity} Galon {r.water_type}
                  </span>
                  <span className="text-[11px] text-slate-500 capitalize">{r.payment_method}</span>
                </div>
                <p className="text-sm font-extrabold text-slate-900">{formatRupiah(r.total_amount)}</p>
              </div>

              {(r.status !== 'dibatalkan' || isOwner) && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  {r.status !== 'dibatalkan' && (
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCancelSale(r)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {isOwner ? 'Hapus' : 'Batalkan'}
                  </button>
                </div>
              )}
            </div>
          )}
        />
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Transaksi Penjualan' : 'Input Penjualan Baru'}
        subtitle="Stok galon & kas masuk otomatis diperbarui"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            label="Pelanggan"
            loadOptions={loadCustomerOptions}
            onCreateOption={handleCreateCustomer}
            formatCreateLabel={(val) => `+ Tambah pelanggan "${val}"`}
            value={form.customerOption}
            onChange={(opt) =>
              setForm((f) => ({
                ...f,
                customerOption: opt,
                customer_name: opt?.rawName || 'Pelanggan Umum',
              }))
            }
            placeholder="Ketik nama pelanggan..."
            isClearable
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Jenis Air"
              options={waterOptions}
              value={form.water_type}
              onChange={handleWaterTypeChange}
              required
            />
            <DatePickerField
              label="Tanggal Transaksi"
              value={form.sale_date}
              onChange={(v) => setForm((f) => ({ ...f, sale_date: v }))}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Jumlah Galon *</label>
              <input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Harga per Galon *</label>
              <input
                type="number"
                min="0"
                value={form.price_per_gallon}
                onChange={(e) => setForm((f) => ({ ...f, price_per_gallon: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Metode Pembayaran"
              options={PAYMENT_OPTIONS}
              value={form.payment_method}
              onChange={(v) => setForm((f) => ({ ...f, payment_method: v }))}
              required
            />
            <SelectField
              label="Jenis Transaksi"
              options={TX_TYPE_OPTIONS}
              value={form.transaction_type}
              onChange={(v) => setForm((f) => ({ ...f, transaction_type: v }))}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Catatan (Opsional)</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Contoh: Antar ke blok B"
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-800">Total Tagihan</span>
            <span className="text-lg font-extrabold text-brand-700">
              {formatRupiah((Number(form.quantity) || 0) * (Number(form.price_per_gallon) || 0))}
            </span>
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
              {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
