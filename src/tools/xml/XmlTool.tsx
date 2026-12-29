import { useState } from 'react';
import { ListMinus, ShieldCheck, WandSparkles } from 'lucide-react';
import { Button, SegmentedControl, SwitchField } from '../../components/Controls';
import { ToolHeader, Workbench } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import { useToolTask } from '../../hooks/useToolTask';
import type { XmlWorkerRequest } from '../../workers/protocol';

const createXmlWorker = () =>
  new Worker(new URL('../../workers/xml.worker.ts', import.meta.url), { type: 'module' });

const sampleXml = `<?xml version="1.0" encoding="UTF-8"?><order id="ORD-2026-0042" status="ready"><customer vip="true"><name>林默</name><email>lin.mo@example.com</email></customer><items><item sku="KB-01" qty="2"><name>机械键盘</name><price currency="CNY">699.00</price></item><item sku="MN-02" qty="1"><name>显示器</name><price currency="CNY">1899.00</price></item></items><!-- 加急订单 --><note><![CDATA[请在工作日 18:00 前送达]]></note></order>`;

function isIndent(value: unknown): value is 2 | 4 {
  return value === 2 || value === 4;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export default function XmlTool() {
  const [input, setInput] = useState('');
  const [indent, setIndent] = usePersistentPreference('dev-toolbox:xml-indent', 2, isIndent);
  const [removeComments, setRemoveComments] = usePersistentPreference(
    'dev-toolbox:xml-remove-comments',
    true,
    isBoolean,
  );
  const [pendingAction, setPendingAction] = useState<'format' | 'minify'>();
  const task = useToolTask<XmlWorkerRequest>(createXmlWorker);

  const runAction = async (action: 'format' | 'minify') => {
    setPendingAction(action);
    await task.execute({
      kind: 'xml',
      action,
      input,
      indent,
      removeComments,
    });
    setPendingAction(undefined);
  };

  const loadExample = () => {
    setInput(sampleXml);
    task.clear();
  };

  return (
    <>
      <ToolHeader
        eyebrow="数据工作台"
        title="XML 工作台"
        description="严格校验、格式化与安全压缩。保留文本、CDATA、处理指令和 DOCTYPE。"
        accepts="XML 文档"
        produces="格式化或压缩结果"
      />
      <Workbench
        inputValue={input}
        outputValue={task.output}
        inputLanguage="xml"
        outputLanguage="xml"
        inputLabel="原始 XML"
        outputLabel="处理结果"
        inputPlaceholder="粘贴 XML，或载入示例开始…"
        outputPlaceholder="格式化或压缩后的 XML 会显示在这里"
        status={task.status}
        error={task.error}
        options={
          <>
            <div className="option-group">
              <span className="option-label">缩进</span>
              <SegmentedControl
                label="XML 缩进"
                value={String(indent) as '2' | '4'}
                options={[
                  { value: '2', label: '2 空格' },
                  { value: '4', label: '4 空格' },
                ]}
                onChange={(value) => {
                  setIndent(Number(value) as 2 | 4);
                  task.invalidate();
                }}
              />
            </div>
            <SwitchField
              label="压缩时移除注释"
              checked={removeComments}
              onChange={(checked) => {
                setRemoveComments(checked);
                task.invalidate();
              }}
              hint="DOCTYPE、CDATA 与处理指令始终保留"
            />
            <span className="option-note">
              <ShieldCheck className="icon" aria-hidden="true" />
              保护文本与 CDATA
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
              压缩 XML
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
              格式化 XML
            </Button>
          </>
        }
        onPrimaryAction={() => void runAction('format')}
        primaryActionDisabled={!input.trim() || (task.status === 'running' && pendingAction === 'format')}
        onInputChange={(value) => {
          setInput(value);
          task.invalidate();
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
