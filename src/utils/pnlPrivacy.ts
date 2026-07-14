const STORAGE_KEY = 'trade-journal-hide-pnl-amounts';
export const PNL_PRIVACY_EVENT = 'trade-journal-pnl-privacy';

/** 是否隐藏 USDT 绝对盈亏，仅保留百分比 */
export function getHidePnlAmounts(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setHidePnlAmounts(hidden: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, hidden ? '1' : '0');
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(PNL_PRIVACY_EVENT, { detail: { hideAmounts: hidden } }));
}

export function toggleHidePnlAmounts(): boolean {
  const next = !getHidePnlAmounts();
  setHidePnlAmounts(next);
  return next;
}
