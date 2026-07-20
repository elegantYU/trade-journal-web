import { useEffect, useState } from 'react';
import { DATA_IMPORTED_EVENT } from '@/components/DataMenu';
import { seasonRepo } from '@/services/repository';

/** 是否已有历史赛季（爆仓记录）。用于控制「历史榜单」入口的显示 */
export function useHasSeasons(): boolean {
  const [hasSeasons, setHasSeasons] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => {
      seasonRepo.count().then((n) => {
        if (alive) setHasSeasons(n > 0);
      });
    };
    load();
    window.addEventListener(DATA_IMPORTED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(DATA_IMPORTED_EVENT, load);
    };
  }, []);

  return hasSeasons;
}
