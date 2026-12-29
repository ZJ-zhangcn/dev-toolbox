export interface ErrorLocation {
  offset?: number;
  line?: number;
  column?: number;
}

export class TransformError extends Error {
  readonly offset?: number;
  readonly line?: number;
  readonly column?: number;

  constructor(message: string, location: ErrorLocation = {}) {
    super(message);
    this.name = 'TransformError';
    this.offset = location.offset;
    this.line = location.line;
    this.column = location.column;
  }
}

export interface SerializedError {
  message: string;
  offset?: number;
  line?: number;
  column?: number;
}

export function serializeError(error: unknown): SerializedError {
  if (error instanceof TransformError) {
    return {
      message: error.message,
      offset: error.offset,
      line: error.line,
      column: error.column,
    };
  }

  return {
    message: error instanceof Error ? error.message : '发生未知错误',
  };
}
