import type { TradeRecord } from '@/types';
import { buildJudgmentLabelMap } from '@/utils/customJudgmentTags';
import { getTradeDisplayTime } from '@/utils/format';

export type StatsPeriod = 7 | 30 | 0;

export interface TagStats {
  tag: string;
  label: string;
  count: number;
  wins: number;
  losses: number;
  winRate: number;
  totalPnl: number;
  /** 有填写盈亏%的均值；无则 undefined */
  avgPnlPercent?: number;
}

export interface PeriodStats {
  total: number;
  closedCount: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  totalPnl: number;
  avgPnl: number;
  /** 有填写盈亏%的均值；无则 undefined */
  avgPnlPercent?: number;
  emotionalCount: number;
  emotionalRate: number;
  plannedCount: number;
  plannedRate: number;
  stopLossSetCount: number;
  stopLossSetRate: number;
  stopLossFollowedCount: number;
  stopLossFollowedRate: number;
  reviewCount: number;
  reviewRate: number;
  tagBreakdown: TagStats[];
}

function filterByPeriod(trades: TradeRecord[], days: StatsPeriod): TradeRecord[] {
  if (days === 0) return trades;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return trades.filter((t) => getTradeDisplayTime(t) >= cutoff);
}

function isWin(t: TradeRecord): boolean {
  return (t.pnlUsdt ?? 0) > 0;
}

function isLoss(t: TradeRecord): boolean {
  return (t.pnlUsdt ?? 0) < 0;
}

export function computePeriodStats(trades: TradeRecord[], days: StatsPeriod): PeriodStats {
  const filtered = filterByPeriod(trades, days);
  const closed = filtered.filter((t) => t.status === 'closed');
  const withPnl = closed.filter((t) => t.pnlUsdt != null);
  const wins = withPnl.filter(isWin);
  const losses = withPnl.filter(isLoss);
  const emotional = closed.filter((t) => t.isEmotional);
  const planned = closed.filter((t) => t.isPlanned);
  const stopLossSet = closed.filter((t) => t.hasStopLoss);
  const stopLossFollowed = closed.filter((t) => t.followedStopLoss === true);
  const reviewed = closed.filter((t) => t.selfScore != null || t.reviewNote.trim());
  const totalPnl = closed.reduce((s, t) => s + (t.pnlUsdt ?? 0), 0);
  const withPct = closed.filter((t) => t.pnlPercent != null);
  const avgPnlPercent = withPct.length
    ? Math.round((withPct.reduce((s, t) => s + (t.pnlPercent ?? 0), 0) / withPct.length) * 100) / 100
    : undefined;

  const labelMap = buildJudgmentLabelMap();
  const tagMap = new Map<string, TagStats & { pctSum: number; pctCount: number }>();

  for (const t of closed) {
    const tags = t.judgmentTags.length ? t.judgmentTags : ['other'];
    for (const tag of tags) {
      let stat = tagMap.get(tag);
      if (!stat) {
        stat = {
          tag,
          label: labelMap[tag] ?? tag,
          count: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          totalPnl: 0,
          pctSum: 0,
          pctCount: 0,
        };
        tagMap.set(tag, stat);
      }
      stat.count++;
      stat.totalPnl += t.pnlUsdt ?? 0;
      if (t.pnlPercent != null) {
        stat.pctSum += t.pnlPercent;
        stat.pctCount++;
      }
      if (isWin(t)) stat.wins++;
      if (isLoss(t)) stat.losses++;
    }
  }

  const tagBreakdown = [...tagMap.values()]
    .map(({ pctSum, pctCount, ...s }) => ({
      ...s,
      totalPnl: Math.round(s.totalPnl * 100) / 100,
      winRate: s.wins + s.losses > 0 ? Math.round((s.wins / (s.wins + s.losses)) * 100) : 0,
      avgPnlPercent:
        pctCount > 0 ? Math.round((pctSum / pctCount) * 100) / 100 : undefined,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    total: filtered.length,
    closedCount: closed.length,
    winCount: wins.length,
    lossCount: losses.length,
    winRate: wins.length + losses.length > 0 ? Math.round((wins.length / (wins.length + losses.length)) * 100) : 0,
    totalPnl: Math.round(totalPnl * 100) / 100,
    avgPnl: withPnl.length ? Math.round((totalPnl / withPnl.length) * 100) / 100 : 0,
    avgPnlPercent,
    emotionalCount: emotional.length,
    emotionalRate: closed.length ? Math.round((emotional.length / closed.length) * 100) : 0,
    plannedCount: planned.length,
    plannedRate: closed.length ? Math.round((planned.length / closed.length) * 100) : 0,
    stopLossSetCount: stopLossSet.length,
    stopLossSetRate: closed.length ? Math.round((stopLossSet.length / closed.length) * 100) : 0,
    stopLossFollowedCount: stopLossFollowed.length,
    stopLossFollowedRate: stopLossSet.length ? Math.round((stopLossFollowed.length / stopLossSet.length) * 100) : 0,
    reviewCount: reviewed.length,
    reviewRate: closed.length ? Math.round((reviewed.length / closed.length) * 100) : 0,
    tagBreakdown,
  };
}

export interface BlowupStats {
  tradeCount: number;
  closedTradeCount: number;
  totalPnlUsdt: number;
  /** 按平仓时间累加时出现过的最高累计收益 */
  peakPnlUsdt: number;
  finalPnlUsdt: number;
  /** 当前数据里最早开仓时间，作为赛季起点近似 */
  startedAt: number;
}

/** 爆仓/重置时汇总当前全部交易的赛季成绩 */
export function computeBlowupStats(trades: TradeRecord[]): BlowupStats {
  const closed = trades
    .filter((t) => t.status === 'closed' && t.pnlUsdt != null)
    .sort((a, b) => (a.closedAt ?? a.openedAt) - (b.closedAt ?? b.openedAt));

  let running = 0;
  let peak = 0;
  let hasAny = false;
  for (const t of closed) {
    running += t.pnlUsdt ?? 0;
    if (!hasAny || running > peak) {
      peak = running;
      hasAny = true;
    }
  }

  const startedAt = trades.length
    ? Math.min(...trades.map((t) => t.openedAt ?? t.createdAt ?? Date.now()))
    : Date.now();

  return {
    tradeCount: trades.length,
    closedTradeCount: closed.length,
    totalPnlUsdt: Math.round(running * 100) / 100,
    peakPnlUsdt: Math.round((hasAny ? peak : 0) * 100) / 100,
    finalPnlUsdt: Math.round(running * 100) / 100,
    startedAt,
  };
}

export function periodLabel(days: StatsPeriod): string {
  if (days === 7) return '近 7 天';
  if (days === 30) return '近 30 天';
  return '全部';
}
