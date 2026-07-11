import { useState } from 'react';
import { JUDGMENT_TAG_LABELS, type JudgmentTag } from '@/types';
import { useCustomJudgmentTags } from '@/hooks/useCustomJudgmentTags';

interface JudgmentTagSelectProps {
  selected: string[];
  onChange: (tags: string[]) => void;
}

const BUILT_IN_OPTIONS = (Object.entries(JUDGMENT_TAG_LABELS) as [JudgmentTag, string][]).map(
  ([value, label]) => ({ value, label, custom: false as const }),
);

export function JudgmentTagSelect({ selected, onChange }: JudgmentTagSelectProps) {
  const { tags: customTags, add, remove } = useCustomJudgmentTags();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const toggle = (value: string) => {
    onChange(selected.includes(value) ? selected.filter((x) => x !== value) : [...selected, value]);
  };

  const handleAdd = () => {
    const result = add(draft);
    if (!result) {
      setError('名称不能为空、过长，或与已有标签重复');
      return;
    }
    setDraft('');
    setAdding(false);
    setError('');
    onChange([...selected, result.id]);
  };

  const handleDeleteCustom = async (id: string, label: string) => {
    if (!confirm(`删除自定义标签「${label}」？已选中的交易记录也会移除该标签。`)) return;
    onChange(selected.filter((x) => x !== id));
    await remove(id);
  };

  const options = [
    ...BUILT_IN_OPTIONS,
    ...customTags.map((t) => ({ value: t.id, label: t.label, custom: true as const })),
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = selected.includes(opt.value);
          return (
            <div key={opt.value} className="relative group">
              <button
                type="button"
                onClick={() => toggle(opt.value)}
                className={`interactive rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] border border-[var(--color-accent)]/35 shadow-sm'
                    : 'bg-[var(--color-tag)] text-[var(--color-text-secondary)] border border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-bg-hover)]'
                } ${opt.custom ? 'pr-7' : ''}`}
              >
                {opt.label}
              </button>
              {opt.custom && (
                <button
                  type="button"
                  aria-label={`删除 ${opt.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCustom(opt.value, opt.label);
                  }}
                  className="interactive absolute right-1 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-[var(--color-muted)] hover:bg-[var(--color-loss)]/15 hover:text-[var(--color-loss)]"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}

        {!adding ? (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setError('');
            }}
            className="interactive rounded-full px-3.5 py-1.5 text-xs font-medium border border-dashed border-[var(--color-input-border)] text-[var(--color-accent)] hover:border-[var(--color-accent)]/50 hover:bg-[var(--color-accent-glow)]"
          >
            + 添加指标
          </button>
        ) : null}
      </div>

      {adding && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={draft}
            maxLength={24}
            autoFocus
            placeholder="如 MACD 金叉、RSI 超卖…"
            className="interactive form-control flex-1 px-3 py-2 text-sm"
            onChange={(e) => {
              setDraft(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
              if (e.key === 'Escape') {
                setAdding(false);
                setDraft('');
                setError('');
              }
            }}
          />
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAdd}
              className="interactive rounded-xl px-4 py-2 text-sm font-medium bg-[var(--color-accent)] text-[var(--color-accent-on)]"
            >
              添加
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setDraft('');
                setError('');
              }}
              className="interactive rounded-xl px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-[var(--color-loss)]">{error}</p>}

      {customTags.length > 0 && (
        <p className="text-[11px] text-[var(--color-muted)]">自定义指标保存在本机，点击标签旁 × 可删除</p>
      )}
    </div>
  );
}
