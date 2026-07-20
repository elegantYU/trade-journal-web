import { useState } from 'react';
import { QuickAddDialog } from '@/components/QuickAddDialog';

export function QuickAddButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="interactive flex h-8 w-8 items-center justify-center rounded-xl text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-bg-hover)] transition-colors"
        title="快速记录（连续打损 / 超短线）"
        aria-label="快速记录"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
      </button>
      {open && <QuickAddDialog onClose={() => setOpen(false)} />}
    </>
  );
}
