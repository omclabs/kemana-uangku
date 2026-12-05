import { useEffect, useState } from 'react';
import {
  backspace,
  displayValue,
  evaluate,
  initialCalculatorState,
  pressDigit,
  pressEqual,
  pressOperator,
  reset,
  toggleSign,
  type CalculatorState,
  type Operator,
} from '../lib/calculator';
import { XMarkIcon } from './icons';
import Button from './Button';

interface CalculatorProps {
  initialValue?: number;
  onConfirm: (value: number) => void;
  onClose: () => void;
}

export default function Calculator({ initialValue, onConfirm, onClose }: CalculatorProps) {
  const [state, setState] = useState<CalculatorState>(() =>
    initialValue ? { tokens: [], current: String(initialValue) } : initialCalculatorState
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleDigit(digit: string) {
    setState((s) => pressDigit(s, digit));
  }

  function handleOperator(operator: Operator) {
    setState((s) => pressOperator(s, operator));
  }

  function handleEqual() {
    setState((s) => pressEqual(s));
  }

  function handleOk() {
    onConfirm(evaluate(state));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kalkulator"
        className="w-full max-w-sm rounded-t-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-card)] md:rounded-[var(--radius-card)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-ink">Kalkulator</h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-ink"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-3 overflow-x-auto rounded-xl border border-line bg-surface-2 px-4 py-4 text-right text-3xl font-extrabold tabular-nums text-ink" aria-live="polite">
          {displayValue(state)}
        </div>

        <div className="grid grid-cols-4 gap-2">
          <CalcButton label="7" onClick={() => handleDigit('7')} />
          <CalcButton label="8" onClick={() => handleDigit('8')} />
          <CalcButton label="9" onClick={() => handleDigit('9')} />
          <CalcButton label="÷" aria="bagi" variant="operator" onClick={() => handleOperator('/')} />

          <CalcButton label="4" onClick={() => handleDigit('4')} />
          <CalcButton label="5" onClick={() => handleDigit('5')} />
          <CalcButton label="6" onClick={() => handleDigit('6')} />
          <CalcButton label="×" aria="kali" variant="operator" onClick={() => handleOperator('*')} />

          <CalcButton label="1" onClick={() => handleDigit('1')} />
          <CalcButton label="2" onClick={() => handleDigit('2')} />
          <CalcButton label="3" onClick={() => handleDigit('3')} />
          <CalcButton label="−" aria="kurang" variant="operator" onClick={() => handleOperator('-')} />

          <CalcButton label="0" onClick={() => handleDigit('0')} />
          <CalcButton label="," aria="koma" onClick={() => handleDigit('.')} />
          <CalcButton label="±" aria="ubah tanda" variant="operator" onClick={() => setState((s) => toggleSign(s))} />
          <CalcButton label="+" aria="tambah" variant="operator" onClick={() => handleOperator('+')} />

          <CalcButton label="C" aria="hapus semua" variant="clear" onClick={() => setState(reset())} />
          <CalcButton label="⌫" aria="hapus satu" variant="clear" onClick={() => setState((s) => backspace(s))} />
          <CalcButton label="=" aria="hasil" variant="equal" className="col-span-2" onClick={handleEqual} />
        </div>

        <Button block className="mt-3" onClick={handleOk}>
          Pakai
        </Button>
      </div>
    </div>
  );
}

function CalcButton({
  label,
  aria,
  onClick,
  variant = 'default',
  className = '',
}: {
  label: string;
  aria?: string;
  onClick: () => void;
  variant?: 'default' | 'operator' | 'clear' | 'equal';
  className?: string;
}) {
  const variantClass = {
    default: 'border border-line bg-surface text-ink hover:bg-surface-2',
    operator: 'border border-transparent bg-surface-2 text-accent hover:border-accent',
    clear: 'border border-transparent bg-expense-soft text-expense',
    equal: 'border border-brand bg-brand text-white',
  }[variant];

  return (
    <button
      type="button"
      aria-label={aria}
      onClick={onClick}
      className={`min-h-12 cursor-pointer rounded-xl text-lg font-bold tabular-nums transition-colors active:opacity-70 ${variantClass} ${className}`}
    >
      {label}
    </button>
  );
}
