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

function isSubsequenceMatch(query: string, symbol: string): boolean {
  let qi = 0;
  for (let i = 0; i < symbol.length && qi < query.length; i++) {
    if (symbol[i] === query[qi]) qi++;
  }
  return qi === query.length;
}

/**
 * 匹配得分：越高越靠前。无匹配返回 -1。
 * 精确 > 前缀 > 基础资产 > includes（越靠前越好）> 子序列；同档更短者优先。
 */
export function scoreSymbolMatch(query: string, symbol: string): number {
  const q = query.trim().toUpperCase();
  const s = symbol.toUpperCase();
  if (!q) return 0;

  if (s === q) return 10_000;
  if (s.startsWith(q)) return 8_000 - Math.min(s.length, 200);

  const base = extractBaseAsset(s);
  if (base === q) return 7_500;
  if (base.startsWith(q)) return 7_000 - Math.min(base.length, 200);

  const idx = s.indexOf(q);
  if (idx >= 0) return 5_000 - idx * 10 - Math.min(s.length, 200);

  if (isSubsequenceMatch(q, s)) return 1_000 - Math.min(s.length, 200);
  return -1;
}

export function fuzzyMatchSymbol(query: string, symbol: string): boolean {
  return scoreSymbolMatch(query, symbol) >= 0;
}

/** 按匹配准确度排序后截断 */
export function filterSymbols(symbols: string[], query: string, limit = 50): string[] {
  const q = query.trim();
  if (!q) return symbols.slice(0, limit);

  return symbols
    .map((s) => ({ s, score: scoreSymbolMatch(q, s) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.s.length - b.s.length || a.s.localeCompare(b.s))
    .slice(0, limit)
    .map((x) => x.s);
}

/** 搜索模式：按准确度取 Top N */
export function filterSymbolsForDropdown(symbols: string[], query: string): string[] {
  return filterSymbols(symbols, query, 40);
}
