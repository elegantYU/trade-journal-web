import type { AutoPnlEstimate } from '@/utils/trade-calc';
import { formatPnlEstimateValue, PNL_ESTIMATE_DISCLAIMER } from '@/utils/trade-calc';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { pnlClass } from '@/utils/format';

interface PnlReferenceHintProps {
  estimate: AutoPnlEstimate;
}

/** 实际盈亏输入框旁的参考估算提示 */
export function PnlReferenceHint({ estimate }: PnlReferenceHintProps) {
  const { hideAmounts } = usePnlPrivacy();
  if (estimate.pnlUsdt == null && estimate.pnlPercent == null) return null;

  return (
    <p className="text-xs text-[var(--color-muted)] leading-relaxed">
      参考估算（价差×仓位）：
      {!hideAmounts && estimate.pnlUsdt != null && (
        <span className={`font-mono font-medium mx-1 ${pnlClass(estimate.pnlUsdt)}`}>
          {formatPnlEstimateValue(estimate.pnlUsdt)}
        </span>
      )}
      {estimate.pnlPercent != null && (
        <span className={`font-mono ${pnlClass(estimate.pnlPercent)}`}>
          {hideAmounts ? '' : '('}
          {estimate.pnlPercent > 0 ? '+' : ''}
          {estimate.pnlPercent.toFixed(2)}%
          {hideAmounts ? '' : ')'}
        </span>
      )}
      {hideAmounts && estimate.pnlPercent == null && (
        <span className="font-mono mx-1">—</span>
      )}
      <span className="mx-1">·</span>
      {PNL_ESTIMATE_DISCLAIMER}
    </p>
  );
}
