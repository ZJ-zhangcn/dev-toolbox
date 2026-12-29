export interface ErrorLocation {
  offset?: number;
  line?: number;
  column?: number;
}

export interface ErrorAction {
  kind: 'charset';
  value: string;
  label: string;
}

export interface ErrorDetails {
  hint?: string;
  action?: ErrorAction;
}

export class TransformError extends Error {
  readonly offset?: number;
  readonly line?: number;
  readonly column?: number;
  readonly hint?: string;
  readonly action?: ErrorAction;

  constructor(message: string, location: ErrorLocation = {}, details: ErrorDetails = {}) {
    super(message);
    this.name = 'TransformError';
    this.offset = location.offset;
    this.line = location.line;
    this.column = location.column;
    this.hint = details.hint;
    this.action = details.action;
  }
}

export interface SerializedError {
  message: string;
  offset?: number;
  line?: number;
  column?: number;
  hint?: string;
  action?: ErrorAction;
}

export function serializeError(error: unknown): SerializedError {
  if (error instanceof TransformError) {
    return {
      message: error.message,
      offset: error.offset,
      line: error.line,
      column: error.column,
      hint: error.hint,
      action: error.action,
    };
  }

  return {
    message: error instanceof Error ? error.message : '发生未知错误',
  };
}
