import { useId } from 'react';
import { Minus, Plus } from 'lucide-react';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  formatValue?: (val: number) => string;
  onChange: (value: number) => void;
}

function getDecimalPlaces(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const str = step.toString().toLowerCase();
  if (str.includes('e-')) {
    const [coeff, exp] = str.split('e-');
    const coeffDecimals = coeff.includes('.') ? coeff.split('.')[1].length : 0;
    return coeffDecimals + parseInt(exp, 10);
  }
  const dotIdx = str.indexOf('.');
  return dotIdx === -1 ? 0 : str.length - dotIdx - 1;
}

function clampAndRoundStep(
  next: number,
  min: number,
  max: number,
  step: number
): number {
  const clamped = Math.min(max, Math.max(min, next));
  const decimals = Math.min(8, getDecimalPlaces(step));
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(clamped * factor) / factor;
  const clean = Object.is(rounded, -0) ? 0 : rounded;
  return Math.min(max, Math.max(min, clean));
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  formatValue,
  onChange,
}: SliderProps) {
  const id = useId();
  const displayValue = formatValue ? formatValue(value) : value.toFixed(1);
  const eps = Math.max(step * 1e-4, 1e-9);
  const isAtMin = value <= min + eps;
  const isAtMax = value >= max - eps;

  const handleStep = (delta: -1 | 1) => {
    const next = clampAndRoundStep(value + delta * step, min, max, step);
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <label
          htmlFor={id}
          className="text-[12px] font-medium text-[var(--ink-primary)] truncate min-w-0"
        >
          {label}
        </label>
        <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[12px] font-medium text-[var(--ink-primary)]">
          {displayValue}
          {unit ? (
            <span className="text-[11px] text-[var(--ink-muted)] ml-1">{unit}</span>
          ) : null}
        </span>
      </div>
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          disabled={isAtMin}
          aria-label={`Giảm ${label}`}
          onClick={() => handleStep(-1)}
          className="w-6 h-6 shrink-0 flex items-center justify-center rounded-[2px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--ink-primary)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Minus className="w-3 h-3" strokeWidth={2} />
        </button>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="sci-slider flex-1 min-w-0"
        />
        <button
          type="button"
          disabled={isAtMax}
          aria-label={`Tăng ${label}`}
          onClick={() => handleStep(1)}
          className="w-6 h-6 shrink-0 flex items-center justify-center rounded-[2px] border border-[var(--hairline-strong)] bg-[var(--bg-panel)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--ink-primary)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <Plus className="w-3 h-3" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
