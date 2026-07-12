import type { TradeOperation, TradeOperationType } from '@/types';
import { TRADE_OPERATION_TYPE_LABELS } from '@/types';

type WithOperations = { operations?: TradeOperation[] };

export function sortOperations(ops: TradeOperation[]): TradeOperation[] {
  return [...ops].sort((a, b) => a.executedAt - b.executedAt);
}

export function getTradeDisplayTimeFromOps(
  trade: WithOperations & { closedAt?: number; openedAt: number },
): number {
  const ops = trade.operations ?? [];
  if (ops.length === 0) return trade.closedAt ?? trade.openedAt;
  const sorted = sortOperations(ops);
  const closeOp = [...sorted].reverse().find((o) => o.type === 'close');
  if (closeOp) return closeOp.executedAt;
  return sorted[sorted.length - 1].executedAt;
}

export function getFirstOpenOperation(trade: WithOperations): TradeOperation | undefined {
  return sortOperations(trade.operations ?? []).find((o) => o.type === 'open');
}

export function getLastCloseOperation(trade: WithOperations): TradeOperation | undefined {
  return [...sortOperations(trade.operations ?? [])].reverse().find((o) => o.type === 'close');
}

export function countOperationImages(trade: WithOperations & { imageIds?: string[] }): number {
  const parent = trade.imageIds?.length ?? 0;
  const ops = (trade.operations ?? []).reduce((s, o) => s + (o.imageIds?.length ?? 0), 0);
  return parent + ops;
}

export function operationTypeLabel(type: TradeOperationType): string {
  return TRADE_OPERATION_TYPE_LABELS[type];
}
