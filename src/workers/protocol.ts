import type { SerializedError } from '../lib/errors';
import type { SqlDialect, SqlKeywordCase } from '../tools/sql/sqlTransform';
import type { HexSeparator, TextCharset } from '../tools/hex/encodingTransform';

export interface WorkerRequestBase {
  id: number;
}

export interface WorkerResponseBase {
  id: number;
}

export interface WorkerMeta {
  bomRemoved?: boolean;
  controlCharacterCount?: number;
  byteLength?: number;
}

export interface JsonWorkerRequest extends WorkerRequestBase {
  kind: 'json';
  action: 'format' | 'minify' | 'validate';
  input: string;
  indent: 2 | 4;
}

export interface SqlWorkerRequest extends WorkerRequestBase {
  kind: 'sql';
  action: 'format' | 'minify';
  input: string;
  dialect: SqlDialect;
  indent: 2 | 4;
  keywordCase: SqlKeywordCase;
  removeComments: boolean;
}

export interface XmlWorkerRequest extends WorkerRequestBase {
  kind: 'xml';
  action: 'format' | 'minify';
  input: string;
  indent: 2 | 4;
  removeComments: boolean;
}

export interface HexWorkerRequest extends WorkerRequestBase {
  kind: 'hex';
  action: 'decode' | 'encode';
  input: string;
  charset: TextCharset;
  uppercase: boolean;
  separator: HexSeparator;
}

export type ToolWorkerRequest = JsonWorkerRequest | SqlWorkerRequest | XmlWorkerRequest | HexWorkerRequest;

export interface WorkerSuccess extends WorkerResponseBase {
  ok: true;
  output: string;
  copyOutput?: string;
  meta?: WorkerMeta;
}

export interface WorkerFailure extends WorkerResponseBase {
  ok: false;
  error: SerializedError;
}

export type ToolWorkerResponse = WorkerSuccess | WorkerFailure;
