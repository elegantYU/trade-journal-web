export type TradeSide = 'long' | 'short';
export type TradeStatus = 'open' | 'closed';
export type MarginUnit = 'usdt' | 'coin';
export type RuleFollowed = 'yes' | 'partial' | 'no';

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
  /** 保证金或仓位数量（单位由 marginUnit 决定） */
  marginAmount?: number;
  /** usdt=保证金(USDT)；coin=币种数量（如 40 ETH） */
  marginUnit?: MarginUnit;
  leverage?: number;

  /** 实际盈亏（以交易所结算为准，手动填写） */
  pnlUsdt?: number;
  pnlPercent?: number;

  /** 判断条件：结构化标签（内置 + 自定义 custom_ 前缀） */
  judgmentTags: string[];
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
  /** 对昨日「明日规则」的遵守情况（记录在今日复盘中） */
  yesterdayRuleFollowed?: RuleFollowed;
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

export const MARGIN_UNIT_LABELS: Record<MarginUnit, string> = {
  usdt: 'USDT',
  coin: '币种',
};

export const RULE_FOLLOWED_LABELS: Record<RuleFollowed, string> = {
  yes: '遵守了',
  partial: '部分遵守',
  no: '没遵守',
};

export const EXCHANGE_OPTIONS = ['Binance', 'OKX', 'Bybit', 'Bitget', 'Gate', '其他'];
