import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import { dbCloud, storage } from '@/lib/firebase';
import type {
  CloudDailyReviewDoc,
  CloudImageMetaDoc,
  CloudTradeDoc,
  UserRootDoc,
} from '@/types/cloud';
import { CLOUD_SCHEMA_VERSION } from '@/types/cloud';
import type { DailyReview, SeasonSnapshot, StoredImage, TradeRecord } from '@/types';

/** 去除对象里的 undefined（Firestore 不接受 undefined 字段值） */
function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

// ---------- 路径 ----------

function userRootRef(uid: string) {
  return doc(dbCloud, 'users', uid);
}
function tradesCol(uid: string) {
  return collection(dbCloud, 'users', uid, 'trades');
}
function reviewsCol(uid: string) {
  return collection(dbCloud, 'users', uid, 'dailyReviews');
}
function imagesCol(uid: string) {
  return collection(dbCloud, 'users', uid, 'images');
}
function seasonsCol(uid: string) {
  return collection(dbCloud, 'users', uid, 'seasons');
}
function imageStoragePath(uid: string, imageId: string): string {
  return `users/${uid}/images/${imageId}.jpg`;
}

// ---------- 映射 ----------

export function tradeToCloud(
  t: TradeRecord,
  seasonId: string,
  deviceId: string,
): CloudTradeDoc {
  return stripUndefined({
    ...t,
    operations: Array.isArray(t.operations) ? t.operations : [],
    imageIds: Array.isArray(t.imageIds) ? t.imageIds : [],
    seasonId,
    deletedAt: null,
    lastEditedByDeviceId: deviceId,
  }) as CloudTradeDoc;
}

export function cloudToTrade(doc: CloudTradeDoc): TradeRecord {
  const { seasonId, deletedAt, lastEditedByDeviceId, extensions, ...rest } = doc;
  void seasonId;
  void deletedAt;
  void lastEditedByDeviceId;
  void extensions;
  return {
    ...rest,
    operations: Array.isArray(rest.operations) ? rest.operations : [],
    imageIds: Array.isArray(rest.imageIds) ? rest.imageIds : [],
  };
}

export function reviewToCloud(
  r: DailyReview,
  seasonId: string,
  deviceId: string,
): CloudDailyReviewDoc {
  return stripUndefined({
    ...r,
    seasonId,
    deletedAt: null,
    lastEditedByDeviceId: deviceId,
  }) as CloudDailyReviewDoc;
}

export function cloudToReview(doc: CloudDailyReviewDoc): DailyReview {
  const { seasonId, deletedAt, lastEditedByDeviceId, extensions, ...rest } = doc;
  void seasonId;
  void deletedAt;
  void lastEditedByDeviceId;
  void extensions;
  return rest;
}

// ---------- 用户根文档 ----------

export async function getUserRoot(uid: string): Promise<UserRootDoc | null> {
  const snap = await getDoc(userRootRef(uid));
  return snap.exists() ? (snap.data() as UserRootDoc) : null;
}

export async function upsertUserRoot(
  uid: string,
  data: Partial<UserRootDoc>,
): Promise<void> {
  const existing = await getUserRoot(uid);
  const now = Date.now();
  const merged: UserRootDoc = {
    schemaVersion: CLOUD_SCHEMA_VERSION,
    email: data.email ?? existing?.email ?? null,
    displayName: data.displayName ?? existing?.displayName ?? null,
    photoURL: data.photoURL ?? existing?.photoURL ?? null,
    currentSeasonId: data.currentSeasonId ?? existing?.currentSeasonId ?? '',
    currentSeasonNo: data.currentSeasonNo ?? existing?.currentSeasonNo ?? 1,
    summary: data.summary ??
      existing?.summary ?? {
        tradeCount: 0,
        reviewCount: 0,
        imageCount: 0,
        lastUpdatedAt: null,
      },
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await setDoc(userRootRef(uid), stripUndefined(merged as unknown as Record<string, unknown>));
}

/** 云端是否已有任意业务数据（供首次绑定判断） */
export async function cloudHasAnyData(uid: string): Promise<boolean> {
  const root = await getUserRoot(uid);
  if (root && root.summary) {
    const { tradeCount, reviewCount, imageCount } = root.summary;
    if (tradeCount + reviewCount + imageCount > 0) return true;
  }
  const snap = await getDocs(query(tradesCol(uid), limit(1)));
  if (!snap.empty) return true;
  const rSnap = await getDocs(query(reviewsCol(uid), limit(1)));
  return !rSnap.empty;
}

// ---------- 交易 ----------

export async function putTrade(uid: string, docData: CloudTradeDoc): Promise<void> {
  await setDoc(doc(tradesCol(uid), docData.id), docData as unknown as Record<string, unknown>);
}

export async function softDeleteTrade(uid: string, id: string): Promise<void> {
  await setDoc(
    doc(tradesCol(uid), id),
    { id, deletedAt: Date.now(), updatedAt: Date.now() },
    { merge: true },
  );
}

export async function fetchTradesSince(
  uid: string,
  since: number,
): Promise<CloudTradeDoc[]> {
  const snap = await getDocs(
    query(tradesCol(uid), where('updatedAt', '>', since), orderBy('updatedAt', 'asc')),
  );
  return snap.docs.map((d) => d.data() as CloudTradeDoc);
}

// ---------- 日复盘 ----------

export async function putReview(uid: string, docData: CloudDailyReviewDoc): Promise<void> {
  await setDoc(doc(reviewsCol(uid), docData.id), docData as unknown as Record<string, unknown>);
}

export async function softDeleteReview(uid: string, id: string): Promise<void> {
  await setDoc(
    doc(reviewsCol(uid), id),
    { id, deletedAt: Date.now(), updatedAt: Date.now() },
    { merge: true },
  );
}

export async function fetchReviewsSince(
  uid: string,
  since: number,
): Promise<CloudDailyReviewDoc[]> {
  const snap = await getDocs(
    query(reviewsCol(uid), where('updatedAt', '>', since), orderBy('updatedAt', 'asc')),
  );
  return snap.docs.map((d) => d.data() as CloudDailyReviewDoc);
}

// ---------- 截图 ----------

export async function uploadImage(
  uid: string,
  image: StoredImage,
  seasonId: string,
): Promise<CloudImageMetaDoc> {
  const path = imageStoragePath(uid, image.id);
  const fileRef = storageRef(storage, path);
  await uploadBytes(fileRef, image.blob, { contentType: image.mimeType || 'image/jpeg' });

  // 记录下载直链：跨设备 getBytes 若因 Storage CORS 失败，可用它作 <img> 兜底展示。
  let downloadURL: string | undefined;
  try {
    downloadURL = await getDownloadURL(fileRef);
  } catch {
    // 取直链失败不阻断上传
  }

  const meta: CloudImageMetaDoc = stripUndefined({
    id: image.id,
    tradeId: image.tradeId,
    seasonId,
    mimeType: image.mimeType || 'image/jpeg',
    caption: image.caption,
    createdAt: image.createdAt,
    updatedAt: image.createdAt,
    storagePath: path,
    downloadURL,
    sizeBytes: image.blob.size,
    deletedAt: null,
  }) as CloudImageMetaDoc;

  await setDoc(doc(imagesCol(uid), image.id), meta as unknown as Record<string, unknown>);
  return meta;
}

export async function softDeleteImage(uid: string, id: string): Promise<void> {
  await setDoc(
    doc(imagesCol(uid), id),
    { id, deletedAt: Date.now(), updatedAt: Date.now() },
    { merge: true },
  );
  try {
    await deleteObject(storageRef(storage, imageStoragePath(uid, id)));
  } catch {
    // 文件可能已不存在，忽略
  }
}

export async function fetchImagesSince(
  uid: string,
  since: number,
): Promise<CloudImageMetaDoc[]> {
  const snap = await getDocs(
    query(imagesCol(uid), where('updatedAt', '>', since), orderBy('updatedAt', 'asc')),
  );
  return snap.docs.map((d) => d.data() as CloudImageMetaDoc);
}

export async function downloadImageBlob(meta: CloudImageMetaDoc): Promise<Blob> {
  const mime = meta.mimeType || 'image/jpeg';
  try {
    const bytes = await getBytes(storageRef(storage, meta.storagePath));
    return new Blob([bytes], { type: mime });
  } catch (err) {
    // getBytes 需要 Storage 配置 CORS；失败时回退到下载直链 fetch（多数环境直链带宽 CORS 更宽松）。
    if (meta.downloadURL) {
      const res = await fetch(meta.downloadURL);
      if (res.ok) return await res.blob();
    }
    throw err;
  }
}

// ---------- 赛季 / 历史榜单 ----------

export async function putSeason(uid: string, season: SeasonSnapshot): Promise<void> {
  await setDoc(
    doc(seasonsCol(uid), season.id),
    stripUndefined(season as unknown as Record<string, unknown>),
  );
}

export async function fetchSeasonsSince(
  uid: string,
  since: number,
): Promise<SeasonSnapshot[]> {
  const snap = await getDocs(
    query(seasonsCol(uid), where('updatedAt', '>', since), orderBy('updatedAt', 'asc')),
  );
  return snap.docs.map((d) => d.data() as SeasonSnapshot);
}

/** 开发者后门：物理删除当前用户在云端的全部数据（Firestore + Storage） */
export async function wipeAllCloudData(uid: string): Promise<void> {
  // 先删 Storage 里的截图文件
  const imgSnap = await getDocs(imagesCol(uid));
  for (const d of imgSnap.docs) {
    try {
      await deleteObject(storageRef(storage, imageStoragePath(uid, d.id)));
    } catch {
      // 文件可能不存在，忽略
    }
  }
  // 再删各集合文档
  for (const col of [tradesCol(uid), reviewsCol(uid), imagesCol(uid), seasonsCol(uid)]) {
    const snap = await getDocs(col);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  }
  // 最后删用户根文档
  try {
    await deleteDoc(userRootRef(uid));
  } catch {
    // 忽略
  }
}

/** 物理删除（用户确认删云端时） */
export async function hardDeleteDoc(
  uid: string,
  kind: 'trade' | 'dailyReview' | 'image',
  id: string,
): Promise<void> {
  const col =
    kind === 'trade' ? tradesCol(uid) : kind === 'dailyReview' ? reviewsCol(uid) : imagesCol(uid);
  await deleteDoc(doc(col, id));
  if (kind === 'image') {
    try {
      await deleteObject(storageRef(storage, imageStoragePath(uid, id)));
    } catch {
      // 忽略
    }
  }
}
