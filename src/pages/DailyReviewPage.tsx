import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { TradeCard } from '@/components/TradeCard';
import { Button } from '@/components/ui/Button';
import { Field, Input, ScorePicker, Textarea } from '@/components/ui/Form';
import { dailyReviewRepo, tradeRepo } from '@/services/repository';
import type { DailyReview, TradeRecord } from '@/types';
import { computeStats, emptyDailyReview, todayKey } from '@/utils/format';

export function DailyReviewPage() {
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [form, setForm] = useState(emptyDailyReview(todayKey()));
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [pastReviews, setPastReviews] = useState<DailyReview[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    dailyReviewRepo.getAll().then(setPastReviews);
  }, []);

  useEffect(() => {
    dailyReviewRepo.getByDate(selectedDate).then((r) => {
      setForm(r ? stripMeta(r) : emptyDailyReview(selectedDate));
      setSaved(Boolean(r));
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
      await dailyReviewRepo.upsert(form);
      setSaved(true);
      const all = await dailyReviewRepo.getAll();
      setPastReviews(all);
    } finally {
      setSaving(false);
    }
  };

  const dayStats = computeStats(trades);
  const dateLabel = format(parseISO(selectedDate), 'M月d日 EEEE', { locale: zhCN });

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-bold">日复盘</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">
          睡前 5 分钟，总结今天的行为与教训
        </p>
      </div>

      <Field label="选择日期">
        <Input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
        />
      </Field>

      <div className="glass-card p-5">
        <h2 className="font-display font-semibold mb-1">{dateLabel}</h2>
        <div className="grid grid-cols-3 gap-4 mt-4">
          <MiniStat label="交易笔数" value={String(trades.length)} />
          <MiniStat
            label="当日盈亏"
            value={dayStats.totalPnl >= 0 ? `+${dayStats.totalPnl.toFixed(1)}` : dayStats.totalPnl.toFixed(1)}
            unit="U"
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
          <h3 className="font-display font-semibold">日复盘笔记</h3>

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

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? '保存中…' : saved ? '已保存 ✓' : '保存日复盘'}
          </Button>
        </div>
      </form>

      {pastReviews.length > 0 && (
        <section className="pt-6 border-t border-[var(--color-border-subtle)]">
          <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] mb-3">历史复盘</h3>
          <div className="space-y-2">
            {pastReviews.slice(0, 10).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedDate(r.date)}
                className={`w-full text-left glass-card p-3 hover:border-[var(--color-accent)]/30 transition-colors ${
                  r.date === selectedDate ? 'border-[var(--color-accent)]/40' : ''
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">{r.date}</span>
                  <span className="text-xs text-[var(--color-muted)]">
                    纪律 {r.disciplineScore}/5 · 情绪 {r.mood}/5
                  </span>
                </div>
                {r.tomorrowRule && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1 line-clamp-1">
                    明日规则：{r.tomorrowRule}
                  </p>
                )}
              </button>
            ))}
          </div>
        </section>
      )}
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

function stripMeta(r: DailyReview) {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = r;
  return rest;
}
