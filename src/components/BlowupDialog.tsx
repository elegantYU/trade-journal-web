import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { performBlowup } from '@/services/season-service';
import { isSyncActive } from '@/services/sync/engine';
import { tradeRepo, dailyReviewRepo } from '@/services/repository';
import { computeBlowupStats } from '@/utils/stats';
import { formatPnl } from '@/utils/format';

const CONFIRM_WORD = '爆仓';

interface Preview {
  tradeCount: number;
  reviewCount: number;
  finalPnl: number;
  peakPnl: number;
  syncActive: boolean;
}

export function BlowupDialog({ onClose }: { onClose: (done: boolean) => void }) {
  const [clearTrades, setClearTrades] = useState(true);
  const [clearDailyReviews, setClearDailyReviews] = useState(true);
  const [saveToLeaderboard, setSaveToLeaderboard] = useState(true);
  const [note, setNote] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [trades, reviews, syncActive] = await Promise.all([
        tradeRepo.getAll(),
        dailyReviewRepo.getAll(),
        isSyncActive(),
      ]);
      if (!alive) return;
      const stats = computeBlowupStats(trades);
      setPreview({
        tradeCount: trades.length,
        reviewCount: reviews.length,
        finalPnl: stats.finalPnlUsdt,
        peakPnl: stats.peakPnlUsdt,
        syncActive,
      });
    })();
    return () => {
      alive = false;
    };
  }, []);

  const canConfirm =
    confirmText.trim() === CONFIRM_WORD &&
    (clearTrades || clearDailyReviews) &&
    !busy;

  const handleConfirm = async () => {
    if (!canConfirm) return;
    setBusy(true);
    try {
      const result = await performBlowup({
        clearTrades,
        clearDailyReviews,
        saveToLeaderboard,
        note,
      });
      const parts = ['爆仓完成，已开启新赛季。'];
      if (result.snapshot) parts.push(`本期成绩已存入历史榜单（峰值 ${formatPnl(result.snapshot.stats.peakPnlUsdt)}）。`);
      if (result.clearedTrades) parts.push(`清除交易 ${result.clearedTrades} 笔。`);
      if (result.clearedReviews) parts.push(`清除日复盘 ${result.clearedReviews} 条。`);
      if (result.clearedCloud) parts.push('云端与其他设备的对应数据也会同步清除。');
      alert(parts.join('\n'));
      onClose(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : '爆仓失败');
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-loss)]/30 bg-[var(--color-bg-card)] p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <h2 className="text-base font-semibold text-[var(--color-loss)]">爆仓重开</h2>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)] leading-relaxed">
          结束当前赛季并清空所选数据，累计收益从新赛季重新计算。此操作不可撤销。
        </p>

        {preview && (
          <div className="mt-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg)] p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--color-muted)]">当前交易</span>
              <span className="font-mono">{preview.tradeCount} 笔</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-muted)]">当前日复盘</span>
              <span className="font-mono">{preview.reviewCount} 条</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-muted)]">本期累计收益</span>
              <span className="font-mono">{formatPnl(preview.finalPnl)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-muted)]">本期最高收益</span>
              <span className="font-mono">{formatPnl(preview.peakPnl)}</span>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          <Check label="清除交易记录（含截图）" checked={clearTrades} onChange={setClearTrades} />
          <Check label="清除每日复盘" checked={clearDailyReviews} onChange={setClearDailyReviews} />
          <Check
            label="保存本期成绩到历史榜单（推荐）"
            checked={saveToLeaderboard}
            onChange={setSaveToLeaderboard}
          />
        </div>

        <div className="mt-3">
          <label className="text-xs text-[var(--color-muted)]">本期备注（可选）</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={60}
            placeholder="如：连续冲动交易后重置"
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]/50"
          />
        </div>

        {preview?.syncActive && (
          <p className="mt-3 text-[11px] text-[var(--color-loss)]">
            已登录并开启同步：清除会通过云端传播到你的其他设备。
          </p>
        )}

        <div className="mt-3">
          <label className="text-xs text-[var(--color-muted)]">
            输入 <span className="font-semibold text-[var(--color-loss)]">{CONFIRM_WORD}</span> 确认
          </label>
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={CONFIRM_WORD}
            className="mt-1 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--color-loss)]/60"
          />
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => onClose(false)}
            className="interactive flex-1 rounded-xl border border-[var(--color-border)] px-4 py-2.5 text-sm hover:bg-[var(--color-bg-hover)] disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
            className="interactive flex-1 rounded-xl bg-[var(--color-loss)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            {busy ? '处理中…' : '确认爆仓'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[var(--color-loss)]"
      />
      <span>{label}</span>
    </label>
  );
}
