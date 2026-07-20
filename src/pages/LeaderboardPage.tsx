import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DATA_IMPORTED_EVENT } from '@/components/DataMenu';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { seasonRepo } from '@/services/repository';
import { formatDate, formatPnl, pnlClass } from '@/utils/format';
import type { SeasonSnapshot } from '@/types';

export function LeaderboardPage() {
  const { hideAmounts } = usePnlPrivacy();
  const [seasons, setSeasons] = useState<SeasonSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    seasonRepo.getAll().then((list) => {
      setSeasons(list);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
    const onImport = () => load();
    window.addEventListener(DATA_IMPORTED_EVENT, onImport);
    return () => window.removeEventListener(DATA_IMPORTED_EVENT, onImport);
  }, []);

  const ranked = [...seasons].sort((a, b) => b.stats.peakPnlUsdt - a.stats.peakPnlUsdt);
  const bestPeak = ranked.length ? ranked[0].stats.peakPnlUsdt : 0;

  return (
    <div className="page-container space-y-6 max-w-3xl">
      <div>
        <h1 className="page-title">历史榜单</h1>
        <p className="page-subtitle mt-1">每次爆仓重开都会在这里留下战绩</p>
      </div>

      {loading ? (
        <div className="py-16 text-center text-[var(--color-muted)]">加载中…</div>
      ) : seasons.length === 0 ? (
        <div className="glass-card p-12 text-center text-[var(--color-text-secondary)]">
          还没有历史赛季。爆仓重开并选择「保存本期成绩」后会出现在这里。
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="glass-card p-4">
              <div className="text-xs text-[var(--color-muted)] mb-1">历史最高收益</div>
              <div className={`font-mono text-xl font-semibold ${pnlClass(bestPeak)}`}>
                {hideAmounts ? '••••' : formatPnl(bestPeak)}
              </div>
            </div>
            <div className="glass-card p-4">
              <div className="text-xs text-[var(--color-muted)] mb-1">爆仓次数</div>
              <div className="font-mono text-xl font-semibold">{seasons.length}</div>
            </div>
          </div>

          <section className="glass-card p-5 space-y-3">
            <h2 className="font-display font-semibold">按最高收益排名</h2>
            <div className="space-y-2">
              {ranked.map((s, i) => (
                <div
                  key={s.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg)] p-3"
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold ${
                      i === 0
                        ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)]'
                        : 'bg-[var(--color-bg-hover)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {i + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">
                      第 {s.seasonNo} 赛季
                      {s.note && (
                        <span className="ml-2 text-[11px] text-[var(--color-muted)]">{s.note}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)]">
                      {formatDate(s.startedAt)} → {formatDate(s.endedAt)} · {s.stats.closedTradeCount} 笔平仓
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono text-sm font-semibold ${pnlClass(s.stats.peakPnlUsdt)}`}>
                      {hideAmounts ? '••••' : formatPnl(s.stats.peakPnlUsdt)}
                    </div>
                    <div className="text-[10px] text-[var(--color-muted)]">
                      结算 {hideAmounts ? '••••' : formatPnl(s.stats.finalPnlUsdt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <p className="text-xs text-center text-[var(--color-muted)] pb-2">
        <Link to="/stats" className="text-[var(--color-accent)] hover:underline">
          返回统计
        </Link>
      </p>
    </div>
  );
}
