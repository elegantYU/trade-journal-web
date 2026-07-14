import { Link } from 'react-router-dom';
import { AssetLogo } from '@/components/AssetLogo';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import type { TradeRecord } from '@/types';
import {
  formatPnl,
  formatPercent,
  formatShortDate,
  getTradeDisplayTime,
  pnlClass,
  sideLabel,
} from '@/utils/format';
import { formatMarginDisplay, needsTradeReview } from '@/utils/trade-calc';
import { countOperationImages } from '@/utils/trade-operations';

interface TradeCardProps {
  trade: TradeRecord;
}

export function TradeCard({ trade }: TradeCardProps) {
  const { hideAmounts } = usePnlPrivacy();
  const time = getTradeDisplayTime(trade);
  const sideColor = trade.side === 'long' ? 'text-[var(--color-long)]' : 'text-[var(--color-short)]';
  const opCount = trade.operations?.length ?? 0;
  const shotCount = countOperationImages(trade);

  return (
    <Link
      to={`/trades/${trade.id}`}
      className="interactive glass-card block p-4 hover:border-[var(--color-accent)]/25 transition-all"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3 min-w-0">
          {trade.symbol && <AssetLogo symbol={trade.symbol} size={36} className="mt-0.5" />}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-semibold text-[var(--color-text)]">
                {trade.symbol || '未命名'}
              </span>
              <span className={`text-xs font-medium ${sideColor}`}>{sideLabel(trade.side)}</span>
              {trade.isEmotional && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-loss)]/10 text-[var(--color-loss)]">
                  情绪单
                </span>
              )}
              {!trade.hasStopLoss && trade.status === 'closed' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-warn-glow)] text-[var(--color-warn)]">
                  无止损
                </span>
              )}
              {trade.status === 'open' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-accent-glow)] text-[var(--color-accent)]">
                  进行中
                </span>
              )}
              {needsTradeReview(trade) && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-warn-glow)] text-[var(--color-warn)]">
                  待复盘
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-[var(--color-muted)]">
              {trade.exchange} · {formatShortDate(time)}
              {trade.marginAmount != null && (
                <> · {formatMarginDisplay(trade.marginAmount, trade.marginUnit, trade.symbol)}</>
              )}
              {opCount > 0 && <> · {opCount} 次操作</>}
            </div>
            {trade.judgmentNote && (
              <p className="mt-2 text-sm text-[var(--color-text-secondary)] line-clamp-1 leading-relaxed">
                {trade.judgmentNote}
              </p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          {hideAmounts ? (
            trade.pnlPercent != null ? (
              <div className={`font-mono text-sm font-medium ${pnlClass(trade.pnlPercent)}`}>
                {formatPercent(trade.pnlPercent)}
              </div>
            ) : (
              <div className="font-mono text-sm text-[var(--color-muted)]">—</div>
            )
          ) : (
            <>
              <div className={`font-mono text-sm font-medium ${pnlClass(trade.pnlUsdt)}`}>
                {formatPnl(trade.pnlUsdt)}
              </div>
              {trade.pnlPercent != null && (
                <div className={`font-mono text-xs ${pnlClass(trade.pnlPercent)}`}>
                  {formatPercent(trade.pnlPercent)}
                </div>
              )}
            </>
          )}
          {trade.selfScore != null && (
            <div className="mt-1 text-[10px] text-[var(--color-muted)]">自评 {trade.selfScore}/5</div>
          )}
        </div>
      </div>

      {shotCount > 0 && (
        <div className="mt-2 text-[10px] text-[var(--color-muted)]">📷 {shotCount} 张截图</div>
      )}
    </Link>
  );
}
