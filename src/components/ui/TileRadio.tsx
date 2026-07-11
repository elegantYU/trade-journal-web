interface TileOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  tone?: 'default' | 'long' | 'short';
}

interface TileRadioGroupProps<T extends string> {
  label?: string;
  value: T;
  options: TileOption<T>[];
  onChange: (v: T) => void;
  columns?: 2 | 3 | 4;
}

function activeToneClass(tone: TileOption<string>['tone']): string {
  switch (tone) {
    case 'long':
      return 'border-[var(--color-long)] bg-[var(--color-long)]/10 !text-[var(--color-long)]';
    case 'short':
      return 'border-[var(--color-short)] bg-[var(--color-short)]/10 !text-[var(--color-short)]';
    default:
      return 'border-[var(--color-accent)] bg-[var(--color-accent-glow)] !text-[var(--color-accent)] shadow-sm';
  }
}

export function TileRadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 2,
}: TileRadioGroupProps<T>) {
  const gridCols = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }[columns];

  return (
    <div className="space-y-2">
      {label && <span className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</span>}
      <div className={`grid ${gridCols} gap-2`} role="radiogroup" aria-label={label}>
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className={`interactive rounded-xl border px-3 py-3 text-left transition-all ${
                active
                  ? activeToneClass(opt.tone)
                  : 'border-[var(--color-input-border)] bg-[var(--color-input-bg)] hover:border-[var(--color-accent)]/40 hover:bg-[var(--color-bg-hover)]'
              }`}
            >
              <div
                className={`text-sm font-medium ${active ? '' : 'text-[var(--color-text-secondary)]'}`}
              >
                {opt.label}
              </div>
              {opt.description && (
                <div className="mt-0.5 text-[11px] opacity-80">{opt.description}</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
