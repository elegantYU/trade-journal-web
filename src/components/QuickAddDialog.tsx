import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SymbolCombobox } from '@/components/SymbolCombobox';
import { JudgmentTagSelect } from '@/components/JudgmentTagSelect';
import { useAssetLogos } from '@/hooks/useAssetLogos';
import { tradeRepo } from '@/services/repository';
import { emptyTradeDraft } from '@/utils/format';
import type { TradeSide } from '@/types';

type Outcome = 'loss' | 'win';

const DATA_IMPORTED_EVENT = 'trade-journal-data-imported';

export function QuickAddDialog({ onClose }: { onClose: () => void }) {
  const { symbols, logoMap, loading } = useAssetLogos();

  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState<TradeSide>('long');
  const [outcome, setOutcome] = useState<Outcome>('loss');
  const [amount, setAmount] = useState('');
  const [percent, setPercent] = useState('');
  const [stopLossExit, setStopLossExit] = useState(false);
  const [emotional, setEmotional] = useState(false);
  const [judgmentTags, setJudgmentTags] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const [savedCount, setSavedCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const parseSigned = (raw: string): number | undefined => {
    const n = Number(raw);
    if (!raw.trim() || Number.isNaN(n)) return undefined;
    const abs = Math.abs(n);
    return outcome === 'loss' ? -abs : abs;
  };

  const buildAndSave = async (): Promise<boolean> => {
    if (!symbol.trim()) {
      setFlash('请先选择交易对');
      return false;
    }
    setBusy(true);
    try {
      const now = Date.now();
      await tradeRepo.create({
        ...emptyTradeDraft(),
        symbol: symbol.trim().toUpperCase(),
        side,
        status: 'closed',
        openedAt: now,
        closedAt: now,
        entryPrice: 0,
        pnlUsdt: parseSigned(amount),
        pnlPercent: parseSigned(percent),
        hasStopLoss: stopLossExit,
        followedStopLoss: stopLossExit ? true : undefined,
        isEmotional: emotional,
        isPlanned: !emotional,
        judgmentTags,
        reviewNote: note.trim(),
      });
      window.dispatchEvent(new CustomEvent(DATA_IMPORTED_EVENT));
      setSavedCount((c) => c + 1);
      return true;
    } finally {
      setBusy(false);
    }
  };

  const resetForNext = () => {
    // 连续录入：保留交易对与方向，清空盈亏与备注
    setAmount('');
    setPercent('');
    setNote('');
    setStopLossExit(false);
    setEmotional(false);
    setJudgmentTags([]);
  };

  const handleSaveContinue = async () => {
    const ok = await buildAndSave();
    if (ok) {
      resetForNext();
      setFlash('已记录，可继续下一单');
      setTimeout(() => setFlash(null), 1500);
    }
  };

  const handleSaveClose = async () => {
    const ok = await buildAndSave();
    if (ok) onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">快速记录</h2>
          {savedCount > 0 && (
            <span className="text-[11px] text-[var(--color-profit)]">本次已记录 {savedCount} 笔</span>
          )}
        </div>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          连续打损 / 超短线走人时快速记账，稍后可在详情里补充细节。
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--color-muted)]">交易对</label>
            <SymbolCombobox
              value={symbol}
              onChange={setSymbol}
              symbols={symbols}
              logoMap={logoMap}
              loading={loading}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Segmented
              options={[
                { value: 'long', label: '做多' },
                { value: 'short', label: '做空' },
              ]}
              value={side}
              onChange={(v) => setSide(v as TradeSide)}
            />
            <Segmented
              options={[
                { value: 'loss', label: '亏损' },
                { value: 'win', label: '盈利' },
              ]}
              value={outcome}
              onChange={(v) => setOutcome(v as Outcome)}
              danger={outcome === 'loss'}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--color-muted)]">盈亏 (USDT)</label>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="如 12.5"
                className="form-control px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--color-muted)]">盈亏 %（可选）</label>
              <input
                inputMode="decimal"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                placeholder="如 3.2"
                className="form-control px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Chip active={stopLossExit} onClick={() => setStopLossExit((v) => !v)}>
              止损离场
            </Chip>
            <Chip active={emotional} onClick={() => setEmotional((v) => !v)} danger>
              情绪单
            </Chip>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-[var(--color-muted)]">判断标签（可选）</label>
            <JudgmentTagSelect selected={judgmentTags} onChange={setJudgmentTags} />
          </div>

          <div>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={80}
              placeholder="一句话备注（可选）"
              className="form-control px-3 py-2.5 text-sm"
            />
          </div>
        </div>

        {flash && <p className="mt-3 text-center text-xs text-[var(--color-accent)]">{flash}</p>}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="interactive rounded-xl border border-[var(--color-border)] px-4 py-2.5 text-sm hover:bg-[var(--color-bg-hover)] disabled:opacity-50"
          >
            完成
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveContinue()}
            className="interactive flex-1 rounded-xl border border-[var(--color-accent)]/50 px-4 py-2.5 text-sm font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-glow)] disabled:opacity-50"
          >
            保存并继续
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveClose()}
            className="interactive flex-1 rounded-xl bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--color-accent-on)] hover:opacity-90 disabled:opacity-50"
          >
            保存
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Segmented({
  options,
  value,
  onChange,
  danger,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  danger?: boolean;
}) {
  return (
    <div className="flex rounded-xl border border-[var(--color-border)] p-0.5">
      {options.map((opt) => {
        const active = opt.value === value;
        const activeClass = danger && active
          ? 'bg-[var(--color-loss)]/15 text-[var(--color-loss)]'
          : 'bg-[var(--color-accent-glow)] text-[var(--color-accent)]';
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`interactive flex-1 rounded-lg px-2 py-1.5 text-sm transition-colors ${
              active ? activeClass + ' font-medium' : 'text-[var(--color-text-secondary)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function Chip({
  active,
  onClick,
  danger,
  children,
}: {
  active: boolean;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const activeClass = danger
    ? 'bg-[var(--color-loss)]/15 text-[var(--color-loss)] border-[var(--color-loss)]/40'
    : 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] border-[var(--color-accent)]/40';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`interactive rounded-full border px-3 py-1.5 text-xs transition-colors ${
        active ? activeClass : 'border-[var(--color-border)] text-[var(--color-text-secondary)]'
      }`}
    >
      {children}
    </button>
  );
}
