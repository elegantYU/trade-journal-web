import * as XLSX from 'xlsx';
import {
  EMOTIONAL_TAG_LABELS,
  MARGIN_UNIT_LABELS,
  RULE_FOLLOWED_LABELS,
  TRADE_OPERATION_TYPE_LABELS,
  type DailyReview,
  type TradeRecord,
} from '@/types';
import { buildJudgmentLabelMap } from '@/utils/customJudgmentTags';
import { formatDateTime, sideLabel } from '@/utils/format';
import { sortOperations } from '@/utils/trade-operations';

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

function judgmentTagsToLabels(tags: string[]): string {
  const map = buildJudgmentLabelMap();
  return tags.map((t) => map[t] ?? t).join('、');
}

function tradeRows(trades: TradeRecord[]): (string | number)[][] {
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
    '保证金/数量',
    '保证金单位',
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

  const rows = trades.map((t) => [
    t.id,
    t.exchange,
    t.symbol,
    sideLabel(t.side),
    t.status === 'closed' ? '已平仓' : '进行中',
    formatDateTime(t.openedAt),
    t.closedAt ? formatDateTime(t.closedAt) : '',
    t.entryPrice,
    t.exitPrice ?? '',
    t.marginAmount ?? '',
    MARGIN_UNIT_LABELS[t.marginUnit ?? 'usdt'],
    t.leverage ?? '',
    t.pnlUsdt ?? '',
    t.pnlPercent ?? '',
    judgmentTagsToLabels(t.judgmentTags),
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
  ]);

  return [headers, ...rows];
}

function operationRows(trades: TradeRecord[]): (string | number)[][] {
  const headers = [
    '交易ID',
    '操作ID',
    '类型',
    '时间',
    '价格',
    '数量',
    '盈亏(USDT)',
    '笔记',
    '截图数量',
  ];

  const rows: (string | number)[][] = [];
  for (const t of trades) {
    for (const op of sortOperations(t.operations ?? [])) {
      rows.push([
        t.id,
        op.id,
        TRADE_OPERATION_TYPE_LABELS[op.type],
        formatDateTime(op.executedAt),
        op.price,
        op.amount ?? '',
        op.pnlUsdt ?? '',
        op.note,
        op.imageIds?.length ?? 0,
      ]);
    }
  }

  return [headers, ...rows];
}

function reviewRows(reviews: DailyReview[]): (string | number)[][] {
  const headers = [
    '日期',
    '今日总结',
    '最大收获',
    '最大错误',
    '明日规则',
    '昨日规则遵守',
    '情绪(1-5)',
    '纪律(1-5)',
    '创建时间',
    '更新时间',
  ];

  const rows = reviews.map((r) => [
    r.date,
    r.summary,
    r.highlight,
    r.mistake,
    r.tomorrowRule,
    r.yesterdayRuleFollowed ? RULE_FOLLOWED_LABELS[r.yesterdayRuleFollowed] : '',
    r.mood,
    r.disciplineScore,
    formatDateTime(r.createdAt),
    formatDateTime(r.updatedAt),
  ]);

  return [headers, ...rows];
}

function downloadSheet(rows: (string | number)[][], sheetName: string, filename: string): void {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = rows[0].map(() => ({ wch: 16 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

export function exportTradesExcel(trades: TradeRecord[]): void {
  const wb = XLSX.utils.book_new();
  const tradeSheet = XLSX.utils.aoa_to_sheet(tradeRows(trades));
  tradeSheet['!cols'] = tradeRows(trades)[0].map(() => ({ wch: 16 }));
  XLSX.utils.book_append_sheet(wb, tradeSheet, '交易记录');

  const ops = operationRows(trades);
  if (ops.length > 1) {
    const opSheet = XLSX.utils.aoa_to_sheet(ops);
    opSheet['!cols'] = ops[0].map(() => ({ wch: 16 }));
    XLSX.utils.book_append_sheet(wb, opSheet, '操作明细');
  }

  XLSX.writeFile(wb, `复盘笔记-交易记录-${dateStamp()}.xlsx`);
}

export function exportDailyReviewsExcel(reviews: DailyReview[]): void {
  downloadSheet(reviewRows(reviews), '日复盘', `复盘笔记-日复盘-${dateStamp()}.xlsx`);
}

/** 单文件多工作表：交易记录 + 操作明细 + 日复盘 */
export function exportAllExcel(trades: TradeRecord[], reviews: DailyReview[]): void {
  const wb = XLSX.utils.book_new();

  if (trades.length) {
    const ws = XLSX.utils.aoa_to_sheet(tradeRows(trades));
    ws['!cols'] = tradeRows(trades)[0].map(() => ({ wch: 16 }));
    XLSX.utils.book_append_sheet(wb, ws, '交易记录');

    const ops = operationRows(trades);
    if (ops.length > 1) {
      const opSheet = XLSX.utils.aoa_to_sheet(ops);
      opSheet['!cols'] = ops[0].map(() => ({ wch: 16 }));
      XLSX.utils.book_append_sheet(wb, opSheet, '操作明细');
    }
  }

  if (reviews.length) {
    const ws = XLSX.utils.aoa_to_sheet(reviewRows(reviews));
    ws['!cols'] = reviewRows(reviews)[0].map(() => ({ wch: 16 }));
    XLSX.utils.book_append_sheet(wb, ws, '日复盘');
  }

  XLSX.writeFile(wb, `复盘笔记-全部-${dateStamp()}.xlsx`);
}
