import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';

/** 切换：隐藏绝对盈亏金额，仅保留百分比 */
export function HidePnlToggle() {
  const { hideAmounts, toggleHideAmounts } = usePnlPrivacy();

  return (
    <button
      type="button"
      onClick={toggleHideAmounts}
      className={`interactive flex h-8 w-8 items-center justify-center rounded-xl transition-colors ${
        hideAmounts
          ? 'text-[var(--color-accent)] bg-[var(--color-accent-glow)]'
          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)]'
      }`}
      title={hideAmounts ? '显示盈亏金额' : '隐藏盈亏金额（仅保留%）'}
      aria-label={hideAmounts ? '显示盈亏金额' : '隐藏盈亏金额，仅保留百分比'}
      aria-pressed={hideAmounts}
    >
      {hideAmounts ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-5 0-9.27-3.11-11-8 1.02-2.89 2.98-5.2 5.35-6.64" />
          <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.11 11 8a11.49 11.49 0 0 1-2.16 3.19" />
          <line x1="1" y1="1" x2="23" y2="23" />
          <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
    </button>
  );
}
