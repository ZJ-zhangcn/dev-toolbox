import { useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowRight, Search, X } from 'lucide-react';
import { searchTools } from '../app/toolRegistry';
import type { ToolId } from '../app/types';
import { Kbd } from './Controls';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (toolId: ToolId) => void;
}

function CommandDialogContent({ onOpenChange, onSelect }: Omit<CommandPaletteProps, 'open'>) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchTools(query), [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const choose = (toolId: ToolId) => {
    onSelect(toolId);
    onOpenChange(false);
  };

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="command-dialog" aria-describedby={undefined}>
        <Dialog.Title className="sr-only">搜索工具</Dialog.Title>
        <div className="command-dialog__search">
          <Search className="icon" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="搜索 JSON、SQL、XML、GBK、编码转换…"
            aria-label="搜索工具"
            aria-controls="tool-search-results"
            aria-activedescendant={results[activeIndex] ? `tool-option-${results[activeIndex].id}` : undefined}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => (results.length ? (index + 1) % results.length : 0));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => (results.length ? (index - 1 + results.length) % results.length : 0));
              } else if (
                event.key === 'Enter' &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.altKey &&
                !event.shiftKey &&
                results[activeIndex]
              ) {
                event.preventDefault();
                choose(results[activeIndex].id);
              }
            }}
          />
          <Dialog.Close asChild>
            <button type="button" className="command-dialog__close" aria-label="关闭搜索">
              <X className="icon" aria-hidden="true" />
            </button>
          </Dialog.Close>
        </div>

        <div id="tool-search-results" className="command-dialog__results" role="listbox" aria-label="工具搜索结果">
          {results.length ? (
            results.map((tool, index) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  id={`tool-option-${tool.id}`}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`command-result ${index === activeIndex ? 'command-result--active' : ''}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(tool.id)}
                >
                  <span className="command-result__icon">
                    <Icon className="icon" aria-hidden="true" />
                  </span>
                  <span className="command-result__copy">
                    <strong>{tool.title}</strong>
                    <span>{tool.description}</span>
                  </span>
                  <ArrowRight className="icon command-result__arrow" aria-hidden="true" />
                </button>
              );
            })
          ) : (
            <div className="command-dialog__empty">
              <Search className="icon" aria-hidden="true" />
              <strong>没有匹配的工具</strong>
              <span>试试“JSON”“SQL”“GBK”或“编码”。</span>
            </div>
          )}
        </div>

        <footer className="command-dialog__footer">
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd>
            选择
          </span>
          <span>
            <Kbd>Enter</Kbd>
            打开
          </span>
          <span>
            <Kbd>Esc</Kbd>
            关闭
          </span>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function CommandPalette({ open, onOpenChange, onSelect }: CommandPaletteProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open ? <CommandDialogContent onOpenChange={onOpenChange} onSelect={onSelect} /> : null}
    </Dialog.Root>
  );
}
