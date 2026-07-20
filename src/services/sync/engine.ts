import { db } from '@/db/database';
import { CLOUD_IMAGE_SYNC_ENABLED } from '@/lib/firebase';
import { subscribeAuth, type AuthUser } from '@/services/auth';
import { getDeviceId } from '@/utils/deviceId';
import type { SyncStatus, UserRootDoc } from '@/types/cloud';
import {
  clearSyncQueue,
  dropQueueItem,
  enqueueAllLocal,
  getDirtyItems,
  getPendingCount,
  getSyncState,
  markItemError,
  markSynced,
  newSeasonId,
  patchSyncState,
  SYNC_DIRTY_EVENT,
} from '@/services/sync/local-store';
import {
  cloudHasAnyData,
  cloudToReview,
  cloudToTrade,
  downloadImageBlob,
  fetchImagesSince,
  fetchReviewsSince,
  fetchSeasonsSince,
  fetchTradesSince,
  getUserRoot,
  putReview,
  putSeason,
  putTrade,
  reviewToCloud,
  softDeleteImage,
  softDeleteReview,
  softDeleteTrade,
  tradeToCloud,
  uploadImage,
  upsertUserRoot,
  wipeAllCloudData,
} from '@/services/sync/cloud-repository';

/** 同步引擎状态变化事件（UI 订阅） */
export const SYNC_STATUS_EVENT = 'trade-journal-sync-status';
/** 复用数据变更事件，触发各页面刷新 */
const DATA_IMPORTED_EVENT = 'trade-journal-data-imported';

let status: SyncStatus = {
  phase: 'disabled',
  linkedUid: null,
  linkedEmail: null,
  pendingCount: 0,
  lastSyncAt: null,
  error: null,
  decision: null,
};

let currentUser: AuthUser | null = null;
let running = false;
let initialized = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

const listeners = new Set<(s: SyncStatus) => void>();

export function getStatus(): SyncStatus {
  return status;
}

export function subscribeStatus(cb: (s: SyncStatus) => void): () => void {
  listeners.add(cb);
  cb(status);
  return () => listeners.delete(cb);
}

function emit(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };
  for (const cb of listeners) cb(status);
  try {
    window.dispatchEvent(new CustomEvent(SYNC_STATUS_EVENT));
  } catch {
    // ignore
  }
}

function notifyDataChanged(): void {
  try {
    window.dispatchEvent(new CustomEvent(DATA_IMPORTED_EVENT));
  } catch {
    // ignore
  }
}

async function refreshPending(): Promise<void> {
  const pendingCount = await getPendingCount();
  emit({ pendingCount });
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

// ---------- 初始化 ----------

export function initSyncEngine(): void {
  if (initialized) return;
  initialized = true;

  subscribeAuth((user) => {
    currentUser = user;
    if (!user) {
      emit({ phase: 'disabled', decision: null });
      return;
    }
    void evaluateBinding(user);
  });

  window.addEventListener(SYNC_DIRTY_EVENT, () => schedulePush());
  window.addEventListener('online', () => void syncNow());
}

function schedulePush(): void {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    void syncNow();
  }, 1500);
}

// ---------- 绑定状态机 ----------

async function localHasAnyData(): Promise<boolean> {
  const [t, r, i] = await Promise.all([
    db.trades.count(),
    db.dailyReviews.count(),
    db.images.count(),
  ]);
  return t + r + i > 0;
}

async function ensureSeason(uid: string): Promise<{ id: string; no: number }> {
  const root = await getUserRoot(uid);
  if (root?.currentSeasonId) {
    return { id: root.currentSeasonId, no: root.currentSeasonNo ?? 1 };
  }
  return { id: newSeasonId(), no: 1 };
}

async function bindAccount(user: AuthUser, season: { id: string; no: number }): Promise<void> {
  await patchSyncState({
    linkedUid: user.uid,
    linkedEmail: user.email,
    firstLinkedAt: Date.now(),
    syncEnabled: true,
    currentSeasonId: season.id,
    currentSeasonNo: season.no,
  });
  await upsertUserRoot(user.uid, {
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    currentSeasonId: season.id,
    currentSeasonNo: season.no,
  });
  emit({ linkedUid: user.uid, linkedEmail: user.email, decision: null });
}

async function evaluateBinding(user: AuthUser): Promise<void> {
  const st = await getSyncState();
  emit({ linkedUid: st.linkedUid, linkedEmail: st.linkedEmail });

  if (!st.linkedUid) {
    const [localData, cloudData] = await Promise.all([
      localHasAnyData(),
      cloudHasAnyData(user.uid).catch(() => false),
    ]);

    if (!localData && !cloudData) {
      const season = { id: newSeasonId(), no: 1 };
      await bindAccount(user, season);
      await syncNow();
      return;
    }
    if (localData && !cloudData) {
      await bindAccount(user, { id: newSeasonId(), no: 1 });
      await enqueueAllLocal();
      await syncNow();
      return;
    }
    if (!localData && cloudData) {
      const season = await ensureSeason(user.uid);
      await bindAccount(user, season);
      await patchSyncState({ lastPullAt: null });
      await syncNow();
      return;
    }
    // 本地与云端都有数据 → 需用户决策
    emit({
      decision: {
        kind: 'first-time',
        newUid: user.uid,
        newEmail: user.email,
        oldEmail: null,
        localHasData: true,
        cloudHasData: true,
      },
    });
    return;
  }

  if (st.linkedUid === user.uid) {
    await patchSyncState({ linkedEmail: user.email, syncEnabled: true });
    emit({ linkedEmail: user.email, decision: null });
    await syncNow();
    return;
  }

  // 已绑定其他账号 → 换号保护
  emit({
    decision: {
      kind: 'account-switch',
      newUid: user.uid,
      newEmail: user.email,
      oldEmail: st.linkedEmail,
      localHasData: await localHasAnyData(),
      cloudHasData: await cloudHasAnyData(user.uid).catch(() => false),
    },
  });
}

// ---------- 用户决策 ----------

export async function resolveFirstTime(choice: 'upload' | 'download' | 'merge'): Promise<void> {
  const user = currentUser;
  if (!user) return;

  if (choice === 'upload') {
    await bindAccount(user, { id: newSeasonId(), no: 1 });
    await enqueueAllLocal();
    await patchSyncState({ lastPullAt: Date.now() });
    await pushOnly();
  } else if (choice === 'download') {
    await clearLocalBusiness();
    const season = await ensureSeason(user.uid);
    await bindAccount(user, season);
    await patchSyncState({ lastPullAt: null });
    await syncNow();
  } else {
    const season = await ensureSeason(user.uid);
    await bindAccount(user, season);
    await patchSyncState({ lastPullAt: null });
    await pull();
    await enqueueAllLocal();
    await pushOnly();
  }
  emit({ decision: null });
}

export async function resolveAccountSwitch(choice: 'switch-only' | 'use-cloud'): Promise<void> {
  const user = currentUser;
  if (!user) return;

  if (choice === 'switch-only') {
    await patchSyncState({ syncEnabled: false });
    emit({ decision: null, phase: 'disabled' });
    return;
  }
  // use-cloud：清本机后绑定新账号并拉取
  await clearLocalBusiness();
  await clearSyncQueue();
  const season = await ensureSeason(user.uid);
  await patchSyncState({
    linkedUid: user.uid,
    linkedEmail: user.email,
    firstLinkedAt: Date.now(),
    syncEnabled: true,
    currentSeasonId: season.id,
    currentSeasonNo: season.no,
    lastPullAt: null,
  });
  await upsertUserRoot(user.uid, {
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    currentSeasonId: season.id,
    currentSeasonNo: season.no,
  });
  emit({ linkedUid: user.uid, linkedEmail: user.email, decision: null });
  await syncNow();
}

// ---------- 同步流水线 ----------

export async function syncNow(): Promise<void> {
  if (running) return;
  const user = currentUser;
  if (!user) return;
  const st = await getSyncState();
  if (!st.syncEnabled || st.linkedUid !== user.uid) return;
  if (!isOnline()) {
    emit({ phase: 'offline' });
    return;
  }

  running = true;
  emit({ phase: 'syncing', error: null });
  try {
    await pull();
    await push();
    await refreshPending();
    emit({ phase: 'idle', lastSyncAt: Date.now(), error: null });
  } catch (err) {
    emit({ phase: 'error', error: toMessage(err) });
  } finally {
    running = false;
  }
}

async function pushOnly(): Promise<void> {
  if (running) return;
  const user = currentUser;
  if (!user) return;
  if (!isOnline()) {
    emit({ phase: 'offline' });
    return;
  }
  running = true;
  emit({ phase: 'syncing', error: null });
  try {
    await push();
    await refreshPending();
    emit({ phase: 'idle', lastSyncAt: Date.now() });
  } catch (err) {
    emit({ phase: 'error', error: toMessage(err) });
  } finally {
    running = false;
  }
}

async function push(): Promise<void> {
  const user = currentUser;
  if (!user) return;
  const st = await getSyncState();
  const uid = user.uid;
  const seasonId = st.currentSeasonId ?? newSeasonId();
  const deviceId = getDeviceId();
  const items = await getDirtyItems();

  let firstError: unknown = null;
  for (const item of items) {
    try {
      // 截图云同步关闭（免费版无 Storage）：清理历史遗留的 image 队列项，避免报错/一直待同步。
      if (item.entityType === 'image' && !CLOUD_IMAGE_SYNC_ENABLED) {
        await dropQueueItem('image', item.entityId);
        continue;
      }

      if (item.deleted) {
        if (item.entityType === 'trade') await softDeleteTrade(uid, item.entityId);
        else if (item.entityType === 'dailyReview') await softDeleteReview(uid, item.entityId);
        else await softDeleteImage(uid, item.entityId);
        await dropQueueItem(item.entityType, item.entityId);
        continue;
      }

      if (item.entityType === 'trade') {
        const local = await db.trades.get(item.entityId);
        if (!local) {
          await dropQueueItem('trade', item.entityId);
          continue;
        }
        await putTrade(uid, tradeToCloud(local, seasonId, deviceId));
        await markSynced('trade', local.id, Date.now(), local.updatedAt);
      } else if (item.entityType === 'dailyReview') {
        const local = await db.dailyReviews.get(item.entityId);
        if (!local) {
          await dropQueueItem('dailyReview', item.entityId);
          continue;
        }
        await putReview(uid, reviewToCloud(local, seasonId, deviceId));
        await markSynced('dailyReview', local.id, Date.now(), local.updatedAt);
      } else if (item.entityType === 'image') {
        const local = await db.images.get(item.entityId);
        if (!local) {
          await dropQueueItem('image', item.entityId);
          continue;
        }
        await uploadImage(uid, local, seasonId);
        await markSynced('image', local.id, Date.now(), local.createdAt);
      } else {
        const local = await db.seasons.get(item.entityId);
        if (!local) {
          await dropQueueItem('season', item.entityId);
          continue;
        }
        await putSeason(uid, local);
        await markSynced('season', local.id, Date.now(), local.updatedAt);
      }
    } catch (err) {
      // 单项失败不阻断队列其余项（避免"毒药消息"造成队首阻塞），记录后继续。
      await markItemError(item.entityKey, toMessage(err));
      if (firstError === null) firstError = err;
    }
  }

  await updateRootSummary(uid);
  await patchSyncState({ lastPushAt: Date.now() });
  if (firstError !== null) throw firstError;
}

async function pull(): Promise<void> {
  const user = currentUser;
  if (!user) return;
  const uid = user.uid;
  const st = await getSyncState();
  const since = st.lastPullAt ?? 0;
  let maxUpdated = since;
  let changed = false;

  const [trades, reviews, images, seasons] = await Promise.all([
    fetchTradesSince(uid, since),
    fetchReviewsSince(uid, since),
    CLOUD_IMAGE_SYNC_ENABLED ? fetchImagesSince(uid, since) : Promise.resolve([]),
    fetchSeasonsSince(uid, since),
  ]);

  for (const remote of trades) {
    maxUpdated = Math.max(maxUpdated, remote.updatedAt ?? 0);
    if (remote.deletedAt) {
      await db.trades.delete(remote.id);
      await dropQueueItem('trade', remote.id);
      changed = true;
      continue;
    }
    const local = await db.trades.get(remote.id);
    if (!local || (remote.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
      await db.trades.put(cloudToTrade(remote));
      await markSynced('trade', remote.id, Date.now(), remote.updatedAt ?? Date.now());
      changed = true;
    }
  }

  for (const remote of reviews) {
    maxUpdated = Math.max(maxUpdated, remote.updatedAt ?? 0);
    if (remote.deletedAt) {
      await db.dailyReviews.delete(remote.id);
      await dropQueueItem('dailyReview', remote.id);
      changed = true;
      continue;
    }
    const local = await db.dailyReviews.get(remote.id);
    if (!local || (remote.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
      await db.dailyReviews.put(cloudToReview(remote));
      await markSynced('dailyReview', remote.id, Date.now(), remote.updatedAt ?? Date.now());
      changed = true;
    }
  }

  for (const meta of images) {
    maxUpdated = Math.max(maxUpdated, meta.updatedAt ?? 0);
    if (meta.deletedAt) {
      await db.images.delete(meta.id);
      await dropQueueItem('image', meta.id);
      changed = true;
      continue;
    }
    const local = await db.images.get(meta.id);
    if (!local) {
      try {
        const blob = await downloadImageBlob(meta);
        await db.images.put({
          id: meta.id,
          tradeId: meta.tradeId,
          blob,
          mimeType: meta.mimeType || 'image/jpeg',
          caption: meta.caption,
          createdAt: meta.createdAt,
        });
        await markSynced('image', meta.id, Date.now(), meta.updatedAt ?? Date.now());
        changed = true;
      } catch {
        // 单张下载失败不阻断整体
      }
    }
  }

  for (const remote of seasons) {
    maxUpdated = Math.max(maxUpdated, remote.updatedAt ?? 0);
    const local = await db.seasons.get(remote.id);
    if (!local || (remote.updatedAt ?? 0) > (local.updatedAt ?? 0)) {
      await db.seasons.put(remote);
      await markSynced('season', remote.id, Date.now(), remote.updatedAt ?? Date.now());
      changed = true;
    }
  }

  if (maxUpdated > since) {
    await patchSyncState({ lastPullAt: maxUpdated });
  }
  if (changed) notifyDataChanged();
}

async function updateRootSummary(uid: string): Promise<void> {
  const [tradeCount, reviewCount, imageCount] = await Promise.all([
    db.trades.count(),
    db.dailyReviews.count(),
    db.images.count(),
  ]);
  const patch: Partial<UserRootDoc> = {
    email: currentUser?.email ?? null,
    displayName: currentUser?.displayName ?? null,
    photoURL: currentUser?.photoURL ?? null,
    summary: { tradeCount, reviewCount, imageCount, lastUpdatedAt: Date.now() },
  };
  await upsertUserRoot(uid, patch);
}

// ---------- 本地数据清理 ----------

async function clearLocalBusiness(): Promise<void> {
  await db.transaction('rw', [db.trades, db.dailyReviews, db.images], async () => {
    await db.trades.clear();
    await db.dailyReviews.clear();
    await db.images.clear();
  });
}

/**
 * 清除本机数据。
 * - keepBinding=true：保留账号绑定，仅清业务数据与队列，并重置拉取游标以便重新下载
 * - keepBinding=false：同时解绑账号（本机彻底重置）
 */
export async function clearLocalData(keepBinding: boolean): Promise<void> {
  await clearLocalBusiness();
  await clearSyncQueue();
  if (keepBinding) {
    await patchSyncState({ lastPullAt: null });
  } else {
    await patchSyncState({
      linkedUid: null,
      linkedEmail: null,
      firstLinkedAt: null,
      syncEnabled: false,
      lastPullAt: null,
      lastPushAt: null,
    });
    emit({ linkedUid: null, linkedEmail: null, phase: 'disabled' });
  }
  await refreshPending();
  notifyDataChanged();
}

/** 确保存在当前赛季（离线亦可用），返回赛季 id 与序号 */
export async function ensureCurrentSeason(): Promise<{ id: string; no: number }> {
  const st = await getSyncState();
  if (st.currentSeasonId) {
    return { id: st.currentSeasonId, no: st.currentSeasonNo ?? 1 };
  }
  const id = newSeasonId();
  const no = st.currentSeasonNo ?? 1;
  await patchSyncState({ currentSeasonId: id, currentSeasonNo: no });
  return { id, no };
}

/** 爆仓/重置后切换到新赛季指针，并同步到云端根文档 */
export async function commitSeasonReset(seasonId: string, seasonNo: number): Promise<void> {
  await patchSyncState({ currentSeasonId: seasonId, currentSeasonNo: seasonNo });
  const user = currentUser;
  if (user) {
    try {
      await upsertUserRoot(user.uid, { currentSeasonId: seasonId, currentSeasonNo: seasonNo });
    } catch {
      // 云端更新失败不阻断本地重置
    }
  }
  notifyDataChanged();
}

/** 是否已登录并绑定当前账号（供爆仓判断是否需要清云端） */
export async function isSyncActive(): Promise<boolean> {
  const user = currentUser;
  if (!user) return false;
  const st = await getSyncState();
  return st.syncEnabled && st.linkedUid === user.uid;
}

/** 已登录且已绑定当前账号时，从云端重新全量拉取 */
export async function redownloadFromCloud(): Promise<void> {
  await clearLocalBusiness();
  await patchSyncState({ lastPullAt: null });
  await syncNow();
}

/**
 * 开发者后门：清空当前登录用户在「云端 + 本地」的全部数据。
 * 供测试用，挂在 window.__wipeAll。未登录时仅清本地。
 */
export async function devWipeAll(): Promise<void> {
  const user = currentUser;
  if (user) {
    try {
      await wipeAllCloudData(user.uid);
      // eslint-disable-next-line no-console
      console.info('[wipeAll] 云端数据已清除', user.email ?? user.uid);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[wipeAll] 云端清除失败', err);
    }
  }

  await db.transaction(
    'rw',
    [db.trades, db.images, db.dailyReviews, db.seasons, db.syncQueue],
    async () => {
      await db.trades.clear();
      await db.images.clear();
      await db.dailyReviews.clear();
      await db.seasons.clear();
      await db.syncQueue.clear();
    },
  );

  await patchSyncState({
    linkedUid: null,
    linkedEmail: null,
    firstLinkedAt: null,
    syncEnabled: false,
    lastPullAt: null,
    lastPushAt: null,
    currentSeasonId: null,
    currentSeasonNo: null,
  });

  for (const key of [
    'trade-journal-recent-symbols',
    'trade-journal-last-form',
    'trade-journal-custom-judgment-tags',
  ]) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  emit({
    phase: 'disabled',
    linkedUid: null,
    linkedEmail: null,
    pendingCount: 0,
    lastSyncAt: null,
    error: null,
    decision: null,
  });
  notifyDataChanged();

  // eslint-disable-next-line no-console
  console.info('[wipeAll] 本地数据已清除。建议刷新页面。');
}

function toMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return '同步失败';
}
