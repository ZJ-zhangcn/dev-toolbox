import { useState } from 'react';
import { ListMinus, ShieldCheck, WandSparkles } from 'lucide-react';
import { Button, SegmentedControl, SelectField, SwitchField } from '../../components/Controls';
import { ToolHeader, Workbench } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import { useToolTask } from '../../hooks/useToolTask';
import type { SqlKeywordCase, SqlDialect } from './sqlTransform';
import type { SqlWorkerRequest } from '../../workers/protocol';

const createSqlWorker = () =>
  new Worker(new URL('../../workers/sql.worker.ts', import.meta.url), { type: 'module' });

const sampleSql = `-- 最近 30 天活跃用户的订单统计
select
  u.id,
  u.name,
  count(o.id) as order_count,
  sum(o.total) as revenue
from users u
left join orders o on o.user_id = u.id and o.created_at >= now() - interval '30 days'
where u.active = true
group by u.id, u.name
order by revenue desc;`;

function isDialect(value: unknown): value is SqlDialect {
  return value === 'mysql' || value === 'postgresql' || value === 'standard';
}
function isIndent(value: unknown): value is 2 | 4 {
  return value === 2 || value === 4;
}
function isKeywordCase(value: unknown): value is SqlKeywordCase {
  return value === 'upper' || value === 'lower' || value === 'preserve';
}
function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export default function SqlTool() {
  const [input, setInput] = useState('');
  const [dialect, setDialect] = usePersistentPreference<SqlDialect>('dev-toolbox:sql-dialect', 'mysql', isDialect);
  const [indent, setIndent] = usePersistentPreference('dev-toolbox:sql-indent', 2, isIndent);
  const [keywordCase, setKeywordCase] = usePersistentPreference<SqlKeywordCase>(
    'dev-toolbox:sql-keyword-case',
    'upper',
    isKeywordCase,
  );
  const [removeComments, setRemoveComments] = usePersistentPreference(
    'dev-toolbox:sql-remove-comments',
    true,
    isBoolean,
  );
  const [pendingAction, setPendingAction] = useState<'format' | 'minify'>();
  const task = useToolTask<SqlWorkerRequest>(createSqlWorker);

  const invalidate = () => task.invalidate();

  const runAction = async (action: 'format' | 'minify') => {
    setPendingAction(action);
    await task.execute({
      kind: 'sql',
      action,
      input,
      dialect,
      indent,
      keywordCase,
      removeComments,
    });
    setPendingAction(undefined);
  };

  const loadExample = () => {
    setInput(sampleSql);
    task.clear();
  };

  return (
    <>
      <ToolHeader
        eyebrow="数据库工作台"
        title="SQL 工作台"
        description="按数据库方言美化或压缩脚本。字符串、引号标识符、执行提示和 dollar-quoted 内容不会被误处理。"
        accepts="SQL 脚本"
        produces="格式化或压缩 SQL"
      />
      <Workbench
        inputValue={input}
        outputValue={task.output}
        inputLanguage="sql"
        outputLanguage="sql"
        sqlDialect={dialect}
        inputLabel="原始 SQL"
        outputLabel="处理结果"
        inputPlaceholder="粘贴 SQL，或载入示例开始…"
        outputPlaceholder="格式化或压缩后的 SQL 会显示在这里"
        status={task.status}
        error={task.error}
        options={
          <>
            <SelectField
              label="SQL 方言"
              value={dialect}
              onChange={(event) => {
                setDialect(event.target.value as SqlDialect);
                invalidate();
              }}
            >
              <option value="mysql">MySQL</option>
              <option value="postgresql">PostgreSQL</option>
              <option value="standard">通用 SQL</option>
            </SelectField>
            <div className="option-group">
              <span className="option-label">缩进</span>
              <SegmentedControl
                label="SQL 缩进"
                compact
                value={String(indent) as '2' | '4'}
                options={[
                  { value: '2', label: '2' },
                  { value: '4', label: '4' },
                ]}
                onChange={(value) => {
                  setIndent(Number(value) as 2 | 4);
                  invalidate();
                }}
              />
            </div>
            <SelectField
              label="关键字"
              value={keywordCase}
              onChange={(event) => {
                setKeywordCase(event.target.value as SqlKeywordCase);
                invalidate();
              }}
            >
              <option value="upper">大写</option>
              <option value="lower">小写</option>
              <option value="preserve">保持原样</option>
            </SelectField>
            <SwitchField
              label="压缩时移除普通注释"
              checked={removeComments}
              onChange={(checked) => {
                setRemoveComments(checked);
                invalidate();
              }}
              hint="优化器提示与 MySQL 可执行注释始终保留"
            />
            <span className="option-note option-note--wide">
              <ShieldCheck className="icon" aria-hidden="true" />
              保护提示与可执行注释
            </span>
          </>
        }
        actions={
          <>
            <Button
              variant="secondary"
              icon={<ListMinus className="icon" />}
              disabled={!input.trim()}
              loading={task.status === 'running' && pendingAction === 'minify'}
              onClick={() => void runAction('minify')}
            >
              压缩 SQL
            </Button>
            <Button
              variant="primary"
              icon={<WandSparkles className="icon" />}
              disabled={!input.trim()}
              loading={task.status === 'running' && pendingAction === 'format'}
              aria-keyshortcuts="Control+Enter Meta+Enter"
              title="快捷键：Ctrl / Cmd + Enter"
              onClick={() => void runAction('format')}
            >
              格式化 SQL
            </Button>
          </>
        }
        onPrimaryAction={() => void runAction('format')}
        primaryActionDisabled={!input.trim() || (task.status === 'running' && pendingAction === 'format')}
        onInputChange={(value) => {
          setInput(value);
          invalidate();
        }}
        onClearInput={() => {
          setInput('');
          task.clear();
        }}
        onClearOutput={task.clear}
        onLoadExample={loadExample}
        onCancel={task.cancel}
      />
    </>
  );
}
