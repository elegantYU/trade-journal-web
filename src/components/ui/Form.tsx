import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from 'react';

interface FieldProps {
  label: string;
  hint?: string;
  children: ReactNode;
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</span>
      {children}
      {hint && <p className="text-xs leading-relaxed text-[var(--color-muted)]">{hint}</p>}
    </label>
  );
}

const inputClass =
  'interactive w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] shadow-sm focus:outline-none focus:border-[var(--color-accent)] focus:ring-2 focus:ring-[var(--color-accent)]/20 transition-all';

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={inputClass} {...props} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${inputClass} min-h-[96px] resize-y leading-relaxed`} {...props} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${inputClass} cursor-pointer`} {...props} />;
}

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}

export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`interactive flex items-center gap-3 w-full rounded-xl border px-3 py-3 text-left text-sm transition-all ${
        checked
          ? 'border-[var(--color-accent)]/40 bg-[var(--color-accent-glow)] text-[var(--color-text)]'
          : 'border-[var(--color-border)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:border-[var(--color-accent)]/25'
      }`}
    >
      <span
        className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-border)]'
        }`}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
      {label}
    </button>
  );
}

interface TagSelectProps<T extends string> {
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (v: T[]) => void;
}

export function TagSelect<T extends string>({ options, selected, onChange }: TagSelectProps<T>) {
  const toggle = (v: T) => {
    onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => toggle(opt.value)}
            className={`interactive rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              active
                ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] border border-[var(--color-accent)]/35 shadow-sm'
                : 'bg-[var(--color-tag)] text-[var(--color-text-secondary)] border border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-bg-hover)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface ScorePickerProps {
  value?: number;
  onChange: (v: number) => void;
  label?: string;
}

export function ScorePicker({ value, onChange, label = '自评' }: ScorePickerProps) {
  return (
    <div className="space-y-2.5">
      <span className="text-sm font-medium text-[var(--color-text-secondary)]">{label}</span>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`interactive h-11 w-11 rounded-xl text-sm font-mono font-medium transition-all ${
              value === n
                ? 'bg-[var(--color-accent)] text-[var(--color-accent-on)] scale-105 shadow-sm'
                : 'bg-[var(--color-bg-hover)] text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/30'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
