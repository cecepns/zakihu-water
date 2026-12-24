const VARIANT_MAP = {
  selesai: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  hadir: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  normal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  masuk: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  setoran: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  terlambat: 'bg-amber-50 text-amber-700 border-amber-200',
  diedit: 'bg-amber-50 text-amber-700 border-amber-200',
  perlu_servis: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  izin: 'bg-sky-50 text-sky-700 border-sky-200',
  koreksi: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  dalam_perawatan: 'bg-sky-50 text-sky-700 border-sky-200',
  dibatalkan: 'bg-rose-50 text-rose-700 border-rose-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  keluar: 'bg-rose-50 text-rose-700 border-rose-200',
  penarikan: 'bg-rose-50 text-rose-700 border-rose-200',
  alpha: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ status, label }) {
  const key = String(status || '').toLowerCase();
  const classes = VARIANT_MAP[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${classes}`}>
      {label || status}
    </span>
  );
}
