export interface BinanceAssetRecord {
  asset: string;
  logoUrl: string;
}

export interface BinanceApiResponse {
  code: string;
  message: string | null;
  data: { asset: string; logo: string }[];
}

export interface CacheMetaRecord {
  id: 'meta';
  updatedAt: number;
  count: number;
}
