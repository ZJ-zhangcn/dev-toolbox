import { Binary, Braces, CalendarClock, CodeXml, Database, Network } from 'lucide-react';
import type { ToolDefinition, ToolId } from './types';

export const tools: ToolDefinition[] = [
  {
    id: 'json',
    path: '#/json',
    category: '数据',
    title: 'JSON 工作台',
    description: '严格校验、格式化与压缩，完整保留原始数字和重复键。',
    keywords: ['json', '格式化', '压缩', '校验', 'beautify', 'minify', 'validate'],
    aliases: ['json格式化', 'json压缩', 'json校验', 'js', 'geshihua', 'yasuo'],
    accepts: 'JSON 文本',
    produces: '格式化或压缩结果',
    navLabel: 'JSON',
    navHint: '格式化 · 压缩 · 校验',
    icon: Braces,
    loader: () => import('../tools/json/JsonTool'),
  },
  {
    id: 'sql',
    path: '#/sql',
    category: '数据',
    title: 'SQL 工作台',
    description: '按方言美化或安全压缩 SQL，保护字符串、标识符与提示注释。',
    keywords: ['sql', 'mysql', 'postgresql', 'postgres', '格式化', '压缩', 'minify'],
    aliases: ['sql格式化', 'sql美化', 'sql压缩', '数据库', 'shujuku', 'geshihua'],
    accepts: 'SQL 脚本',
    produces: '格式化或压缩 SQL',
    navLabel: 'SQL',
    navHint: '方言格式化 · 安全压缩',
    icon: Database,
    loader: () => import('../tools/sql/SqlTool'),
  },
  {
    id: 'xml',
    path: '#/xml',
    category: '数据',
    title: 'XML 工作台',
    description: '严格校验、格式化与安全压缩，保留文本、CDATA、处理指令和 DOCTYPE。',
    keywords: ['xml', '格式化', '压缩', '美化', '校验', 'beautify', 'minify', 'validate'],
    aliases: ['xml格式化', 'xml压缩', 'xml美化', 'xml校验', '可扩展标记语言', '标记语言', 'geshihua', 'yasuo'],
    accepts: 'XML 文档',
    produces: '格式化或压缩结果',
    navLabel: 'XML',
    navHint: '格式化 · 压缩 · 校验',
    icon: CodeXml,
    loader: () => import('../tools/xml/XmlTool'),
  },
  {
    id: 'hex',
    path: '#/hex',
    category: '编码',
    title: 'Hex 与字符编码',
    description: '在文本与字节之间双向转换，支持 UTF-8、GBK 和 GB18030。',
    keywords: ['hex', 'gbk', 'gb18030', 'utf-8', 'utf8', '编码', '解码', '十六进制', '乱码'],
    aliases: ['hex转gbk', 'gbk转hex', '十六进制转换', '编码转换', 'bianma', 'shiliujinzhi'],
    accepts: 'Hex 字节或文本',
    produces: '文本或 Hex 字节',
    navLabel: 'Hex / 编码',
    navHint: 'Hex · GBK · GB18030',
    icon: Binary,
    loader: () => import('../tools/hex/HexTool'),
  },
  {
    id: 'network',
    path: '#/network',
    category: '网络',
    title: '网络诊断',
    description: '生成 Ping、TCP Ping 与路由追踪命令，分别覆盖去程和回程测试。',
    keywords: ['ping', 'tcping', 'tcp ping', 'tracert', 'traceroute', 'mtr', '网络', '诊断', '连通性', '延迟', '丢包', '端口', '去程', '回程'],
    aliases: ['网络诊断', 'ping测试', 'tcp ping', 'tcping', '端口检测', '路由追踪', 'tracert', 'traceroute', 'mtr', '去程', '回程', 'wangluo', 'qutong', 'huicheng'],
    accepts: '目标地址、端口与本机公网地址',
    produces: '去程与回程测试命令',
    navLabel: '网络',
    navHint: 'Ping · TCP · 去程/回程',
    icon: Network,
    loader: () => import('../tools/network/NetworkTool'),
  },
  {
    id: 'cron',
    path: '#/cron',
    category: '时间',
    title: 'Cron 表达式',
    description: '解析标准 Cron 表达式，生成自然语言说明与未来执行时间。支持 5 字段和 6 字段。',
    keywords: ['cron', 'crontab', 'corn', '定时', '定时任务', '调度', 'schedule', '表达式', '时间'],
    aliases: ['cron表达式', 'corn表达式', 'crontab', '定时任务', 'cron解析', 'cron生成', 'shijian', 'dingren'],
    accepts: 'Cron 表达式',
    produces: '执行说明与时间预览',
    navLabel: 'Cron',
    navHint: '解析 · 预览 · 校验',
    icon: CalendarClock,
    loader: () => import('../tools/cron/CronTool'),
  },
];

export function getTool(id: ToolId): ToolDefinition {
  return tools.find((tool) => tool.id === id) ?? tools[0];
}

export function searchTools(query: string): ToolDefinition[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return tools;

  return tools
    .map((tool) => {
      const names = [tool.title, tool.id, tool.category, tool.description, tool.navHint, ...tool.keywords, ...tool.aliases].map((value) => value.toLowerCase());
      let score = 0;
      names.forEach((name, index) => {
        if (name === normalized) score = Math.max(score, 100 - index * 0.01);
        else if (name.startsWith(normalized)) score = Math.max(score, 80 - index * 0.01);
        else if (name.includes(normalized)) score = Math.max(score, 50 - index * 0.01);
      });
      return { tool, score };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ tool }) => tool);
}
