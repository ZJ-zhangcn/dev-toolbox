export type NetworkPlatform = 'windows' | 'linux' | 'macos';
export type NetworkCommandKind = 'ping' | 'tcp' | 'trace';
export type NetworkCommandField =
  | 'targetHost'
  | 'targetPort'
  | 'localHost'
  | 'localPort'
  | 'count'
  | 'timeoutSeconds';

export interface NetworkCommandInput {
  targetHost: string;
  targetPort: number;
  localHost: string;
  localPort: number;
  count: number;
  timeoutSeconds: number;
  localPlatform: NetworkPlatform;
  targetPlatform: NetworkPlatform;
}

export interface NetworkCommand {
  id: string;
  kind: NetworkCommandKind;
  label: string;
  description: string;
  command: string;
  optionalLabel?: string;
  optionalCommand?: string;
}

export interface NetworkCommandPlan {
  outbound: NetworkCommand[];
  return: NetworkCommand[];
  hasReturnTarget: boolean;
}

export class NetworkCommandError extends Error {
  readonly field?: NetworkCommandField;
  readonly fieldLabel?: string;
  readonly hint?: string;

  constructor(
    message: string,
    details: { field?: NetworkCommandField; fieldLabel?: string; hint?: string } = {},
  ) {
    super(message);
    this.name = 'NetworkCommandError';
    this.field = details.field;
    this.fieldLabel = details.fieldLabel;
    this.hint = details.hint;
  }
}

export function networkPlatformLabel(platform: NetworkPlatform): string {
  if (platform === 'windows') return 'Windows';
  if (platform === 'linux') return 'Linux';
  return 'macOS';
}

export interface EndpointInput {
  host: string;
  port?: string;
}

export function parseEndpointInput(value: string): EndpointInput {
  const trimmed = value.trim();
  const bracketed = trimmed.match(/^\[([^\]]+)\]:(\d+)$/);
  if (bracketed) return { host: bracketed[1], port: bracketed[2] };

  if ((trimmed.match(/:/g)?.length ?? 0) === 1) {
    const plain = trimmed.match(/^([^:\s]+):(\d+)$/);
    if (plain) return { host: plain[1], port: plain[2] };
  }

  return { host: trimmed };
}

function normalizeIpv6(value: string): string | undefined {
  const bare = value.startsWith('[') && value.endsWith(']') ? value.slice(1, -1) : value;
  if (!bare.includes(':') || !/^[0-9A-Fa-f:.]+$/.test(bare)) return undefined;

  try {
    new URL(`http://[${bare}]/`);
    return bare;
  } catch {
    return undefined;
  }
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  return (
    parts.length === 4 &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  );
}

function isHostname(value: string): boolean {
  if (value.length === 0 || value.length > 253) return false;
  if (/^\d+$/.test(value)) return false;
  if (/^\d+(?:\.\d+){3}$/.test(value)) return false;

  return /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(
    value,
  );
}

function validateHost(
  value: string,
  field: NetworkCommandField,
  fieldLabel: string,
  required: boolean,
): string {
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) {
      throw new NetworkCommandError(`请输入${fieldLabel}`, {
        field,
        fieldLabel,
        hint: field === 'targetHost' ? '例如：example.com 或 203.0.113.10。' : '填写本机公网 IP 或域名后生成回程命令。',
      });
    }
    return '';
  }

  const ipv6 = normalizeIpv6(trimmed);
  if (ipv6) return ipv6;
  if (isIpv4(trimmed) || isHostname(trimmed)) return trimmed;

  throw new NetworkCommandError(`${fieldLabel}格式无效`, {
    field,
    fieldLabel,
    hint: '仅支持域名、IPv4 或 IPv6 地址，不要包含空格、引号或 shell 符号。',
  });
}

function validatePort(value: number, field: NetworkCommandField, fieldLabel: string): number {
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new NetworkCommandError(`${fieldLabel}必须是 1-65535 的整数`, {
      field,
      fieldLabel,
      hint: '请输入有效端口，例如 443 或 22。',
    });
  }
  return value;
}

function validateInteger(
  value: number,
  min: number,
  max: number,
  field: NetworkCommandField,
  fieldLabel: string,
): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new NetworkCommandError(`${fieldLabel}必须是 ${min}-${max} 的整数`, {
      field,
      fieldLabel,
    });
  }
  return value;
}

function pingCommand(
  platform: NetworkPlatform,
  host: string,
  count: number,
  timeoutSeconds: number,
  ipv6: boolean,
): string {
  if (platform === 'windows') {
    return `ping ${ipv6 ? '-6 ' : ''}-n ${count} -w ${timeoutSeconds * 1000} ${host}`;
  }
  if (platform === 'linux') {
    return `ping ${ipv6 ? '-6 ' : ''}-c ${count} -W ${timeoutSeconds} ${host}`;
  }
  return `${ipv6 ? 'ping6' : 'ping'} -c ${count} -W ${timeoutSeconds * 1000} ${host}`;
}

function tcpCommand(
  platform: NetworkPlatform,
  host: string,
  port: number,
  timeoutSeconds: number,
  ipv6: boolean,
): string {
  if (platform === 'windows') {
    return `Test-NetConnection -ComputerName ${host} -Port ${port}`;
  }
  return `nc ${ipv6 ? '-6 ' : ''}-vz -w ${timeoutSeconds} ${host} ${port}`;
}

function traceCommand(
  platform: NetworkPlatform,
  host: string,
  timeoutSeconds: number,
  ipv6: boolean,
): string {
  if (platform === 'windows') {
    return `tracert ${ipv6 ? '-6 ' : ''}-d -h 30 -w ${timeoutSeconds * 1000} ${host}`;
  }
  if (platform === 'linux') {
    return `traceroute ${ipv6 ? '-6 ' : ''}-n -m 30 -w ${timeoutSeconds} ${host}`;
  }
  return `${ipv6 ? 'traceroute6' : 'traceroute'} -n -m 30 -w ${timeoutSeconds} ${host}`;
}

function buildDirectionCommands(
  direction: 'outbound' | 'return',
  platform: NetworkPlatform,
  host: string,
  port: number,
  count: number,
  timeoutSeconds: number,
  ipv6: boolean,
): NetworkCommand[] {
  const source = direction === 'outbound' ? '本机' : '目标端';
  const target = direction === 'outbound' ? '目标' : '本机';
  const pathLabel = direction === 'outbound' ? '去程' : '回程';
  const tcpTool = platform === 'windows' ? 'Test-NetConnection' : 'nc';
  const traceTool = platform === 'windows' ? 'tracert' : platform === 'linux' ? 'traceroute' : ipv6 ? 'traceroute6' : 'traceroute';
  const returnTcpNote = direction === 'return' ? ' 回程 TCP 需要本机端口可从公网访问。' : '';

  const commands: NetworkCommand[] = [
    {
      id: `${direction}-ping`,
      kind: 'ping',
      label: 'Ping 连通性',
      description: `在${source}执行，向${target}发送 ICMP 探测，观察延迟与丢包。`,
      command: pingCommand(platform, host, count, timeoutSeconds, ipv6),
    },
    {
      id: `${direction}-tcp`,
      kind: 'tcp',
      label: 'TCP Ping',
      description: `在${source}执行，使用 ${tcpTool} 测试到${target} ${port} 端口的 TCP 建连。${returnTcpNote}`,
      command: tcpCommand(platform, host, port, timeoutSeconds, ipv6),
    },
    {
      id: `${direction}-trace`,
      kind: 'trace',
      label: '路由追踪',
      description: `在${source}执行，使用 ${traceTool} 查看${pathLabel}经过的路由节点。`,
      command: traceCommand(platform, host, timeoutSeconds, ipv6),
    },
  ];

  if (platform === 'linux') {
    commands[2] = {
      ...commands[2],
      optionalLabel: 'Linux 可选 MTR',
      optionalCommand: `mtr ${ipv6 ? '-6 ' : ''}-n -r -c ${count} ${host}`,
    };
  }

  return commands;
}

export function generateNetworkCommands(input: NetworkCommandInput): NetworkCommandPlan {
  const targetHost = validateHost(input.targetHost, 'targetHost', '目标主机', true);
  const targetPort = validatePort(input.targetPort, 'targetPort', '目标端口');
  const count = validateInteger(input.count, 1, 20, 'count', '探测次数');
  const timeoutSeconds = validateInteger(input.timeoutSeconds, 1, 30, 'timeoutSeconds', '超时时间');
  const localHost = validateHost(input.localHost, 'localHost', '本机公网地址', false);
  const localPort = localHost ? validatePort(input.localPort, 'localPort', '回程端口') : input.localPort;

  const outbound = buildDirectionCommands(
    'outbound',
    input.localPlatform,
    targetHost,
    targetPort,
    count,
    timeoutSeconds,
    targetHost.includes(':'),
  );

  const returnCommands = localHost
    ? buildDirectionCommands(
        'return',
        input.targetPlatform,
        localHost,
        localPort,
        count,
        timeoutSeconds,
        localHost.includes(':'),
      )
    : [];

  return {
    outbound,
    return: returnCommands,
    hasReturnTarget: Boolean(localHost),
  };
}