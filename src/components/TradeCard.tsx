import { Link } from 'react-router-dom';
import type { TradeRecord } from '@/types';
import {
  formatPnl,
  formatPercent,
  formatShortDate,
  getTradeDisplayTime,
  pnlClass,
  sideLabel,
} from '@/utils/format';

interface TradeCardProps {
  trade: TradeRecord;
}

export function TradeCard({ trade }: TradeCardProps) {
  const time = getTradeDisplayTime(trade);
  const sideColor = trade.side === 'long' ? 'text-[var(--color-long)]' : 'text-[var(--color-short)]';

  return (
    <Link
      to={`/trades/${trade.id}`}
      className="glass-card block p-4 hover:border-[var(--color-accent)]/30 hover:bg-[var(--color-bg-hover)] transition-all group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono font-semibold text-[var(--color-text)]">{trade.symbol || '未命名'}</span>
            <span className={`text-xs font-medium ${sideColor}`}>{sideLabel(trade.side)}</span>
            {trade.isEmotional && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/10 text-[var(--color-loss)]">情绪单</span>
            )}
            {!trade.hasStopLoss && trade.status === 'closed' && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-400">无止损</span>
            )}
            {trade.isPlanned === false && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/10 text-yellow-400">非计划</span>
            )}
          </div>
          <div className="mt-1 text-xs text-[var(--color-muted)]">
            {trade.exchange} · {formatShortDate(time)}
          </div>
          {trade.judgmentNote && (
            <p className="mt-2 text-sm text-[var(--color-text-secondary)] line-clamp-1">{trade.judgmentNote}</p>
          )}
        </div>

        <div className="text-right shrink-0">
          <div className={`font-mono text-sm font-medium ${pnlClass(trade.pnlUsdt)}`}>
            {formatPnl(trade.pnlUsdt)}
          </div>
          {trade.pnlPercent != null && (
            <div className={`font-mono text-xs ${pnlClass(trade.pnlPercent)}`}>
              {formatPercent(trade.pnlPercent)}
            </div>
          )}
          {trade.selfScore != null && (
            <div className="mt-1 text-[10px] text-[var(--color-muted)]">自评 {trade.selfScore}/5</div>
          )}
        </div>
      </div>

      {trade.imageIds.length > 0 && (
        <div className="mt-2 text-[10px] text-[var(--color-muted)]">📷 {trade.imageIds.length} 张截图</div>
      )}
    </Link>
  );
}
