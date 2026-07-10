import { useEffect, useRef, useState } from 'react';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import { exportAllCsv, exportDailyReviewsCsv, exportTradesCsv } from '@/utils/csv-export';

export function ExportMenu() {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const handleExport = async (type: 'trades' | 'reviews' | 'all') => {
    setExporting(true);
    try {
      const [trades, reviews] = await Promise.all([
        tradeRepo.getAll(),
        dailyReviewRepo.getAll(),
      ]);

      if (type === 'trades') {
        if (!trades.length) {
          alert('暂无交易记录可导出');
          return;
        }
        exportTradesCsv(trades);
      } else if (type === 'reviews') {
        if (!reviews.length) {
          alert('暂无日复盘可导出');
          return;
        }
        exportDailyReviewsCsv(reviews);
      } else {
        if (!trades.length && !reviews.length) {
          alert('暂无数据可导出');
          return;
        }
        exportAllCsv(trades, reviews);
      }
      setOpen(false);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        disabled={exporting}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] transition-colors disabled:opacity-50"
        title="导出 CSV"
        aria-label="导出 CSV"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-48 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] py-1 shadow-xl z-50">
          <MenuItem onClick={() => handleExport('trades')} label="导出交易记录" />
          <MenuItem onClick={() => handleExport('reviews')} label="导出日复盘" />
          <MenuItem onClick={() => handleExport('all')} label="导出全部" hint="下载两个文件" />
          <p className="px-3 py-2 text-[10px] text-[var(--color-muted)] border-t border-[var(--color-border-subtle)]">
            CSV 含文字数据；截图仍保存在本机
          </p>
        </div>
      )}
    </div>
  );
}

function MenuItem({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-3 py-2 text-left text-sm hover:bg-[var(--color-bg-hover)] transition-colors"
    >
      <div>{label}</div>
      {hint && <div className="text-[10px] text-[var(--color-muted)]">{hint}</div>}
    </button>
  );
}
