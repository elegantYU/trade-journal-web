import { v4 as uuid } from 'uuid';
import { db } from '@/db/database';
import type {
  LocalSyncState,
  SyncEntityType,
  SyncQueueItem,
} from '@/types/cloud';

const STATE_ID = 'local' as const;

/** 当队列出现新 dirty 项时派发，供引擎 debounce 推送 */
export const SYNC_DIRTY_EVENT = 'trade-journal-sync-dirty';

function defaultState(): LocalSyncState {
  return {
    id: STATE_ID,
    linkedUid: null,
    linkedEmail: null,
    firstLinkedAt: null,
    syncEnabled: false,
    lastPullAt: null,
    lastPushAt: null,
    currentSeasonId: null,
    currentSeasonNo: null,
  };
}

export async function getSyncState(): Promise<LocalSyncState> {
  const existing = await db.syncState.get(STATE_ID);
  if (existing) return existing;
  const created = defaultState();
  await db.syncState.put(created);
  return created;
}

export async function patchSyncState(
  patch: Partial<Omit<LocalSyncState, 'id'>>,
): Promise<LocalSyncState> {
  const current = await getSyncState();
  const next: LocalSyncState = { ...current, ...patch, id: STATE_ID };
  await db.syncState.put(next);
  return next;
}

export function entityKey(type: SyncEntityType, id: string): string {
  return `${type}:${id}`;
}

/** 标记实体为待同步（新增/修改） */
export async function markDirty(
  type: SyncEntityType,
  id: string,
  updatedAt: number,
): Promise<void> {
  const key = entityKey(type, id);
  const prev = await db.syncQueue.get(key);
  const item: SyncQueueItem = {
    entityKey: key,
    entityType: type,
    entityId: id,
    dirty: 1,
    deleted: 0,
    lastLocalUpdatedAt: updatedAt,
    lastSyncedAt: prev?.lastSyncedAt ?? null,
    lastSyncError: null,
    retryCount: 0,
  };
  await db.syncQueue.put(item);
  notifyDirty();
}

/** 标记实体为待删除（tombstone） */
export async function markDeleted(type: SyncEntityType, id: string): Promise<void> {
  const key = entityKey(type, id);
  const prev = await db.syncQueue.get(key);
  const item: SyncQueueItem = {
    entityKey: key,
    entityType: type,
    entityId: id,
    dirty: 1,
    deleted: 1,
    lastLocalUpdatedAt: Date.now(),
    lastSyncedAt: prev?.lastSyncedAt ?? null,
    lastSyncError: null,
    retryCount: 0,
  };
  await db.syncQueue.put(item);
  notifyDirty();
}

/** 拉取时把远端已知实体登记为「干净」，避免下次误判为需上传 */
export async function markSynced(
  type: SyncEntityType,
  id: string,
  syncedAt: number,
  updatedAt: number,
): Promise<void> {
  const key = entityKey(type, id);
  const item: SyncQueueItem = {
    entityKey: key,
    entityType: type,
    entityId: id,
    dirty: 0,
    deleted: 0,
    lastLocalUpdatedAt: updatedAt,
    lastSyncedAt: syncedAt,
    lastSyncError: null,
    retryCount: 0,
  };
  await db.syncQueue.put(item);
}

/** 远端实体被删除后清理本地队列记录 */
export async function dropQueueItem(type: SyncEntityType, id: string): Promise<void> {
  await db.syncQueue.delete(entityKey(type, id));
}

export async function getDirtyItems(): Promise<SyncQueueItem[]> {
  return db.syncQueue.where('dirty').equals(1).toArray();
}

export async function getPendingCount(): Promise<number> {
  return db.syncQueue.where('dirty').equals(1).count();
}

export async function markItemError(key: string, message: string): Promise<void> {
  const prev = await db.syncQueue.get(key);
  if (!prev) return;
  await db.syncQueue.put({
    ...prev,
    lastSyncError: message,
    retryCount: prev.retryCount + 1,
  });
}

/** 将本地全部业务实体登记为 dirty（首次「上传本机」用） */
export async function enqueueAllLocal(): Promise<void> {
  const [trades, reviews, images, seasons] = await Promise.all([
    db.trades.toArray(),
    db.dailyReviews.toArray(),
    db.images.toArray(),
    db.seasons.toArray(),
  ]);
  const now = Date.now();
  const items: SyncQueueItem[] = [];
  for (const t of trades) {
    items.push(buildDirty('trade', t.id, t.updatedAt ?? now));
  }
  for (const r of reviews) {
    items.push(buildDirty('dailyReview', r.id, r.updatedAt ?? now));
  }
  for (const img of images) {
    items.push(buildDirty('image', img.id, img.createdAt ?? now));
  }
  for (const s of seasons) {
    items.push(buildDirty('season', s.id, s.updatedAt ?? now));
  }
  if (items.length) {
    await db.syncQueue.bulkPut(items);
    notifyDirty();
  }
}

function buildDirty(type: SyncEntityType, id: string, updatedAt: number): SyncQueueItem {
  return {
    entityKey: entityKey(type, id),
    entityType: type,
    entityId: id,
    dirty: 1,
    deleted: 0,
    lastLocalUpdatedAt: updatedAt,
    lastSyncedAt: null,
    lastSyncError: null,
    retryCount: 0,
  };
}

export async function clearSyncQueue(): Promise<void> {
  await db.syncQueue.clear();
}

/** 生成新赛季 id */
export function newSeasonId(): string {
  return `season-${uuid()}`;
}

function notifyDirty(): void {
  try {
    window.dispatchEvent(new CustomEvent(SYNC_DIRTY_EVENT));
  } catch {
    // 非浏览器环境忽略
  }
}
