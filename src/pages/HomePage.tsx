import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { TradeCard } from '@/components/TradeCard';
import { Button } from '@/components/ui/Button';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import type { DailyReview, TradeRecord } from '@/types';
import { computeStats, isToday, todayKey } from '@/utils/format';

export function HomePage() {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [todayReview, setTodayReview] = useState<DailyReview | undefined>();

  useEffect(() => {
    tradeRepo.getAll().then(setTrades);
    dailyReviewRepo.getByDate(todayKey()).then(setTodayReview);
  }, []);

  const todayTrades = trades.filter((t) => isToday(t.closedAt ?? t.openedAt));
  const stats = computeStats(trades);
  const recent = trades.slice(0, 5);

  const today = format(new Date(), 'M月d日 EEEE', { locale: zhCN });

  return (
    <div className="space-y-8">
      <section>
        <p className="text-xs text-[var(--color-accent)] font-medium tracking-wider uppercase mb-1">今日</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{today}</h1>
        <p className="mt-2 text-[var(--color-text-secondary)] text-sm max-w-lg">
          记录每一笔交易，看清自己的习惯。过程比盈亏更重要。
        </p>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard label="今日交易" value={String(todayTrades.length)} />
        <StatCard
          label="累计盈亏"
          value={stats.totalPnl >= 0 ? `+${stats.totalPnl.toFixed(0)}` : stats.totalPnl.toFixed(0)}
          unit="U"
          valueClass={stats.totalPnl >= 0 ? 'text-profit' : 'text-loss'}
        />
        <StatCard label="情绪单占比" value={String(stats.emotionalRate)} unit="%" />
        <StatCard label="复盘完成率" value={String(stats.reviewRate)} unit="%" />
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/trades/new">
          <Button>+ 记录新交易</Button>
        </Link>
        <Link to="/review">
          <Button variant="secondary">
            {todayReview ? '编辑今日复盘' : '写今日复盘'}
          </Button>
        </Link>
      </div>

      {!todayReview && todayTrades.length > 0 && (
        <div className="glass-card p-4 border-[var(--color-accent)]/20 bg-[var(--color-accent-glow)]">
          <p className="text-sm">
            今天已有 {todayTrades.length} 笔交易，睡前花 5 分钟完成日复盘吧。
          </p>
        </div>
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
