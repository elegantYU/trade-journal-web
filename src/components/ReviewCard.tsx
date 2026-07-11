import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import type { DailyReview } from '@/types';
import { todayKey } from '@/utils/format';

interface ReviewCardProps {
  review: DailyReview;
}

export function ReviewCard({ review }: ReviewCardProps) {
  const isToday = review.date === todayKey();
  const dateLabel = format(parseISO(review.date), 'M月d日 EEEE', { locale: zhCN });
  const hasContent = Boolean(
    review.summary.trim() || review.highlight.trim() || review.mistake.trim() || review.tomorrowRule.trim(),
  );

  return (
    <Link
      to={`/review/${review.date}`}
      className="interactive glass-card block p-4 hover:border-[var(--color-accent)]/25 transition-all"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-[var(--color-text)]">{dateLabel}</span>
            <span className="text-xs text-[var(--color-muted)] font-mono">{review.date}</span>
            {isToday && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-accent-glow)] text-[var(--color-accent)]">
                今天
              </span>
            )}
          </div>

          {review.summary ? (
            <p className="mt-2 text-sm text-[var(--color-text-secondary)] line-clamp-2 leading-relaxed">
              {review.summary}
            </p>
          ) : !hasContent ? (
            <p className="mt-2 text-sm text-[var(--color-muted)]">已创建，内容待补充</p>
          ) : null}

          {review.tomorrowRule && (
            <p className="mt-2 text-xs text-[var(--color-muted)] line-clamp-1">
              明日规则：{review.tomorrowRule}
            </p>
          )}
        </div>

        <div className="shrink-0 text-right space-y-1">
          <ScoreBadge label="情绪" value={review.mood} />
          <ScoreBadge label="纪律" value={review.disciplineScore} />
        </div>
      </div>
    </Link>
  );
}

function ScoreBadge({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-[10px] text-[var(--color-muted)]">
      {label}{' '}
      <span className="font-mono font-medium text-[var(--color-text-secondary)]">{value}/5</span>
    </div>
  );
}
