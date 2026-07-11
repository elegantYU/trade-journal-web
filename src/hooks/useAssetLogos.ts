import { useCallback, useEffect, useState } from 'react';
import {
  ensureAssetCache,
  getCachedAssets,
  getCacheInfo,
  getLogoUrlBySymbol,
  subscribeAssetCache,
} from '@/services/asset-logo-service';
import type { BinanceAssetRecord } from '@/types/binance';
import { buildSymbolList, extractBaseAsset } from '@/utils/symbol';

export function useAssetLogos() {
  const [assets, setAssets] = useState<BinanceAssetRecord[]>([]);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await ensureAssetCache();
      setAssets(list);
      setSymbols(buildSymbolList(list.map((a) => a.asset)));
      const info = await getCacheInfo();
      setUpdatedAt(info.updatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载币种列表失败');
      const local = await getCachedAssets();
      if (local.length) {
        setAssets(local);
        setSymbols(buildSymbolList(local.map((a) => a.asset)));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return subscribeAssetCache(refresh);
  }, [refresh]);

  const logoMap = new Map(assets.map((a) => [a.asset, a.logoUrl]));

  return { assets, symbols, logoMap, loading, error, updatedAt, refresh };
}

export function useAssetLogo(symbol: string, logoMap?: Map<string, string>) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const base = extractBaseAsset(symbol);
    if (!base) {
      setUrl(null);
      return;
    }
    if (logoMap?.has(base)) {
      setUrl(logoMap.get(base) ?? null);
      return;
    }
    getLogoUrlBySymbol(symbol).then((logo) => {
      if (!cancelled) setUrl(logo);
    });
    return () => {
      cancelled = true;
    };
  }, [symbol, logoMap]);

  return url;
}
