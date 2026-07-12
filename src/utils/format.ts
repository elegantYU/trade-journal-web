import { format, startOfDay, endOfDay, subDays } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import type { TradeOperation, TradeOperationType, TradeRecord } from '@/types';

export function formatDateTime(ts: number): string {
  return format(new Date(ts), 'yyyy-MM-dd HH:mm', { locale: zhCN });
}

export function formatDate(ts: number): string {
  return format(new Date(ts), 'yyyy-MM-dd', { locale: zhCN });
}

export function formatShortDate(ts: number): string {
  return format(new Date(ts), 'M月d日 HH:mm', { locale: zhCN });
}

export function todayKey(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function yesterdayKey(): string {
  return format(subDays(new Date(), 1), 'yyyy-MM-dd');
}

export function getTradeDisplayTime(trade: TradeRecord): number {
  const ops = trade.operations ?? [];
  if (ops.length > 0) {
    const sorted = [...ops].sort((a, b) => a.executedAt - b.executedAt);
    const closeOp = [...sorted].reverse().find((o) => o.type === 'close');
    if (closeOp) return closeOp.executedAt;
    return sorted[sorted.length - 1].executedAt;
  }
  return trade.closedAt ?? trade.openedAt;
}

export function isToday(ts: number): boolean {
  const d = new Date(ts);
  const now = new Date();
  return d >= startOfDay(now) && d <= endOfDay(now);
}

export function sideLabel(side: TradeRecord['side']): string {
  return side === 'long' ? '做多' : '做空';
}

export function pnlClass(pnl?: number): string {
  if (pnl == null || pnl === 0) return 'text-muted';
  return pnl > 0 ? 'text-profit' : 'text-loss';
}

export function formatPnl(pnl?: number): string {
  if (pnl == null) return '—';
  const sign = pnl > 0 ? '+' : '';
  return `${sign}${pnl.toFixed(2)} USDT`;
}

export function formatPercent(pct?: number): string {
  if (pct == null) return '';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function last7DayKeys(): string[] {
  return Array.from({ length: 7 }, (_, i) => format(subDays(new Date(), i), 'yyyy-MM-dd'));
}

export function emptyTradeDraft(): Omit<TradeRecord, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    exchange: 'Binance',
    symbol: '',
    side: 'long',
    status: 'closed',
    openedAt: Date.now(),
    closedAt: Date.now(),
    entryPrice: 0,
    exitPrice: undefined,
    quantity: undefined,
    marginAmount: undefined,
    marginUnit: 'usdt' as const,
    leverage: undefined,
    pnlUsdt: undefined,
    pnlPercent: undefined,
    judgmentTags: [],
    judgmentNote: '',
    hasStopLoss: false,
    stopLossPrice: undefined,
    hasTakeProfit: false,
    takeProfitPrice: undefined,
    followedStopLoss: undefined,
    isEmotional: false,
    emotionalTags: [],
    isPlanned: true,
    selfScore: undefined,
    reviewNote: '',
    imageIds: [],
    operations: [],
  };
}

export function emptyTradeOperation(
  type: TradeOperationType = 'open',
): Omit<TradeOperation, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    type,
    executedAt: Date.now(),
    price: 0,
    amount: undefined,
    pnlUsdt: undefined,
    note: '',
    imageIds: [],
  };
}

export function emptyDailyReview(date: string) {
  return {
    date,
    summary: '',
    highlight: '',
    mistake: '',
    tomorrowRule: '',
    mood: 3,
    disciplineScore: 3,
  };
}

export function computeStats(trades: TradeRecord[]) {
  const closed = trades.filter((t) => t.status === 'closed');
  const emotional = closed.filter((t) => t.isEmotional);
  const noStopLoss = closed.filter((t) => !t.hasStopLoss);
  const totalPnl = closed.reduce((s, t) => s + (t.pnlUsdt ?? 0), 0);
  const reviewed = closed.filter((t) => t.selfScore != null || t.reviewNote.trim());

  return {
    total: trades.length,
    closedCount: closed.length,
    emotionalCount: emotional.length,
    emotionalRate: closed.length ? Math.round((emotional.length / closed.length) * 100) : 0,
    noStopLossCount: noStopLoss.length,
    totalPnl,
    reviewRate: closed.length ? Math.round((reviewed.length / closed.length) * 100) : 0,
    avgScore:
      closed.filter((t) => t.selfScore != null).length > 0
        ? (
            closed.reduce((s, t) => s + (t.selfScore ?? 0), 0) /
            closed.filter((t) => t.selfScore != null).length
          ).toFixed(1)
        : '—',
  };
}
