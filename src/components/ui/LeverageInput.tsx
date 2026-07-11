import { LEVERAGE_MAX, LEVERAGE_MIN } from '@/constants/binance';

interface LeverageInputProps {
  value?: number;
  onChange: (v: number | undefined) => void;
}

export function LeverageInput({ value, onChange }: LeverageInputProps) {
  const current = value ?? LEVERAGE_MIN;
  const progress =
    ((current - LEVERAGE_MIN) / (LEVERAGE_MAX - LEVERAGE_MIN)) * 100;

  const setClamped = (n: number) => {
    const v = Math.min(LEVERAGE_MAX, Math.max(LEVERAGE_MIN, Math.round(n)));
    onChange(v);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <input
          type="number"
          min={LEVERAGE_MIN}
          max={LEVERAGE_MAX}
          value={value ?? ''}
          placeholder="1"
          className="interactive w-24 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-2.5 text-sm font-mono focus:outline-none focus:border-[var(--color-accent)]/50 focus:ring-2 focus:ring-[var(--color-accent)]/15"
          onChange={(e) => {
            const raw = e.target.value;
            if (!raw) {
              onChange(undefined);
              return;
            }
            setClamped(parseInt(raw, 10) || LEVERAGE_MIN);
          }}
        />
        <span className="text-sm text-[var(--color-muted)]">倍</span>
        <span className="ml-auto font-mono text-lg font-semibold text-[var(--color-accent)]">{current}x</span>
      </div>

      <div className="space-y-1.5">
        <input
          type="range"
          min={LEVERAGE_MIN}
          max={LEVERAGE_MAX}
          step={1}
          value={current}
          className="interactive leverage-slider w-full"
          style={{ '--progress': `${progress}%` } as React.CSSProperties}
          onChange={(e) => setClamped(parseInt(e.target.value, 10))}
          onInput={(e) => setClamped(parseInt((e.target as HTMLInputElement).value, 10))}
        />
        <div className="flex justify-between text-[10px] text-[var(--color-muted)] font-mono">
          <span>{LEVERAGE_MIN}x</span>
          <span>50x</span>
          <span>100x</span>
          <span>{LEVERAGE_MAX}x</span>
        </div>
      </div>
    </div>
  );
}
