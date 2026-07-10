import { NavLink, Outlet } from 'react-router-dom';
import { ExportMenu } from '@/components/ExportMenu';
import { ThemeToggle } from '@/components/ThemeToggle';

const navItems = [
  { to: '/', label: '首页', end: true },
  { to: '/trades', label: '交易记录' },
  { to: '/review', label: '日复盘' },
];

export function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-50 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg)]/90 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between">
            <NavLink to="/" className="flex items-center gap-2.5 group">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-accent-glow)] border border-[var(--color-accent)]/30">
                <span className="text-[var(--color-accent)] font-mono text-sm font-semibold">复</span>
              </div>
              <div>
                <div className="font-display text-sm font-semibold tracking-tight">复盘笔记</div>
                <div className="text-[10px] text-[var(--color-muted)] leading-none">Trade Journal</div>
              </div>
            </NavLink>

            <div className="flex items-center gap-1">
              <nav className="hidden sm:flex items-center gap-1 mr-1">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `px-3 py-1.5 rounded-lg text-sm transition-colors ${
                        isActive
                          ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] font-medium'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
              <ExportMenu />
              <ThemeToggle />
            </div>
          </div>
          <nav className="flex sm:hidden items-center gap-1 pb-2 -mt-1 overflow-x-auto">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `shrink-0 px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    isActive
                      ? 'bg-[var(--color-accent-glow)] text-[var(--color-accent)] font-medium'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--color-border-subtle)] py-4 text-center text-xs text-[var(--color-muted)] space-y-1">
        <p>数据保存在本机浏览器 IndexedDB，不会上传到服务器</p>
        <p>CSV 导出文字数据；截图保存在本机，清除浏览器数据会一并删除</p>
      </footer>
    </div>
  );
}
