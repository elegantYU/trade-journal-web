import Dexie, { type EntityTable } from 'dexie';
import type { DailyReview, StoredImage, TradeRecord } from '@/types';

class TradeJournalDB extends Dexie {
  trades!: EntityTable<TradeRecord, 'id'>;
  images!: EntityTable<StoredImage, 'id'>;
  dailyReviews!: EntityTable<DailyReview, 'id'>;

  constructor() {
    super('TradeJournalDB');
    this.version(1).stores({
      trades: 'id, symbol, status, openedAt, closedAt, createdAt, updatedAt',
      images: 'id, tradeId, createdAt',
      dailyReviews: 'id, date, createdAt',
    });
  }
}

export const db = new TradeJournalDB();
