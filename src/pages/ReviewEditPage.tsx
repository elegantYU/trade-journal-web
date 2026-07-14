import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { TradeCard } from '@/components/TradeCard';
import { Button } from '@/components/ui/Button';
import { Field, Input, ScorePicker, Textarea } from '@/components/ui/Form';
import { usePnlPrivacy } from '@/hooks/usePnlPrivacy';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import type { TradeRecord } from '@/types';
import { computeStats, emptyDailyReview, todayKey } from '@/utils/format';

export function ReviewEditPage() {
  const { date: dateParam } = useParams<{ date: string }>();
  const navigate = useNavigate();
  const { hideAmounts } = usePnlPrivacy();
  const selectedDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayKey();

  const [form, setForm] = useState(emptyDailyReview(selectedDate));
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (dateParam && !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      navigate(`/review/${todayKey()}`, { replace: true });
    }
  }, [dateParam, navigate]);

  useEffect(() => {
    setLoaded(false);
    dailyReviewRepo.getByDate(selectedDate).then((r) => {
      setForm(r ? stripMeta(r) : emptyDailyReview(selectedDate));
      setSaved(Boolean(r));
      setLoaded(true);
    });
    tradeRepo.getByDate(selectedDate).then(setTrades);
  }, [selectedDate]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await dailyReviewRepo.upsert({ ...form, date: selectedDate });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return <div className="py-20 text-center text-[var(--color-muted)]">加载中…</div>;
  }

  const dayStats = computeStats(trades);
  const withPct = trades.filter((t) => t.status === 'closed' && t.pnlPercent != null);
  const dayAvgPct = withPct.length
    ? withPct.reduce((s, t) => s + (t.pnlPercent ?? 0), 0) / withPct.length
    : undefined;
  const dateLabel = format(parseISO(selectedDate), 'M月d日 EEEE', { locale: zhCN });
  const isToday = selectedDate === todayKey();

  return (
    <div className="page-container space-y-6 max-w-2xl">
      <div>
        <Link to="/review" className="interactive text-sm text-[var(--color-muted)] hover:text-[var(--color-accent)]">
          ← 复盘列表
        </Link>
        <h1 className="page-title mt-2">{isToday ? '今日复盘' : '编辑日复盘'}</h1>
        <p className="page-subtitle mt-1">{dateLabel}</p>
      </div>

      <Field label="选择日期">
        <Input
          type="date"
          value={selectedDate}
          onChange={(e) => navigate(`/review/${e.target.value}`)}
        />
      </Field>

      <div className="glass-card p-5">
        <div className="grid grid-cols-3 gap-4">
          <MiniStat label="交易笔数" value={String(trades.length)} />
          <MiniStat
            label={hideAmounts ? '均笔盈亏%' : '当日盈亏'}
            value={
              hideAmounts
                ? dayAvgPct == null
                  ? '—'
                  : `${dayAvgPct >= 0 ? '+' : ''}${dayAvgPct.toFixed(1)}`
                : dayStats.totalPnl >= 0
                  ? `+${dayStats.totalPnl.toFixed(1)}`
                  : dayStats.totalPnl.toFixed(1)
            }
            unit={hideAmounts ? (dayAvgPct != null ? '%' : undefined) : 'U'}
          />
          <MiniStat label="情绪单" value={String(dayStats.emotionalCount)} />
        </div>
      </div>

      {trades.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--color-text-secondary)]">当日交易</h3>
          {trades.map((t) => (
            <TradeCard key={t.id} trade={t} />
          ))}
        </section>
      )}

      {trades.length === 0 && (
        <div className="glass-card p-6 text-center text-sm text-[var(--color-text-secondary)]">
          这一天没有交易记录，你仍然可以写下心得或明日计划
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-5"
      >
        <div className="glass-card p-5 sm:p-6 space-y-5">
          <h3 className="font-display font-semibold">复盘笔记</h3>

          <Field label="今日总结" hint="今天整体感觉如何？做了什么？">
            <Textarea
              value={form.summary}
              onChange={(e) => set('summary', e.target.value)}
              placeholder="例：今天做了 3 笔，整体偏冲动，下午那单不该追…"
            />
          </Field>

          <Field label="今日最大收获">
            <Textarea
              value={form.highlight}
              onChange={(e) => set('highlight', e.target.value)}
              placeholder="做对了什么？哪怕很小"
            />
          </Field>

          <Field label="今日最大错误">
            <Textarea
              value={form.mistake}
              onChange={(e) => set('mistake', e.target.value)}
              placeholder="做错了什么？根源是什么？"
            />
          </Field>

          <Field label="明日一条规则" hint="只写一条，具体可执行">
            <Input
              value={form.tomorrowRule}
              onChange={(e) => set('tomorrowRule', e.target.value)}
              placeholder="例：不开新仓，除非先写好止损和目标价"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <ScorePicker
              value={form.mood}
              onChange={(v) => set('mood', v)}
              label="今日情绪（1=很差，5=很好）"
            />
            <ScorePicker
              value={form.disciplineScore}
              onChange={(v) => set('disciplineScore', v)}
              label="纪律自评（1=很差，5=很好）"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pb-2">
          <Button type="submit" disabled={saving}>
            {saving ? '保存中…' : saved ? '已保存 ✓' : '保存日复盘'}
          </Button>
          <Link to="/review">
            <Button type="button" variant="ghost">
              返回列表
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <div className="text-xs text-[var(--color-muted)]">{label}</div>
      <div className="font-mono text-lg font-semibold mt-0.5">
        {value}
        {unit && <span className="text-xs text-[var(--color-muted)] ml-0.5">{unit}</span>}
      </div>
    </div>
  );
}

function stripMeta(r: { date: string; summary: string; highlight: string; mistake: string; tomorrowRule: string; mood: number; disciplineScore: number }) {
  return {
    date: r.date,
    summary: r.summary,
    highlight: r.highlight,
    mistake: r.mistake,
    tomorrowRule: r.tomorrowRule,
    mood: r.mood,
    disciplineScore: r.disciplineScore,
  };
}
