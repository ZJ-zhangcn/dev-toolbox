import { lazy, Suspense, useEffect, useState } from 'react';
import { Command, Monitor, Moon, Search, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { getTool, tools } from './toolRegistry';
import type { ToolId } from './types';
import { useHashRoute } from '../hooks/useHashRoute';
import { useTheme, type ThemePreference } from '../hooks/useTheme';
import { CommandPalette } from '../components/CommandPalette';
import { IconButton, Kbd } from '../components/Controls';

const toolComponents = {
  json: lazy(() => import('../tools/json/JsonTool')),
  sql: lazy(() => import('../tools/sql/SqlTool')),
  hex: lazy(() => import('../tools/hex/HexTool')),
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
  const { toolId, navigate } = useHashRoute();
  const { preference, cycleTheme } = useTheme();
  const [commandOpen, setCommandOpen] = useState(false);
  const currentTool = getTool(toolId);
  const CurrentTool = toolComponents[toolId];

  useEffect(() => {
    document.title = `${currentTool.title} · Dev Toolbox`;
  }, [currentTool.title]);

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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#/json" aria-label="Dev Toolbox 首页">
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
                className={`sidebar-link ${tool.id === toolId ? 'sidebar-link--active' : ''}`}
                aria-current={tool.id === toolId ? 'page' : undefined}
                title={tool.title}
                onClick={() => navigate(tool.id)}
              >
                <span className="sidebar-link__icon">
                  <Icon className="icon" aria-hidden="true" />
                </span>
                <span className="sidebar-link__copy">
                  <strong>{tool.title.replace(' 工作台', '')}</strong>
                  <span>{tool.id === 'json' ? '格式化 · 压缩 · 校验' : tool.id === 'sql' ? '方言格式化 · 安全压缩' : 'Hex · GBK · GB18030'}</span>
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
          <div className="mobile-brand">
            <span className="brand__mark" aria-hidden="true">
              <Sparkles className="icon" />
            </span>
            <strong>Dev Toolbox</strong>
          </div>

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
                className={tool.id === toolId ? 'is-active' : ''}
                aria-current={tool.id === toolId ? 'page' : undefined}
              >
                <Icon className="icon" aria-hidden="true" />
                {tool.id === 'json' ? 'JSON' : tool.id === 'sql' ? 'SQL' : 'Hex / 编码'}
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

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onSelect={(nextTool) => navigate(nextTool)}
      />
    </div>
  );
}
