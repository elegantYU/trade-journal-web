import { useEffect, useRef, useState, type RefObject } from 'react';
import { useAssetLogo } from '@/hooks/useAssetLogos';
import { extractBaseAsset } from '@/utils/symbol';
import { toProxiedLogoUrl } from '@/utils/logo-url';

interface AssetLogoProps {
  symbol: string;
  logoMap?: Map<string, string>;
  size?: number;
  className?: string;
  /** 仅在进入可视区域后再请求图片（用于下拉列表等批量场景） */
  deferLoad?: boolean;
  /** 配合 deferLoad，指定滚动容器（如下拉 ul） */
  scrollRoot?: RefObject<Element | null>;
}

function LetterFallback({
  base,
  symbol,
  size,
  className,
  hostRef,
}: {
  base: string;
  symbol: string;
  size: number;
  className: string;
  hostRef?: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <span
      ref={hostRef}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-bg-hover)] text-[var(--color-muted)] font-mono font-semibold ${className}`}
      style={{ width: size, height: size, minWidth: size, minHeight: size, fontSize: size * 0.38 }}
    >
      {(base || symbol || '?').slice(0, 3)}
    </span>
  );
}

export function AssetLogo({
  symbol,
  logoMap,
  size = 24,
  className = '',
  deferLoad = false,
  scrollRoot,
}: AssetLogoProps) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const [shouldLoad, setShouldLoad] = useState(!deferLoad);
  const url = useAssetLogo(symbol, logoMap);
  const base = extractBaseAsset(symbol);
  const src = url ? toProxiedLogoUrl(url) : null;

  useEffect(() => {
    if (!deferLoad) {
      setShouldLoad(true);
      return;
    }

    setShouldLoad(false);
    const host = hostRef.current;
    if (!host) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { root: scrollRoot?.current ?? null, rootMargin: '48px' },
    );

    observer.observe(host);
    return () => observer.disconnect();
  }, [deferLoad, scrollRoot, symbol]);

  if (!src || !shouldLoad) {
    return (
      <LetterFallback
        base={base}
        symbol={symbol}
        size={size}
        className={className}
        hostRef={deferLoad ? hostRef : undefined}
      />
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-bg-hover)] ${className}`}
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
    >
      <img
        src={src}
        alt={base || symbol}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-center"
        loading="lazy"
        decoding="async"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
    </span>
  );
}
