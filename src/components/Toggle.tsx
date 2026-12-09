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
      className="w-full h-8 px-2 -mx-2 flex items-center justify-between gap-2 rounded-[3px] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer text-left"
    >
      <span className="flex items-center gap-2 min-w-0">
        {accentColor ? (
          <span
            className="w-2.5 h-[2px] shrink-0"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
        ) : null}
        <span className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
          {label}
        </span>
      </span>

      <span
        className={`relative w-8 h-[18px] shrink-0 rounded-[2px] border transition-colors ${
          checked
            ? 'bg-[var(--phys-blue)] border-[var(--phys-blue)]'
            : 'bg-[var(--bg-app)] border-[var(--hairline-strong)]'
        }`}
        aria-hidden="true"
      >
        <span
          className={`absolute top-[2px] left-[2px] w-3 h-3 rounded-[1px] bg-[var(--bg-panel)] transition-transform duration-150 ${
            checked ? 'translate-x-[14px]' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
