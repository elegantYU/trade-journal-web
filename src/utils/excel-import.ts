import * as XLSX from 'xlsx';
import { v4 as uuid } from 'uuid';
import {
  EMOTIONAL_TAG_LABELS,
  RULE_FOLLOWED_LABELS,
  TRADE_OPERATION_TYPE_LABELS,
  type DailyReview,
  type EmotionalTag,
  type MarginUnit,
  type RuleFollowed,
  type TradeOperation,
  type TradeOperationType,
  type TradeRecord,
  type TradeSide,
  type TradeStatus,
} from '@/types';
import { buildJudgmentLabelMap } from '@/utils/customJudgmentTags';

export const TRADE_SHEET_NAME = '交易记录';
export const REVIEW_SHEET_NAME = '日复盘';
export const OPERATION_SHEET_NAME = '操作明细';

function buildJudgmentLabelToKey(): Record<string, string> {
  const map = buildJudgmentLabelMap();
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
}

const EMOTIONAL_LABEL_TO_KEY = Object.fromEntries(
  Object.entries(EMOTIONAL_TAG_LABELS).map(([k, v]) => [v, k]),
) as Record<string, EmotionalTag>;

export interface ParsedImportData {
  trades: TradeRecord[];
  reviews: DailyReview[];
}

export interface ImportStats {
  tradesAdded: number;
  tradesUpdated: number;
  reviewsAdded: number;
  reviewsUpdated: number;
  errors: string[];
}

function cellStr(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())} ${pad(v.getHours())}:${pad(v.getMinutes())}`;
  }
  return String(v).trim();
}

function cellNum(v: unknown): number | undefined {
  if (v == null || v === '') return undefined;
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : undefined;
}

function parseDateTime(v: unknown): number {
  if (v instanceof Date) return v.getTime();
  if (typeof v === 'number' && v > 30000) {
    const dc = XLSX.SSF.parse_date_code(v);
    if (dc) return new Date(dc.y, dc.m - 1, dc.d, dc.H, dc.M, dc.S).getTime();
  }
  const s = cellStr(v);
  if (!s) return Date.now();
  const normalized = s.includes('T') ? s : s.replace(' ', 'T');
  const ts = new Date(normalized).getTime();
  return Number.isFinite(ts) ? ts : Date.now();
}

function parseBool(v: unknown): boolean {
  return cellStr(v) === '是';
}

function parseOptionalBool(v: unknown): boolean | undefined {
  const s = cellStr(v);
  if (!s) return undefined;
  return s === '是';
}

function parseStringTags(v: unknown, map: Record<string, string>): string[] {
  const s = cellStr(v);
  if (!s) return [];
  return s
    .split(/[、,，]/)
    .map((label) => map[label.trim()])
    .filter(Boolean);
}

function parseTags(v: unknown, map: Record<string, EmotionalTag>): EmotionalTag[] {
  const s = cellStr(v);
  if (!s) return [];
  return s
    .split(/[、,，]/)
    .map((label) => map[label.trim()])
    .filter(Boolean);
}

function parseSide(v: unknown): TradeSide {
  return cellStr(v) === '做空' ? 'short' : 'long';
}

const RULE_FOLLOWED_LABEL_TO_KEY = Object.fromEntries(
  Object.entries(RULE_FOLLOWED_LABELS).map(([k, v]) => [v, k]),
) as Record<string, RuleFollowed>;

function parseMarginUnit(v: unknown): MarginUnit {
  const s = cellStr(v);
  if (s === '币种' || s === 'coin') return 'coin';
  return 'usdt';
}

function parseRuleFollowed(v: unknown): RuleFollowed | undefined {
  const s = cellStr(v);
  if (!s) return undefined;
  return RULE_FOLLOWED_LABEL_TO_KEY[s];
}

function parseStatus(v: unknown): TradeStatus {
  return cellStr(v) === '进行中' ? 'open' : 'closed';
}

function isTradeSheet(rows: Record<string, unknown>[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]);
  return keys.includes('ID') || keys.includes('交易对');
}

function isReviewSheet(rows: Record<string, unknown>[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]);
  return keys.includes('日期') && keys.includes('今日总结');
}

function parseTradeRow(row: Record<string, unknown>): TradeRecord | null {
  const id = cellStr(row.ID);
  if (!id) return null;

  const status = parseStatus(row['状态']);
  const closedAtRaw = row['平仓时间'];
  const closedAt = cellStr(closedAtRaw) ? parseDateTime(closedAtRaw) : undefined;

  return {
    id,
    exchange: cellStr(row['交易所']) || 'Binance',
    symbol: cellStr(row['交易对']).toUpperCase(),
    side: parseSide(row['方向']),
    status,
    openedAt: parseDateTime(row['开仓时间']),
    closedAt: status === 'closed' ? closedAt : undefined,
    entryPrice: cellNum(row['入场价']) ?? 0,
    exitPrice: cellNum(row['出场价']),
    marginAmount: cellNum(row['保证金/数量']) ?? cellNum(row['保证金(USDT)']),
    marginUnit: row['保证金单位'] != null && cellStr(row['保证金单位'])
      ? parseMarginUnit(row['保证金单位'])
      : 'usdt',
    leverage: cellNum(row['杠杆']) != null ? Math.round(cellNum(row['杠杆'])!) : undefined,
    pnlUsdt: cellNum(row['盈亏(USDT)']),
    pnlPercent: cellNum(row['盈亏(%)']),
    judgmentTags: parseStringTags(row['判断标签'], buildJudgmentLabelToKey()),
    judgmentNote: cellStr(row['判断说明']),
    hasStopLoss: parseBool(row['设置止损']),
    stopLossPrice: cellNum(row['止损价']),
    hasTakeProfit: parseBool(row['设置止盈']),
    takeProfitPrice: cellNum(row['止盈价']),
    followedStopLoss: parseOptionalBool(row['遵守止损']),
    isPlanned: parseBool(row['计划内']),
    isEmotional: parseBool(row['情绪单']),
    emotionalTags: parseTags(row['情绪类型'], EMOTIONAL_LABEL_TO_KEY),
    selfScore: cellNum(row['自评(1-5)']),
    reviewNote: cellStr(row['复盘笔记']),
    imageIds: [],
    operations: [],
    createdAt: parseDateTime(row['创建时间']),
    updatedAt: parseDateTime(row['更新时间']),
  };
}

const OP_TYPE_LABEL_TO_KEY = Object.fromEntries(
  Object.entries(TRADE_OPERATION_TYPE_LABELS).map(([k, v]) => [v, k]),
) as Record<string, TradeOperationType>;

function parseOperationType(v: unknown): TradeOperationType {
  const s = cellStr(v);
  return OP_TYPE_LABEL_TO_KEY[s] ?? 'add';
}

function isOperationSheet(rows: Record<string, unknown>[]): boolean {
  if (!rows.length) return false;
  const keys = Object.keys(rows[0]);
  return keys.includes('交易ID') && keys.includes('操作ID');
}

function parseOperationRow(row: Record<string, unknown>): { tradeId: string; op: TradeOperation } | null {
  const tradeId = cellStr(row['交易ID']);
  const opId = cellStr(row['操作ID']) || uuid();
  if (!tradeId) return null;

  const ts = Date.now();
  return {
    tradeId,
    op: {
      id: opId,
      type: parseOperationType(row['类型']),
      executedAt: parseDateTime(row['时间']),
      price: cellNum(row['价格']) ?? 0,
      amount: cellNum(row['数量']),
      pnlUsdt: cellNum(row['盈亏(USDT)']),
      note: cellStr(row['笔记']),
      imageIds: [],
      createdAt: ts,
      updatedAt: ts,
    },
  };
}

function parseReviewRow(row: Record<string, unknown>): DailyReview | null {
  const date = cellStr(row['日期']);
  if (!date) return null;

  const mood = cellNum(row['情绪(1-5)']) ?? 3;
  const disciplineScore = cellNum(row['纪律(1-5)']) ?? 3;

  return {
    id: uuid(),
    date,
    summary: cellStr(row['今日总结']),
    highlight: cellStr(row['最大收获']),
    mistake: cellStr(row['最大错误']),
    tomorrowRule: cellStr(row['明日规则']),
    yesterdayRuleFollowed: parseRuleFollowed(row['昨日规则遵守']),
    mood: Math.min(5, Math.max(1, Math.round(mood))),
    disciplineScore: Math.min(5, Math.max(1, Math.round(disciplineScore))),
    createdAt: parseDateTime(row['创建时间']),
    updatedAt: parseDateTime(row['更新时间']),
  };
}

export async function parseExcelFile(file: File): Promise<ParsedImportData> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });

  const trades: TradeRecord[] = [];
  const reviews: DailyReview[] = [];
  const operationBuckets = new Map<string, TradeOperation[]>();
  const errors: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    if (!rows.length) continue;

    if (sheetName === OPERATION_SHEET_NAME || isOperationSheet(rows)) {
      rows.forEach((row) => {
        try {
          const parsed = parseOperationRow(row);
          if (!parsed) return;
          const list = operationBuckets.get(parsed.tradeId) ?? [];
          list.push(parsed.op);
          operationBuckets.set(parsed.tradeId, list);
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e));
        }
      });
      continue;
    }

    if (sheetName === TRADE_SHEET_NAME || isTradeSheet(rows)) {
      rows.forEach((row) => {
        try {
          const t = parseTradeRow(row);
          if (t) trades.push(t);
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e));
        }
      });
      continue;
    }

    if (sheetName === REVIEW_SHEET_NAME || isReviewSheet(rows)) {
      rows.forEach((row) => {
        try {
          const r = parseReviewRow(row);
          if (r) reviews.push(r);
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e));
        }
      });
    }
  }

  for (const trade of trades) {
    const ops = operationBuckets.get(trade.id);
    if (ops?.length) trade.operations = ops;
  }

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }

  if (!trades.length && !reviews.length) {
    throw new Error('未识别到可导入的数据，请使用本应用导出的 Excel 文件');
  }

  return { trades, reviews };
}

export function sortTradesByTime(trades: TradeRecord[]): TradeRecord[] {
  return [...trades].sort((a, b) => (b.closedAt ?? b.openedAt) - (a.closedAt ?? a.openedAt));
}

export function sortReviewsByDate(reviews: DailyReview[]): DailyReview[] {
  return [...reviews].sort((a, b) => b.date.localeCompare(a.date));
}
