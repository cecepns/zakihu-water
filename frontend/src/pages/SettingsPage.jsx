import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Settings, Save, Tag, Target, Building2 } from 'lucide-react';
import { request, getErrorMessage } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';

export function SettingsPage() {
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    request
      .get(API_ENDPOINTS.SETTINGS)
      .then((res) => setForm(res.data))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await request.put(API_ENDPOINTS.SETTINGS, {
        depot_name: form.depot_name,
        address: form.address,
        default_ro_price: Number(form.default_ro_price || 0),
        default_alkaline_price: Number(form.default_alkaline_price || 0),
        daily_sales_target: Number(form.daily_sales_target || 0),
        monthly_revenue_target: Number(form.monthly_revenue_target || 0),
        branch_savings_target: Number(form.branch_savings_target || 0),
      });
      setForm(res.data);
      toast.success('Pengaturan harga & target berhasil disimpan');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) {
    return <div className="h-64 bg-white rounded-2xl border border-slate-100 animate-pulse" />;
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-brand-600" />
          Pengaturan Harga & Depo
        </h2>
        <p className="text-xs text-slate-500">Atur harga default galon RO/Alkaline, identitas depo, dan target omzet</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Tag className="w-4 h-4 text-brand-600" />
            Manajemen Harga Galon Default
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Harga Air RO (Rp / Galon)</label>
              <input
                type="number"
                min="0"
                value={form.default_ro_price}
                onChange={(e) => setForm((f) => ({ ...f, default_ro_price: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Harga Air Alkaline (Rp / Galon)</label>
              <input
                type="number"
                min="0"
                value={form.default_alkaline_price}
                onChange={(e) => setForm((f) => ({ ...f, default_alkaline_price: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600"
                required
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Target className="w-4 h-4 text-brand-600" />
            Target Penjualan & Tabungan Cabang
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Target Harian (Galon)</label>
              <input
                type="number"
                min="1"
                value={form.daily_sales_target}
                onChange={(e) => setForm((f) => ({ ...f, daily_sales_target: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Target Omzet Bulanan (Rp)</label>
              <input
                type="number"
                min="0"
                value={form.monthly_revenue_target}
                onChange={(e) => setForm((f) => ({ ...f, monthly_revenue_target: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Target Tabungan Cabang (Rp)</label>
              <input
                type="number"
                min="0"
                value={form.branch_savings_target}
                onChange={(e) => setForm((f) => ({ ...f, branch_savings_target: e.target.value }))}
                className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-brand-600" />
            Profil Depo
          </h3>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Nama Depo</label>
            <input
              type="text"
              value={form.depot_name || ''}
              onChange={(e) => setForm((f) => ({ ...f, depot_name: e.target.value }))}
              className="w-full h-[42px] px-3.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Alamat Lengkap</label>
            <textarea
              rows="2"
              value={form.address || ''}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full p-3 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold rounded-xl shadow-sm disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </form>
    </div>
  );
}
