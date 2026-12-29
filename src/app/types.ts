import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ToolId = 'json' | 'sql' | 'xml' | 'hex';

export interface ToolDefinition {
  id: ToolId;
  path: `#/${ToolId}`;
  category: '数据' | '编码';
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
