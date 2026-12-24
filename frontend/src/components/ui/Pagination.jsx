import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SelectField } from '@/components/ui/SelectField';

const LIMIT_OPTIONS = [
  { value: 10, label: '10 / hal' },
  { value: 25, label: '25 / hal' },
  { value: 50, label: '50 / hal' },
  { value: 100, label: '100 / hal' },
];

export function Pagination({ page, totalPages, total, limit, onPageChange, onLimitChange }) {
  const getPages = () => {
    const pages = [];
    const maxButtons = 5;
    let start = Math.max(1, page - Math.floor(maxButtons / 2));
    let end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span>
          Total <strong className="text-slate-700">{total}</strong> data • Hal{' '}
          <strong className="text-slate-700">{page}</strong> dari {totalPages}
        </span>
        {onLimitChange && (
          <div className="w-28">
            <SelectField
              options={LIMIT_OPTIONS}
              value={limit}
              onChange={(val) => onLimitChange(val || 10)}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>

        {getPages().map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`min-w-[32px] h-8 px-2 text-xs font-semibold rounded-lg transition-colors ${
              p === page
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
