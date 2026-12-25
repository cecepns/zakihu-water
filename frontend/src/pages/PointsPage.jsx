import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Award, Gift, Plus, Trash2, Settings, Star, BellRing, RotateCcw } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { formatDateTime, formatNumber } from '@/utils/format';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { DataTable } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { SelectField } from '@/components/ui/SelectField';
import { DateRangePickerField } from '@/components/ui/DatePickerField';
import { Modal } from '@/components/ui/Modal';
import { confirmToast } from '@/components/ui/confirmToast';
import { StatusBadge } from '@/components/ui/StatusBadge';

const LOG_TYPE_OPTIONS = [
  { value: 'earn', label: 'Perolehan Poin (+)' },
  { value: 'redeem', label: 'Penukaran Hadiah (-)' },
  { value: 'adjust', label: 'Koreksi Poin' },
];

const LEVEL_STYLES = {
  Bronze: 'from-amber-50 to-orange-50 border-amber-200 text-amber-800',
  Silver: 'from-slate-50 to-gray-100 border-slate-300 text-slate-800',
  Gold: 'from-yellow-50 to-amber-100 border-yellow-300 text-yellow-900',
  Platinum: 'from-sky-50 to-indigo-100 border-sky-300 text-[#0B3B8C]',
};

const MEMBER_TYPE_OPTIONS = [
  { value: 'warung', label: 'Mitra Warung' },
  { value: 'customer', label: 'Pelanggan Ecer (Depo)' },
];

const LIMIT_BADGE = {
  red: {
    dot: 'bg-rose-500 animate-ping',
    solidDot: 'bg-rose-600',
    pill: 'bg-rose-100 text-rose-800 border-rose-300',
    bar: 'bg-rose-500',
    label: 'Limit Tercapai!',
  },
  yellow: {
    dot: 'bg-amber-400',
    solidDot: 'bg-amber-500',
    pill: 'bg-amber-100 text-amber-800 border-amber-300',
    bar: 'bg-amber-500',
    label: 'Mendekati Limit',
  },
  green: {
    dot: 'bg-emerald-500',
    solidDot: 'bg-emerald-500',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    bar: 'bg-emerald-500',
    label: 'Aman',
  },
};

export function PointsPage() {
  const { isOwner } = useAuth();
  const [activeTab, setActiveTab] = useState('poin'); // 'poin' | 'hadiah' | 'riwayat' | 'pengaturan'
  const [memberView, setMemberView] = useState('all'); // 'all' | 'warung' | 'customer'
  const [overview, setOverview] = useState({ settings: null, rewards: [], warungs: [], customers: [] });
  const [loading, setLoading] = useState(true);

  // Redeem Modal
  const [redeemModal, setRedeemModal] = useState(null); // reward
  const [redeemType, setRedeemType] = useState('warung');
  const [redeemTarget, setRedeemTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  // Reward CRUD Modal (Owner)
  const [rewardModal, setRewardModal] = useState(false);
  const [rewardForm, setRewardForm] = useState({ name: '', description: '', points_required: 1000 });

  // Settings Form (Owner)
  const [settingsForm, setSettingsForm] = useState(null);

  // Logs Tab
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [warungFilter, setWarungFilter] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.POINTS.OVERVIEW);
      setOverview(res.data || { settings: null, rewards: [], warungs: [], customers: [] });
      if (res.data?.settings) setSettingsForm(res.data.settings);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError('');
    try {
      const res = await request.get(API_ENDPOINTS.POINTS.LOGS, {
        page,
        limit,
        search: debouncedSearch,
        warung_id: warungFilter?.value || '',
        type: typeFilter,
        start_date: startDate,
        end_date: endDate,
      });
      setLogs(res.data || []);
      setPagination(res.pagination || { total: 0, totalPages: 1 });
    } catch (err) {
      setLogsError(getErrorMessage(err));
    } finally {
      setLogsLoading(false);
    }
  }, [page, limit, debouncedSearch, warungFilter, typeFilter, startDate, endDate]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'riwayat') loadLogs();
  }, [activeTab, loadLogs]);

  const loadWarungOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.WARUNGS.LIST, { search: inputValue, limit: 20 });
      return (res.data || []).map((w) => ({
        value: w.id,
        label: `${w.name} (${formatNumber(w.points_balance)} poin)`,
      }));
    } catch {
      return [];
    }
  };

  const loadCustomerOptions = async (inputValue) => {
    try {
      const res = await request.get(API_ENDPOINTS.CUSTOMERS.LIST, { search: inputValue, limit: 20 });
      return (res.data || [])
        .filter((c) => c.id !== 1)
        .map((c) => ({
          value: c.id,
          label: `${c.name} (${formatNumber(c.points_balance || 0)} poin)`,
        }));
    } catch {
      return [];
    }
  };

  const handleRedeem = async (e) => {
    e.preventDefault();
    if (!redeemTarget?.value) {
      toast.error(`Pilih ${redeemType === 'warung' ? 'warung' : 'pelanggan'} yang menukar poin`);
      return;
    }
    setSaving(true);
    try {
      const res = await request.post(API_ENDPOINTS.POINTS.REDEEM, {
        warung_id: redeemType === 'warung' ? redeemTarget.value : null,
        customer_id: redeemType === 'customer' ? redeemTarget.value : null,
        reward_id: redeemModal.id,
      });
      toast.success(res.message);
      setRedeemModal(null);
      setRedeemTarget(null);
      loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDirectCashback = (member) => {
    confirmToast({
      title: 'Beri Cashback & Reset Poin?',
      message: `${member.name} memiliki ${formatNumber(member.points_balance)} poin. Setelah cashback diberikan, poin akan otomatis direset ke 0 (mulai dari awal).`,
      confirmText: 'Ya, Beri Cashback & Reset',
      onConfirm: async () => {
        try {
          const isWarung = member.memberType === 'Mitra Warung';
          const res = await request.post(API_ENDPOINTS.POINTS.REDEEM, {
            warung_id: isWarung ? member.id : null,
            customer_id: !isWarung ? member.id : null,
            cashback_mode: true,
          });
          toast.success(res.message);
          loadOverview();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleCreateReward = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.post(API_ENDPOINTS.POINTS.REWARDS, rewardForm);
      toast.success('Hadiah baru ditambahkan');
      setRewardModal(false);
      setRewardForm({ name: '', description: '', points_required: 1000 });
      loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReward = (r) => {
    confirmToast({
      title: 'Hapus Hadiah?',
      message: `Hadiah "${r.name}" akan dihapus dari katalog.`,
      onConfirm: async () => {
        try {
          await request.delete(API_ENDPOINTS.POINTS.REWARD_DETAIL(r.id));
          toast.success('Hadiah dihapus');
          loadOverview();
        } catch (err) {
          toast.error(getErrorMessage(err));
        }
      },
    });
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request.put(API_ENDPOINTS.POINTS.SETTINGS, settingsForm);
      toast.success('Pengaturan poin & promo disimpan');
      loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const logColumns = [
    { key: 'created_at', label: 'Waktu', render: (r) => <span className="text-xs text-slate-600">{formatDateTime(r.created_at)}</span> },
    {
      key: 'member_name',
      label: 'Penerima Poin',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-900">{r.member_name || r.warung_name || '-'}</p>
          <span className="text-[11px] text-slate-500">{r.member_type || 'Warung'}</span>
        </div>
      ),
    },
    { key: 'type', label: 'Tipe', render: (r) => <StatusBadge status={r.type === 'earn' ? 'hadir' : r.type === 'redeem' ? 'terlambat' : 'koreksi'} label={r.type.toUpperCase()} /> },
    {
      key: 'points',
      label: 'Poin',
      render: (r) => (
        <span className={`font-extrabold ${r.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
          {r.points >= 0 ? `+${r.points}` : r.points}
        </span>
      ),
    },
    { key: 'description', label: 'Keterangan' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0B3B8C] flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            Zakihu Reward Points
          </h2>
          <p className="text-xs text-slate-500">
            Sistem poin ({overview.settings?.points_per_gallon || 10} poin / galon • Limit Cashback: {formatNumber(overview.settings?.point_limit || 1000)} poin • Promo: {overview.settings?.promo_name || 'Reguler'} ×{overview.settings?.promo_multiplier || 1})
          </p>
        </div>
        {isOwner && activeTab === 'hadiah' && (
          <button
            type="button"
            onClick={() => setRewardModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#0B3B8C] to-[#0284C7] text-white text-xs font-semibold rounded-xl shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tambah Hadiah
          </button>
        )}
      </div>

      {/* Alarm Banner if any Warung or Customer reached point_limit */}
      {[...(overview.warungs || []), ...(overview.customers || [])].some((m) => m.limitStatus === 'red') && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-rose-900 shadow-xs">
          <div className="p-2 rounded-xl bg-rose-600 text-white animate-pulse shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div className="text-xs">
            <p className="font-extrabold text-sm">Alarm Limit Poin Tercapai!</p>
            <p className="text-rose-700 mt-0.5">
              Ada{' '}
              <strong>
                {[...(overview.warungs || []), ...(overview.customers || [])].filter((m) => m.limitStatus === 'red').length} mitra/pelanggan
              </strong>{' '}
              bertanda <strong>Merah</strong> yang sudah mencapai batas {formatNumber(overview.settings?.point_limit || 1000)} poin dan siap diberikan Cashback / Hadiah.
            </p>
          </div>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className={`grid ${isOwner ? 'grid-cols-2 sm:inline-flex' : 'grid-cols-3 sm:inline-flex'} p-1 bg-slate-200/70 rounded-2xl gap-1`}>
        {[
          { id: 'poin', label: 'Poin & Level' },
          { id: 'hadiah', label: 'Tukar Hadiah' },
          { id: 'riwayat', label: 'Riwayat Poin' },
          ...(isOwner ? [{ id: 'pengaturan', label: 'Pengaturan' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-center truncate ${
              activeTab === t.id ? 'bg-white text-[#0B3B8C] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'poin' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 sm:inline-flex p-1 bg-slate-100 rounded-xl gap-1">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'warung', label: `Warung (${overview.warungs?.length || 0})` },
              { id: 'customer', label: `Ecer (${overview.customers?.length || 0})` },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setMemberView(v.id)}
                className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all text-center truncate ${
                  memberView === v.id ? 'bg-white text-[#0B3B8C] shadow-xs' : 'text-slate-600'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              <div className="h-40 bg-white rounded-2xl animate-pulse col-span-full" />
            ) : (
              [
                ...(memberView !== 'customer'
                  ? (overview.warungs || []).map((w) => ({ ...w, memberType: 'Mitra Warung', sub: w.owner_name || '-' }))
                  : []),
                ...(memberView !== 'warung'
                  ? (overview.customers || []).map((c) => ({ ...c, memberType: 'Pelanggan Ecer', sub: c.phone || 'Belanja di Depo' }))
                  : []),
              ].map((m) => {
                const limitVal = Number(overview.settings?.point_limit || 1000);
                const limitPct = Math.min(100, Math.round((m.points_balance / limitVal) * 100));
                const badge = LIMIT_BADGE[m.limitStatus || 'green'];
                return (
                  <div key={`${m.memberType}-${m.id}`} className={`rounded-2xl p-5 border bg-gradient-to-br ${LEVEL_STYLES[m.level] || LEVEL_STYLES.Bronze} shadow-xs flex flex-col justify-between`}>
                    <div>
                      <div className="flex items-start justify-between mb-3 gap-2">
                        <div>
                          <span className="inline-block text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-white/70 text-slate-700 mb-1">
                            {m.memberType} • {m.level}
                          </span>
                          <h3 className="font-extrabold text-base text-slate-900">{m.name}</h3>
                          <p className="text-xs opacity-80">{m.sub}</p>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0 ${badge.pill}`}>
                          <span className="relative flex h-2.5 w-2.5">
                            {m.limitStatus === 'red' && (
                              <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${badge.dot}`} />
                            )}
                            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${badge.solidDot}`} />
                          </span>
                          {badge.label}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-1.5 mb-2">
                        <Star className="w-5 h-5 text-amber-500 fill-amber-400 self-center" />
                        <span className="text-2xl font-extrabold text-slate-900">{formatNumber(m.points_balance)}</span>
                        <span className="text-xs font-semibold text-slate-600">/ {formatNumber(limitVal)} poin</span>
                      </div>
                      <div className="w-full h-2.5 bg-white/70 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${badge.bar}`} style={{ width: `${limitPct}%` }} />
                      </div>
                    </div>

                    {m.limitStatus === 'red' && (
                      <button
                        type="button"
                        onClick={() => handleDirectCashback(m)}
                        className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Beri Cashback &amp; Reset Poin ke 0
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'hadiah' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {overview.rewards.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs flex flex-col justify-between">
              <div>
                <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                  <Gift className="w-6 h-6" />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{r.name}</h4>
                <p className="text-xs text-slate-500 mt-1">{r.description || '-'}</p>
                <p className="text-base font-extrabold text-[#0B3B8C] mt-3">{formatNumber(r.points_required)} Poin</p>
              </div>
              <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setRedeemModal(r);
                    setRedeemType('warung');
                    setRedeemTarget(null);
                  }}
                  className="flex-1 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl"
                >
                  Tukar Poin
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleDeleteReward(r)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'riwayat' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Cari warung / hadiah..." />
            <SelectField loadOptions={loadWarungOptions} value={warungFilter} onChange={(opt) => { setWarungFilter(opt); setPage(1); }} placeholder="Filter Warung..." isClearable />
            <SelectField options={LOG_TYPE_OPTIONS} value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }} placeholder="Semua Tipe" isClearable />
            <DateRangePickerField
              startDate={startDate}
              endDate={endDate}
              onChange={({ startDate: s, endDate: e }) => { setStartDate(s); setEndDate(e); setPage(1); }}
              placeholder="Rentang tanggal"
            />
          </div>
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-xs">
            <DataTable columns={logColumns} data={logs} loading={logsLoading} error={logsError} onRetry={loadLogs} />
            <Pagination page={page} totalPages={pagination.totalPages} total={pagination.total} limit={limit} onPageChange={setPage} onLimitChange={(l) => { setLimit(l); setPage(1); }} />
          </div>
        </div>
      )}

      {activeTab === 'pengaturan' && isOwner && settingsForm && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-100 shadow-xs max-w-2xl space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-4 h-4 text-brand-600" />
            Pengaturan Nilai Poin, Promo &amp; Level Warung
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Poin per Galon Terjual</label>
              <input type="number" min="1" value={settingsForm.points_per_gallon} onChange={(e) => setSettingsForm((s) => ({ ...s, points_per_gallon: Number(e.target.value) }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Batas Limit Poin (Alarm Cashback)</label>
              <input type="number" min="10" value={settingsForm.point_limit || 1000} onChange={(e) => setSettingsForm((s) => ({ ...s, point_limit: Number(e.target.value) }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Promo Multiplier (1 = Normal, 2 = 2x)</label>
              <input type="number" step="0.5" min="1" value={settingsForm.promo_multiplier} onChange={(e) => setSettingsForm((s) => ({ ...s, promo_multiplier: e.target.value }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Promo</label>
              <input type="text" value={settingsForm.promo_name || ''} onChange={(e) => setSettingsForm((s) => ({ ...s, promo_name: e.target.value }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Min. Silver</label>
              <input type="number" value={settingsForm.silver_min} onChange={(e) => setSettingsForm((s) => ({ ...s, silver_min: Number(e.target.value) }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Min. Gold</label>
              <input type="number" value={settingsForm.gold_min} onChange={(e) => setSettingsForm((s) => ({ ...s, gold_min: Number(e.target.value) }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Min. Platinum</label>
              <input type="number" value={settingsForm.platinum_min} onChange={(e) => setSettingsForm((s) => ({ ...s, platinum_min: Number(e.target.value) }))} className="w-full h-[42px] px-3 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <button type="submit" disabled={saving} className="px-6 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold rounded-xl">
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Poin'}
          </button>
        </form>
      )}

      {/* Modal Tukar Hadiah */}
      <Modal open={!!redeemModal} onClose={() => setRedeemModal(null)} title={`Tukar Hadiah: ${redeemModal?.name || ''}`}>
        <form onSubmit={handleRedeem} className="space-y-4">
          <p className="text-xs text-slate-600">
            Dibutuhkan <strong>{formatNumber(redeemModal?.points_required)} poin</strong>. Pilih penerima yang menukarkan poin:
          </p>
          <SelectField
            label="Tipe Penerima"
            options={MEMBER_TYPE_OPTIONS}
            value={redeemType}
            onChange={(v) => {
              setRedeemType(v || 'warung');
              setRedeemTarget(null);
            }}
            required
          />
          <SelectField
            key={redeemType}
            label={redeemType === 'warung' ? 'Pilih Warung' : 'Pilih Pelanggan Ecer'}
            loadOptions={redeemType === 'warung' ? loadWarungOptions : loadCustomerOptions}
            value={redeemTarget}
            onChange={setRedeemTarget}
            placeholder={redeemType === 'warung' ? 'Cari nama warung...' : 'Cari nama pelanggan...'}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRedeemModal(null)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">{saving ? 'Memproses...' : 'Tukar Sekarang'}</button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah Hadiah */}
      <Modal open={rewardModal} onClose={() => setRewardModal(false)} title="Tambah Hadiah Poin Baru">
        <form onSubmit={handleCreateReward} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Hadiah *</label>
            <input type="text" value={rewardForm.name} onChange={(e) => setRewardForm((f) => ({ ...f, name: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Poin Dibutuhkan *</label>
            <input type="number" min="1" value={rewardForm.points_required} onChange={(e) => setRewardForm((f) => ({ ...f, points_required: Number(e.target.value) }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" required />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Deskripsi</label>
            <input type="text" value={rewardForm.description} onChange={(e) => setRewardForm((f) => ({ ...f, description: e.target.value }))} className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRewardModal(false)} className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-600 rounded-xl">Simpan Hadiah</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
