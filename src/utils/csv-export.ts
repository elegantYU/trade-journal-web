import {
  EMOTIONAL_TAG_LABELS,
  JUDGMENT_TAG_LABELS,
  type DailyReview,
  type TradeRecord,
} from '@/types';
import { formatDateTime, sideLabel } from '@/utils/format';

function escapeCsv(value: unknown): string {
  if (value == null) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(rows: string[][]): string {
  const body = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}

function download(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function dateStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

function boolLabel(v: boolean | undefined): string {
  if (v == null) return '';
  return v ? '是' : '否';
}

function tagsToLabels<T extends string>(tags: T[], labels: Record<T, string>): string {
  return tags.map((t) => labels[t]).join('、');
}

export function exportTradesCsv(trades: TradeRecord[]): void {
  const headers = [
    'ID',
    '交易所',
    '交易对',
    '方向',
    '状态',
    '开仓时间',
    '平仓时间',
    '入场价',
    '出场价',
    '保证金(USDT)',
    '杠杆',
    '盈亏(USDT)',
    '盈亏(%)',
    '判断标签',
    '判断说明',
    '设置止损',
    '止损价',
    '设置止盈',
    '止盈价',
    '遵守止损',
    '计划内',
    '情绪单',
    '情绪类型',
    '自评(1-5)',
    '复盘笔记',
    '截图数量',
    '创建时间',
    '更新时间',
  ];

  const rows = trades.map((t) =>
    [
      t.id,
      t.exchange,
      t.symbol,
      sideLabel(t.side),
      t.status === 'closed' ? '已平仓' : '进行中',
      formatDateTime(t.openedAt),
      t.closedAt ? formatDateTime(t.closedAt) : '',
      t.entryPrice,
      t.exitPrice ?? '',
      t.marginUsdt ?? '',
      t.leverage ?? '',
      t.pnlUsdt ?? '',
      t.pnlPercent ?? '',
      tagsToLabels(t.judgmentTags, JUDGMENT_TAG_LABELS),
      t.judgmentNote,
      boolLabel(t.hasStopLoss),
      t.stopLossPrice ?? '',
      boolLabel(t.hasTakeProfit),
      t.takeProfitPrice ?? '',
      t.followedStopLoss == null ? '' : boolLabel(t.followedStopLoss),
      boolLabel(t.isPlanned),
      boolLabel(t.isEmotional),
      tagsToLabels(t.emotionalTags, EMOTIONAL_TAG_LABELS),
      t.selfScore ?? '',
      t.reviewNote,
      t.imageIds.length,
      formatDateTime(t.createdAt),
      formatDateTime(t.updatedAt),
    ].map(String),
  );

  download(`复盘笔记-交易记录-${dateStamp()}.csv`, toCsv([headers, ...rows]));
}

export function exportDailyReviewsCsv(reviews: DailyReview[]): void {
  const headers = [
    '日期',
    '今日总结',
    '最大收获',
    '最大错误',
    '明日规则',
    '情绪(1-5)',
    '纪律(1-5)',
    '创建时间',
    '更新时间',
  ];

  const rows = reviews.map((r) =>
    [
      r.date,
      r.summary,
      r.highlight,
      r.mistake,
      r.tomorrowRule,
      r.mood,
      r.disciplineScore,
      formatDateTime(r.createdAt),
      formatDateTime(r.updatedAt),
    ].map(String),
  );

  download(`复盘笔记-日复盘-${dateStamp()}.csv`, toCsv([headers, ...rows]));
}

export function exportAllCsv(trades: TradeRecord[], reviews: DailyReview[]): void {
  exportTradesCsv(trades);
  if (reviews.length > 0) {
    setTimeout(() => exportDailyReviewsCsv(reviews), 300);
  }
}
