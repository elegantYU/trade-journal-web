import type { MarginUnit, TradeRecord, TradeSide } from '@/types';
import { extractBaseAsset } from '@/utils/symbol';

export interface PnlInput {
  side: TradeSide;
  entryPrice: number;
  exitPrice?: number;
  quantity?: number;
  marginAmount?: number;
  marginUnit?: MarginUnit;
  leverage?: number;
  symbol?: string;
}

/** 推算有效仓位数量（基础资产） */
export function resolveQuantity(input: PnlInput): number | undefined {
  if (input.quantity != null && input.quantity > 0) return input.quantity;

  const { entryPrice, marginAmount, marginUnit = 'usdt', leverage } = input;
  if (!marginAmount || marginAmount <= 0 || !entryPrice || entryPrice <= 0) return undefined;

  if (marginUnit === 'coin') {
    return marginAmount;
  }

  const lev = leverage && leverage > 0 ? leverage : 1;
  const notional = marginAmount * lev;
  return notional / entryPrice;
}

/** 根据价格与仓位自动计算盈亏（USDT 计价） */
export function computeAutoPnl(input: PnlInput): { pnlUsdt?: number; pnlPercent?: number } {
  const { side, entryPrice, exitPrice, marginAmount, marginUnit = 'usdt', leverage } = input;
  if (!exitPrice || !entryPrice || entryPrice <= 0) return {};

  const qty = resolveQuantity(input);
  if (!qty || qty <= 0) return {};

  const priceDiff = side === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice;
  const pnlUsdt = qty * priceDiff;

  let pnlPercent: number | undefined;
  if (marginUnit === 'usdt' && marginAmount && marginAmount > 0) {
    pnlPercent = (pnlUsdt / marginAmount) * 100;
  } else if (marginUnit === 'coin' && marginAmount && marginAmount > 0 && entryPrice > 0) {
    const collateralUsdt = marginAmount * entryPrice / (leverage && leverage > 0 ? leverage : 1);
    if (collateralUsdt > 0) {
      pnlPercent = (pnlUsdt / collateralUsdt) * 100;
    }
  }

  return {
    pnlUsdt: Math.round(pnlUsdt * 100) / 100,
    pnlPercent: pnlPercent != null ? Math.round(pnlPercent * 100) / 100 : undefined,
  };
}

export function formatMarginLabel(symbol: string, unit: MarginUnit = 'usdt'): string {
  if (unit === 'usdt') return '保证金 (USDT)';
  const base = extractBaseAsset(symbol);
  return base ? `数量 (${base})` : '数量 (币种)';
}

export function formatMarginDisplay(
  amount: number | undefined,
  unit: MarginUnit = 'usdt',
  symbol?: string,
): string {
  if (amount == null) return '—';
  if (unit === 'usdt') return `${amount} USDT`;
  const base = symbol ? extractBaseAsset(symbol) : '币';
  return `${amount} ${base}`;
}

export function needsTradeReview(trade: TradeRecord): boolean {
  return (
    trade.status === 'closed' &&
    trade.selfScore == null &&
    !trade.reviewNote.trim()
  );
}
