import { formatPnl, pnlClass } from '@/utils/format';
import type { OpsLedgerResult } from '@/utils/ops-ledger';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';

interface OpsLedgerSummaryProps {
  ledger: OpsLedgerResult;
  /** 数量单位展示，如 ETH / 张 */
  qtyUnit?: string;
  compact?: boolean;
}

export function OpsLedgerSummary({ ledger, qtyUnit = '', compact }: OpsLedgerSummaryProps) {
  const { hideAmounts } = usePnlPrivacy();
  if (!ledger.calculable && ledger.warnings.length === 0) return null;

  const unit = qtyUnit ? ` ${qtyUnit}` : '';

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 ${
        ledger.erodedBase
          ? 'border-[var(--color-warn)]/40 bg-[var(--color-warn-glow)]'
          : 'border-[var(--color-border)] bg-[var(--color-bg-elevated)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-[var(--color-text-secondary)]">仓位成本与做T盈亏</p>
        <p className="text-[10px] text-[var(--color-muted)]">按均价估算 · 不含手续费</p>
      </div>

      {ledger.calculable && (
        <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <Metric
            label="底仓"
            value={
              ledger.basePrice != null
                ? `${formatQty(ledger.baseQty)}${unit} @ ${ledger.basePrice}`
                : `${formatQty(ledger.baseQty)}${unit}`
            }
            emphasize
          />
          <Metric
            label="当前持仓"
            value={`${formatQty(ledger.positionQty)}${unit}`}
            warn={ledger.erodedBase}
          />
          <Metric
            label="持仓均价"
            value={ledger.avgCost != null ? String(ledger.avgCost) : '—'}
          />
          <Metric
            label="做T已实现"
            value={
              hideAmounts
                ? ledger.realizedCount > 0
                  ? `${ledger.realizedCount} 笔`
                  : '—'
                : formatPnl(ledger.realizedPnlUsdt)
            }
            valueClass={hideAmounts ? undefined : pnlClass(ledger.realizedPnlUsdt)}
          />
        </div>
      )}

      {ledger.erodedBase && (
        <p className="text-xs text-[var(--color-warn)] leading-relaxed">
          当前仓位已低于底仓（少约 {formatQty(ledger.erodedQty)}
          {unit}）。做T 通常只减加仓部分；若非有意减底仓，请检查减仓数量。
        </p>
      )}

      {!ledger.erodedBase && ledger.warnings.length > 0 && (
        <ul className="text-[11px] text-[var(--color-muted)] space-y-0.5">
          {ledger.warnings
            .filter((w) => !w.includes('低于底仓'))
            .map((w) => (
              <li key={w}>· {w}</li>
            ))}
        </ul>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  emphasize,
  warn,
  valueClass,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
  warn?: boolean;
  valueClass?: string;
}) {
  return (
    <div>
      <div className="text-[10px] text-[var(--color-muted)] mb-0.5">{label}</div>
      <div
        className={`font-mono text-sm font-medium ${
          valueClass ??
          (warn
            ? 'text-[var(--color-warn)]'
            : emphasize
              ? 'text-[var(--color-accent)]'
              : 'text-[var(--color-text)]')
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function formatQty(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return n.toFixed(2);
  if (Math.abs(n) >= 1) return n.toFixed(4).replace(/\.?0+$/, '');
  return n.toPrecision(4).replace(/\.?0+$/, '');
}
