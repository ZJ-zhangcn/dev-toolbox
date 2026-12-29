import { useState } from 'react';
import { Braces, ListMinus, ShieldCheck, WandSparkles } from 'lucide-react';
import { Button, SegmentedControl } from '../../components/Controls';
import { ToolHeader, Workbench } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import { useToolTask } from '../../hooks/useToolTask';
import type { JsonWorkerRequest } from '../../workers/protocol';

const createJsonWorker = () =>
  new Worker(new URL('../../workers/json.worker.ts', import.meta.url), { type: 'module' });

const sampleJson =
  '{"orderId":900719925474099312345,"status":"ready","customer":{"name":"林默","vip":true},"items":[{"name":"机械键盘","qty":2},{"name":"显示器","qty":1}],"note":"Hello\\nWorld"}';

function isIndent(value: unknown): value is 2 | 4 {
  return value === 2 || value === 4;
}

export default function JsonTool() {
  const [input, setInput] = useState('');
  const [indent, setIndent] = usePersistentPreference('dev-toolbox:json-indent', 2, isIndent);
  const [pendingAction, setPendingAction] = useState<'format' | 'minify' | 'validate'>();
  const task = useToolTask<JsonWorkerRequest>(createJsonWorker);

  const runAction = async (action: 'format' | 'minify' | 'validate') => {
    setPendingAction(action);
    await task.execute({ kind: 'json', action, input, indent });
    setPendingAction(undefined);
  };

  const changeInput = (value: string) => {
    setInput(value);
    task.invalidate();
  };

  const changeIndent = (value: 2 | 4) => {
    setIndent(value);
    task.invalidate();
  };

  const loadExample = () => {
    setInput(sampleJson);
    task.clear();
  };

  return (
    <>
      <ToolHeader
        eyebrow="数据工作台"
        title="JSON 工作台"
        description="严格校验、精确格式化与安全压缩。数字、重复键和转义写法都保持原样。"
        accepts="JSON 文本"
        produces="格式化或压缩结果"
      />
      <Workbench
        inputValue={input}
        outputValue={task.output}
        inputLanguage="json"
        outputLanguage="json"
        inputLabel="原始 JSON"
        outputLabel="处理结果"
        inputPlaceholder="粘贴 JSON，或载入示例开始…"
        outputPlaceholder="处理后的 JSON 会显示在这里"
        status={task.status}
        error={task.error}
        options={
          <>
            <div className="option-group">
              <span className="option-label">缩进</span>
              <SegmentedControl
                label="JSON 缩进"
                value={String(indent) as '2' | '4'}
                options={[
                  { value: '2', label: '2 空格' },
                  { value: '4', label: '4 空格' },
                ]}
                onChange={(value) => changeIndent(Number(value) as 2 | 4)}
              />
            </div>
            <span className="option-note">
              <ShieldCheck className="icon" aria-hidden="true" />
              保留原始数字精度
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
              压缩
            </Button>
            <Button
              variant="secondary"
              icon={<Braces className="icon" />}
              disabled={!input.trim()}
              loading={task.status === 'running' && pendingAction === 'validate'}
              onClick={() => void runAction('validate')}
            >
              仅校验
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
              格式化 JSON
            </Button>
          </>
        }
        onPrimaryAction={() => void runAction('format')}
        primaryActionDisabled={!input.trim() || (task.status === 'running' && pendingAction === 'format')}
        onInputChange={changeInput}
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
