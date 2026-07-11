const STORAGE_KEY = 'trade-journal-last-form';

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
}
