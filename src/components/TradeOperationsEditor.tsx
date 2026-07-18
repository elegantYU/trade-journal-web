import { useMemo, useState } from 'react';
import { v4 as uuid } from 'uuid';
import { ImageUploader } from '@/components/ImageUploader';
import { OpsLedgerSummary } from '@/components/OpsLedgerSummary';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Form';
import { TileRadioGroup } from '@/components/ui/TileRadio';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { imageRepo, tradeRepo } from '@/services/repository';
import type { MarginUnit, TradeOperation, TradeOperationType, TradeSide } from '@/types';
import { TRADE_OPERATION_TYPE_LABELS } from '@/types';
import { formatDateTime, formatPnl, emptyTradeOperation, pnlClass } from '@/utils/format';
import {
  computeOpsLedger,
  estimateReducePnl,
  wouldErodeBase,
} from '@/utils/ops-ledger';
import { extractBaseAsset } from '@/utils/symbol';
import { getFirstOpenOperation, sortOperations } from '@/utils/trade-operations';

interface TradeOperationsEditorProps {
  operations: TradeOperation[];
  onChange: (ops: TradeOperation[]) => void;
  marginUnit: MarginUnit;
  symbol: string;
  side: TradeSide;
  leverage?: number;
  readOnly?: boolean;
  /** 新增「平仓」操作时回调，可用于确认关闭父订单 */
  onCloseOperationSaved?: () => void;
}

type Draft = Omit<TradeOperation, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

function toLocalDatetime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetime(s: string): number {
  return new Date(s).getTime();
}

function amountLabel(unit: MarginUnit, symbol: string): string {
  if (unit === 'coin') {
    const base = extractBaseAsset(symbol);
    return base ? `数量 (${base})` : '数量';
  }
  return '保证金 (USDT)';
}

export function TradeOperationsEditor({
  operations,
  onChange,
  marginUnit,
  symbol,
  side,
  leverage,
  readOnly = false,
  onCloseOperationSaved,
}: TradeOperationsEditorProps) {
  const { hideAmounts } = usePnlPrivacy();
  const sorted = useMemo(() => sortOperations(operations), [operations]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyTradeOperation('open'));
  const [draftOpId, setDraftOpId] = useState(() => uuid());

  const ledgerInput = useMemo(
    () => ({ operations, side, marginUnit, leverage }),
    [operations, side, marginUnit, leverage],
  );
  const ledger = useMemo(() => computeOpsLedger(ledgerInput), [ledgerInput]);
  const firstOpenId = useMemo(() => getFirstOpenOperation({ operations })?.id, [operations]);
  const qtyUnit = marginUnit === 'coin' ? extractBaseAsset(symbol) || '币' : '仓位';

  const draftEstimate = useMemo(() => {
    if (!adding && !editingId) return undefined;
    return estimateReducePnl(ledgerInput, draft, editingId ?? undefined);
  }, [adding, editingId, ledgerInput, draft]);

  const draftWouldErode = useMemo(() => {
    if (!adding && !editingId) return null;
    if (draft.type !== 'reduce' && draft.type !== 'close') return null;
    return wouldErodeBase(ledgerInput, draft, editingId ?? undefined);
  }, [adding, editingId, draft, ledgerInput]);

  const activeOpId = editingId ?? (adding ? draftOpId : null);

  const startAdd = () => {
    setEditingId(null);
    setDraftOpId(uuid());
    setAdding(true);
    setDraft(emptyTradeOperation(sorted.length === 0 ? 'open' : 'add'));
  };

  const startEdit = (op: TradeOperation) => {
    setAdding(false);
    setEditingId(op.id);
    setDraft({
      id: op.id,
      type: op.type,
      executedAt: op.executedAt,
      price: op.price,
      amount: op.amount,
      pnlUsdt: op.pnlUsdt,
      note: op.note,
      imageIds: op.imageIds ?? [],
    });
  };

  const cancelEdit = () => {
    setAdding(false);
    setEditingId(null);
    setDraft(emptyTradeOperation('open'));
  };

  const saveDraft = async () => {
    if (!draft.price || draft.price <= 0) {
      alert('请填写有效价格');
      return;
    }

    if ((draft.type === 'reduce' || draft.type === 'close') && draft.amount != null) {
      const check = wouldErodeBase(ledgerInput, draft, editingId ?? undefined);
      if (check.erode && check.baseQty > 0) {
        const ok = confirm(
          `这笔操作后仓位约 ${check.positionAfter}，将低于底仓 ${check.baseQty}。\n` +
            '做T 通常只减「加仓/做T 部分」，误减底仓会把原始仓位吃掉。\n确定继续？',
        );
        if (!ok) return;
      }
    }

    const ts = Date.now();
    if (editingId) {
      const next = operations.map((op) =>
        op.id === editingId
          ? {
              ...op,
              type: draft.type,
              executedAt: draft.executedAt,
              price: draft.price,
              amount: draft.amount,
              pnlUsdt: draft.pnlUsdt,
              note: draft.note,
              imageIds: draft.imageIds ?? op.imageIds,
              updatedAt: ts,
            }
          : op,
      );
      onChange(next);
      if (draft.type === 'close') onCloseOperationSaved?.();
    } else {
      const id = draftOpId;
      const images = await imageRepo.getByTradeId(id);
      const created: TradeOperation = {
        id,
        type: draft.type,
        executedAt: draft.executedAt,
        price: draft.price,
        amount: draft.amount,
        pnlUsdt: draft.pnlUsdt,
        note: draft.note,
        imageIds: images.map((i) => i.id),
        createdAt: ts,
        updatedAt: ts,
      };
      onChange([...operations, created]);
      if (draft.type === 'close') onCloseOperationSaved?.();
    }
    cancelEdit();
  };

  const removeOp = async (op: TradeOperation) => {
    const isBase = op.id === firstOpenId;
    const msg = isBase
      ? `「开仓」是底仓记录，删除后成本与做T 估算会失真。确定删除？截图也会一并删除。`
      : `删除「${TRADE_OPERATION_TYPE_LABELS[op.type]}」操作记录？截图也会一并删除。`;
    if (!confirm(msg)) return;
    await tradeRepo.removeOperationImages(op.id);
    onChange(operations.filter((o) => o.id !== op.id));
    if (editingId === op.id) cancelEdit();
  };

  const showPnl = draft.type === 'reduce' || draft.type === 'close';

  return (
    <div className="space-y-4">
      {sorted.length > 0 && <OpsLedgerSummary ledger={ledger} qtyUnit={qtyUnit} />}

      {sorted.length === 0 && !adding && (
        <p className="text-sm text-[var(--color-text-secondary)]">
          还没有操作记录。建议先记一笔「开仓」作为底仓，再记录做T
          加减仓；系统会按均价估算做T 盈亏，避免被交易所单笔显示迷惑。
        </p>
      )}

      <div className="space-y-2">
        {sorted.map((op) => {
          const active = editingId === op.id;
          const isBase = op.id === firstOpenId;
          const est = ledger.opEstimates[op.id];
          return (
            <div
              key={op.id}
              className={`rounded-xl border p-3 transition-colors ${
                active
                  ? 'border-[var(--color-accent)]/40 bg-[var(--color-accent-glow)]'
                  : isBase
                    ? 'border-[var(--color-accent)]/25 bg-[var(--color-accent-glow)]/40'
                    : 'border-[var(--color-border)] bg-[var(--color-bg-elevated)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--color-tag)] text-[var(--color-accent)] font-medium">
                      {TRADE_OPERATION_TYPE_LABELS[op.type]}
                    </span>
                    {isBase && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-accent)] text-[var(--color-accent-on)] font-medium">
                        底仓
                      </span>
                    )}
                    <span className="text-xs text-[var(--color-muted)] font-mono">
                      {formatDateTime(op.executedAt)}
                    </span>
                    {(op.imageIds?.length ?? 0) > 0 && (
                      <span className="text-[10px] text-[var(--color-muted)]">
                        📷 {op.imageIds.length}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-mono text-[var(--color-text)]">
                    价格 {op.price}
                    {op.amount != null && ` · 数量 ${op.amount}`}
                    {!hideAmounts && op.pnlUsdt != null && (
                      <span className={`ml-2 ${pnlClass(op.pnlUsdt)}`}>{formatPnl(op.pnlUsdt)}</span>
                    )}
                  </p>
                  {!hideAmounts && est != null && op.pnlUsdt == null && (
                    <p className={`mt-0.5 text-[11px] font-mono ${pnlClass(est)}`}>
                      相对均价估算 {formatPnl(est)}
                    </p>
                  )}
                  {op.note && (
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)] line-clamp-2">
                      {op.note}
                    </p>
                  )}
                </div>
                {!readOnly && (
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      className="interactive text-xs px-2 py-1 rounded-lg text-[var(--color-accent)] hover:bg-[var(--color-accent-glow)]"
                      onClick={() => startEdit(op)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="interactive text-xs px-2 py-1 rounded-lg text-[var(--color-loss)] hover:bg-[var(--color-loss)]/10"
                      onClick={() => removeOp(op)}
                    >
                      删除
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!readOnly && !adding && !editingId && (
        <Button type="button" variant="secondary" onClick={startAdd}>
          + 新增操作
        </Button>
      )}

      {!readOnly && (adding || editingId) && activeOpId && (
        <div className="rounded-xl border border-[var(--color-accent)]/30 bg-[var(--color-bg-card)] p-4 space-y-4">
          <h4 className="font-display font-semibold text-sm">
            {editingId ? '编辑操作' : '新增操作'}
          </h4>

          {sorted.length === 0 && (
            <p className="text-xs text-[var(--color-accent)] leading-relaxed">
              第一笔建议选「开仓」并填齐数量：它会作为底仓，后续做T 减仓会相对底仓均价估算盈亏。
            </p>
          )}

          <TileRadioGroup
            label="操作类型"
            value={draft.type}
            columns={4}
            onChange={(v) => setDraft((d) => ({ ...d, type: v as TradeOperationType }))}
            options={(Object.entries(TRADE_OPERATION_TYPE_LABELS) as [TradeOperationType, string][]).map(
              ([value, label]) => ({ value, label }),
            )}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="时间">
              <Input
                type="datetime-local"
                value={toLocalDatetime(draft.executedAt)}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, executedAt: fromLocalDatetime(e.target.value) }))
                }
              />
            </Field>
            <Field label="价格">
              <Input
                type="number"
                step="any"
                value={draft.price || ''}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, price: parseFloat(e.target.value) || 0 }))
                }
              />
            </Field>
            <Field
              label={amountLabel(marginUnit, symbol)}
              hint={
                ledger.calculable && (draft.type === 'reduce' || draft.type === 'close')
                  ? `当前持仓约 ${ledger.positionQty}${qtyUnit ? ` ${qtyUnit}` : ''}，底仓 ${ledger.baseQty}`
                  : undefined
              }
            >
              <Input
                type="number"
                step="any"
                value={draft.amount ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    amount: e.target.value ? parseFloat(e.target.value) : undefined,
                  }))
                }
              />
            </Field>
            {showPnl && (
              <Field label="本笔盈亏 (USDT)" hint="可选，以交易所为准；下方有相对均价估算">
                <Input
                  type="number"
                  step="any"
                  value={draft.pnlUsdt ?? ''}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      pnlUsdt: e.target.value ? parseFloat(e.target.value) : undefined,
                    }))
                  }
                />
              </Field>
            )}
          </div>

          {showPnl && draftEstimate != null && !hideAmounts && (
            <p className={`text-xs font-mono ${pnlClass(draftEstimate)}`}>
              相对当前均价估算本笔约 {formatPnl(draftEstimate)}（做T 看这个更不容易被单笔显示带偏）
            </p>
          )}

          {draftWouldErode?.erode && (
            <p className="text-xs text-[var(--color-warn)] leading-relaxed">
              ⚠ 按当前数量保存后，仓位将低于底仓（约剩 {draftWouldErode.positionAfter} /
              底仓 {draftWouldErode.baseQty}）。请确认不是误减原始仓位。
            </p>
          )}

          <Field label="操作复盘" hint="这笔加减仓做对了什么、做错了什么">
            <Textarea
              value={draft.note}
              onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
              placeholder="例：盘中做T减仓，回落再接回…"
            />
          </Field>

          <div>
            <p className="text-sm font-medium text-[var(--color-text)] mb-2">操作截图</p>
            <ImageUploader
              tradeId={activeOpId}
              onChange={async () => {
                const images = await imageRepo.getByTradeId(activeOpId);
                setDraft((d) => ({ ...d, imageIds: images.map((i) => i.id) }));
              }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={saveDraft}>
              {editingId ? '保存操作' : '添加操作'}
            </Button>
            <Button type="button" variant="ghost" onClick={cancelEdit}>
              取消
            </Button>
          </div>
        </div>
      )}

      {readOnly && (
        <p className="text-xs text-[var(--color-muted)]">订单已平仓，操作记录只读</p>
      )}
    </div>
  );
}
