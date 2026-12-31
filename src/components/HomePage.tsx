import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Binary, Braces, CalendarClock, GitBranch, LayoutGrid, Network, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { searchTools, tools } from '../app/toolRegistry';
import type { ToolDefinition, ToolId } from '../app/types';
import { IconButton, Kbd } from './Controls';

type CategoryFilter = '全部' | ToolDefinition['category'];

interface HomePageProps {
  themeLabel: string;
  themeIcon: ReactNode;
  onCycleTheme: () => void;
  onSelectTool: (toolId: ToolId) => void;
}

const categoryFilters: Array<{
  value: CategoryFilter;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { value: '全部', label: '全部工具', icon: LayoutGrid },
  { value: '数据', label: '数据格式', icon: Braces },
  { value: '编码', label: '字符编码', icon: Binary },
  { value: '网络', label: '网络诊断', icon: Network },
  { value: '时间', label: '时间调度', icon: CalendarClock },
];

function categoryCount(category: CategoryFilter): number {
  return category === '全部' ? tools.length : tools.filter((tool) => tool.category === category).length;
}

function catalogTitle(query: string, category: CategoryFilter): string {
  if (query.trim()) return '搜索结果';
  if (category === '数据') return '数据格式工具';
  if (category === '编码') return '字符编码工具';
  if (category === '网络') return '网络诊断工具';
  if (category === '时间') return '时间调度工具';
  return '全部工具';
}

export function HomePage({ themeLabel, themeIcon, onCycleTheme, onSelectTool }: HomePageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('全部');
  const searchRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () => searchTools(query).filter((tool) => category === '全部' || tool.category === category),
    [query, category],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.defaultPrevented
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (!isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const clearSearch = () => {
    setQuery('');
    searchRef.current?.focus();
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('全部');
    searchRef.current?.focus();
  };

  return (
    <div className="home-shell">
      <header className="console-header">
        <a className="brand console-brand" href="#/" aria-label="Dev Toolbox 首页">
          <span className="brand__mark" aria-hidden="true">
            <Sparkles className="icon" />
          </span>
          <span className="brand__copy">
            <strong>Dev Toolbox</strong>
            <span>开发者工具箱</span>
          </span>
        </a>

        <div className="console-header__meta">
          <span className="console-stat">
            <strong>{tools.length}</strong>
            个工具
          </span>
          <span className="console-header__divider" aria-hidden="true" />
          <span className="console-stat">
            <strong>{categoryFilters.length - 1}</strong>
            个分类
          </span>
          <span className="console-header__divider" aria-hidden="true" />
          <span className="console-local">
            <ShieldCheck className="icon" aria-hidden="true" />
            本地处理
          </span>
          <a
            className="console-repo-link"
            href="https://github.com/ZJ-zhangcn/dev-toolbox"
            target="_blank"
            rel="noreferrer noopener"
            aria-label="打开 GitHub 仓库"
            title="GitHub 仓库"
          >
            <GitBranch className="icon" aria-hidden="true" />
            <span>GitHub</span>
          </a>
          <IconButton label={`${themeLabel}，点击切换`} onClick={onCycleTheme}>
            {themeIcon}
          </IconButton>
        </div>
      </header>

      <div className="home-scroll">
        <main className="home-console">
          <section className="console-hero" aria-labelledby="console-title">
            <span className="eyebrow console-hero__eyebrow">LOCAL-FIRST WORKSPACE</span>
            <h1 id="console-title">开发者工具箱</h1>
            <p>格式化、压缩、编码转换、Cron 解析与网络诊断，在浏览器内即刻完成。</p>

            <div className="console-search">
              <Search className="icon console-search__icon" aria-hidden="true" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    if (query) setQuery('');
                    else searchRef.current?.blur();
                  } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && results[0]) {
                    event.preventDefault();
                    onSelectTool(results[0].id);
                  }
                }}
                placeholder="搜索 JSON、SQL、XML、Hex、Cron、网络…"
                aria-label="搜索工具控制台"
                autoComplete="off"
                spellCheck={false}
              />
              {query ? (
                <button type="button" className="console-search__clear" onClick={clearSearch} aria-label="清空搜索">
                  <X className="icon" aria-hidden="true" />
                </button>
              ) : null}
              <span className="console-search__key" aria-hidden="true">
                <Kbd>/</Kbd>
              </span>
            </div>

            <div className="console-shortcuts" aria-label="搜索快捷键">
              <span>
                <Kbd>/</Kbd>
                聚焦搜索
              </span>
              <span>
                <Kbd>Esc</Kbd>
                清空
              </span>
              <span>
                <Kbd>Ctrl</Kbd>
                <Kbd>K</Kbd>
                命令面板
              </span>
            </div>
          </section>

          <nav className="console-filters" aria-label="工具分类筛选">
            {categoryFilters.map((filter) => {
              const Icon = filter.icon;
              return (
                <button
                  key={filter.value}
                  type="button"
                  className="filter-chip"
                  aria-pressed={category === filter.value}
                  onClick={() => setCategory(filter.value)}
                >
                  <Icon className="icon" aria-hidden="true" />
                  <span>{filter.label}</span>
                  <span className="filter-chip__count">{categoryCount(filter.value)}</span>
                </button>
              );
            })}
          </nav>

          <section className="tool-catalog" aria-labelledby="catalog-title">
            <div className="catalog-head">
              <div>
                <span className="eyebrow">TOOL CATALOG</span>
                <h2 id="catalog-title">{catalogTitle(query, category)}</h2>
              </div>
              <span className="catalog-count" aria-live="polite">
                {results.length} 个工具
              </span>
            </div>

            {results.length ? (
              <div className="tool-grid">
                {results.map((tool, index) => {
                  const Icon = tool.icon;
                  return (
                    <a
                      key={tool.id}
                      href={tool.path}
                      className="tool-card"
                      data-category={tool.category}
                      onClick={() => onSelectTool(tool.id)}
                    >
                      <span className="tool-card__top">
                        <span className="tool-card__icon">
                          <Icon className="icon" aria-hidden="true" />
                        </span>
                        <span className="tool-card__index" aria-hidden="true">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="tool-card__arrow" aria-hidden="true">
                          <ArrowRight className="icon" />
                        </span>
                      </span>
                      <span className="tool-card__body">
                        <strong>{tool.title}</strong>
                        <span>{tool.description}</span>
                      </span>
                      <span className="tool-card__footer">
                        <span className="tool-card__category">{tool.category}</span>
                        <span className="tool-card__hint">{tool.navHint}</span>
                      </span>
                    </a>
                  );
                })}
              </div>
            ) : (
              <div className="catalog-empty">
                <span className="catalog-empty__icon">
                  <Search className="icon" aria-hidden="true" />
                </span>
                <strong>没有匹配的工具</strong>
                <span>试试“JSON”“SQL”“GBK”“Ping”或切换分类。</span>
                <button type="button" className="text-action" onClick={resetFilters}>
                  清除筛选
                </button>
              </div>
            )}
          </section>

          <footer className="console-footer">
            <span>
              <ShieldCheck className="icon" aria-hidden="true" />
              输入、输出与错误仅在当前浏览器处理，不写入存储，也不发送到服务器。
            </span>
            <span className="console-footer__version">v0.1 · static build</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
