import { useState } from 'react';
import { useSync } from '@/hooks/useSync';

/** 首次绑定 / 换号保护弹窗。仅在引擎给出 decision 时渲染 */
export function SyncDialog() {
  const { status, resolveFirstTime, resolveAccountSwitch } = useSync();
  const [busy, setBusy] = useState(false);
  const decision = status.decision;

  if (!decision) return null;

  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    void fn().finally(() => setBusy(false));
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 shadow-2xl">
        {decision.kind === 'first-time' ? (
          <>
            <h2 className="text-base font-semibold">检测到本机与云端都有数据</h2>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)] leading-relaxed">
              账号 <span className="font-medium">{decision.newEmail}</span> 云端已有数据，本机也有数据。请选择如何处理，避免多端混淆。
            </p>
            <div className="mt-4 space-y-2">
              <ChoiceButton
                disabled={busy}
                title="以云端为准"
                desc="清空本机数据，改用该账号云端数据"
                onClick={() => run(() => resolveFirstTime('download'))}
              />
              <ChoiceButton
                disabled={busy}
                title="以本机为准"
                desc="将本机数据上传覆盖到云端"
                onClick={() => run(() => resolveFirstTime('upload'))}
              />
              <ChoiceButton
                disabled={busy}
                title="合并两边（推荐）"
                desc="按更新时间合并；同一条以较新的为准"
                highlight
                onClick={() => run(() => resolveFirstTime('merge'))}
              />
            </div>
          </>
        ) : (
          <>
            <h2 className="text-base font-semibold">检测到切换了登录账号</h2>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)] leading-relaxed">
              本机数据原绑定账号 <span className="font-medium">{decision.oldEmail ?? '（未知）'}</span>，
              当前登录的是 <span className="font-medium">{decision.newEmail}</span>。
              为避免数据串号，默认不会自动同步。
            </p>
            <div className="mt-4 space-y-2">
              <ChoiceButton
                disabled={busy}
                title="仅切换账号，不同步"
                desc="保留本机数据，暂停云同步"
                highlight
                onClick={() => run(() => resolveAccountSwitch('switch-only'))}
              />
              <ChoiceButton
                disabled={busy}
                title="清空本机，改用新账号云端数据"
                desc="删除本机数据并下载新账号的云端数据"
                danger
                onClick={() => run(() => resolveAccountSwitch('use-cloud'))}
              />
            </div>
          </>
        )}
        {busy && (
          <p className="mt-3 text-center text-xs text-[var(--color-muted)]">处理中，请稍候…</p>
        )}
      </div>
    </div>
  );
}

function ChoiceButton({
  title,
  desc,
  onClick,
  disabled,
  highlight,
  danger,
}: {
  title: string;
  desc: string;
  onClick: () => void;
  disabled?: boolean;
  highlight?: boolean;
  danger?: boolean;
}) {
  const border = danger
    ? 'border-[var(--color-loss)]/40 hover:border-[var(--color-loss)]'
    : highlight
      ? 'border-[var(--color-accent)]/50 hover:border-[var(--color-accent)]'
      : 'border-[var(--color-border)] hover:border-[var(--color-accent)]/40';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`interactive w-full rounded-xl border ${border} bg-[var(--color-bg)] px-3 py-2.5 text-left transition-colors disabled:opacity-50`}
    >
      <div className={`text-sm font-medium ${danger ? 'text-[var(--color-loss)]' : ''}`}>{title}</div>
      <div className="text-[11px] text-[var(--color-muted)]">{desc}</div>
    </button>
  );
}
