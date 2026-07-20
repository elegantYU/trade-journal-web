import type { DailyReview, TradeRecord } from '@/types';

/** 云端 schema 版本，见 docs/cloud-schema.md §16 */
export const CLOUD_SCHEMA_VERSION = 1;

export type SyncEntityType = 'trade' | 'dailyReview' | 'image' | 'season';

/** 本地同步单例状态（Dexie: syncState，主键固定 'local'） */
export interface LocalSyncState {
  id: 'local';
  /** 本机库绑定的云账号 uid；null 表示从未绑定 */
  linkedUid: string | null;
  linkedEmail: string | null;
  firstLinkedAt: number | null;
  /** 本机是否开启自动同步 */
  syncEnabled: boolean;
  /** 上次成功拉取游标（各集合按 updatedAt > lastPullAt 增量拉取） */
  lastPullAt: number | null;
  lastPushAt: number | null;
  currentSeasonId: string | null;
  currentSeasonNo: number | null;
}

/** 本地待同步队列项（Dexie: syncQueue，主键 entityKey = `${type}:${id}`） */
export interface SyncQueueItem {
  entityKey: string;
  entityType: SyncEntityType;
  entityId: string;
  /** 1=待上传，0=已同步（Dexie 不索引 boolean，用 0/1） */
  dirty: 0 | 1;
  /** 1=待同步删除 tombstone */
  deleted: 0 | 1;
  lastLocalUpdatedAt: number;
  lastSyncedAt: number | null;
  lastSyncError: string | null;
  retryCount: number;
}

/** 云端交易文档：本地 TradeRecord + 同步/赛季字段 */
export interface CloudTradeDoc extends TradeRecord {
  seasonId: string;
  deletedAt?: number | null;
  lastEditedByDeviceId?: string;
  extensions?: Record<string, unknown>;
}

/** 云端日复盘文档 */
export interface CloudDailyReviewDoc extends DailyReview {
  seasonId: string;
  deletedAt?: number | null;
  lastEditedByDeviceId?: string;
  extensions?: Record<string, unknown>;
}

/** 云端截图元数据（Blob 存 Storage，不入 Firestore） */
export interface CloudImageMetaDoc {
  id: string;
  tradeId: string;
  seasonId: string;
  mimeType: string;
  caption?: string;
  createdAt: number;
  updatedAt: number;
  storagePath: string;
  /** Storage 下载直链（带 token）。getBytes 因 CORS 失败时可用作 <img> 兜底 */
  downloadURL?: string;
  sizeBytes: number;
  deletedAt?: number | null;
  extensions?: Record<string, unknown>;
}

/** 用户根文档摘要 */
export interface UserRootDoc {
  schemaVersion: number;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  currentSeasonId: string;
  currentSeasonNo: number;
  summary: {
    tradeCount: number;
    reviewCount: number;
    imageCount: number;
    lastUpdatedAt: number | null;
  };
  createdAt: number;
  updatedAt: number;
}

export type SyncPhase = 'idle' | 'syncing' | 'error' | 'offline' | 'disabled';

export type SyncDecisionKind = 'first-time' | 'account-switch';

export interface SyncDecisionContext {
  kind: SyncDecisionKind;
  newUid: string;
  newEmail: string | null;
  oldEmail: string | null;
  localHasData: boolean;
  cloudHasData: boolean;
}

export interface SyncStatus {
  phase: SyncPhase;
  linkedUid: string | null;
  linkedEmail: string | null;
  pendingCount: number;
  lastSyncAt: number | null;
  error: string | null;
  decision: SyncDecisionContext | null;
}
