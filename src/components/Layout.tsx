import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthMenu } from '@/components/AuthMenu';
import { DataMenu } from '@/components/DataMenu';
import { HidePnlToggle } from '@/components/HidePnlToggle';
import { QuickAddButton } from '@/components/QuickAddButton';
import { SyncDialog } from '@/components/SyncDialog';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useHasSeasons } from '@/hooks/useHasSeasons';
import { ensureAssetCache } from '@/services/asset-logo-service';

const navItems = [
  { to: '/', label: '首页', end: true, icon: '⌂' },
  { to: '/trades', label: '记录', end: false, icon: '☰' },
  { to: '/trades/new', label: '新建', icon: '+', highlight: true },
  { to: '/stats', label: '统计', end: true, icon: '◫' },
  { to: '/review', label: '复盘', end: false, icon: '✎' },
];

export function Layout() {
  const location = useLocation();
  const hasSeasons = useHasSeasons();
  const isFormPage = location.pathname.includes('/edit') || location.pathname === '/trades/new';

  useEffect(() => {
    ensureAssetCache().catch(() => {
      // 静默失败，使用本地缓存或降级
    });
  }, []);

  return (
    <div className="min-h-screen min-h-dvh flex flex-col">
      <header className="sticky top-0 z-50 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg)]/92 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between">
            <NavLink to="/" className="interactive flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--color-accent-glow)] border border-[var(--color-accent)]/25">
                <span className="text-[var(--color-accent)] font-mono text-sm font-semibold">复</span>
              </div>
              <div className="hidden xs:block sm:block">
                <div className="font-display text-sm font-semibold tracking-tight">复盘笔记</div>
                <div className="text-[10px] text-[var(--color-muted)] leading-none">冷静记录，清晰复盘</div>
              </div>
            </NavLink>

            <div className="flex items-center gap-1">
              <nav className="hidden md:flex items-center gap-1 mr-1">
                {navItems
                  .filter((i) => !i.highlight)
                  .map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `interactive px-3 py-1.5 rounded-xl text-sm transition-colors ${
                          isActive
                            ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] font-medium'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)]'
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  ))}
                {hasSeasons && (
                  <NavLink
                    to="/leaderboard"
                    end
                    className={({ isActive }) =>
                      `interactive px-3 py-1.5 rounded-xl text-sm transition-colors ${
                        isActive
                          ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] font-medium'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)]'
                      }`
                    }
                  >
                    榜单
                  </NavLink>
                )}
                <NavLink
                  to="/trades/new"
                  className="interactive ml-1 px-3 py-1.5 rounded-xl text-sm font-medium bg-[var(--color-accent)] text-[var(--color-accent-on)] hover:opacity-90"
                >
                  + 新交易
                </NavLink>
              </nav>
              <QuickAddButton />
              <AuthMenu />
              <DataMenu />
              <HidePnlToggle />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-8">
        <Outlet />
      </main>

      {/* H5 底部导航 */}
      {!isFormPage && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-card)]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-5 h-14">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `interactive flex flex-col items-center justify-center gap-0.5 text-[10px] transition-colors ${
                    item.highlight
                      ? 'text-[var(--color-accent-on)]'
                      : isActive
                        ? 'text-[var(--color-accent)]'
                        : 'text-[var(--color-muted)]'
                  }`
                }
              >
                {item.highlight ? (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-lg font-light shadow-md -mt-3">
                    +
                  </span>
                ) : (
                  <>
                    <span className="text-base leading-none">{item.icon}</span>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}

      <footer className="hidden md:block border-t border-[var(--color-border-subtle)] py-4 text-center text-xs text-[var(--color-muted)] space-y-1">
        <p>数据保存在本机浏览器；登录后可选择同步到你的 Google 账号</p>
        <p>可通过右上角数据库图标导出/导入 Excel 跨设备迁移</p>
      </footer>

      <SyncDialog />
    </div>
  );
}
