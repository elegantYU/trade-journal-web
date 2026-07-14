import { useCallback, useEffect, useState } from 'react';
import {
  getHidePnlAmounts,
  PNL_PRIVACY_EVENT,
  toggleHidePnlAmounts,
} from '@/utils/pnlPrivacy';

export function usePnlPrivacy() {
  const [hideAmounts, setHideAmounts] = useState(() => getHidePnlAmounts());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ hideAmounts: boolean }>).detail;
      if (detail && typeof detail.hideAmounts === 'boolean') {
        setHideAmounts(detail.hideAmounts);
      } else {
        setHideAmounts(getHidePnlAmounts());
      }
    };
    window.addEventListener(PNL_PRIVACY_EVENT, onChange);
    return () => window.removeEventListener(PNL_PRIVACY_EVENT, onChange);
  }, []);

  const toggleHideAmounts = useCallback(() => {
    setHideAmounts(toggleHidePnlAmounts());
  }, []);

  return { hideAmounts, toggleHideAmounts };
}
