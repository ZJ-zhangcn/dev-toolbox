import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  Clipboard,
  FileCode2,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { Button, IconButton, SelectField, StatusPill } from '../../components/Controls';
import { CodeEditor } from '../../components/CodeEditor';
import { ToolHeader } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import {
  CronExpressionError,
  getCronTimezoneOptions,
  previewCronExpression,
  type CronPreview,
  type CronTimezone,
} from './cronTransform';

type CronStatus = 'idle' | 'success' | 'error' | 'stale';

const presets = [
  { label: '每 5 分钟', value: '*/5 * * * *' },
  { label: '每小时', value: '0 * * * *' },
  { label: '每天 09:00', value: '0 9 * * *' },
  { label: '工作日 09:00', value: '0 9 * * 1-5' },
  { label: '每月 1 日', value: '0 0 1 * *' },
  { label: '每 10 秒', value: '*/10 * * * * *' },
];

const sampleExpression = '0 9 * * 1-5';

function isTimezone(value: unknown): value is CronTimezone {
  return value === 'local' || value === 'utc' || value === 'shanghai';
}

function isCount(value: unknown): value is 5 | 10 | 20 {
  return value === 5 || value === 10 || value === 20;
}

function statusCopy(status: CronStatus): string {
  if (status === 'success') return '解析完成';
  if (status === 'error') return '表达式无效';
  if (status === 'stale') return '结果已过期';
  return '等待输入 Cron 表达式';
}

export default function CronTool() {
  const [expression, setExpression] = useState('');
  const [preview, setPreview] = useState<CronPreview>();
  const [error, setError] = useState<CronExpressionError>();
  const [status, setStatus] = useState<CronStatus>('idle');
  const [timezone, setTimezone] = usePersistentPreference<CronTimezone>(
    'dev-toolbox:cron-timezone',
    'local',
    isTimezone,
  );
  const [count, setCount] = usePersistentPreference<5 | 10 | 20>('dev-toolbox:cron-count', 5, isCount);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const runExpression = useCallback(
    (
      value = expression,
      nextTimezone: CronTimezone = timezone,
      nextCount: 5 | 10 | 20 = count,
    ) => {
      if (!value.trim()) {
        setPreview(undefined);
        setError(new CronExpressionError('请输入 Cron 表达式', { hint: '例如：0 9 * * 1-5 或 */10 * * * * *。' }));
        setStatus('error');
        return;
      }

      try {
        setPreview(previewCronExpression(value, { timezone: nextTimezone, count: nextCount }));
        setError(undefined);
        setStatus('success');
      } catch (reason) {
        setPreview(undefined);
        setError(
          reason instanceof CronExpressionError
            ? reason
            : new CronExpressionError('无法解析 Cron 表达式', { hint: '请检查表达式格式。' }),
        );
        setStatus('error');
      }
    },
    [count, expression, timezone],
  );

  useEffect(() => {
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
      runExpression();
    };

    window.addEventListener('keydown', handlePrimaryShortcut, true);
    return () => window.removeEventListener('keydown', handlePrimaryShortcut, true);
  }, [runExpression]);

  const invalidate = () => {
    if (preview || error || status !== 'idle') {
      setError(undefined);
      setStatus('stale');
    }
  };

  const handleInputChange = (value: string) => {
    setExpression(value);
    setCopyState('idle');
    invalidate();
  };

  const clearAll = () => {
    setExpression('');
    setPreview(undefined);
    setError(undefined);
    setStatus('idle');
    setCopyState('idle');
  };

  const applyExpression = (value: string) => {
    setExpression(value);
    setCopyState('idle');
    runExpression(value);
  };

  const handleTimezoneChange = (nextTimezone: CronTimezone) => {
    setTimezone(nextTimezone);
    if (status !== 'idle') runExpression(expression, nextTimezone, count);
  };

  const handleCountChange = (nextCount: 5 | 10 | 20) => {
    setCount(nextCount);
    if (status !== 'idle') runExpression(expression, timezone, nextCount);
  };

  const copyExpression = async () => {
    const value = expression.trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), 1600);
  };

  const fieldOrder = preview?.hasSeconds ? '秒 分 时 日 月 周' : '分 时 日 月 周';
  const timezoneOptions = getCronTimezoneOptions();

  return (
    <>
      <ToolHeader
        eyebrow="时间工作台"
        title="Cron 表达式"
        description="解析标准 Cron 表达式，查看自然语言说明与未来执行时间。支持 5 字段和 6 字段含秒语法。"
        accepts="Cron 表达式"
        produces="执行说明与时间预览"
      />
      <section className="workbench cron-workbench">
        <header className="workbench__toolbar">
          <div className="workbench__options">
            <SelectField
              label="时区"
              value={timezone}
              onChange={(event) => handleTimezoneChange(event.target.value as CronTimezone)}
            >
              {timezoneOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="预览"
              value={String(count)}
              onChange={(event) => handleCountChange(Number(event.target.value) as 5 | 10 | 20)}
            >
              <option value="5">未来 5 次</option>
              <option value="10">未来 10 次</option>
              <option value="20">未来 20 次</option>
            </SelectField>
            <span className="option-note">
              <ShieldCheck className="icon" aria-hidden="true" />
              本地解析，不发送表达式
            </span>
          </div>
          <div className="workbench__actions">
            <Button
              variant="secondary"
              icon={<Trash2 className="icon" />}
              disabled={!expression && !preview && !error}
              onClick={clearAll}
            >
              清空
            </Button>
            <Button
              variant="primary"
              icon={<Play className="icon" />}
              disabled={!expression.trim()}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              title="快捷键：Ctrl / Cmd + Enter"
              onClick={() => runExpression()}
            >
              解析并预览
            </Button>
          </div>
        </header>

        <div className="cron-body">
          <section className="cron-input-panel" aria-labelledby="cron-expression-label">
            <header className="cron-input-header">
              <div className="cron-input-title">
                <span className="panel-indicator panel-indicator--input" aria-hidden="true" />
                <h2 id="cron-expression-label">Cron 表达式</h2>
                <span className="cron-field-order">{fieldOrder}</span>
              </div>
              <div className="editor-panel__tools">
                <button type="button" className="text-action" onClick={() => applyExpression(sampleExpression)}>
                  <FileCode2 className="icon" aria-hidden="true" />
                  示例
                </button>
                <button
                  type="button"
                  className={`text-action text-action--copy ${copyState === 'copied' ? 'is-copied' : ''}`}
                  onClick={() => void copyExpression()}
                  disabled={!expression.trim()}
                >
                  {copyState === 'copied' ? (
                    <Check className="icon" aria-hidden="true" />
                  ) : (
                    <Clipboard className="icon" aria-hidden="true" />
                  )}
                  {copyState === 'copied' ? '已复制' : copyState === 'failed' ? '复制失败' : '复制'}
                </button>
                <IconButton label="清空表达式" onClick={clearAll} disabled={!expression}>
                  <Trash2 className="icon" aria-hidden="true" />
                </IconButton>
              </div>
            </header>
            <div className="cron-editor">
              <CodeEditor
                value={expression}
                onChange={handleInputChange}
                language="cron"
                label="Cron 表达式"
                placeholderText="输入 Cron 表达式，例如 0 9 * * 1-5"
                lineWrapping
              />
            </div>
            <div className="cron-presets" aria-label="Cron 快捷模板">
              <span className="cron-presets__label">快捷模板</span>
              {presets.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  className="cron-preset"
                  onClick={() => applyExpression(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {status === 'stale' ? (
            <div className="cron-stale-banner" role="status">
              <RefreshCw className="icon" aria-hidden="true" />
              输入或选项已变化，请重新解析。
            </div>
          ) : null}

          {error ? (
            <div className="error-strip cron-error" role="alert">
              <X className="icon" aria-hidden="true" />
              <div className="error-strip__copy">
                <strong>{error.message}</strong>
                <span>
                  {[error.fieldLabel ? `字段：${error.fieldLabel}` : '', error.hint].filter(Boolean).join(' · ')}
                </span>
              </div>
            </div>
          ) : null}

          {preview ? (
            <div className={`cron-result-grid ${status === 'stale' ? 'cron-result-grid--stale' : ''}`}>
              <section className="cron-summary-panel" aria-labelledby="cron-summary-title">
                <header className="cron-section-head">
                  <div>
                    <span className="eyebrow">SCHEDULE</span>
                    <h2 id="cron-summary-title">执行规则</h2>
                  </div>
                  <StatusPill tone="accent">{preview.hasSeconds ? '6 字段 · 含秒' : '5 字段 · 标准'}</StatusPill>
                </header>
                <div className="cron-summary-callout">
                  <span className="cron-summary-callout__icon" aria-hidden="true">
                    <CalendarClock className="icon" />
                  </span>
                  <div>
                    <strong>{preview.summary}</strong>
                    <code>{preview.normalized}</code>
                  </div>
                </div>
                <div className="cron-field-grid">
                  {preview.fields.map((field) => (
                    <div key={field.key} className="cron-field">
                      <span className="cron-field__label">{field.label}</span>
                      <code>{field.raw}</code>
                      <span className="cron-field__description">{field.description}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="cron-next-panel" aria-labelledby="cron-next-title">
                <header className="cron-section-head">
                  <div>
                    <span className="eyebrow">NEXT RUNS</span>
                    <h2 id="cron-next-title">未来执行时间</h2>
                  </div>
                  <StatusPill>{preview.timezoneLabel}</StatusPill>
                </header>
                {preview.nextRuns.length ? (
                  <ol className="cron-run-list">
                    {preview.nextRuns.map((run, index) => (
                      <li key={run.timestamp}>
                        <span className="cron-run__index">{String(index + 1).padStart(2, '0')}</span>
                        <span className="cron-run__time">{run.formatted}</span>
                        <span className="cron-run__relative">{run.relative}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="cron-no-runs">
                    <CalendarClock className="icon" aria-hidden="true" />
                    <strong>未来 12 年内没有匹配的执行时间</strong>
                    <span>表达式语法有效，但日期与月份组合无法出现。</span>
                  </div>
                )}
              </section>
            </div>
          ) : !error ? (
            <div className="cron-empty-guide">
              <span className="cron-empty-guide__icon" aria-hidden="true">
                <CalendarClock className="icon" />
              </span>
              <strong>输入表达式，或选择上方模板</strong>
              <span>支持标准 5 字段与含秒 6 字段，支持 *、?、列表、范围和步长。</span>
              <div className="cron-guide-grid">
                <div>
                  <code>分 时 日 月 周</code>
                  <span>标准 5 字段</span>
                </div>
                <div>
                  <code>秒 分 时 日 月 周</code>
                  <span>含秒 6 字段</span>
                </div>
                <div>
                  <code>JAN–DEC · SUN–SAT</code>
                  <span>月份与星期缩写</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <footer className={`status-bar status-bar--${status}`}>
          <div className="status-bar__message">
            <span className="status-dot" aria-hidden="true" />
            <span>{statusCopy(status)}</span>
            {preview && status === 'success' ? <StatusPill>{preview.nextRuns.length} 个时间点</StatusPill> : null}
            {preview && preview.nextRuns.length === 0 && status === 'success' ? (
              <StatusPill tone="warning">无未来执行时间</StatusPill>
            ) : null}
          </div>
          <div className="status-bar__tools">
            <span className="status-bar__local">
              <ShieldCheck className="icon" aria-hidden="true" />
              表达式不离开浏览器
            </span>
          </div>
        </footer>
      </section>
    </>
  );
}