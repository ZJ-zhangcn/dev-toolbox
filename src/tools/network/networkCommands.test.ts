import { describe, expect, it } from 'vitest';
import {
  NetworkCommandError,
  generateNetworkCommands,
  networkPlatformLabel,
  parseEndpointInput,
  type NetworkCommandInput,
} from './networkCommands';

function input(overrides: Partial<NetworkCommandInput> = {}): NetworkCommandInput {
  return {
    targetHost: 'example.com',
    targetPort: 443,
    localHost: '203.0.113.10',
    localPort: 22,
    count: 4,
    timeoutSeconds: 5,
    localPlatform: 'windows',
    targetPlatform: 'linux',
    ...overrides,
  };
}

describe('generateNetworkCommands', () => {
  it('generates Windows outbound commands', () => {
    const plan = generateNetworkCommands(input());

    expect(plan.outbound.map((command) => command.command)).toEqual([
      'ping -n 4 -w 5000 example.com',
      'Test-NetConnection -ComputerName example.com -Port 443',
      'tracert -d -h 30 -w 5000 example.com',
    ]);
  });

  it('generates Linux return commands and an optional MTR command', () => {
    const plan = generateNetworkCommands(input());

    expect(plan.return.map((command) => command.command)).toEqual([
      'ping -c 4 -W 5 203.0.113.10',
      'nc -vz -w 5 203.0.113.10 22',
      'traceroute -n -m 30 -w 5 203.0.113.10',
    ]);
    expect(plan.return[2].optionalLabel).toBe('Linux 可选 MTR');
    expect(plan.return[2].optionalCommand).toBe('mtr -n -r -c 4 203.0.113.10');
  });

  it('generates macOS commands with millisecond ping timeouts', () => {
    const plan = generateNetworkCommands(
      input({ localPlatform: 'macos', targetPlatform: 'macos', localHost: 'example.net' }),
    );

    expect(plan.outbound[0].command).toBe('ping -c 4 -W 5000 example.com');
    expect(plan.outbound[1].command).toBe('nc -vz -w 5 example.com 443');
    expect(plan.outbound[2].command).toBe('traceroute -n -m 30 -w 5 example.com');
    expect(plan.return[2].command).toBe('traceroute -n -m 30 -w 5 example.net');
  });

  it('handles IPv6 addresses with platform-specific flags', () => {
    const plan = generateNetworkCommands(
      input({
        targetHost: '2001:db8::1',
        localHost: '2001:db8::2',
        targetPlatform: 'linux',
      }),
    );

    expect(plan.outbound[0].command).toBe('ping -6 -n 4 -w 5000 2001:db8::1');
    expect(plan.outbound[1].command).toBe('Test-NetConnection -ComputerName 2001:db8::1 -Port 443');
    expect(plan.return[0].command).toBe('ping -6 -c 4 -W 5 2001:db8::2');
    expect(plan.return[1].command).toBe('nc -6 -vz -w 5 2001:db8::2 22');
  });

  it('keeps outbound commands when no return target is provided', () => {
    const plan = generateNetworkCommands(input({ localHost: '' }));

    expect(plan.hasReturnTarget).toBe(false);
    expect(plan.outbound).toHaveLength(3);
    expect(plan.return).toEqual([]);
  });

  it('rejects unsafe hosts, invalid ports, and invalid limits', () => {
    expect(() => generateNetworkCommands(input({ targetHost: 'example.com; rm -rf /' }))).toThrow(
      NetworkCommandError,
    );
    expect(() => generateNetworkCommands(input({ targetHost: '999.999.999.999' }))).toThrow(
      '目标主机格式无效',
    );
    expect(() => generateNetworkCommands(input({ targetHost: '' }))).toThrow('请输入目标主机');
    expect(() => generateNetworkCommands(input({ targetPort: 0 }))).toThrow('目标端口必须是 1-65535 的整数');
    expect(() => generateNetworkCommands(input({ localPort: 65536 }))).toThrow('回程端口必须是 1-65535 的整数');
    expect(() => generateNetworkCommands(input({ count: 21 }))).toThrow('探测次数必须是 1-20 的整数');
    expect(() => generateNetworkCommands(input({ timeoutSeconds: 0 }))).toThrow('超时时间必须是 1-30 的整数');
  });

  it('returns readable platform labels', () => {
    expect(networkPlatformLabel('windows')).toBe('Windows');
    expect(networkPlatformLabel('linux')).toBe('Linux');
    expect(networkPlatformLabel('macos')).toBe('macOS');
  });

  it('parses host:port input for node directory links', () => {
    expect(parseEndpointInput('he-ct-v4.ip.zstaticcdn.com:80')).toEqual({
      host: 'he-ct-v4.ip.zstaticcdn.com',
      port: '80',
    });
    expect(parseEndpointInput('[2001:db8::1]:443')).toEqual({ host: '2001:db8::1', port: '443' });
    expect(parseEndpointInput('2001:db8::1')).toEqual({ host: '2001:db8::1' });
    expect(parseEndpointInput(' example.com ')).toEqual({ host: 'example.com' });
  });
});