import { useAssetLogo } from '@/hooks/useAssetLogos';
import { extractBaseAsset } from '@/utils/symbol';
import { toProxiedLogoUrl } from '@/utils/logo-url';

interface AssetLogoProps {
  symbol: string;
  logoMap?: Map<string, string>;
  size?: number;
  className?: string;
}

export function AssetLogo({ symbol, logoMap, size = 24, className = '' }: AssetLogoProps) {
  const url = useAssetLogo(symbol, logoMap);
  const base = extractBaseAsset(symbol);
  const src = url ? toProxiedLogoUrl(url) : null;

  if (src) {
    return (
      <img
        src={src}
        alt={base || symbol}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className={`rounded-full object-cover bg-[var(--color-bg-hover)] shrink-0 ${className}`}
        loading="lazy"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-[var(--color-bg-hover)] text-[var(--color-muted)] font-mono font-semibold shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {(base || symbol || '?').slice(0, 3)}
    </span>
  );
}
