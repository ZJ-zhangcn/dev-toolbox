import { useCallback, useRef, useState } from 'react';
import { useWorkerTask } from './useWorkerTask';
import type { SerializedError } from '../lib/errors';
import type { WorkerRequestBase } from '../workers/protocol';
import type { TaskStatus } from '../app/types';

interface TaskMeta {
  bomRemoved?: boolean;
  controlCharacterCount?: number;
  byteLength?: number;
}

export function useToolTask<TRequest extends WorkerRequestBase>(createWorker: () => Worker) {
  const workerTask = useWorkerTask<TRequest>(createWorker);
  const [status, setStatus] = useState<TaskStatus>('idle');
  const [output, setOutput] = useState('');
  const [copyValue, setCopyValue] = useState<string>();
  const [error, setError] = useState<SerializedError>();
  const [meta, setMeta] = useState<TaskMeta>();
  const outputRef = useRef('');
  const statusRef = useRef<TaskStatus>('idle');

  const updateOutput = (next: string) => {
    outputRef.current = next;
    setOutput(next);
  };

  const updateStatus = (next: TaskStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const cancel = useCallback(() => {
    workerTask.cancel();
    updateStatus(outputRef.current ? 'stale' : 'idle');
  }, [workerTask]);

  const invalidate = useCallback(() => {
    workerTask.cancel();
    if (outputRef.current) {
      updateStatus('stale');
    } else if (statusRef.current === 'running') {
      updateStatus('idle');
    }
  }, [workerTask]);

  const execute = useCallback(
    async (payload: Omit<TRequest, 'id'>) => {
      setError(undefined);
      setMeta(undefined);
      setCopyValue(undefined);
      updateStatus('running');

      try {
        const result = await workerTask.run(payload);
        if (result.ok) {
          updateOutput(result.output ?? '');
          setCopyValue(result.copyOutput);
          setMeta(result.meta);
          updateStatus('success');
        } else {
          updateOutput('');
          setCopyValue(undefined);
          setError(result.error);
          updateStatus('error');
        }
      } catch (reason) {
        if (reason instanceof Error && reason.name === 'TaskAbortedError') return;
        updateOutput('');
        setCopyValue(undefined);
        setError({ message: reason instanceof Error ? reason.message : '转换任务执行失败' });
        updateStatus('error');
      }
    },
    [workerTask],
  );

  const clear = useCallback(() => {
    workerTask.cancel();
    updateOutput('');
    setError(undefined);
    setMeta(undefined);
    setCopyValue(undefined);
    updateStatus('idle');
  }, [workerTask]);

  return { status, output, copyValue, error, meta, execute, invalidate, cancel, clear };
}
