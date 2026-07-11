import { BINANCE_LOGO_API, CACHE_TTL_MS } from '@/constants/binance';
import { db } from '@/db/database';
import type { BinanceApiResponse, BinanceAssetRecord } from '@/types/binance';
import { buildSymbolList, extractBaseAsset } from '@/utils/symbol';
import { normalizeAssetLogos, toProxiedLogoUrl } from '@/utils/logo-url';

type Listener = () => void;
const listeners = new Set<Listener>();

let memoryCache: BinanceAssetRecord[] | null = null;
let loadingPromise: Promise<BinanceAssetRecord[]> | null = null;

export function subscribeAssetCache(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => fn());
}

async function getMetaUpdatedAt(): Promise<number | null> {
  const meta = await db.cacheMeta.get('meta');
  return meta?.updatedAt ?? null;
}

async function isCacheStale(): Promise<boolean> {
  const updatedAt = await getMetaUpdatedAt();
  if (!updatedAt) return true;
  return Date.now() - updatedAt > CACHE_TTL_MS;
}

async function hasLocalCache(): Promise<boolean> {
  const count = await db.binanceAssets.count();
  return count > 0;
}

async function fetchFromApi(): Promise<BinanceAssetRecord[]> {
  const res = await fetch(BINANCE_LOGO_API);
  if (!res.ok) throw new Error(`币安接口请求失败 (${res.status})`);

  const json = (await res.json()) as BinanceApiResponse;
  if (json.code !== '000000' || !Array.isArray(json.data)) {
    throw new Error('币安接口返回异常');
  }

  return json.data
    .filter((item) => item.asset && item.logo)
    .map((item) => ({
      asset: item.asset.toUpperCase(),
      logoUrl: toProxiedLogoUrl(item.logo),
    }));
}

async function persistCache(items: BinanceAssetRecord[]): Promise<void> {
  await db.transaction('rw', [db.binanceAssets, db.cacheMeta], async () => {
    await db.binanceAssets.clear();
    await db.binanceAssets.bulkPut(items);
    await db.cacheMeta.put({
      id: 'meta',
      updatedAt: Date.now(),
      count: items.length,
    });
  });
  memoryCache = items;
  notify();
}

async function loadFromDb(): Promise<BinanceAssetRecord[]> {
  const items = normalizeAssetLogos(await db.binanceAssets.toArray());
  memoryCache = items;
  return items;
}

/** 确保缓存可用：无缓存或过期则请求更新 */
export async function ensureAssetCache(force = false): Promise<BinanceAssetRecord[]> {
  if (!force && memoryCache?.length && !(await isCacheStale())) {
    return memoryCache;
  }

  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const stale = await isCacheStale();
      const empty = !(await hasLocalCache());

      if (force || empty || stale) {
        try {
          const fresh = await fetchFromApi();
          await persistCache(fresh);
          return fresh;
        } catch (err) {
          const local = await loadFromDb();
          if (local.length) return local;
          throw err;
        }
      }

      return loadFromDb();
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

export async function getCachedAssets(): Promise<BinanceAssetRecord[]> {
  if (memoryCache?.length) return memoryCache;
  return loadFromDb();
}

export async function getLogoUrlBySymbol(symbol: string): Promise<string | null> {
  const base = extractBaseAsset(symbol);
  if (!base) return null;

  const assets = await getCachedAssets();
  const hit = assets.find((a) => a.asset === base);
  return hit ? toProxiedLogoUrl(hit.logoUrl) : null;
}

export async function getSymbolOptions(): Promise<string[]> {
  const assets = await ensureAssetCache();
  return buildSymbolList(assets.map((a) => a.asset));
}

export async function getCacheInfo(): Promise<{ updatedAt: number | null; count: number }> {
  const meta = await db.cacheMeta.get('meta');
  return { updatedAt: meta?.updatedAt ?? null, count: meta?.count ?? 0 };
}

export async function refreshAssetCache(): Promise<number> {
  const fresh = await fetchFromApi();
  await persistCache(fresh);
  return fresh.length;
}
