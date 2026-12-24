import Select from 'react-select';
import AsyncSelect from 'react-select/async';
import AsyncCreatableSelect from 'react-select/async-creatable';

const customStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: '42px',
    borderRadius: '0.75rem',
    borderColor: state.isFocused ? '#0284c7' : '#e2e8f0',
    boxShadow: state.isFocused ? '0 0 0 2px rgba(2, 132, 199, 0.15)' : 'none',
    backgroundColor: state.isDisabled ? '#f8fafc' : '#ffffff',
    fontSize: '0.875rem',
    '&:hover': {
      borderColor: state.isFocused ? '#0284c7' : '#cbd5e1',
    },
  }),
  menu: (base) => ({
    ...base,
    borderRadius: '0.75rem',
    overflow: 'hidden',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
    border: '1px solid #e2e8f0',
    zIndex: 60,
  }),
  option: (base, state) => ({
    ...base,
    fontSize: '0.875rem',
    backgroundColor: state.isSelected ? '#0284c7' : state.isFocused ? '#f0f9ff' : '#ffffff',
    color: state.isSelected ? '#ffffff' : '#1e293b',
    cursor: 'pointer',
  }),
  placeholder: (base) => ({
    ...base,
    color: '#94a3b8',
  }),
};

/**
 * Reusable SelectField using react-select (searchable).
 * Supports both static options and API-driven AsyncSelect when loadOptions is provided.
 */
export function SelectField({
  label,
  options = [],
  value,
  onChange,
  placeholder = 'Pilih atau cari...',
  isClearable = false,
  isDisabled = false,
  loadOptions = null,
  onCreateOption = null,
  formatCreateLabel = (val) => `+ Tambah "${val}"`,
  defaultOptions = true,
  className = '',
  required = false,
}) {
  if (loadOptions && onCreateOption) {
    return (
      <div className={className}>
        {label && (
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
        )}
        <AsyncCreatableSelect
          cacheOptions
          defaultOptions={defaultOptions}
          loadOptions={loadOptions}
          onCreateOption={onCreateOption}
          formatCreateLabel={formatCreateLabel}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          isClearable={isClearable}
          isDisabled={isDisabled}
          styles={customStyles}
          noOptionsMessage={({ inputValue }) =>
            inputValue ? `Tidak ditemukan "${inputValue}"` : 'Ketik untuk mencari atau menambah...'
          }
          loadingMessage={() => 'Mencari data...'}
        />
      </div>
    );
  }

  if (loadOptions) {
    return (
      <div className={className}>
        {label && (
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
        )}
        <AsyncSelect
          cacheOptions
          defaultOptions={defaultOptions}
          loadOptions={loadOptions}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          isClearable={isClearable}
          isDisabled={isDisabled}
          styles={customStyles}
          noOptionsMessage={({ inputValue }) =>
            inputValue ? `Tidak ditemukan "${inputValue}"` : 'Ketik untuk mencari...'
          }
          loadingMessage={() => 'Mencari data...'}
        />
      </div>
    );
  }

  const selectedOption =
    typeof value === 'object' && value !== null
      ? value
      : options.find((opt) => opt.value === value) || null;

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-semibold text-slate-600 mb-1.5">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <Select
        options={options}
        value={selectedOption}
        onChange={(opt) => onChange(opt ? opt.value : '', opt)}
        placeholder={placeholder}
        isSearchable
        isClearable={isClearable}
        isDisabled={isDisabled}
        styles={customStyles}
        noOptionsMessage={() => 'Tidak ada pilihan'}
      />
    </div>
  );
}
