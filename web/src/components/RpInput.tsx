import { inputClass } from './fieldClass';

function formatNumberInput(raw: string): string {
  if (raw === '' || raw === '-') return raw;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split('.');
  const cleanInt = (intPart || '0').replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const grouped  = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const display  = decPart !== undefined ? `${grouped},${decPart.replace(/[^0-9]/g, '')}` : grouped;
  return negative ? `-${display}` : display;
}

function unformatNumberInput(display: string): string {
  if (display === '' || display === '-') return display;
  const negative = display.startsWith('-');
  const unsigned = negative ? display.slice(1) : display;
  const [intPart, decPart] = unsigned.split(',');
  const cleanInt = intPart.replace(/[^0-9]/g, '');
  const raw = decPart !== undefined ? `${cleanInt}.${decPart.replace(/[^0-9]/g, '')}` : cleanInt;
  return negative ? `-${raw}` : raw;
}

/** Rupiah amount field with thousand separators. `value` is the raw number as text. */
export default function RpInput({
  id,
  value,
  onChange,
  required = true,
}: {
  id: string;
  value: string;
  onChange: (raw: string) => void;
  required?: boolean;
}) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-muted">Rp</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className={`${inputClass} pl-10 tabular-nums`}
        value={formatNumberInput(value)}
        onChange={(e) => onChange(unformatNumberInput(e.target.value))}
        required={required}
      />
    </div>
  );
}
