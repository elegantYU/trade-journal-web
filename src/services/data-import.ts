import { db } from '@/db/database';
import type { ImportStats } from '@/utils/excel-import';
import { parseExcelFile } from '@/utils/excel-import';
import { v4 as uuid } from 'uuid';

function now() {
  return Date.now();
}

export async function importExcelFile(file: File): Promise<ImportStats> {
  const { trades, reviews } = await parseExcelFile(file);
  const stats: ImportStats = {
    tradesAdded: 0,
    tradesUpdated: 0,
    reviewsAdded: 0,
    reviewsUpdated: 0,
    errors: [],
  };

  await db.transaction('rw', [db.trades, db.dailyReviews], async () => {
    for (const incoming of trades) {
      if (!incoming.symbol) {
        stats.errors.push(`跳过无交易对的记录 ${incoming.id}`);
        continue;
      }
      const existing = await db.trades.get(incoming.id);
      if (existing) {
        await db.trades.put({
          ...incoming,
          imageIds: existing.imageIds,
        });
        stats.tradesUpdated++;
      } else {
        await db.trades.put({ ...incoming, imageIds: [] });
        stats.tradesAdded++;
      }
    }

    for (const incoming of reviews) {
      const existing = await db.dailyReviews.where('date').equals(incoming.date).first();
      if (existing) {
        await db.dailyReviews.put({
          ...incoming,
          id: existing.id,
          createdAt: existing.createdAt,
          updatedAt: now(),
        });
        stats.reviewsUpdated++;
      } else {
        await db.dailyReviews.put({
          ...incoming,
          id: incoming.id || uuid(),
          createdAt: incoming.createdAt || now(),
          updatedAt: now(),
        });
        stats.reviewsAdded++;
      }
    }
  });

  return stats;
}
