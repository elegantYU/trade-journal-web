import { QUOTE_SUFFIXES } from '@/constants/binance';

export function extractBaseAsset(symbol: string): string {
  const s = symbol.trim().toUpperCase();
  if (!s) return '';
  for (const quote of QUOTE_SUFFIXES) {
    if (s.endsWith(quote) && s.length > quote.length) {
      return s.slice(0, -quote.length);
    }
  }
  return s;
}

export function buildUsdtSymbol(asset: string): string {
  return `${asset.toUpperCase()}USDT`;
}

export function buildSymbolList(assets: string[]): string[] {
  return [...new Set(assets.map((a) => buildUsdtSymbol(a)))].sort();
}

/** 模糊搜索：子序列匹配 + includes */
export function fuzzyMatchSymbol(query: string, symbol: string): boolean {
  const q = query.trim().toUpperCase();
  const s = symbol.toUpperCase();
  if (!q) return true;
  if (s.includes(q)) return true;

  let qi = 0;
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] === q[qi]) qi++;
  }
  return qi === q.length;
}

export function filterSymbols(symbols: string[], query: string, limit = 50): string[] {
  const q = query.trim();
  if (!q) return symbols.slice(0, limit);
  return symbols.filter((s) => fuzzyMatchSymbol(q, s)).slice(0, limit);
}

/** 下拉框：空搜索时少展示，避免一次性挂载过多 logo */
export function filterSymbolsForDropdown(symbols: string[], query: string): string[] {
  const q = query.trim();
  return filterSymbols(symbols, query, q ? 30 : 15);
}
