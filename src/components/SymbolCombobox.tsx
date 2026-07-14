import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AssetLogo } from '@/components/AssetLogo';
import { filterSymbolsForDropdown } from '@/utils/symbol';
import { loadRecentSymbols, pushRecentSymbol } from '@/utils/userPreferences';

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
  placeholder = '点击选择或搜索，如 BTCUSDT',
}: SymbolComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [recent, setRecent] = useState<string[]>(() => loadRecentSymbols());
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  /** 输入为空，或仍等于当前已选值 → 浏览模式（最近+全部）；否则为搜索 */
  const browseMode = !query.trim() || query.trim().toUpperCase() === value.trim().toUpperCase();

  const searchResults = useMemo(
    () => (browseMode ? [] : filterSymbolsForDropdown(symbols, query)),
    [browseMode, symbols, query],
  );

  const recentVisible = useMemo(() => {
    if (!browseMode) return [];
    return recent.filter(Boolean);
  }, [browseMode, recent]);

  const allSymbols = useMemo(() => {
    if (!browseMode) return [];
    return symbols;
  }, [browseMode, symbols]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(value);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [value]);

  const commit = (symbol: string) => {
    const v = symbol.trim().toUpperCase();
    if (!v) return;
    pushRecentSymbol(v);
    setRecent(loadRecentSymbols());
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
          className={`interactive form-control py-2.5 text-sm ${value ? 'pl-10 pr-3' : 'px-3'}`}
          onChange={(e) => {
            setQuery(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onFocus={() => {
            setRecent(loadRecentSymbols());
            setOpen(true);
            // 聚焦时选中全文，方便直接输入搜索；不改动 value，保持浏览模式直到改字
            requestAnimationFrame(() => inputRef.current?.select());
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const pick = browseMode
                ? query.trim() || recentVisible[0] || allSymbols[0]
                : searchResults[0] || query.trim();
              if (pick) commit(pick);
            }
            if (e.key === 'Escape') {
              setQuery(value);
              setOpen(false);
            }
          }}
        />
      </div>

      {open && (
        <ul
          ref={listRef}
          className="absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-lg py-1"
        >
          {browseMode ? (
            <>
              {recentVisible.length > 0 && (
                <>
                  <li className="px-3 pt-2 pb-1 text-[11px] font-medium text-[var(--color-muted)] sticky top-0 bg-[var(--color-bg-card)] z-10">
                    最近常用
                  </li>
                  {recentVisible.map((sym) => (
                    <SymbolOption
                      key={`recent-${sym}`}
                      symbol={sym}
                      selected={sym === value}
                      logoMap={logoMap}
                      listRef={listRef}
                      onPick={commit}
                    />
                  ))}
                </>
              )}
              <li className="px-3 pt-2 pb-1 text-[11px] font-medium text-[var(--color-muted)] sticky top-0 bg-[var(--color-bg-card)] z-10 border-t border-[var(--color-border-subtle)]">
                全部币对
                {allSymbols.length > 0 && (
                  <span className="font-mono font-normal ml-1">({allSymbols.length})</span>
                )}
              </li>
              {allSymbols.length === 0 ? (
                <li className="px-3 py-2.5 text-sm text-[var(--color-muted)]">
                  {loading ? '加载中…' : '暂无币对列表，可直接输入自定义'}
                </li>
              ) : (
                allSymbols.map((sym) => (
                  <SymbolOption
                    key={sym}
                    symbol={sym}
                    selected={sym === value}
                    logoMap={logoMap}
                    listRef={listRef}
                    onPick={commit}
                  />
                ))
              )}
              <li className="px-3 py-2 text-[11px] text-center text-[var(--color-muted)] border-t border-[var(--color-border-subtle)]">
                输入关键字可按匹配准确度搜索
              </li>
            </>
          ) : searchResults.length === 0 ? (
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
              <li className="px-3 pt-2 pb-1 text-[11px] font-medium text-[var(--color-muted)] sticky top-0 bg-[var(--color-bg-card)] z-10">
                搜索结果
              </li>
              {searchResults.map((sym) => (
                <SymbolOption
                  key={sym}
                  symbol={sym}
                  selected={sym === value}
                  logoMap={logoMap}
                  listRef={listRef}
                  onPick={commit}
                />
              ))}
            </>
          )}
        </ul>
      )}
    </div>
  );
}

function SymbolOption({
  symbol,
  selected,
  logoMap,
  listRef,
  onPick,
}: {
  symbol: string;
  selected: boolean;
  logoMap: Map<string, string>;
  listRef: RefObject<HTMLUListElement | null>;
  onPick: (symbol: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        className={`interactive flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm hover:bg-[var(--color-bg-hover)] ${
          selected ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)]' : ''
        }`}
        onClick={() => onPick(symbol)}
      >
        <AssetLogo symbol={symbol} logoMap={logoMap} size={22} deferLoad scrollRoot={listRef} />
        <span className="font-mono">{symbol}</span>
      </button>
    </li>
  );
}
