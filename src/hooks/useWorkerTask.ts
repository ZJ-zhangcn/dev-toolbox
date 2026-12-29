import { useCallback, useEffect, useRef } from 'react';
import type { SerializedError } from '../lib/errors';
import type { ToolWorkerResponse, WorkerRequestBase } from '../workers/protocol';

export interface TaskResult {
  ok: boolean;
  output?: string;
  copyOutput?: string;
  error?: SerializedError;
  meta?: {
    bomRemoved?: boolean;
    controlCharacterCount?: number;
    byteLength?: number;
  };
}

export class TaskAbortedError extends Error {
  constructor() {
    super('任务已取消');
    this.name = 'TaskAbortedError';
  }
}

export function useWorkerTask<TRequest extends WorkerRequestBase>(
  createWorker: () => Worker,
) {
  const workerRef = useRef<Worker | null>(null);
  const rejectRef = useRef<((reason: TaskAbortedError) => void) | null>(null);
  const requestIdRef = useRef(0);

  const cancel = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    if (rejectRef.current) {
      const reject = rejectRef.current;
      rejectRef.current = null;
      reject(new TaskAbortedError());
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  const run = useCallback(
    (payload: Omit<TRequest, 'id'>): Promise<TaskResult> => {
      cancel();
      const id = ++requestIdRef.current;
      const worker = createWorker();
      workerRef.current = worker;

      return new Promise<TaskResult>((resolve, reject) => {
        rejectRef.current = reject;

        worker.onmessage = (event: MessageEvent<ToolWorkerResponse>) => {
          if (event.data.id !== id || workerRef.current !== worker) return;
          worker.terminate();
          workerRef.current = null;
          rejectRef.current = null;

          if (event.data.ok) {
            resolve({ ok: true, output: event.data.output, copyOutput: event.data.copyOutput, meta: event.data.meta });
          } else {
            resolve({ ok: false, error: event.data.error });
          }
        };

        worker.onerror = (event) => {
          if (workerRef.current !== worker) return;
          worker.terminate();
          workerRef.current = null;
          rejectRef.current = null;
          resolve({ ok: false, error: { message: event.message || '转换任务执行失败' } });
        };

        worker.postMessage({ ...payload, id });
      });
    },
    [cancel, createWorker],
  );

  return { run, cancel };
}
