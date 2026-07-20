import Dexie, { type EntityTable } from 'dexie';
import type { BinanceAssetRecord, CacheMetaRecord } from '@/types/binance';
import type { DailyReview, SeasonSnapshot, StoredImage, TradeRecord } from '@/types';
import type { LocalSyncState, SyncQueueItem } from '@/types/cloud';

class TradeJournalDB extends Dexie {
  trades!: EntityTable<TradeRecord, 'id'>;
  images!: EntityTable<StoredImage, 'id'>;
  dailyReviews!: EntityTable<DailyReview, 'id'>;
  binanceAssets!: EntityTable<BinanceAssetRecord, 'asset'>;
  cacheMeta!: EntityTable<CacheMetaRecord, 'id'>;
  syncState!: EntityTable<LocalSyncState, 'id'>;
  syncQueue!: EntityTable<SyncQueueItem, 'entityKey'>;
  seasons!: EntityTable<SeasonSnapshot, 'id'>;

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
    // v5：新增云同步相关表（仅新增表，不改动既有业务表字段）
    this.version(5).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
      binanceAssets: 'asset',
      cacheMeta: 'id',
      syncState: 'id',
      syncQueue: 'entityKey, entityType, dirty, deleted',
    });
    // v6：赛季 / 爆仓历史榜单（仅新增表）
    this.version(6).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
      binanceAssets: 'asset',
      cacheMeta: 'id',
      syncState: 'id',
      syncQueue: 'entityKey, entityType, dirty, deleted',
      seasons: 'id, seasonNo, endedAt',
    });
  }
}

export const db = new TradeJournalDB();
