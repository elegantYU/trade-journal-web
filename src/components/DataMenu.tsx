import { useEffect, useRef, useState } from 'react';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import { importExcelFile } from '@/services/data-import';
import { BlowupDialog } from '@/components/BlowupDialog';
import {
  exportAllExcel,
  exportDailyReviewsExcel,
  exportTradesExcel,
} from '@/utils/excel-export';

export const DATA_IMPORTED_EVENT = 'trade-journal-data-imported';

export function DataMenu() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blowupOpen, setBlowupOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    setBusy(true);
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
        exportTradesExcel(trades);
      } else if (type === 'reviews') {
        if (!reviews.length) {
          alert('暂无日复盘可导出');
          return;
        }
        exportDailyReviewsExcel(reviews);
      } else {
        if (!trades.length && !reviews.length) {
          alert('暂无数据可导出');
          return;
        }
        exportAllExcel(trades, reviews);
      }
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleImportClick = () => {
    fileRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    try {
      const stats = await importExcelFile(file);
      const lines = [
        `导入完成：`,
        `交易 +${stats.tradesAdded} / 更新 ${stats.tradesUpdated}`,
        `日复盘 +${stats.reviewsAdded} / 更新 ${stats.reviewsUpdated}`,
      ];
      if (stats.errors.length) {
        lines.push('', '跳过项：', ...stats.errors.slice(0, 5));
      }
      lines.push('', '说明：截图无法通过 Excel 迁移，需在新设备重新上传。');
      alert(lines.join('\n'));
      setOpen(false);
      window.dispatchEvent(new CustomEvent(DATA_IMPORTED_EVENT));
    } catch (err) {
      alert(err instanceof Error ? err.message : '导入失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="hidden"
        onChange={handleFileChange}
      />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        disabled={busy}
        className="interactive flex h-8 w-8 items-center justify-center rounded-xl text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] transition-colors disabled:opacity-50"
        title="数据导入 / 导出"
        aria-label="数据导入导出"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M3 5v14a9 3 0 0 0 18 0V5" />
          <path d="M3 12a9 3 0 0 0 18 0" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] py-1 shadow-xl z-50">
          <p className="px-3 pt-2 pb-1 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wide">
            导出
          </p>
          <MenuItem onClick={() => handleExport('trades')} label="导出交易记录" hint=".xlsx" disabled={busy} />
          <MenuItem onClick={() => handleExport('reviews')} label="导出日复盘" hint=".xlsx" disabled={busy} />
          <MenuItem onClick={() => handleExport('all')} label="导出全部" hint="一个文件，两个工作表" disabled={busy} />

          <div className="my-1 border-t border-[var(--color-border-subtle)]" />

          <p className="px-3 pt-1 pb-1 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wide">
            导入 · 跨设备迁移
          </p>
          <MenuItem
            onClick={handleImportClick}
            label="从 Excel 导入"
            hint="上传此前导出的 .xlsx"
            disabled={busy}
          />

          <p className="px-3 py-2 text-[10px] text-[var(--color-muted)] border-t border-[var(--color-border-subtle)] leading-relaxed">
            旧设备导出 → 新设备导入。相同 ID 会更新，日复盘按日期合并。截图需单独重新上传。
          </p>

          <div className="my-1 border-t border-[var(--color-border-subtle)]" />
          <p className="px-3 pt-1 pb-1 text-[10px] font-medium text-[var(--color-loss)] uppercase tracking-wide">
            危险操作
          </p>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setBlowupOpen(true);
            }}
            className="interactive w-full px-3 py-2 text-left text-sm text-[var(--color-loss)] hover:bg-[var(--color-loss)]/10 transition-colors"
          >
            <div>爆仓重开</div>
            <div className="text-[10px] text-[var(--color-muted)]">结算本期、清空数据、开启新赛季</div>
          </button>
        </div>
      )}

      {blowupOpen && (
        <BlowupDialog
          onClose={(done) => {
            setBlowupOpen(false);
            if (done) window.dispatchEvent(new CustomEvent(DATA_IMPORTED_EVENT));
          }}
        />
      )}
    </div>
  );
}

function MenuItem({
  label,
  hint,
  onClick,
  disabled,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="interactive w-full px-3 py-2 text-left text-sm hover:bg-[var(--color-bg-hover)] transition-colors disabled:opacity-50"
    >
      <div>{label}</div>
      {hint && <div className="text-[10px] text-[var(--color-muted)]">{hint}</div>}
    </button>
  );
}
