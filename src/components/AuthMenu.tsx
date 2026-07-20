import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useSync } from '@/hooks/useSync';
import type { SyncStatus } from '@/types/cloud';

export function AuthMenu() {
  const { user, ready, busy, error, login, logout, clearError } = useAuth();
  const { status, syncNow, clearLocalData, redownloadFromCloud, resolveAccountSwitch } = useSync();
  const [open, setOpen] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 已登录账号与本机绑定账号不一致（例如换号后选择「仅切换」）：
  // 本机数据仍属于旧账号且同步已暂停，需明确提示，避免用户误以为在向当前账号同步。
  const foreignAccount = Boolean(
    user && status.linkedUid && status.linkedUid !== user.uid,
  );

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        clearError();
      }
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [clearError]);

  if (!ready) {
    return (
      <div
        className="h-8 w-8 rounded-xl bg-[var(--color-bg-hover)] animate-pulse"
        aria-hidden
      />
    );
  }

  if (!user) {
    return (
      <div className="relative" ref={ref}>
        <button
          type="button"
          disabled={busy}
          onClick={() => void login()}
          className="interactive flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] transition-colors disabled:opacity-50"
          title="使用 Google 账号登录（云同步开发中）"
          aria-label="Google 登录"
        >
          <GoogleIcon />
          <span className="hidden sm:inline">{busy ? '登录中…' : '登录'}</span>
        </button>
        {error && (
          <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-3 text-xs text-[var(--color-loss)] shadow-lg">
            {error}
          </div>
        )}
      </div>
    );
  }

  const label = user.displayName || user.email || '已登录';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          clearError();
        }}
        className="interactive flex h-8 max-w-[9rem] items-center gap-1.5 rounded-xl px-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] transition-colors"
        title={label}
        aria-label="账号菜单"
        aria-expanded={open}
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt=""
            className="h-6 w-6 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-accent-glow)] text-[10px] font-semibold text-[var(--color-accent)]">
            {(label[0] || 'U').toUpperCase()}
          </span>
        )}
        <span className="hidden sm:block truncate text-xs">{label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] py-2 shadow-lg">
          <div className="px-3 pb-2 border-b border-[var(--color-border-subtle)]">
            <div className="text-sm font-medium truncate">{user.displayName || '已登录'}</div>
            {user.email && (
              <div className="text-[11px] text-[var(--color-muted)] truncate">{user.email}</div>
            )}
            <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
              <SyncBadge status={status} />
            </div>
          </div>

          {error && <div className="px-3 py-2 text-xs text-[var(--color-loss)]">{error}</div>}

          {foreignAccount ? (
            <div className="px-3 py-2">
              <div className="rounded-lg border border-[var(--color-warn)]/40 bg-[var(--color-warn)]/10 p-2.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                <div className="font-medium text-[var(--color-warn)] mb-1">同步已暂停</div>
                本机数据仍绑定在
                <span className="font-medium">{status.linkedEmail || '原账号'}</span>
                ，当前登录的
                <span className="font-medium">{user.email || '此账号'}</span>
                不会互相同步。此期间的修改仅保存在本机。
              </div>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => {
                  if (
                    !confirm(
                      '这会清空本机数据，改用当前登录账号的云端数据。原账号的本机未同步数据将丢失。确定继续？',
                    )
                  )
                    return;
                  setSyncBusy(true);
                  void resolveAccountSwitch('use-cloud').finally(() => setSyncBusy(false));
                }}
                className="interactive mt-2 w-full rounded-lg bg-[var(--color-accent)]/10 px-3 py-2 text-left text-sm text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 disabled:opacity-50"
              >
                改用当前账号的云端数据（清空本机）
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={syncBusy || status.phase === 'syncing'}
              onClick={() => {
                setSyncBusy(true);
                void syncNow().finally(() => setSyncBusy(false));
              }}
              className="interactive w-full px-3 py-2 text-left text-sm hover:bg-[var(--color-bg-hover)] disabled:opacity-50"
            >
              立即同步
            </button>
          )}

          {!foreignAccount && (
            <>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => {
                  if (!confirm('从云端重新下载会先清空本机数据，再拉取该账号云端数据。确定继续？')) return;
                  setSyncBusy(true);
                  void redownloadFromCloud().finally(() => setSyncBusy(false));
                }}
                className="interactive w-full px-3 py-2 text-left text-sm hover:bg-[var(--color-bg-hover)] disabled:opacity-50"
              >
                从云端重新下载
              </button>

              <button
                type="button"
                disabled={syncBusy}
                onClick={() => {
                  if (!confirm('仅清除本机浏览器数据，不会删除云端。下次可从云端恢复。确定继续？')) return;
                  setSyncBusy(true);
                  void clearLocalData(true).finally(() => setSyncBusy(false));
                }}
                className="interactive w-full px-3 py-2 text-left text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] disabled:opacity-50"
                title="浏览器卡顿时可清本机，云端数据保留"
              >
                清除本机数据（保留云端）
              </button>
            </>
          )}

          <div className="my-1 border-t border-[var(--color-border-subtle)]" />

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void logout().then(() => setOpen(false));
            }}
            className="interactive w-full px-3 py-2 text-left text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text)] disabled:opacity-50"
          >
            {busy ? '退出中…' : '退出登录'}
          </button>
        </div>
      )}
    </div>
  );
}

function SyncBadge({ status }: { status: SyncStatus }) {
  const map: Record<SyncStatus['phase'], { label: string; color: string }> = {
    idle: { label: '已同步', color: 'text-[var(--color-profit)]' },
    syncing: { label: '同步中…', color: 'text-[var(--color-accent)]' },
    error: { label: '同步失败', color: 'text-[var(--color-loss)]' },
    offline: { label: '离线', color: 'text-[var(--color-muted)]' },
    disabled: { label: '未开启同步', color: 'text-[var(--color-muted)]' },
  };
  const info = map[status.phase];
  const pending = status.pendingCount > 0 ? ` · ${status.pendingCount} 条待同步` : '';
  return (
    <span className={info.color}>
      {info.label}
      {status.phase !== 'disabled' && (
        <span className="text-[var(--color-muted)]">{pending}</span>
      )}
      {status.phase === 'error' && status.error && (
        <span className="block text-[var(--color-muted)] mt-0.5 max-w-[13rem] truncate" title={status.error}>
          {status.error}
        </span>
      )}
    </span>
  );
}

function GoogleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#EA4335"
        d="M12 10.2v3.6h5.1c-.2 1.2-.9 2.3-1.9 3l3.1 2.4c1.8-1.7 2.9-4.1 2.9-7 0-.7-.1-1.3-.2-1.9H12z"
      />
      <path
        fill="#34A853"
        d="M5.3 14.3 4.4 15l-2.1 1.6C3.9 19.7 7.7 22 12 22c2.7 0 5-.9 6.7-2.4l-3.1-2.4c-.9.6-2 1-3.6 1-2.8 0-5.1-1.9-5.9-4.4z"
      />
      <path
        fill="#4A90E2"
        d="M3.3 7.4A9.9 9.9 0 0 0 2 12c0 1.6.4 3.1 1.1 4.4l3.2-2.5A5.9 5.9 0 0 1 6 12c0-.8.2-1.5.5-2.2L3.3 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 5.8c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 2.7 14.7 1.8 12 1.8 7.7 1.8 3.9 4.1 2.3 7.4l3.2 2.5C6.3 7.4 8.9 5.8 12 5.8z"
      />
    </svg>
  );
}
