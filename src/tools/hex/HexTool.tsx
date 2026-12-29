import { useState } from 'react';
import { ArrowLeftRight, Binary, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, SegmentedControl, SelectField, SwitchField } from '../../components/Controls';
import { ToolHeader, Workbench } from '../../components/Workbench';
import { usePersistentPreference } from '../../hooks/usePersistentPreference';
import { useToolTask } from '../../hooks/useToolTask';
import type { HexSeparator, TextCharset } from './encodingTransform';
import type { HexWorkerRequest } from '../../workers/protocol';
import type { SerializedError } from '../../lib/errors';

const createHexWorker = () =>
  new Worker(new URL('../../workers/hex.worker.ts', import.meta.url), { type: 'module' });

type Direction = 'decode' | 'encode';

function isCharset(value: unknown): value is TextCharset {
  return value === 'utf-8' || value === 'gbk' || value === 'gb18030';
}

function charsetActionFor(
  error: SerializedError | undefined,
  isDecode: boolean,
): { value: TextCharset; label: string } | undefined {
  if (!isDecode || !error?.action || error.action.kind !== 'charset') return undefined;
  if (!isCharset(error.action.value)) return undefined;
  return { value: error.action.value, label: error.action.label };
}
function isSeparator(value: unknown): value is HexSeparator {
  return value === 'none' || value === 'space' || value === 'newline';
}
function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export default function HexTool() {
  const [direction, setDirection] = useState<Direction>('decode');
  const [input, setInput] = useState('');
  const [charset, setCharset] = usePersistentPreference<TextCharset>(
    'dev-toolbox:hex-charset',
    'gbk',
    isCharset,
  );
  const [uppercase, setUppercase] = usePersistentPreference('dev-toolbox:hex-uppercase', false, isBoolean);
  const [separator, setSeparator] = usePersistentPreference<HexSeparator>(
    'dev-toolbox:hex-separator',
    'space',
    isSeparator,
  );
  const task = useToolTask<HexWorkerRequest>(createHexWorker);
  const isDecode = direction === 'decode';

  const charsetAction = charsetActionFor(task.error, isDecode);

  const run = async () => {
    await task.execute({
      kind: 'hex',
      action: direction,
      input,
      charset,
      uppercase,
      separator,
    });
  };

  const applyCharset = (next: TextCharset) => {
    setCharset(next);
    void task.execute({
      kind: 'hex',
      action: 'decode',
      input,
      charset: next,
      uppercase,
      separator,
    });
  };

  const switchDirection = (next: Direction) => {
    setDirection(next);
    setInput('');
    task.clear();
  };

  const loadExample = () => {
    setInput(isDecode ? 'D6 D0 CE C4' : '中文编码示例');
    task.clear();
  };

  return (
    <>
      <ToolHeader
        eyebrow="编码工作台"
        title="Hex 与字符编码"
        description="以字节为单位在十六进制与文本之间转换。支持 UTF-8、GBK、GB18030，并对非法序列精确报错。"
        accepts={isDecode ? 'Hex 字节' : '文本'}
        produces={isDecode ? '指定编码文本' : 'Hex 字节'}
      />
      <Workbench
        inputValue={input}
        outputValue={task.output}
        copyValue={task.copyValue}
        inputLanguage={isDecode ? 'hex' : 'text'}
        outputLanguage={isDecode ? 'text' : 'hex'}
        inputLabel={isDecode ? 'Hex 输入' : '文本输入'}
        outputLabel={isDecode ? '解码文本' : 'Hex 输出'}
        inputPlaceholder={isDecode ? '粘贴 Hex，例如 D6 D0 CE C4…' : '输入要编码的文本…'}
        outputPlaceholder={isDecode ? '解码后的文本会显示在这里' : '转换后的 Hex 字节会显示在这里'}
        status={task.status}
        error={task.error}
        errorAction={
          charsetAction ? (
            <button
              type="button"
              className="error-strip__action"
              onClick={() => applyCharset(charsetAction.value)}
            >
              <RefreshCw className="icon" aria-hidden="true" />
              {charsetAction.label}
            </button>
          ) : undefined
        }
        meta={task.meta}
        inputLineWrapping
        outputLineWrapping
        options={
          <>
            <div className="option-group">
              <span className="option-label">方向</span>
              <SegmentedControl
                label="转换方向"
                value={direction}
                options={[
                  { value: 'decode', label: 'Hex → 文本' },
                  { value: 'encode', label: '文本 → Hex' },
                ]}
                onChange={switchDirection}
              />
            </div>
            <SelectField
              label="字符编码"
              value={charset}
              onChange={(event) => {
                setCharset(event.target.value as TextCharset);
                task.invalidate();
              }}
            >
              <option value="utf-8">UTF-8</option>
              <option value="gbk">GBK</option>
              <option value="gb18030">GB18030</option>
            </SelectField>
            {!isDecode ? (
              <>
                <SelectField
                  label="字节分隔"
                  value={separator}
                  onChange={(event) => {
                    setSeparator(event.target.value as HexSeparator);
                    task.invalidate();
                  }}
                >
                  <option value="space">空格</option>
                  <option value="none">连续</option>
                  <option value="newline">每字节换行</option>
                </SelectField>
                <SwitchField
                  label="大写 Hex"
                  checked={uppercase}
                  onChange={(checked) => {
                    setUppercase(checked);
                    task.invalidate();
                  }}
                />
              </>
            ) : (
              <span className="option-note option-note--wide">
                <ShieldCheck className="icon" aria-hidden="true" />
                自动忽略空格、换行和常见分隔符
              </span>
            )}
          </>
        }
        actions={
          <Button
            variant="primary"
            icon={isDecode ? <Binary className="icon" /> : <ArrowLeftRight className="icon" />}
            disabled={!input.trim()}
            loading={task.status === 'running'}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            title="快捷键：Ctrl / Cmd + Enter"
            onClick={() => void run()}
          >
            {isDecode ? '解码为文本' : '编码为 Hex'}
          </Button>
        }
        onPrimaryAction={() => void run()}
        primaryActionDisabled={!input.trim() || task.status === 'running'}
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
