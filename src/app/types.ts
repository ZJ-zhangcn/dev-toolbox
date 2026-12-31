import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ToolId = 'json' | 'sql' | 'xml' | 'hex' | 'network' | 'cron';

export interface ToolDefinition {
  id: ToolId;
  path: `#/${ToolId}`;
  category: '数据' | '编码' | '网络' | '时间';
  title: string;
  description: string;
  keywords: string[];
  aliases: string[];
  accepts: string;
  produces: string;
  navLabel: string;
  navHint: string;
  icon: LucideIcon;
  loader: () => Promise<{ default: ComponentType }>;
}

export type TaskStatus = 'idle' | 'running' | 'success' | 'error' | 'stale';
