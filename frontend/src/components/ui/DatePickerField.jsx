import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { Calendar } from 'lucide-react';
import { toYMD } from '@/utils/format';

const parseYMD = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Pilih tanggal',
  isClearable = false,
  className = '',
  required = false,
}) {
  const safeDate = parseYMD(value);

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <DatePicker
          selected={safeDate}
          onChange={(date) => onChange(date ? toYMD(date) : '')}
          dateFormat="dd MMM yyyy"
          placeholderText={placeholder}
          isClearable={isClearable}
          className="w-full h-[42px] pl-9 pr-8 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
        />
      </div>
    </div>
  );
}

export function DateRangePickerField({
  label,
  startDate,
  endDate,
  onChange,
  placeholder = 'Pilih rentang tanggal',
  isClearable = true,
  className = '',
}) {
  const start = parseYMD(startDate);
  const end = parseYMD(endDate);

  return (
    <div className={className}>
      {label && <label className="block text-xs font-semibold text-slate-600 mb-1.5">{label}</label>}
      <div className="relative">
        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
        <DatePicker
          selectsRange
          startDate={start}
          endDate={end}
          onChange={(dates) => {
            const [s, e] = dates || [null, null];
            onChange({
              startDate: s ? toYMD(s) : '',
              endDate: e ? toYMD(e) : '',
            });
          }}
          dateFormat="dd MMM yy"
          placeholderText={placeholder}
          isClearable={isClearable}
          className="w-full h-[42px] pl-9 pr-8 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
        />
      </div>
    </div>
  );
}
