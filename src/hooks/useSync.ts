import { useEffect, useState } from 'react';
import {
  clearLocalData,
  getStatus,
  redownloadFromCloud,
  resolveAccountSwitch,
  resolveFirstTime,
  subscribeStatus,
  syncNow,
} from '@/services/sync/engine';
import type { SyncStatus } from '@/types/cloud';

export function useSync() {
  const [status, setStatus] = useState<SyncStatus>(getStatus());

  useEffect(() => subscribeStatus(setStatus), []);

  return {
    status,
    syncNow,
    resolveFirstTime,
    resolveAccountSwitch,
    clearLocalData,
    redownloadFromCloud,
  };
}
