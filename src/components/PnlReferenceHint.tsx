import type { AutoPnlEstimate } from '@/utils/trade-calc';
import { formatPnlEstimateValue, PNL_ESTIMATE_DISCLAIMER } from '@/utils/trade-calc';
import { pnlClass } from '@/utils/format';

interface PnlReferenceHintProps {
  estimate: AutoPnlEstimate;
}

/** 实际盈亏输入框旁的参考估算提示 */
export function PnlReferenceHint({ estimate }: PnlReferenceHintProps) {
  if (estimate.pnlUsdt == null) return null;

  return (
    <p className="text-xs text-[var(--color-muted)] leading-relaxed">
      参考估算（价差×仓位）：
      <span className={`font-mono font-medium mx-1 ${pnlClass(estimate.pnlUsdt)}`}>
        {formatPnlEstimateValue(estimate.pnlUsdt)}
      </span>
      {estimate.pnlPercent != null && (
        <span className={`font-mono ${pnlClass(estimate.pnlPercent)}`}>
          ({estimate.pnlPercent > 0 ? '+' : ''}
          {estimate.pnlPercent.toFixed(2)}%)
        </span>
      )}
      <span className="mx-1">·</span>
      {PNL_ESTIMATE_DISCLAIMER}
    </p>
  );
}
