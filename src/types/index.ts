export type TradeSide = 'long' | 'short';
export type TradeStatus = 'open' | 'closed';

export type JudgmentTag =
  | 'breakout'
  | 'pullback'
  | 'support_resistance'
  | 'trend_follow'
  | 'news'
  | 'copy_others'
  | 'boredom'
  | 'other';

export type EmotionalTag = 'impulse' | 'revenge' | 'fomo' | 'greed' | 'fear' | 'none';

export interface TradeRecord {
  id: string;
  /** 交易所名称，如 Binance、OKX */
  exchange: string;
  /** 交易对，如 BTCUSDT */
  symbol: string;
  side: TradeSide;
  status: TradeStatus;

  /** 开仓时间 */
  openedAt: number;
  /** 平仓时间 */
  closedAt?: number;

  entryPrice: number;
  exitPrice?: number;
  quantity?: number;
  marginUsdt?: number;
  leverage?: number;

  pnlUsdt?: number;
  pnlPercent?: number;

  /** 判断条件：结构化标签 */
  judgmentTags: JudgmentTag[];
  /** 判断条件：文字说明（为什么做这单） */
  judgmentNote: string;

  /** 是否设置了止损 */
  hasStopLoss: boolean;
  stopLossPrice?: number;
  /** 是否设置了止盈 */
  hasTakeProfit: boolean;
  takeProfitPrice?: number;
  /** 是否遵守了止损纪律 */
  followedStopLoss?: boolean;

  /** 是否情绪做单 */
  isEmotional: boolean;
  emotionalTags: EmotionalTag[];

  /** 是否计划内交易 */
  isPlanned: boolean;

  /** 自评 1-5 */
  selfScore?: number;
  /** 复盘笔记 */
  reviewNote: string;

  /** 关联图片 ID */
  imageIds: string[];

  createdAt: number;
  updatedAt: number;
}

export type TradeDraft = Omit<TradeRecord, 'id' | 'createdAt' | 'updatedAt'>;

export interface StoredImage {
  id: string;
  tradeId: string;
  blob: Blob;
  mimeType: string;
  caption?: string;
  createdAt: number;
}

export interface DailyReview {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** 今日总结 */
  summary: string;
  /** 今日最大收获 */
  highlight: string;
  /** 今日最大错误 */
  mistake: string;
  /** 明日一条规则 */
  tomorrowRule: string;
  /** 今日情绪 1-5 */
  mood: number;
  /** 今日交易纪律自评 1-5 */
  disciplineScore: number;
  createdAt: number;
  updatedAt: number;
}

export type DailyReviewDraft = Omit<DailyReview, 'id' | 'createdAt' | 'updatedAt'>;

export const JUDGMENT_TAG_LABELS: Record<JudgmentTag, string> = {
  breakout: '突破',
  pullback: '回调',
  support_resistance: '支撑/阻力',
  trend_follow: '趋势跟随',
  news: '消息面',
  copy_others: '跟他人',
  boredom: '无聊手痒',
  other: '其他',
};

export const EMOTIONAL_TAG_LABELS: Record<EmotionalTag, string> = {
  impulse: '冲动',
  revenge: '报复',
  fomo: 'FOMO 怕错过',
  greed: '贪婪',
  fear: '恐惧',
  none: '无',
};

export const EXCHANGE_OPTIONS = ['Binance', 'OKX', 'Bybit', 'Bitget', 'Gate', '其他'];
