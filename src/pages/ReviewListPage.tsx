import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DATA_IMPORTED_EVENT } from '@/components/DataMenu';
import { ReviewCard } from '@/components/ReviewCard';
import { Button } from '@/components/ui/Button';
import { dailyReviewRepo } from '@/services/repository';
import type { DailyReview } from '@/types';
import { todayKey } from '@/utils/format';

export function ReviewListPage() {
  const [reviews, setReviews] = useState<DailyReview[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    dailyReviewRepo.getAll().then((list) => {
      setReviews(list);
      setLoading(false);
    });
  };

  useEffect(() => {
    load();
    const onImport = () => load();
    window.addEventListener(DATA_IMPORTED_EVENT, onImport);
    return () => window.removeEventListener(DATA_IMPORTED_EVENT, onImport);
  }, []);

  const today = todayKey();
  const hasTodayReview = reviews.some((r) => r.date === today);

  return (
    <div className="page-container space-y-6 max-w-2xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">日复盘</h1>
          <p className="page-subtitle mt-1">
            {loading ? '加载中…' : `共 ${reviews.length} 篇复盘记录`}
          </p>
        </div>
        <Link to={`/review/${today}`}>
          <Button>{hasTodayReview ? '编辑今日复盘' : '写今日复盘'}</Button>
        </Link>
      </div>

      {!loading && reviews.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <div className="text-4xl mb-4">✎</div>
          <h3 className="font-display text-lg font-semibold mb-2">还没有日复盘</h3>
          <p className="text-sm text-[var(--color-text-secondary)] mb-6 max-w-sm mx-auto leading-relaxed">
            睡前花 5 分钟总结今天：做对了什么、错了什么、明天要注意什么。
          </p>
          <Link to={`/review/${today}`}>
            <Button>写第一篇日复盘</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </div>
      )}

      {!loading && reviews.length > 0 && (
        <p className="text-xs text-center text-[var(--color-muted)] pb-2">
          按日期倒序排列 · 点击卡片查看或编辑
        </p>
      )}
    </div>
  );
}
