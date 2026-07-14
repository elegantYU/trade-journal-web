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

function resolveCollateralUsdt(input: PnlInput): number | undefined {
  const { marginAmount, marginUnit = 'usdt', leverage, entryPrice } = input;
  if (!marginAmount || marginAmount <= 0) return undefined;
  if (marginUnit === 'usdt') return marginAmount;
  if (marginUnit === 'coin' && entryPrice > 0) {
    return (marginAmount * entryPrice) / (leverage && leverage > 0 ? leverage : 1);
  }
  return undefined;
}

function computePnlPercent(pnlUsdt: number, input: PnlInput): number | undefined {
  const collateral = resolveCollateralUsdt(input);
  if (collateral == null || collateral <= 0) return undefined;
  return (pnlUsdt / collateral) * 100;
}

function computePnlUsdtFromPercent(pnlPercent: number, input: PnlInput): number | undefined {
  const collateral = resolveCollateralUsdt(input);
  if (collateral == null || collateral <= 0) return undefined;
  return (pnlPercent / 100) * collateral;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * 参考估算为亏损时，若用户漏填负号（填了正数），自动改成负数，并按保证金重算另一侧。
 * 仅在估算明确为负时生效；不会改用户有意填写的负数。
 */
export function applyManualPnlSignCorrection(
  manual: { pnlUsdt?: number; pnlPercent?: number },
  estimate: AutoPnlEstimate,
  input: PnlInput,
): { pnlUsdt?: number; pnlPercent?: number; corrected: boolean } {
  const estimateIsLoss =
    (estimate.pnlUsdt != null && estimate.pnlUsdt < 0) ||
    (estimate.pnlUsdt == null && estimate.pnlPercent != null && estimate.pnlPercent < 0);

  if (!estimateIsLoss) {
    return { pnlUsdt: manual.pnlUsdt, pnlPercent: manual.pnlPercent, corrected: false };
  }

  let { pnlUsdt, pnlPercent } = manual;
  let corrected = false;

  if (pnlUsdt != null && pnlUsdt > 0) {
    pnlUsdt = -pnlUsdt;
    corrected = true;
    const pct = computePnlPercent(pnlUsdt, input);
    if (pct != null) pnlPercent = round2(pct);
  } else if (pnlPercent != null && pnlPercent > 0) {
    pnlPercent = -pnlPercent;
    corrected = true;
    const usdt = computePnlUsdtFromPercent(pnlPercent, input);
    if (usdt != null) pnlUsdt = round2(usdt);
  }

  return { pnlUsdt, pnlPercent, corrected };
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
