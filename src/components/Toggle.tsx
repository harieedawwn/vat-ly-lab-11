interface ToggleProps {
  label: string;
  checked: boolean;
  accentColor?: string;
  onChange: (checked: boolean) => void;
}

export function Toggle({ label, checked, accentColor, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full h-8 px-2 -mx-2 flex items-center justify-between gap-2 rounded-lg hover:bg-[var(--bg-subtle)] transition-all duration-150 active:scale-[0.985] cursor-pointer text-left"
    >
      <span className="flex items-center gap-2 min-w-0">
        {accentColor ? (
          <span
            className="w-2.5 h-[2.5px] rounded-full shrink-0"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
        ) : null}
        <span className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
          {label}
        </span>
      </span>

      <span
        className={`relative w-8 h-[18px] shrink-0 rounded-full border transition-colors duration-150 ${
          checked
            ? 'bg-[var(--phys-blue)] border-[var(--phys-blue)]'
            : 'bg-[var(--bg-app)] border-[var(--hairline-strong)]'
        }`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-[2px] left-[2px] w-3 h-3 rounded-full bg-white shadow-xs transition-transform duration-150 ease-[var(--ease-out-expo)] ${
            checked ? 'translate-x-[14px]' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
