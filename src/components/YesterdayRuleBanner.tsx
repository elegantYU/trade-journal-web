import { Link } from 'react-router-dom';
import type { RuleFollowed } from '@/types';
import { RULE_FOLLOWED_LABELS } from '@/types';

interface YesterdayRuleBannerProps {
  rule: string;
  followed?: RuleFollowed;
  onFollowedChange: (value: RuleFollowed) => void;
  saving?: boolean;
}

export function YesterdayRuleBanner({
  rule,
  followed,
  onFollowedChange,
  saving,
}: YesterdayRuleBannerProps) {
  return (
    <div className="glass-card p-4 sm:p-5 border-[var(--color-accent)]/25 bg-[var(--color-accent-glow)]/50 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--color-accent)] tracking-wide">昨日规则</p>
          <p className="mt-1 text-sm text-[var(--color-text)] leading-relaxed">{rule}</p>
        </div>
        <Link to="/review" className="shrink-0 text-xs text-[var(--color-muted)] hover:text-[var(--color-accent)]">
          复盘列表
        </Link>
      </div>

      <div>
        <p className="text-xs text-[var(--color-text-secondary)] mb-2">今天遵守了吗？</p>
        <div className="flex flex-wrap gap-2">
          {(Object.entries(RULE_FOLLOWED_LABELS) as [RuleFollowed, string][]).map(([value, label]) => (
            <button
              key={value}
              type="button"
              disabled={saving}
              onClick={() => onFollowedChange(value)}
              className={`interactive rounded-full px-3 py-1.5 text-xs transition-colors ${
                followed === value
                  ? 'bg-[var(--color-accent)] text-[var(--color-accent-on)] font-medium'
                  : 'bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:border-[var(--color-accent)]/40'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
