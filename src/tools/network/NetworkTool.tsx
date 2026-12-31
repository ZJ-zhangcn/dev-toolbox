import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clipboard,
  ExternalLink,
  FileCode2,
  Network,
  Play,
  RefreshCw,
  Route,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { Button, SelectField, StatusPill } from '../../components/Controls';
import { ToolHeader } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import {
  generateNetworkCommands,
  networkPlatformLabel,
  NetworkCommandError,
  parseEndpointInput,
  type NetworkCommand,
  type NetworkCommandKind,
  type NetworkCommandPlan,
  type NetworkPlatform,
} from './networkCommands';

type NetworkStatus = 'idle' | 'success' | 'error' | 'stale';
type NetworkCount = 4 | 10 | 20;
type NetworkTimeout = 3 | 5 | 10;

interface NetworkFormValues {
  targetHost: string;
  targetPort: string;
  localHost: string;
  localPort: string;
  localPlatform: NetworkPlatform;
  targetPlatform: NetworkPlatform;
  count: NetworkCount;
  timeoutSeconds: NetworkTimeout;
}

function isNetworkPlatform(value: unknown): value is NetworkPlatform {
  return value === 'windows' || value === 'linux' || value === 'macos';
}

function isNetworkCount(value: unknown): value is NetworkCount {
  return value === 4 || value === 10 || value === 20;
}

function isNetworkTimeout(value: unknown): value is NetworkTimeout {
  return value === 3 || value === 5 || value === 10;
}

function statusCopy(status: NetworkStatus): string {
  if (status === 'success') return '命令已生成';
  if (status === 'error') return '输入无效';
  if (status === 'stale') return '命令已过期';
  return '等待填写目标地址';
}

function commandKindLabel(kind: NetworkCommandKind): string {
  if (kind === 'ping') return 'PING';
  if (kind === 'tcp') return 'TCP PING';
  return 'TRACE';
}

function CommandKindIcon({ kind }: { kind: NetworkCommandKind }) {
  if (kind === 'ping') return <Activity className="icon" aria-hidden="true" />;
  if (kind === 'tcp') return <Network className="icon" aria-hidden="true" />;
  return <Route className="icon" aria-hidden="true" />;
}

function CommandCard({
  command,
  copiedId,
  copyFailedId,
  onCopy,
}: {
  command: NetworkCommand;
  copiedId?: string;
  copyFailedId?: string;
  onCopy: (command: NetworkCommand) => void;
}) {
  const copied = copiedId === command.id;
  const failed = copyFailedId === command.id;

  return (
    <article className="network-command-card">
      <header className="network-command-head">
        <div className="network-command-title">
          <span className={`network-command-kind network-command-kind--${command.kind}`}>
            <CommandKindIcon kind={command.kind} />
            {commandKindLabel(command.kind)}
          </span>
          <h3>{command.label}</h3>
        </div>
        <button
          type="button"
          className={`text-action text-action--copy ${copied ? 'is-copied' : ''}`}
          onClick={() => onCopy(command)}
        >
          {copied ? <Check className="icon" aria-hidden="true" /> : <Clipboard className="icon" aria-hidden="true" />}
          {copied ? '已复制' : failed ? '复制失败' : '复制'}
        </button>
      </header>
      <p className="network-command-description">{command.description}</p>
      <pre className="network-command-code">
        <code>{command.command}</code>
      </pre>
      {command.optionalCommand ? (
        <div className="network-command-alt">
          <span>{command.optionalLabel}</span>
          <code>{command.optionalCommand}</code>
        </div>
      ) : null}
    </article>
  );
}

function RoutePanel({
  direction,
  commands,
  platform,
  hasReturnTarget,
  copiedId,
  copyFailedId,
  onCopy,
}: {
  direction: 'outbound' | 'return';
  commands: NetworkCommand[];
  platform: NetworkPlatform;
  hasReturnTarget: boolean;
  copiedId?: string;
  copyFailedId?: string;
  onCopy: (command: NetworkCommand) => void;
}) {
  const isReturn = direction === 'return';

  return (
    <section className={`network-route-panel network-route-panel--${direction}`} aria-labelledby={`network-${direction}-title`}>
      <header className="network-route-head">
        <div>
          <span className="eyebrow">{isReturn ? 'RETURN PATH' : 'FORWARD PATH'}</span>
          <h2 id={`network-${direction}-title`}>{isReturn ? '回程命令' : '去程命令'}</h2>
        </div>
        <div className="network-route-meta">
          <StatusPill tone={isReturn ? 'neutral' : 'accent'}>{isReturn ? '目标端执行' : '本机执行'}</StatusPill>
          <StatusPill>{networkPlatformLabel(platform)}</StatusPill>
        </div>
      </header>

      {commands.length ? (
        <div className="network-command-list">
          {commands.map((command) => (
            <CommandCard
              key={command.id}
              command={command}
              copiedId={copiedId}
              copyFailedId={copyFailedId}
              onCopy={onCopy}
            />
          ))}
        </div>
      ) : (
        <div className="network-return-empty">
          <span className="network-return-empty__icon" aria-hidden="true">
            <ArrowDownLeft className="icon" />
          </span>
          <strong>{hasReturnTarget ? '回程命令生成失败' : '填写本机公网地址后生成回程命令'}</strong>
          <span>
            {hasReturnTarget
              ? '请检查回程端口和本机地址。'
              : '回程测试在目标服务器执行；若本机位于 NAT 后，需要先配置端口映射或防火墙放行。'}
          </span>
        </div>
      )}
    </section>
  );
}

export default function NetworkTool() {
  const [targetHost, setTargetHost] = useState('');
  const [targetPort, setTargetPort] = useState('443');
  const [localHost, setLocalHost] = useState('');
  const [localPort, setLocalPort] = useState('22');
  const [plan, setPlan] = useState<NetworkCommandPlan>();
  const [error, setError] = useState<NetworkCommandError>();
  const [status, setStatus] = useState<NetworkStatus>('idle');
  const [copiedId, setCopiedId] = useState<string>();
  const [copyFailedId, setCopyFailedId] = useState<string>();
  const copyTimer = useRef<number | undefined>(undefined);

  const [localPlatform, setLocalPlatform] = usePersistentPreference<NetworkPlatform>(
    'dev-toolbox:network-local-platform',
    'windows',
    isNetworkPlatform,
  );
  const [targetPlatform, setTargetPlatform] = usePersistentPreference<NetworkPlatform>(
    'dev-toolbox:network-target-platform',
    'linux',
    isNetworkPlatform,
  );
  const [count, setCount] = usePersistentPreference<NetworkCount>(
    'dev-toolbox:network-count',
    4,
    isNetworkCount,
  );
  const [timeoutSeconds, setTimeoutSeconds] = usePersistentPreference<NetworkTimeout>(
    'dev-toolbox:network-timeout',
    5,
    isNetworkTimeout,
  );

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const runGeneration = useCallback(
    (overrides: Partial<NetworkFormValues> = {}) => {
      const next: NetworkFormValues = {
        targetHost,
        targetPort,
        localHost,
        localPort,
        localPlatform,
        targetPlatform,
        count,
        timeoutSeconds,
        ...overrides,
      };

      try {
        const nextPlan = generateNetworkCommands({
          targetHost: next.targetHost,
          targetPort: Number(next.targetPort),
          localHost: next.localHost,
          localPort: Number(next.localPort),
          count: next.count,
          timeoutSeconds: next.timeoutSeconds,
          localPlatform: next.localPlatform,
          targetPlatform: next.targetPlatform,
        });
        setPlan(nextPlan);
        setError(undefined);
        setStatus('success');
        setCopiedId(undefined);
        setCopyFailedId(undefined);
      } catch (reason) {
        setPlan(undefined);
        setError(
          reason instanceof NetworkCommandError
            ? reason
            : new NetworkCommandError('无法生成网络诊断命令', { hint: '请检查输入后重试。' }),
        );
        setStatus('error');
      }
    },
    [count, localHost, localPlatform, localPort, targetHost, targetPlatform, targetPort, timeoutSeconds],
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
      if (!targetHost.trim()) return;
      event.preventDefault();
      runGeneration();
    };

    window.addEventListener('keydown', handlePrimaryShortcut, true);
    return () => window.removeEventListener('keydown', handlePrimaryShortcut, true);
  }, [runGeneration, targetHost]);

  const invalidate = () => {
    if (plan || error || status !== 'idle') {
      setError(undefined);
      setStatus('stale');
      setCopiedId(undefined);
      setCopyFailedId(undefined);
    }
  };

  const applyTargetEndpoint = (value: string) => {
    const endpoint = parseEndpointInput(value);
    const changed =
      endpoint.host !== targetHost || (endpoint.port !== undefined && endpoint.port !== targetPort);
    if (!changed) return;
    setTargetHost(endpoint.host);
    if (endpoint.port !== undefined) setTargetPort(endpoint.port);
    invalidate();
  };

  const updateTargetHost = (value: string) => {
    setTargetHost(value);
    invalidate();
  };

  const handleTargetHostPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (parseEndpointInput(pasted).port === undefined) return;
    event.preventDefault();
    applyTargetEndpoint(pasted);
  };

  const updateTargetPort = (value: string) => {
    setTargetPort(value);
    invalidate();
  };

  const applyLocalEndpoint = (value: string) => {
    const endpoint = parseEndpointInput(value);
    const changed =
      endpoint.host !== localHost || (endpoint.port !== undefined && endpoint.port !== localPort);
    if (!changed) return;
    setLocalHost(endpoint.host);
    if (endpoint.port !== undefined) setLocalPort(endpoint.port);
    invalidate();
  };

  const updateLocalHost = (value: string) => {
    setLocalHost(value);
    invalidate();
  };

  const handleLocalHostPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (parseEndpointInput(pasted).port === undefined) return;
    event.preventDefault();
    applyLocalEndpoint(pasted);
  };

  const updateLocalPort = (value: string) => {
    setLocalPort(value);
    invalidate();
  };

  const applyOptionChange = (overrides: Partial<NetworkFormValues>) => {
    if (status === 'success' || status === 'stale') {
      if (targetHost.trim()) runGeneration(overrides);
      else setStatus('stale');
    } else if (status === 'error') {
      setError(undefined);
      setStatus('stale');
    }
  };

  const handleLocalPlatformChange = (value: NetworkPlatform) => {
    setLocalPlatform(value);
    applyOptionChange({ localPlatform: value });
  };

  const handleTargetPlatformChange = (value: NetworkPlatform) => {
    setTargetPlatform(value);
    applyOptionChange({ targetPlatform: value });
  };

  const handleCountChange = (value: NetworkCount) => {
    setCount(value);
    applyOptionChange({ count: value });
  };

  const handleTimeoutChange = (value: NetworkTimeout) => {
    setTimeoutSeconds(value);
    applyOptionChange({ timeoutSeconds: value });
  };

  const applyExample = () => {
    const example: Partial<NetworkFormValues> = {
      targetHost: 'example.com',
      targetPort: '443',
      localHost: '203.0.113.10',
      localPort: '22',
    };
    setTargetHost('example.com');
    setTargetPort('443');
    setLocalHost('203.0.113.10');
    setLocalPort('22');
    setCopiedId(undefined);
    setCopyFailedId(undefined);
    runGeneration(example);
  };

  const clearAll = () => {
    setTargetHost('');
    setTargetPort('443');
    setLocalHost('');
    setLocalPort('22');
    setPlan(undefined);
    setError(undefined);
    setStatus('idle');
    setCopiedId(undefined);
    setCopyFailedId(undefined);
  };

  const copyCommand = async (command: NetworkCommand) => {
    try {
      await navigator.clipboard.writeText(command.command);
      setCopiedId(command.id);
      setCopyFailedId(undefined);
    } catch {
      setCopyFailedId(command.id);
      setCopiedId(undefined);
    }
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => {
      setCopiedId(undefined);
      setCopyFailedId(undefined);
    }, 1600);
  };

  const commandCount = plan ? plan.outbound.length + plan.return.length : 0;
  const hasAnyInput =
    Boolean(targetHost || localHost) || targetPort !== '443' || localPort !== '22';

  return (
    <>
      <ToolHeader
        eyebrow="网络工作台"
        title="网络诊断"
        description="生成 Ping、TCP Ping 与路由追踪命令，覆盖本机到目标的去程和目标到本机的回程测试。"
        accepts="目标地址、端口与本机公网地址"
        produces="去程与回程测试命令"
      />
      <section className="workbench network-workbench">
        <header className="workbench__toolbar">
          <div className="workbench__options">
            <SelectField
              label="本机系统"
              value={localPlatform}
              onChange={(event) => handleLocalPlatformChange(event.target.value as NetworkPlatform)}
            >
              <option value="windows">Windows</option>
              <option value="linux">Linux</option>
              <option value="macos">macOS</option>
            </SelectField>
            <SelectField
              label="目标端系统"
              value={targetPlatform}
              onChange={(event) => handleTargetPlatformChange(event.target.value as NetworkPlatform)}
            >
              <option value="windows">Windows</option>
              <option value="linux">Linux</option>
              <option value="macos">macOS</option>
            </SelectField>
            <SelectField
              label="次数"
              value={String(count)}
              onChange={(event) => handleCountChange(Number(event.target.value) as NetworkCount)}
            >
              <option value="4">4 次</option>
              <option value="10">10 次</option>
              <option value="20">20 次</option>
            </SelectField>
            <SelectField
              label="超时"
              value={String(timeoutSeconds)}
              onChange={(event) => handleTimeoutChange(Number(event.target.value) as NetworkTimeout)}
            >
              <option value="3">3 秒</option>
              <option value="5">5 秒</option>
              <option value="10">10 秒</option>
            </SelectField>
            <span className="option-note">
              <ShieldCheck className="icon" aria-hidden="true" />
              仅生成命令，不执行探测
            </span>
          </div>
          <div className="workbench__actions">
            <Button
              variant="secondary"
              icon={<Trash2 className="icon" />}
              disabled={!hasAnyInput && !plan && !error}
              onClick={clearAll}
            >
              清空
            </Button>
            <Button
              variant="primary"
              icon={<Play className="icon" />}
              disabled={!targetHost.trim()}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              title="快捷键：Ctrl / Cmd + Enter"
              onClick={() => runGeneration()}
            >
              生成命令
            </Button>
          </div>
        </header>

        <div className="network-body">
          <div className="network-endpoints">
            <section className="network-endpoint-card network-endpoint-card--outbound" aria-labelledby="network-outbound-endpoint-title">
              <header className="network-endpoint-head">
                <span className="network-endpoint-icon" aria-hidden="true">
                  <ArrowUpRight className="icon" />
                </span>
                <div>
                  <span className="eyebrow">FORWARD PATH</span>
                  <h2 id="network-outbound-endpoint-title">
                    去程目标 <small>本机 → 目标</small>
                  </h2>
                </div>
                <button type="button" className="text-action network-example" onClick={applyExample}>
                  <FileCode2 className="icon" aria-hidden="true" />
                  示例
                </button>
              </header>
              <div className="network-field-grid">
                <label className="network-field">
                  <span>目标主机</span>
                  <input
                    value={targetHost}
                    onChange={(event) => updateTargetHost(event.target.value)}
                    onBlur={() => applyTargetEndpoint(targetHost)}
                    onPaste={handleTargetHostPaste}
                    placeholder="example.com 或 host:port"
                    aria-label="目标主机"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <label className="network-field network-field--port">
                  <span>目标端口</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={targetPort}
                    onChange={(event) => updateTargetPort(event.target.value)}
                    aria-label="目标端口"
                    inputMode="numeric"
                  />
                </label>
              </div>
              <p className="network-endpoint-hint">
                去程命令在<strong>本机</strong>执行；支持 IPv4、IPv6、域名与 <code>host:port</code> 直接粘贴。节点可参考
                <a
                  className="network-endpoint-link"
                  href="https://www.zstaticcdn.com"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Zstatic CDN 三网节点目录
                  <ExternalLink className="icon" aria-hidden="true" />
                </a>
                。
              </p>
            </section>

            <section className="network-endpoint-card network-endpoint-card--return" aria-labelledby="network-return-endpoint-title">
              <header className="network-endpoint-head">
                <span className="network-endpoint-icon" aria-hidden="true">
                  <ArrowDownLeft className="icon" />
                </span>
                <div>
                  <span className="eyebrow">RETURN PATH</span>
                  <h2 id="network-return-endpoint-title">
                    回程目标 <small>目标 → 本机</small>
                  </h2>
                </div>
              </header>
              <div className="network-field-grid">
                <label className="network-field">
                  <span>本机公网地址</span>
                  <input
                    value={localHost}
                    onChange={(event) => updateLocalHost(event.target.value)}
                    onBlur={() => applyLocalEndpoint(localHost)}
                    onPaste={handleLocalHostPaste}
                    placeholder="本机公网 IP 或域名"
                    aria-label="本机公网地址"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <label className="network-field network-field--port">
                  <span>回程端口</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={localPort}
                    onChange={(event) => updateLocalPort(event.target.value)}
                    aria-label="回程端口"
                    inputMode="numeric"
                  />
                </label>
              </div>
              <p className="network-endpoint-hint">
                回程命令在<strong>目标端</strong>执行；本机端口需可从公网访问，NAT 环境需先做端口映射。
              </p>
            </section>
          </div>

          {status === 'stale' ? (
            <div className="network-stale-banner" role="status">
              <RefreshCw className="icon" aria-hidden="true" />
              输入或选项已变化，请重新生成命令。
            </div>
          ) : null}

          {error ? (
            <div className="error-strip network-error" role="alert">
              <X className="icon" aria-hidden="true" />
              <div className="error-strip__copy">
                <strong>{error.message}</strong>
                <span>{[error.fieldLabel ? `字段：${error.fieldLabel}` : '', error.hint].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
          ) : null}

          {plan ? (
            <div className={`network-result-grid ${status === 'stale' ? 'network-result-grid--stale' : ''}`}>
              <RoutePanel
                direction="outbound"
                commands={plan.outbound}
                platform={localPlatform}
                hasReturnTarget
                copiedId={copiedId}
                copyFailedId={copyFailedId}
                onCopy={(command) => void copyCommand(command)}
              />
              <RoutePanel
                direction="return"
                commands={plan.return}
                platform={targetPlatform}
                hasReturnTarget={plan.hasReturnTarget}
                copiedId={copiedId}
                copyFailedId={copyFailedId}
                onCopy={(command) => void copyCommand(command)}
              />
            </div>
          ) : !error ? (
            <div className="network-empty-guide">
              <span className="network-empty-guide__icon" aria-hidden="true">
                <Terminal className="icon" />
              </span>
              <strong>填写目标地址，生成去程与回程测试命令</strong>
              <span>去程命令在本机执行；回程命令在目标服务器执行。工具不会发起任何网络请求。</span>
              <div className="network-guide-grid">
                <div>
                  <code>本机 → 目标</code>
                  <span>Ping · TCP Ping · 路由追踪</span>
                </div>
                <div>
                  <code>目标 → 本机</code>
                  <span>回程 Ping · TCP Ping · 路由追踪</span>
                </div>
                <div>
                  <code>只生成命令</code>
                  <span>不联网 · 不执行 · 可复制</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <footer className={`status-bar status-bar--${status}`}>
          <div className="status-bar__message">
            <span className="status-dot" aria-hidden="true" />
            <span>{statusCopy(status)}</span>
            {plan && status === 'success' ? <StatusPill>{commandCount} 条命令</StatusPill> : null}
          </div>
          <div className="status-bar__tools">
            <span className="status-bar__local">
              <ShieldCheck className="icon" aria-hidden="true" />
              仅生成命令，不发起网络请求
            </span>
          </div>
        </footer>
      </section>
    </>
  );
}