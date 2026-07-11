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

/** 价差估算结果（仅供参考） */
export interface AutoPnlEstimate {
  pnlUsdt?: number;
  pnlPercent?: number;
}

export const PNL_ESTIMATE_DISCLAIMER =
  '不含手续费、资金费、滑点等，请对照交易所后手动填写实际盈亏。';

export function resolveQuantity(input: PnlInput): number | undefined {
  if (input.quantity != null && input.quantity > 0) return input.quantity;

  const { entryPrice, marginAmount, marginUnit = 'usdt', leverage } = input;
  if (!marginAmount || marginAmount <= 0 || !entryPrice || entryPrice <= 0) return undefined;

  if (marginUnit === 'coin') return marginAmount;

  const lev = leverage && leverage > 0 ? leverage : 1;
  return (marginAmount * lev) / entryPrice;
}

function computePnlPercent(pnlUsdt: number, input: PnlInput): number | undefined {
  const { marginAmount, marginUnit = 'usdt', leverage, entryPrice } = input;
  if (marginUnit === 'usdt' && marginAmount && marginAmount > 0) {
    return (pnlUsdt / marginAmount) * 100;
  }
  if (marginUnit === 'coin' && marginAmount && marginAmount > 0 && entryPrice > 0) {
    const collateralUsdt = (marginAmount * entryPrice) / (leverage && leverage > 0 ? leverage : 1);
    if (collateralUsdt > 0) return (pnlUsdt / collateralUsdt) * 100;
  }
  return undefined;
}

/** 按开平仓价差 × 仓位估算（仅供参考） */
export function computeAutoPnl(input: PnlInput): AutoPnlEstimate {
  const { side, entryPrice, exitPrice } = input;
  if (!exitPrice || !entryPrice || entryPrice <= 0) return {};

  const qty = resolveQuantity(input);
  if (!qty || qty <= 0) return {};

  const priceDiff = side === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice;
  const pnlUsdt = qty * priceDiff;
  const pnlPercent = computePnlPercent(pnlUsdt, input);

  return {
    pnlUsdt: Math.round(pnlUsdt * 100) / 100,
    pnlPercent: pnlPercent != null ? Math.round(pnlPercent * 100) / 100 : undefined,
  };
}

export function computeAutoPnlFromTrade(trade: TradeRecord): AutoPnlEstimate {
  return computeAutoPnl({
    side: trade.side,
    entryPrice: trade.entryPrice,
    exitPrice: trade.exitPrice,
    quantity: trade.quantity,
    marginAmount: trade.marginAmount,
    marginUnit: trade.marginUnit,
    leverage: trade.leverage,
    symbol: trade.symbol,
  });
}

export function formatPnlEstimateValue(pnl?: number): string {
  if (pnl == null) return '—';
  const sign = pnl > 0 ? '+' : '';
  return `${sign}${pnl.toFixed(2)} USDT`;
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
  return trade.status === 'closed' && trade.selfScore == null && !trade.reviewNote.trim();
}
