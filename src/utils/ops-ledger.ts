import type { MarginUnit, TradeOperation, TradeSide } from '@/types';
import { sortOperations } from '@/utils/trade-operations';

export interface OpsLedgerInput {
  operations: TradeOperation[];
  side: TradeSide;
  marginUnit?: MarginUnit;
  leverage?: number;
}

export interface OpsLedgerResult {
  /** 是否有足够数量信息可计算 */
  calculable: boolean;
  /** 底仓数量（首次开仓换算后的仓位数量） */
  baseQty: number;
  /** 底仓开仓价 */
  basePrice?: number;
  /** 当前剩余仓位数量 */
  positionQty: number;
  /** 加权平均成本价 */
  avgCost?: number;
  /** 做T/减仓已实现盈亏（按成本估算，USDT） */
  realizedPnlUsdt: number;
  /** 产生已实现盈亏的减仓/平仓次数 */
  realizedCount: number;
  /** 当前仓位是否已低于底仓 */
  erodedBase: boolean;
  /** 相对底仓少了多少 */
  erodedQty: number;
  warnings: string[];
  /** 每笔操作当时的已实现盈亏估算（仅减仓/平仓） */
  opEstimates: Record<string, number | undefined>;
}

function toQty(
  amount: number | undefined,
  price: number,
  marginUnit: MarginUnit,
  leverage?: number,
): number | undefined {
  if (amount == null || !(amount > 0) || !(price > 0)) return undefined;
  if (marginUnit === 'coin') return amount;
  const lev = leverage && leverage > 0 ? leverage : 1;
  return (amount * lev) / price;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function roundQty(n: number): number {
  return Math.round(n * 1e8) / 1e8;
}

/**
 * 根据开/加/减/平流水估算底仓、均价与做T已实现盈亏。
 * 采用加权平均成本法；减仓不改变剩余仓位均价。
 */
export function computeOpsLedger(input: OpsLedgerInput): OpsLedgerResult {
  const { side, marginUnit = 'usdt', leverage } = input;
  const ops = sortOperations(input.operations ?? []);
  const empty: OpsLedgerResult = {
    calculable: false,
    baseQty: 0,
    positionQty: 0,
    realizedPnlUsdt: 0,
    realizedCount: 0,
    erodedBase: false,
    erodedQty: 0,
    warnings: [],
    opEstimates: {},
  };

  if (ops.length === 0) return empty;

  let positionQty = 0;
  let avgCost: number | undefined;
  let baseQty = 0;
  let basePrice: number | undefined;
  let realizedPnlUsdt = 0;
  let realizedCount = 0;
  let sawQty = false;
  const warnings: string[] = [];
  const opEstimates: Record<string, number | undefined> = {};

  for (const op of ops) {
    const qty = toQty(op.amount, op.price, marginUnit, leverage);

    if (op.type === 'open' || op.type === 'add') {
      if (qty == null) {
        warnings.push(`${op.type === 'open' ? '开仓' : '加仓'}未填数量，无法准确估算成本`);
        continue;
      }
      sawQty = true;
      if (op.type === 'open' && baseQty <= 0) {
        baseQty = qty;
        basePrice = op.price;
      }
      if (positionQty <= 0 || avgCost == null) {
        avgCost = op.price;
        positionQty = qty;
      } else {
        avgCost = (positionQty * avgCost + qty * op.price) / (positionQty + qty);
        positionQty += qty;
      }
      continue;
    }

    if (op.type === 'reduce' || op.type === 'close') {
      if (qty == null) {
        warnings.push(`${op.type === 'close' ? '平仓' : '减仓'}未填数量，无法估算本笔做T盈亏`);
        if (op.type === 'close') {
          positionQty = 0;
        }
        continue;
      }
      sawQty = true;

      let reduceQty = qty;
      if (reduceQty > positionQty + 1e-12) {
        warnings.push(
          `${op.type === 'close' ? '平仓' : '减仓'}数量超过当前持仓，已按剩余仓位估算`,
        );
        reduceQty = positionQty;
      }

      if (reduceQty > 0 && avgCost != null) {
        const diff = side === 'long' ? op.price - avgCost : avgCost - op.price;
        const est = round2(diff * reduceQty);
        opEstimates[op.id] = est;
        realizedPnlUsdt += est;
        realizedCount += 1;
      }

      positionQty = Math.max(0, positionQty - reduceQty);
      if (op.type === 'close') positionQty = 0;
    }
  }

  positionQty = roundQty(positionQty);
  baseQty = roundQty(baseQty);
  const erodedQty = baseQty > 0 ? roundQty(Math.max(0, baseQty - positionQty)) : 0;
  const erodedBase = baseQty > 0 && positionQty + 1e-12 < baseQty;

  if (erodedBase) {
    warnings.push('当前仓位已低于底仓，可能误减了原始仓位');
  }

  return {
    calculable: sawQty && baseQty > 0,
    baseQty,
    basePrice,
    positionQty,
    avgCost: avgCost != null ? round2(avgCost) : undefined,
    realizedPnlUsdt: round2(realizedPnlUsdt),
    realizedCount,
    erodedBase,
    erodedQty,
    warnings: [...new Set(warnings)],
    opEstimates,
  };
}

/** 预览：若再追加/替换一笔操作，是否会侵蚀底仓 */
export function wouldErodeBase(
  input: OpsLedgerInput,
  nextOp: Pick<TradeOperation, 'type' | 'price' | 'amount'>,
  replaceId?: string,
): { erode: boolean; positionAfter: number; baseQty: number } {
  const ops = sortOperations(input.operations ?? []).filter((o) => o.id !== replaceId);
  const preview: TradeOperation = {
    id: replaceId ?? '__preview__',
    type: nextOp.type,
    executedAt: Date.now(),
    price: nextOp.price,
    amount: nextOp.amount,
    note: '',
    imageIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const ledger = computeOpsLedger({
    ...input,
    operations: [...ops, preview],
  });
  return {
    erode: ledger.erodedBase,
    positionAfter: ledger.positionQty,
    baseQty: ledger.baseQty,
  };
}

/** 估算单笔减仓相对当前均价的盈亏（保存前草稿提示） */
export function estimateReducePnl(
  input: OpsLedgerInput,
  draft: Pick<TradeOperation, 'type' | 'price' | 'amount'>,
  replaceId?: string,
): number | undefined {
  if (draft.type !== 'reduce' && draft.type !== 'close') return undefined;
  const ops = sortOperations(input.operations ?? []).filter((o) => o.id !== replaceId);
  const before = computeOpsLedger({ ...input, operations: ops });
  if (before.avgCost == null || before.positionQty <= 0) return undefined;

  const qty = toQty(draft.amount, draft.price, input.marginUnit ?? 'usdt', input.leverage);
  if (qty == null || qty <= 0) return undefined;

  const reduceQty = Math.min(qty, before.positionQty);
  const diff =
    input.side === 'long' ? draft.price - before.avgCost : before.avgCost - draft.price;
  return round2(diff * reduceQty);
}
