import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { DATA_IMPORTED_EVENT } from '@/components/DataMenu';
import { QuickAddDialog } from '@/components/QuickAddDialog';
import { ReviewCard } from '@/components/ReviewCard';
import { TradeCard } from '@/components/TradeCard';
import { YesterdayRuleBanner } from '@/components/YesterdayRuleBanner';
import { Button } from '@/components/ui/Button';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { useHasSeasons } from '@/hooks/useHasSeasons';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import type { DailyReview, RuleFollowed, TradeRecord } from '@/types';
import { computeStats, emptyDailyReview, isToday, todayKey, yesterdayKey } from '@/utils/format';
import { needsTradeReview } from '@/utils/trade-calc';

export function HomePage() {
  const { hideAmounts } = usePnlPrivacy();
  const hasSeasons = useHasSeasons();
  const [quickOpen, setQuickOpen] = useState(false);
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [todayReview, setTodayReview] = useState<DailyReview | undefined>();
  const [yesterdayReview, setYesterdayReview] = useState<DailyReview | undefined>();
  const [recentReviews, setRecentReviews] = useState<DailyReview[]>([]);
  const [ruleSaving, setRuleSaving] = useState(false);

  const load = () => {
    tradeRepo.getAll().then(setTrades);
    dailyReviewRepo.getByDate(todayKey()).then(setTodayReview);
    dailyReviewRepo.getByDate(yesterdayKey()).then(setYesterdayReview);
    dailyReviewRepo.getAll().then((list) => setRecentReviews(list.slice(0, 3)));
  };

  useEffect(() => {
    load();
    const onImport = () => load();
    window.addEventListener(DATA_IMPORTED_EVENT, onImport);
    return () => window.removeEventListener(DATA_IMPORTED_EVENT, onImport);
  }, []);

  const todayTrades = trades.filter((t) => isToday(t.closedAt ?? t.openedAt));
  const stats = computeStats(trades);
  const recent = trades.slice(0, 5);
  const unreviewed = trades.filter(needsTradeReview);
  const withPct = trades.filter((t) => t.status === 'closed' && t.pnlPercent != null);
  const homeAvgPct = withPct.length
    ? withPct.reduce((s, t) => s + (t.pnlPercent ?? 0), 0) / withPct.length
    : undefined;

  const today = format(new Date(), 'M月d日 EEEE', { locale: zhCN });
  const yesterdayRule = yesterdayReview?.tomorrowRule?.trim();

  const handleRuleFollowed = async (value: RuleFollowed) => {
    setRuleSaving(true);
    try {
      const base = todayReview
        ? {
            summary: todayReview.summary,
            highlight: todayReview.highlight,
            mistake: todayReview.mistake,
            tomorrowRule: todayReview.tomorrowRule,
            mood: todayReview.mood,
            disciplineScore: todayReview.disciplineScore,
          }
        : emptyDailyReview(todayKey());
      await dailyReviewRepo.upsert({
        ...base,
        date: todayKey(),
        yesterdayRuleFollowed: value,
      });
      load();
    } finally {
      setRuleSaving(false);
    }
  };

  return (
    <div className="page-container space-y-8">
      <section>
        <p className="text-xs text-[var(--color-accent)] font-medium tracking-wider uppercase mb-1">今日</p>
        <h1 className="page-title">{today}</h1>
        <p className="mt-2 text-[var(--color-text-secondary)] text-sm max-w-lg">
          记录每一笔交易，看清自己的习惯。过程比盈亏更重要。
        </p>
      </section>

      {yesterdayRule && (
        <YesterdayRuleBanner
          rule={yesterdayRule}
          followed={todayReview?.yesterdayRuleFollowed}
          onFollowedChange={handleRuleFollowed}
          saving={ruleSaving}
        />
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="今日交易" value={String(todayTrades.length)} />
        <StatCard
          label={hideAmounts ? '均笔盈亏%' : '累计盈亏'}
          value={
            hideAmounts
              ? homeAvgPct == null
                ? '—'
                : `${homeAvgPct >= 0 ? '+' : ''}${homeAvgPct.toFixed(1)}`
              : stats.totalPnl >= 0
                ? `+${stats.totalPnl.toFixed(0)}`
                : stats.totalPnl.toFixed(0)
          }
          unit={hideAmounts ? (homeAvgPct != null ? '%' : undefined) : 'U'}
          valueClass={
            hideAmounts
              ? homeAvgPct == null
                ? 'text-[var(--color-text)]'
                : homeAvgPct >= 0
                  ? 'text-profit'
                  : 'text-loss'
              : stats.totalPnl >= 0
                ? 'text-profit'
                : 'text-loss'
          }
        />
        <StatCard label="情绪单占比" value={String(stats.emotionalRate)} unit="%" />
        <StatCard label="复盘完成率" value={String(stats.reviewRate)} unit="%" />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/trades/new">
          <Button>+ 记录新交易</Button>
        </Link>
        <Button variant="secondary" onClick={() => setQuickOpen(true)}>
          ⚡ 快速记录
        </Button>
        <Link to={`/review/${todayKey()}`}>
          <Button variant="secondary">
            {todayReview ? '编辑今日复盘' : '写今日复盘'}
          </Button>
        </Link>
        <Link to="/stats">
          <Button variant="ghost">查看统计</Button>
        </Link>
        {hasSeasons && (
          <Link to="/leaderboard">
            <Button variant="ghost">历史榜单</Button>
          </Link>
        )}
      </div>

      {unreviewed.length > 0 && (
        <div className="glass-card p-4 border-[var(--color-warn)]/30 bg-[var(--color-warn-glow)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm">
              有 <span className="font-mono font-medium text-[var(--color-warn)]">{unreviewed.length}</span> 笔已平仓尚未复盘
            </p>
            <Link to={`/trades/${unreviewed[0].id}/edit`}>
              <Button variant="secondary" className="text-sm">
                去复盘 →
              </Button>
            </Link>
          </div>
        </div>
      )}

      {!todayReview && todayTrades.length > 0 && (
        <div className="glass-card p-4 border-[var(--color-accent)]/20 bg-[var(--color-accent-glow)]">
          <p className="text-sm">
            今天已有 {todayTrades.length} 笔交易，睡前花 5 分钟完成日复盘吧。
          </p>
        </div>
      )}

      {recentReviews.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold">最近复盘</h2>
            <Link to="/review" className="text-sm text-[var(--color-accent)] hover:underline">
              查看全部
            </Link>
          </div>
          <div className="space-y-3">
            {recentReviews.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold">最近交易</h2>
          <Link to="/trades" className="text-sm text-[var(--color-accent)] hover:underline">
            查看全部
          </Link>
        </div>

        {recent.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-3">
            {recent.map((t) => (
              <TradeCard key={t.id} trade={t} />
            ))}
          </div>
        )}
      </section>

      {quickOpen && <QuickAddDialog onClose={() => setQuickOpen(false)} />}
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  valueClass = 'text-[var(--color-text)]',
}: {
  label: string;
  value: string;
  unit?: string;
  valueClass?: string;
}) {
  return (
    <div className="glass-card p-4">
      <div className="text-xs text-[var(--color-muted)] mb-1">{label}</div>
      <div className={`font-mono text-xl font-semibold ${valueClass}`}>
        {value}
        {unit && <span className="text-sm font-normal text-[var(--color-muted)] ml-0.5">{unit}</span>}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="glass-card p-10 text-center">
      <div className="text-4xl mb-4">📓</div>
      <h3 className="font-display text-lg font-semibold mb-2">开始你的第一笔复盘</h3>
      <p className="text-sm text-[var(--color-text-secondary)] mb-6 max-w-sm mx-auto">
        平仓后立刻记录：为什么做、有没有止损、是否冲动。坚持 30 天，你会看见自己的变化。
      </p>
      <Link to="/trades/new">
        <Button>记录第一笔交易</Button>
      </Link>
    </div>
  );
}
