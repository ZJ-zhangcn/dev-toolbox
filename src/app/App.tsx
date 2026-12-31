import { lazy, Suspense, useEffect, useState } from 'react';
import { Command, Monitor, Moon, Search, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { getTool, tools } from './toolRegistry';
import type { ToolId } from './types';
import { useHashRoute } from '../hooks/useHashRoute';
import { useTheme, type ThemePreference } from '../hooks/useTheme';
import { CommandPalette } from '../components/CommandPalette';
import { IconButton, Kbd } from '../components/Controls';
import { HomePage } from '../components/HomePage';

const toolComponents = {
  json: lazy(() => import('../tools/json/JsonTool')),
  sql: lazy(() => import('../tools/sql/SqlTool')),
  xml: lazy(() => import('../tools/xml/XmlTool')),
  hex: lazy(() => import('../tools/hex/HexTool')),
  network: lazy(() => import('../tools/network/NetworkTool')),
  cron: lazy(() => import('../tools/cron/CronTool')),
} satisfies Record<ToolId, ReturnType<typeof lazy>>;

function themeIcon(preference: ThemePreference) {
  if (preference === 'light') return <Sun className="icon" aria-hidden="true" />;
  if (preference === 'dark') return <Moon className="icon" aria-hidden="true" />;
  return <Monitor className="icon" aria-hidden="true" />;
}

function themeLabel(preference: ThemePreference): string {
  if (preference === 'light') return '浅色主题';
  if (preference === 'dark') return '深色主题';
  return '跟随系统';
}

export default function App() {
  const { route, navigate } = useHashRoute();
  const { preference, cycleTheme } = useTheme();
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    document.title = route === 'home' ? 'Dev Toolbox · 开发者工具箱' : `${getTool(route).title} · Dev Toolbox`;
  }, [route]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (route === 'home') {
    return (
      <>
        <HomePage
          themeLabel={themeLabel(preference)}
          themeIcon={themeIcon(preference)}
          onCycleTheme={cycleTheme}
          onSelectTool={navigate}
        />
        <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} onSelect={navigate} />
      </>
    );
  }

  const currentTool = getTool(route);
  const CurrentTool = toolComponents[route];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#/" aria-label="返回 Dev Toolbox 首页">
          <span className="brand__mark" aria-hidden="true">
            <Sparkles className="icon" />
          </span>
          <span className="brand__copy">
            <strong>Dev Toolbox</strong>
            <span>开发者工具箱</span>
          </span>
        </a>

        <nav className="sidebar-nav" aria-label="工具导航">
          <span className="sidebar-nav__label">工作台</span>
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <a
                key={tool.id}
                href={tool.path}
                className={`sidebar-link ${tool.id === route ? 'sidebar-link--active' : ''}`}
                aria-current={tool.id === route ? 'page' : undefined}
                title={tool.title}
                onClick={() => navigate(tool.id)}
              >
                <span className="sidebar-link__icon">
                  <Icon className="icon" aria-hidden="true" />
                </span>
                <span className="sidebar-link__copy">
                  <strong>{tool.title.replace(' 工作台', '')}</strong>
                  <span>{tool.navHint}</span>
                </span>
              </a>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="privacy-card">
            <ShieldCheck className="icon" aria-hidden="true" />
            <div>
              <strong>本地优先</strong>
              <span>内容仅在当前浏览器处理</span>
            </div>
          </div>
          <span className="version-label">v0.1 · static build</span>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <a className="mobile-brand" href="#/" aria-label="返回 Dev Toolbox 首页">
            <span className="brand__mark" aria-hidden="true">
              <Sparkles className="icon" />
            </span>
            <strong>Dev Toolbox</strong>
          </a>

          <div className="topbar__context">
            <span className="topbar__category">{currentTool.category}</span>
            <span className="topbar__slash">/</span>
            <strong>{currentTool.title}</strong>
          </div>

          <div className="topbar__tools">
            <button type="button" className="search-trigger" onClick={() => setCommandOpen(true)}>
              <Search className="icon" aria-hidden="true" />
              <span>搜索工具</span>
              <span className="search-trigger__shortcut">
                <Command className="icon" aria-hidden="true" />
                <Kbd>K</Kbd>
              </span>
            </button>
            <IconButton label={`${themeLabel(preference)}，点击切换`} onClick={cycleTheme}>
              {themeIcon(preference)}
            </IconButton>
          </div>
        </header>

        <nav className="mobile-tool-tabs" aria-label="移动端工具导航">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <a
                key={tool.id}
                href={tool.path}
                className={tool.id === route ? 'is-active' : ''}
                aria-current={tool.id === route ? 'page' : undefined}
              >
                <Icon className="icon" aria-hidden="true" />
                {tool.navLabel}
              </a>
            );
          })}
        </nav>

        <main className="content">
          <Suspense
            fallback={
              <div className="loading-page" role="status">
                <span className="loading-page__mark" />
                <strong>正在打开工作台</strong>
                <span>按需加载编辑器与转换能力…</span>
              </div>
            }
          >
            <CurrentTool />
          </Suspense>
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} onSelect={navigate} />
    </div>
  );
}
