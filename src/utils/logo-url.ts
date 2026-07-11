/** 币安 CDN 图片需走同源代理，否则外站 Referer 会 403 */
const BINANCE_STATIC_ORIGIN = 'https://bin.bnbstatic.com';
export const BINANCE_STATIC_PROXY_PREFIX = '/api/binance-static';

export function toProxiedLogoUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith(BINANCE_STATIC_PROXY_PREFIX)) return url;

  if (url.startsWith(BINANCE_STATIC_ORIGIN)) {
    return `${BINANCE_STATIC_PROXY_PREFIX}${url.slice(BINANCE_STATIC_ORIGIN.length)}`;
  }

  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'bin.bnbstatic.com') {
      return `${BINANCE_STATIC_PROXY_PREFIX}${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // ignore invalid URL
  }

  return url;
}

export function normalizeAssetLogos<T extends { logoUrl: string }>(items: T[]): T[] {
  return items.map((item) => ({
    ...item,
    logoUrl: toProxiedLogoUrl(item.logoUrl),
  }));
}
