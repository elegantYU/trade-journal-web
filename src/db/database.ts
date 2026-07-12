import Dexie, { type EntityTable } from 'dexie';
import type { BinanceAssetRecord, CacheMetaRecord } from '@/types/binance';
import type { DailyReview, StoredImage, TradeRecord } from '@/types';

class TradeJournalDB extends Dexie {
  trades!: EntityTable<TradeRecord, 'id'>;
  images!: EntityTable<StoredImage, 'id'>;
  dailyReviews!: EntityTable<DailyReview, 'id'>;
  binanceAssets!: EntityTable<BinanceAssetRecord, 'asset'>;
  cacheMeta!: EntityTable<CacheMetaRecord, 'id'>;

  constructor() {
    super('TradeJournalDB');
    this.version(1).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
    });
    this.version(2).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
      binanceAssets: 'asset',
      cacheMeta: 'id',
    });
    this.version(3).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
      binanceAssets: 'asset',
      cacheMeta: 'id',
    }).upgrade(async (tx) => {
      await tx.table('trades').toCollection().modify((trade: Record<string, unknown>) => {
        if (trade.marginUsdt != null && trade.marginAmount == null) {
          trade.marginAmount = trade.marginUsdt;
        }
        if (!trade.marginUnit) {
          trade.marginUnit = 'usdt';
        }
      });
    });
    this.version(4).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
      binanceAssets: 'asset',
      cacheMeta: 'id',
    }).upgrade(async (tx) => {
      await tx.table('trades').toCollection().modify((trade: Record<string, unknown>) => {
        if (!Array.isArray(trade.operations)) {
          trade.operations = [];
        }
      });
    });
  }
}

export const db = new TradeJournalDB();
