import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function DataTable({
  columns,
  data = [],
  loading = false,
  error = '',
  onRetry,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Data yang Anda cari belum tersedia.',
  renderMobileCard = null,
}) {
  if (loading) {
    return (
      <div className="space-y-3 py-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-slate-800">Gagal Memuat Data</p>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Coba Lagi
          </button>
        )}
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="p-3 rounded-2xl bg-slate-100 text-slate-400 mb-3">
          <Inbox className="w-7 h-7" />
        </div>
        <p className="text-sm font-semibold text-slate-800">{emptyTitle}</p>
        <p className="text-xs text-slate-500 mt-1">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <>
      {renderMobileCard && (
        <div className="md:hidden space-y-3">
          {data.map((row, idx) => (
            <div key={row.id || idx}>{renderMobileCard(row, idx)}</div>
          ))}
        </div>
      )}

      <div className={`${renderMobileCard ? 'hidden md:block' : ''} overflow-x-auto -mx-4 sm:mx-0`}>
        <div className="inline-block min-w-full align-middle">
          <table className="min-w-full divide-y divide-slate-100">
            <thead>
              <tr className="bg-slate-50/80">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap ${
                      col.className || ''
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {data.map((row, idx) => (
                <tr key={row.id || idx} className="hover:bg-slate-50/70 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3 text-sm text-slate-700 whitespace-nowrap ${col.cellClassName || ''}`}>
                      {col.render ? col.render(row, idx) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
