const STORAGE_KEY = 'trade-journal-last-form';
const RECENT_SYMBOLS_KEY = 'trade-journal-recent-symbols';
const MAX_RECENT_SYMBOLS = 12;

export interface LastFormPreferences {
  exchange: string;
  symbol: string;
  marginAmount?: number;
  marginUnit?: 'usdt' | 'coin';
  leverage?: number;
}

export function loadLastFormPreferences(): Partial<LastFormPreferences> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LastFormPreferences & { marginUsdt?: number };
    if (parsed.marginAmount == null && parsed.marginUsdt != null) {
      parsed.marginAmount = parsed.marginUsdt;
      parsed.marginUnit = parsed.marginUnit ?? 'usdt';
    }
    return parsed;
  } catch {
    return {};
  }
}

export function saveLastFormPreferences(prefs: LastFormPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  if (prefs.symbol?.trim()) {
    pushRecentSymbol(prefs.symbol);
  }
}

/** 最近选用的交易对（MRU） */
export function loadRecentSymbols(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SYMBOLS_KEY);
    if (!raw) {
      const last = loadLastFormPreferences().symbol?.trim().toUpperCase();
      return last ? [last] : [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map((s) => String(s).trim().toUpperCase()).filter(Boolean))].slice(
      0,
      MAX_RECENT_SYMBOLS,
    );
  } catch {
    return [];
  }
}

export function pushRecentSymbol(symbol: string): void {
  const v = symbol.trim().toUpperCase();
  if (!v) return;
  try {
    const next = [v, ...loadRecentSymbols().filter((s) => s !== v)].slice(0, MAX_RECENT_SYMBOLS);
    localStorage.setItem(RECENT_SYMBOLS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
