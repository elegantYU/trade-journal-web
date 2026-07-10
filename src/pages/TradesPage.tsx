import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TradeCard } from '@/components/TradeCard';
import { Button } from '@/components/ui/Button';
import { tradeRepo } from '@/services/repository';
import type { TradeRecord, TradeStatus } from '@/types';

type Filter = 'all' | TradeStatus | 'emotional' | 'no_stop_loss';

export function TradesPage() {
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    tradeRepo.getAll().then(setTrades);
  }, []);

  const filtered = useMemo(() => {
    let list = trades;
    if (filter === 'open' || filter === 'closed') {
      list = list.filter((t) => t.status === filter);
    } else if (filter === 'emotional') {
      list = list.filter((t) => t.isEmotional);
    } else if (filter === 'no_stop_loss') {
      list = list.filter((t) => !t.hasStopLoss);
    }
    if (search.trim()) {
      const q = search.trim().toUpperCase();
      list = list.filter(
        (t) => t.symbol.toUpperCase().includes(q) || t.exchange.toUpperCase().includes(q),
      );
    }
    return list;
  }, [trades, filter, search]);

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: '全部' },
    { key: 'closed', label: '已平仓' },
    { key: 'open', label: '进行中' },
    { key: 'emotional', label: '情绪单' },
    { key: 'no_stop_loss', label: '无止损' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">交易记录</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">共 {trades.length} 笔</p>
        </div>
        <Link to="/trades/new">
          <Button>+ 新交易</Button>
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          placeholder="搜索币对或交易所…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-elevated)] px-3 py-2 text-sm focus:outline-none focus:border-[var(--color-accent)]/60"
        />
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                filter === f.key
                  ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] border border-[var(--color-accent)]/40'
                  : 'bg-[var(--color-tag)] text-[var(--color-text-secondary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-card p-12 text-center text-[var(--color-text-secondary)]">
          {trades.length === 0 ? '还没有交易记录' : '没有匹配的记录'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((t) => (
            <TradeCard key={t.id} trade={t} />
          ))}
        </div>
      )}
    </div>
  );
}
