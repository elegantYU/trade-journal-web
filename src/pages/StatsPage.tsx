import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DATA_IMPORTED_EVENT } from '@/components/DataMenu';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { seasonRepo, tradeRepo } from '@/services/repository';
import type { StatsPeriod } from '@/utils/stats';
import { computePeriodStats, periodLabel } from '@/utils/stats';
import { formatPercent, formatPnl, pnlClass } from '@/utils/format';
import type { SeasonSnapshot } from '@/types';

const PERIODS: StatsPeriod[] = [7, 30, 0];

export function StatsPage() {
  const { hideAmounts } = usePnlPrivacy();
  const [period, setPeriod] = useState<StatsPeriod>(30);
  const [trades, setTrades] = useState<Awaited<ReturnType<typeof tradeRepo.getAll>>>([]);
  const [seasons, setSeasons] = useState<SeasonSnapshot[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([tradeRepo.getAll(), seasonRepo.getAll()]).then(([list, seasonList]) => {
      setTrades(list);
      setSeasons(seasonList);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
    const onImport = () => load();
    window.addEventListener(DATA_IMPORTED_EVENT, onImport);
    return () => window.removeEventListener(DATA_IMPORTED_EVENT, onImport);
  }, []);

  const stats = useMemo(() => computePeriodStats(trades, period), [trades, period]);
  const bestPeak = useMemo(
    () => (seasons.length ? Math.max(...seasons.map((s) => s.stats.peakPnlUsdt)) : 0),
    [seasons],
  );

  return (
    <div className="page-container space-y-6 max-w-3xl">
      <div>
        <h1 className="page-title">交易统计</h1>
        <p className="page-subtitle mt-1">看过程指标，比盯累计盈亏更有用</p>
      </div>

      {seasons.length > 0 && (
        <Link
          to="/leaderboard"
          className="interactive glass-card flex items-center justify-between p-4 hover:border-[var(--color-accent)]/40"
        >
          <div>
            <div className="text-sm font-medium">历史榜单</div>
            <div className="text-[11px] text-[var(--color-muted)]">
              已爆仓 {seasons.length} 次 · 历史最高 {hideAmounts ? '••••' : formatPnl(bestPeak)}
            </div>
          </div>
          <span className="text-[var(--color-accent)] text-sm">查看 →</span>
        </Link>
      )}

      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`interactive rounded-full px-4 py-1.5 text-sm transition-colors ${
              period === p
                ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] border border-[var(--color-accent)]/40 font-medium'
                : 'bg-[var(--color-tag)] text-[var(--color-text-secondary)]'
            }`}
          >
            {periodLabel(p)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-[var(--color-muted)]">加载中…</div>
      ) : stats.closedCount === 0 ? (
        <div className="glass-card p-12 text-center text-[var(--color-text-secondary)]">
          {periodLabel(period)}暂无已平仓记录
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard label="已平仓" value={String(stats.closedCount)} />
            <MetricCard
              label="胜率"
              value={`${stats.winRate}%`}
              sub={`${stats.winCount}胜 ${stats.lossCount}负`}
            />
            {hideAmounts ? (
              <MetricCard
                label="均笔盈亏%"
                value={
                  stats.avgPnlPercent == null
                    ? '—'
                    : `${stats.avgPnlPercent >= 0 ? '+' : ''}${stats.avgPnlPercent}`
                }
                unit={stats.avgPnlPercent != null ? '%' : undefined}
                valueClass={pnlClass(stats.avgPnlPercent)}
              />
            ) : (
              <MetricCard
                label="盈亏"
                value={stats.totalPnl >= 0 ? `+${stats.totalPnl}` : String(stats.totalPnl)}
                unit="U"
                valueClass={pnlClass(stats.totalPnl)}
              />
            )}
            {hideAmounts ? (
              <MetricCard label="胜/负" value={`${stats.winCount}/${stats.lossCount}`} />
            ) : (
              <MetricCard
                label="均笔盈亏"
                value={String(stats.avgPnl)}
                unit="U"
                valueClass={pnlClass(stats.avgPnl)}
              />
            )}
          </div>

          <section className="glass-card p-5 space-y-4">
            <h2 className="font-display font-semibold">纪律指标</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <RateBar label="计划内交易" rate={stats.plannedRate} detail={`${stats.plannedCount}/${stats.closedCount}`} />
              <RateBar label="情绪单占比" rate={stats.emotionalRate} detail={`${stats.emotionalCount} 笔`} warn />
              <RateBar label="设置止损" rate={stats.stopLossSetRate} detail={`${stats.stopLossSetCount}/${stats.closedCount}`} />
              <RateBar
                label="遵守止损"
                rate={stats.stopLossFollowedRate}
                detail={`${stats.stopLossFollowedCount}/${stats.stopLossSetCount}`}
              />
              <RateBar label="复盘完成率" rate={stats.reviewRate} detail={`${stats.reviewCount}/${stats.closedCount}`} />
            </div>
          </section>

          {stats.tagBreakdown.length > 0 && (
            <section className="glass-card p-5 space-y-4">
              <h2 className="font-display font-semibold">按入场理由拆解</h2>
              <p className="text-xs text-[var(--color-muted)]">哪种打法在赚钱，哪种在送钱</p>
              <div className="overflow-x-auto -mx-1">
                <table className="w-full text-sm min-w-[480px]">
                  <thead>
                    <tr className="text-left text-xs text-[var(--color-muted)] border-b border-[var(--color-border-subtle)]">
                      <th className="pb-2 pr-3 font-medium">理由</th>
                      <th className="pb-2 pr-3 font-medium">笔数</th>
                      <th className="pb-2 pr-3 font-medium">胜率</th>
                      <th className="pb-2 font-medium">{hideAmounts ? '均笔%' : '累计盈亏'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.tagBreakdown.map((row) => (
                      <tr key={row.tag} className="border-b border-[var(--color-border-subtle)]/60 last:border-0">
                        <td className="py-2.5 pr-3">{row.label}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.count}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.winRate}%</td>
                        <td
                          className={`py-2.5 font-mono ${
                            hideAmounts ? pnlClass(row.avgPnlPercent) : pnlClass(row.totalPnl)
                          }`}
                        >
                          {hideAmounts
                            ? row.avgPnlPercent == null
                              ? '—'
                              : formatPercent(row.avgPnlPercent)
                            : `${row.totalPnl >= 0 ? `+${row.totalPnl}` : row.totalPnl} U`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <p className="text-xs text-center text-[var(--color-muted)] pb-2">
        <Link to="/trades" className="text-[var(--color-accent)] hover:underline">
          查看交易记录
        </Link>
      </p>
    </div>
  );
}

function MetricCard({
  label,
  value,
  unit,
  sub,
  valueClass = 'text-[var(--color-text)]',
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  valueClass?: string;
}) {
  return (
    <div className="glass-card p-4">
      <div className="text-xs text-[var(--color-muted)] mb-1">{label}</div>
      <div className={`font-mono text-xl font-semibold ${valueClass}`}>
        {value}
        {unit && <span className="text-sm font-normal text-[var(--color-muted)] ml-0.5">{unit}</span>}
      </div>
      {sub && <div className="text-[10px] text-[var(--color-muted)] mt-1">{sub}</div>}
    </div>
  );
}

function RateBar({ label, rate, detail, warn }: { label: string; rate: number; detail: string; warn?: boolean }) {
  const barColor = warn && rate > 30 ? 'bg-[var(--color-loss)]' : 'bg-[var(--color-accent)]';
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-[var(--color-text-secondary)]">{label}</span>
        <span className="font-mono text-[var(--color-text)]">{rate}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--color-bg-hover)] overflow-hidden">
        <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${Math.min(rate, 100)}%` }} />
      </div>
      <div className="text-[10px] text-[var(--color-muted)] mt-1">{detail}</div>
    </div>
  );
}
