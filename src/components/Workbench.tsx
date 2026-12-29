import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  Clipboard,
  FileCode2,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CodeEditor, type EditorLanguage } from './CodeEditor';
import { Button, IconButton, StatusPill } from './Controls';
import type { TaskStatus } from '../app/types';
import type { SerializedError } from '../lib/errors';
import type { SqlDialect } from '../tools/sql/sqlTransform';

interface WorkbenchMeta {
  bomRemoved?: boolean;
  controlCharacterCount?: number;
  byteLength?: number;
}

interface WorkbenchProps {
  inputValue: string;
  outputValue: string;
  inputLanguage: EditorLanguage;
  outputLanguage: EditorLanguage;
  sqlDialect?: SqlDialect;
  inputLabel: string;
  outputLabel: string;
  inputPlaceholder: string;
  outputPlaceholder: string;
  status: TaskStatus;
  error?: SerializedError;
  errorAction?: ReactNode;
  meta?: WorkbenchMeta;
  options?: ReactNode;
  actions: ReactNode;
  onPrimaryAction?: () => void;
  primaryActionDisabled?: boolean;
  onInputChange: (value: string) => void;
  onClearInput: () => void;
  onClearOutput: () => void;
  onLoadExample: () => void;
  onCancel: () => void;
  copyValue?: string;
  inputLineWrapping?: boolean;
  outputLineWrapping?: boolean;
}

function formatLocation(error: SerializedError): string {
  if (error.line !== undefined && error.column !== undefined) {
    return `第 ${error.line} 行，第 ${error.column} 列`;
  }
  if (error.offset !== undefined) {
    return `第 ${error.offset + 1} 个位置`;
  }
  return '';
}

function formatCount(value: string): string {
  return new Intl.NumberFormat('zh-CN').format(value.length);
}

export function ToolHeader({
  eyebrow,
  title,
  description,
  accepts,
  produces,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  accepts: string;
  produces: string;
  actions?: ReactNode;
}) {
  return (
    <header className="tool-header">
      <div className="tool-header__copy">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="tool-header__meta" aria-label="工具信息">
          <StatusPill>{accepts}</StatusPill>
          <span className="meta-arrow" aria-hidden="true">→</span>
          <StatusPill>{produces}</StatusPill>
          <span className="privacy-chip">
            <ShieldCheck className="icon" aria-hidden="true" />
            仅在此浏览器处理
          </span>
        </div>
      </div>
      {actions ? <div className="tool-header__actions">{actions}</div> : null}
    </header>
  );
}

export function Workbench({
  inputValue,
  outputValue,
  inputLanguage,
  outputLanguage,
  sqlDialect,
  inputLabel,
  outputLabel,
  inputPlaceholder,
  outputPlaceholder,
  status,
  error,
  errorAction,
  meta,
  options,
  actions,
  onPrimaryAction,
  primaryActionDisabled = false,
  onInputChange,
  onClearInput,
  onClearOutput,
  onLoadExample,
  onCancel,
  copyValue,
  inputLineWrapping = false,
  outputLineWrapping = false,
}: WorkbenchProps) {
  const [paneSelection, setPaneSelection] = useState<{ status: TaskStatus; pane: 'input' | 'output' } | null>(null);
  const activePane =
    paneSelection?.status === status
      ? paneSelection.pane
      : status === 'running' || status === 'success'
        ? 'output'
        : 'input';
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!onPrimaryAction || primaryActionDisabled) return;

    const handlePrimaryShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key !== 'Enter'
      ) {
        return;
      }

      if (document.querySelector('[role="dialog"]')) return;

      event.preventDefault();
      onPrimaryAction();
    };

    window.addEventListener('keydown', handlePrimaryShortcut, true);
    return () => window.removeEventListener('keydown', handlePrimaryShortcut, true);
  }, [onPrimaryAction, primaryActionDisabled]);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const errorDetail = error ? [formatLocation(error), error.hint].filter(Boolean).join(' · ') : '';

  const copyOutput = async () => {
    const value = copyValue ?? outputValue;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), 1800);
  };

  const statusCopy =
    status === 'running'
      ? '正在浏览器内处理'
      : status === 'success'
        ? '处理完成'
        : status === 'stale'
          ? '输入或选项已变化'
          : status === 'error'
            ? '处理失败'
            : '等待输入';

  return (
    <section className="workbench" aria-label={`${inputLabel}与${outputLabel}`}>
      <div className="workbench__toolbar">
        <div className="workbench__options">{options}</div>
        <div className="workbench__actions">{actions}</div>
      </div>

      <div className="pane-tabs" role="tablist" aria-label="工作区切换">
        <button
          type="button"
          role="tab"
          aria-selected={activePane === 'input'}
          className="pane-tabs__tab"
          onClick={() => setPaneSelection({ status, pane: 'input' })}
        >
          {inputLabel}
          <span>{formatCount(inputValue)}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePane === 'output'}
          className="pane-tabs__tab"
          onClick={() => setPaneSelection({ status, pane: 'output' })}
        >
          {outputLabel}
          <span>{formatCount(outputValue)}</span>
        </button>
      </div>

      <div className="workbench__grid">
        <article className={`editor-panel ${activePane === 'input' ? 'editor-panel--active' : ''}`}>
          <header className="editor-panel__header">
            <div className="editor-panel__title">
              <span className="panel-indicator panel-indicator--input" aria-hidden="true" />
              <h2>{inputLabel}</h2>
              <span className="editor-panel__count">{formatCount(inputValue)} 字符</span>
            </div>
            <div className="editor-panel__tools">
              <button type="button" className="text-action" onClick={onLoadExample}>
                <FileCode2 className="icon" aria-hidden="true" />
                示例
              </button>
              <IconButton label="清空输入" onClick={onClearInput} disabled={!inputValue}>
                <Trash2 className="icon" aria-hidden="true" />
              </IconButton>
            </div>
          </header>
          <div className="editor-panel__body">
            <CodeEditor
              value={inputValue}
              onChange={onInputChange}
              language={inputLanguage}
              sqlDialect={sqlDialect}
              label={inputLabel}
              placeholderText={inputPlaceholder}
              lineWrapping={inputLineWrapping}
            />
          </div>
        </article>

        <article className={`editor-panel editor-panel--output ${activePane === 'output' ? 'editor-panel--active' : ''}`}>
          <header className="editor-panel__header">
            <div className="editor-panel__title">
              <span className="panel-indicator panel-indicator--output" aria-hidden="true" />
              <h2>{outputLabel}</h2>
              <span className="editor-panel__count">{formatCount(outputValue)} 字符</span>
            </div>
            <div className="editor-panel__tools">
              <button
                type="button"
                className={`text-action text-action--copy ${copyState === 'copied' ? 'is-copied' : ''}`}
                onClick={copyOutput}
                disabled={!outputValue}
              >
                {copyState === 'copied' ? (
                  <Check className="icon" aria-hidden="true" />
                ) : (
                  <Clipboard className="icon" aria-hidden="true" />
                )}
                {copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制'}
              </button>
              <IconButton label="清空输出" onClick={onClearOutput} disabled={!outputValue && !error}>
                <Trash2 className="icon" aria-hidden="true" />
              </IconButton>
            </div>
          </header>
          <div className="editor-panel__body">
            <CodeEditor
              value={outputValue}
              language={outputLanguage}
              sqlDialect={sqlDialect}
              readOnly
              label={outputLabel}
              placeholderText={outputPlaceholder}
              lineWrapping={outputLineWrapping}
            />
            {status === 'stale' && outputValue ? (
              <div className="editor-overlay editor-overlay--stale">
                <StatusPill tone="warning">结果已过期</StatusPill>
                <span>输入或选项已改变，请重新执行。</span>
              </div>
            ) : null}
            {status === 'running' ? (
              <div className="editor-overlay editor-overlay--running" role="status">
                <LoaderCircle className="icon icon--spin" aria-hidden="true" />
                正在处理，大文本不会阻塞界面…
              </div>
            ) : null}
          </div>
        </article>
      </div>

      {error ? (
        <div className="error-strip" role="alert">
          <X className="icon" aria-hidden="true" />
          <div className="error-strip__copy">
            <strong>{error.message}</strong>
            {errorDetail ? <span>{errorDetail}</span> : null}
          </div>
          {errorAction}
        </div>
      ) : null}

      <footer className={`status-bar status-bar--${status}`}>
        <div className="status-bar__message">
          <span className="status-dot" aria-hidden="true" />
          <span>{statusCopy}</span>
          {meta?.bomRemoved ? <StatusPill tone="accent">已移除 UTF-8 BOM</StatusPill> : null}
          {meta?.controlCharacterCount ? (
            <StatusPill tone="warning">{meta.controlCharacterCount} 个控制字符</StatusPill>
          ) : null}
          {meta?.byteLength !== undefined ? <StatusPill>{meta.byteLength} 字节</StatusPill> : null}
        </div>
        <div className="status-bar__tools">
          {status === 'running' ? (
            <Button variant="quiet" icon={<X className="icon" />} onClick={onCancel}>
              取消
            </Button>
          ) : null}
          {status === 'error' ? (
            <Button variant="quiet" icon={<RotateCcw className="icon" />} onClick={onCancel}>
              重置状态
            </Button>
          ) : null}
          <span className="status-bar__local">
            <ShieldCheck className="icon" aria-hidden="true" />
            数据不离开浏览器
          </span>
        </div>
      </footer>
    </section>
  );
}
