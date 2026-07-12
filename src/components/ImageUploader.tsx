import { useCallback, useEffect, useRef, useState } from 'react';
import { imageRepo } from '@/services/repository';
import type { StoredImage } from '@/types';
import { formatBytes } from '@/utils/formatBytes';

interface ImageUploaderProps {
  tradeId: string;
  onChange?: () => void;
  /** 只读：不可上传/删除 */
  readOnly?: boolean;
}

export function ImageUploader({ tradeId, onChange, readOnly = false }: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<Map<string, string>>(new Map());
  const [images, setImages] = useState<StoredImage[]>([]);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<{ imageCount: number; usedBytes: number } | null>(
    null,
  );

  const revokeAllUrls = useCallback(() => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = new Map();
  }, []);

  const load = useCallback(async () => {
    const [list, stats] = await Promise.all([
      imageRepo.getByTradeId(tradeId),
      imageRepo.getStorageStats(),
    ]);
    setImages(list);
    setStorageStats(stats);

    revokeAllUrls();
    const map = new Map<string, string>();
    for (const img of list) {
      const url = URL.createObjectURL(img.blob);
      map.set(img.id, url);
    }
    urlsRef.current = map;
    setUrls(new Map(map));
  }, [tradeId, revokeAllUrls]);

  useEffect(() => {
    load();
    return () => revokeAllUrls();
  }, [load, revokeAllUrls]);

  // 支持 Ctrl+V 粘贴截图（本地存 IndexedDB，无需服务端）
  useEffect(() => {
    if (readOnly) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        }
      }
      if (imageFiles.length) {
        e.preventDefault();
        uploadFiles(imageFiles);
      }
    };

    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeId, readOnly]);

  const uploadFiles = async (files: File[]) => {
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        await imageRepo.add(tradeId, file);
      }
      await load();
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files?.length) return;
    uploadFiles(Array.from(files));
  };

  const handleRemove = async (id: string) => {
    await imageRepo.remove(id);
    await load();
    onChange?.();
  };

  return (
    <div className="space-y-3">
      {!readOnly && (
        <div
          className="relative rounded-xl border-2 border-dashed border-[var(--color-input-border)] bg-[var(--color-input-bg)] p-6 text-center transition-colors hover:border-[var(--color-accent)]/50 cursor-pointer interactive"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.classList.add('border-[var(--color-accent)]/60');
          }}
          onDragLeave={(e) => {
            e.currentTarget.classList.remove('border-[var(--color-accent)]/60');
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.currentTarget.classList.remove('border-[var(--color-accent)]/60');
            handleFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="text-2xl mb-2">📎</div>
          <p className="text-sm text-[var(--color-text-secondary)]">
            {uploading ? '保存到本机中…' : '点击、拖拽或 Ctrl+V 粘贴截图'}
          </p>
          <p className="text-xs text-[var(--color-muted)] mt-1">
            图片以压缩格式保存在浏览器 IndexedDB，刷新后仍可查看
          </p>
        </div>
      )}

      {error && (
        <p className="text-sm text-[var(--color-loss)] bg-red-500/10 rounded-lg px-3 py-2">{error}</p>
      )}

      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {images.map((img) => {
            const url = urls.get(img.id);
            if (!url) return null;
            return (
              <div
                key={img.id}
                className="group relative aspect-video rounded-lg overflow-hidden border border-[var(--color-border-subtle)] bg-[var(--color-bg-hover)]"
              >
                <img
                  src={url}
                  alt="交易截图"
                  className="h-full w-full object-cover cursor-pointer"
                  loading="lazy"
                  onClick={() => setPreview(url)}
                />
                {!readOnly && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(img.id);
                    }}
                    className="absolute top-1.5 right-1.5 h-6 w-6 rounded-md bg-black/60 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label="删除图片"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        readOnly && (
          <p className="text-xs text-[var(--color-muted)]">暂无截图</p>
        )
      )}

      {storageStats && !readOnly && (
        <p className="text-[10px] text-[var(--color-muted)]">
          本机共 {storageStats.imageCount} 张截图，占用约 {formatBytes(storageStats.usedBytes)}
          {storageStats.usedBytes > 50 * 1024 * 1024 && (
            <span className="text-[var(--color-warn)] ml-1">（接近浏览器存储上限，建议定期导出 Excel 并清理旧图）</span>
          )}
        </p>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
        >
          <img
            src={preview}
            alt="预览"
            className="max-h-[90vh] max-w-full rounded-lg object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/10 text-white text-lg hover:bg-white/20"
            onClick={() => setPreview(null)}
            aria-label="关闭预览"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
