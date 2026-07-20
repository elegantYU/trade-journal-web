import { v4 as uuid } from 'uuid';
import { db } from '@/db/database';
import type {
  DailyReview,
  DailyReviewDraft,
  SeasonSnapshot,
  StoredImage,
  TradeDraft,
  TradeOperation,
  TradeRecord,
} from '@/types';
import { sortReviewsByDate, sortTradesByTime } from '@/utils/excel-import';
import { markDeleted, markDirty } from '@/services/sync/local-store';
import type { SyncEntityType } from '@/types/cloud';
import { CLOUD_IMAGE_SYNC_ENABLED } from '@/lib/firebase';

function now() {
  return Date.now();
}

/** 入队待同步；永不因同步问题影响本地写入 */
function enqueueDirty(type: SyncEntityType, id: string, updatedAt: number): void {
  // 截图云同步未开启（免费版无 Storage）时，图片仅存本机，不入同步队列。
  if (type === 'image' && !CLOUD_IMAGE_SYNC_ENABLED) return;
  markDirty(type, id, updatedAt).catch(() => {});
}

function enqueueDeleted(type: SyncEntityType, id: string): void {
  if (type === 'image' && !CLOUD_IMAGE_SYNC_ENABLED) return;
  markDeleted(type, id).catch(() => {});
}

function normalizeTrade(t: TradeRecord): TradeRecord {
  return {
    ...t,
    operations: Array.isArray(t.operations) ? t.operations : [],
    imageIds: Array.isArray(t.imageIds) ? t.imageIds : [],
  };
}

async function findTradeOwningImageOwner(ownerId: string): Promise<TradeRecord | undefined> {
  const byId = await db.trades.get(ownerId);
  if (byId) return normalizeTrade(byId);

  const all = await db.trades.toArray();
  return all.map(normalizeTrade).find((t) => t.operations.some((o) => o.id === ownerId));
}

async function appendImageIdToOwner(ownerId: string, imageId: string): Promise<void> {
  const trade = await findTradeOwningImageOwner(ownerId);
  if (!trade) return;

  if (trade.id === ownerId) {
    await db.trades.update(trade.id, {
      imageIds: [...trade.imageIds, imageId],
      updatedAt: now(),
    });
    return;
  }

  const operations = trade.operations.map((op) =>
    op.id === ownerId ? { ...op, imageIds: [...(op.imageIds ?? []), imageId], updatedAt: now() } : op,
  );
  await db.trades.update(trade.id, { operations, updatedAt: now() });
}

async function removeImageIdFromOwner(ownerId: string, imageId: string): Promise<void> {
  const trade = await findTradeOwningImageOwner(ownerId);
  if (!trade) return;

  if (trade.id === ownerId) {
    await db.trades.update(trade.id, {
      imageIds: trade.imageIds.filter((id) => id !== imageId),
      updatedAt: now(),
    });
    return;
  }

  const operations = trade.operations.map((op) =>
    op.id === ownerId
      ? { ...op, imageIds: (op.imageIds ?? []).filter((id) => id !== imageId), updatedAt: now() }
      : op,
  );
  await db.trades.update(trade.id, { operations, updatedAt: now() });
}

export const tradeRepo = {
  async getAll(): Promise<TradeRecord[]> {
    return sortTradesByTime((await db.trades.toArray()).map(normalizeTrade));
  },

  async getById(id: string): Promise<TradeRecord | undefined> {
    const t = await db.trades.get(id);
    return t ? normalizeTrade(t) : undefined;
  },

  async getByDate(dateStr: string): Promise<TradeRecord[]> {
    const start = new Date(`${dateStr}T00:00:00`).getTime();
    const end = new Date(`${dateStr}T23:59:59.999`).getTime();
    const all = (await db.trades.toArray()).map(normalizeTrade);
    return all
      .filter((t) => {
        const ts = t.closedAt ?? t.openedAt;
        return ts >= start && ts <= end;
      })
      .sort((a, b) => (b.closedAt ?? b.openedAt) - (a.closedAt ?? a.openedAt));
  },

  async create(draft: TradeDraft, existingId?: string): Promise<TradeRecord> {
    const ts = now();
    const id = existingId ?? uuid();
    const pendingImages = await db.images.where('tradeId').equals(id).toArray();
    const operations = (draft.operations ?? []).map((op) => ({
      ...op,
      imageIds: op.imageIds ?? [],
    }));

    // 合并已挂在各子操作上的 pending 图片
    for (const op of operations) {
      const opImages = await db.images.where('tradeId').equals(op.id).toArray();
      const ids = new Set(op.imageIds);
      for (const img of opImages) ids.add(img.id);
      op.imageIds = [...ids];
    }

    const record: TradeRecord = {
      ...draft,
      id,
      operations,
      imageIds: pendingImages.map((img) => img.id),
      createdAt: ts,
      updatedAt: ts,
    };
    await db.trades.add(record);
    enqueueDirty('trade', record.id, record.updatedAt);
    return record;
  },

  async update(id: string, patch: Partial<TradeDraft>): Promise<TradeRecord> {
    const existing = await db.trades.get(id);
    if (!existing) throw new Error('交易记录不存在');
    const current = normalizeTrade(existing);
    if (current.status === 'closed' && patch.status === 'open') {
      throw new Error('已平仓订单不可改回进行中');
    }
    const updated: TradeRecord = {
      ...current,
      ...patch,
      operations: patch.operations ?? current.operations,
      updatedAt: now(),
    };
    await db.trades.put(updated);
    enqueueDirty('trade', updated.id, updated.updatedAt);
    return updated;
  },

  async remove(id: string): Promise<void> {
    const trade = await this.getById(id);
    const imageIds: string[] = [];
    await db.transaction('rw', [db.trades, db.images], async () => {
      const ownImages = await db.images.where('tradeId').equals(id).toArray();
      ownImages.forEach((img) => imageIds.push(img.id));
      await db.images.where('tradeId').equals(id).delete();
      if (trade) {
        for (const op of trade.operations) {
          const opImages = await db.images.where('tradeId').equals(op.id).toArray();
          opImages.forEach((img) => imageIds.push(img.id));
          await db.images.where('tradeId').equals(op.id).delete();
        }
      }
      await db.trades.delete(id);
    });
    enqueueDeleted('trade', id);
    imageIds.forEach((imgId) => enqueueDeleted('image', imgId));
  },

  async removeOperationImages(operationId: string): Promise<void> {
    const opImages = await db.images.where('tradeId').equals(operationId).toArray();
    await db.images.where('tradeId').equals(operationId).delete();
    opImages.forEach((img) => enqueueDeleted('image', img.id));
  },

  async removeJudgmentTag(tagId: string): Promise<void> {
    const all = await db.trades.toArray();
    const affected = all.filter((t) => t.judgmentTags.includes(tagId));
    if (!affected.length) return;

    const ts = now();
    await db.transaction('rw', db.trades, async () => {
      for (const t of affected) {
        await db.trades.update(t.id, {
          judgmentTags: t.judgmentTags.filter((x) => x !== tagId),
          updatedAt: ts,
        });
      }
    });
    affected.forEach((t) => enqueueDirty('trade', t.id, ts));
  },
};

export const imageRepo = {
  async getByTradeId(tradeId: string): Promise<StoredImage[]> {
    return db.images.where('tradeId').equals(tradeId).sortBy('createdAt');
  },

  async add(tradeId: string, file: File, caption?: string): Promise<StoredImage> {
    const compressed = await compressImage(file);
    const image: StoredImage = {
      id: uuid(),
      tradeId,
      blob: compressed,
      mimeType: 'image/jpeg',
      caption,
      createdAt: now(),
    };
    await db.images.add(image);
    await appendImageIdToOwner(tradeId, image.id);
    enqueueDirty('image', image.id, image.createdAt);
    const owner = await findTradeOwningImageOwner(tradeId);
    if (owner) enqueueDirty('trade', owner.id, now());
    return image;
  },

  async remove(imageId: string): Promise<void> {
    const image = await db.images.get(imageId);
    if (!image) return;

    await db.transaction('rw', [db.trades, db.images], async () => {
      await removeImageIdFromOwner(image.tradeId, imageId);
      await db.images.delete(imageId);
    });
    enqueueDeleted('image', imageId);
    const owner = await findTradeOwningImageOwner(image.tradeId);
    if (owner) enqueueDirty('trade', owner.id, now());
  },

  async getBlobUrl(imageId: string): Promise<string | null> {
    const image = await db.images.get(imageId);
    if (!image) return null;
    return URL.createObjectURL(image.blob);
  },

  async getStorageStats(): Promise<{ imageCount: number; usedBytes: number }> {
    const images = await db.images.toArray();
    let usedBytes = 0;
    for (const img of images) {
      usedBytes += img.blob.size;
    }
    return { imageCount: images.length, usedBytes };
  },
};

export const dailyReviewRepo = {
  async getByDate(date: string): Promise<DailyReview | undefined> {
    return db.dailyReviews.where('date').equals(date).first();
  },

  async getAll(): Promise<DailyReview[]> {
    return sortReviewsByDate(await db.dailyReviews.toArray());
  },

  async upsert(draft: DailyReviewDraft): Promise<DailyReview> {
    const existing = await db.dailyReviews.where('date').equals(draft.date).first();
    const ts = now();
    if (existing) {
      const updated: DailyReview = { ...existing, ...draft, updatedAt: ts };
      await db.dailyReviews.put(updated);
      enqueueDirty('dailyReview', updated.id, updated.updatedAt);
      return updated;
    }
    const created: DailyReview = { ...draft, id: uuid(), createdAt: ts, updatedAt: ts };
    await db.dailyReviews.add(created);
    enqueueDirty('dailyReview', created.id, created.updatedAt);
    return created;
  },

  async remove(id: string): Promise<void> {
    await db.dailyReviews.delete(id);
    enqueueDeleted('dailyReview', id);
  },
};

export const seasonRepo = {
  async getAll(): Promise<SeasonSnapshot[]> {
    const all = await db.seasons.toArray();
    return all.sort((a, b) => b.endedAt - a.endedAt);
  },

  async getByPeakDesc(): Promise<SeasonSnapshot[]> {
    const all = await db.seasons.toArray();
    return all.sort((a, b) => b.stats.peakPnlUsdt - a.stats.peakPnlUsdt);
  },

  async count(): Promise<number> {
    return db.seasons.count();
  },

  async add(snapshot: SeasonSnapshot): Promise<void> {
    await db.seasons.put(snapshot);
    enqueueDirty('season', snapshot.id, snapshot.updatedAt);
  },
};

async function compressImage(file: File, maxWidth = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('仅支持图片文件');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('无法处理图片'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('压缩失败'))),
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片加载失败'));
    };
    img.src = url;
  });
}

export type { TradeOperation };
