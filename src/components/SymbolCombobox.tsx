import { useEffect, useMemo, useRef, useState } from 'react';
import { AssetLogo } from '@/components/AssetLogo';
import { filterSymbolsForDropdown, fuzzyMatchSymbol } from '@/utils/symbol';

interface SymbolComboboxProps {
  value: string;
  onChange: (symbol: string) => void;
  symbols: string[];
  logoMap: Map<string, string>;
  loading?: boolean;
  placeholder?: string;
}

export function SymbolCombobox({
  value,
  onChange,
  symbols,
  logoMap,
  loading,
  placeholder = '搜索或输入交易对，如 BTCUSDT',
}: SymbolComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const filtered = useMemo(() => filterSymbolsForDropdown(symbols, query), [symbols, query]);
  const hasMore = useMemo(() => {
    const q = query.trim();
    if (q) return symbols.filter((s) => fuzzyMatchSymbol(q, s)).length > filtered.length;
    return symbols.length > filtered.length;
  }, [symbols, query, filtered.length]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const commit = (symbol: string) => {
    const v = symbol.toUpperCase();
    onChange(v);
    setQuery(v);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        {value && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            <AssetLogo symbol={value} logoMap={logoMap} size={20} />
          </div>
        )}
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={loading ? '加载币种列表…' : placeholder}
          className={`interactive w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-elevated)] py-2.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-accent)]/50 focus:ring-2 focus:ring-[var(--color-accent)]/15 transition-all ${value ? 'pl-10 pr-3' : 'px-3'}`}
          onChange={(e) => {
            setQuery(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit(query.trim() || filtered[0] || query);
            }
            if (e.key === 'Escape') setOpen(false);
          }}
        />
      </div>

      {open && (
        <ul
          ref={listRef}
          className="absolute z-50 mt-1.5 max-h-56 w-full overflow-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-lg py-1"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-[var(--color-muted)]">
              {query.trim() ? (
                <button
                  type="button"
                  className="interactive w-full text-left text-[var(--color-accent)]"
                  onClick={() => commit(query.trim())}
                >
                  使用自定义：{query.trim().toUpperCase()}
                </button>
              ) : (
                '暂无匹配'
              )}
            </li>
          ) : (
            <>
              {filtered.map((sym) => (
                <li key={sym}>
                  <button
                    type="button"
                    className={`interactive flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm hover:bg-[var(--color-bg-hover)] ${sym === value ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)]' : ''}`}
                    onClick={() => commit(sym)}
                  >
                    <AssetLogo
                      symbol={sym}
                      logoMap={logoMap}
                      size={22}
                      deferLoad
                      scrollRoot={listRef}
                    />
                    <span className="font-mono">{sym}</span>
                  </button>
                </li>
              ))}
              {hasMore && (
                <li className="px-3 py-2 text-[11px] text-center text-[var(--color-muted)] border-t border-[var(--color-border-subtle)]">
                  输入关键字可搜索更多交易对
                </li>
              )}
            </>
          )}
        </ul>
      )}
    </div>
  );
}
