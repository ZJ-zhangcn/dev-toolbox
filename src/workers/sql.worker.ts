import { serializeError } from '../lib/errors';
import { formatSqlText, minifySql } from '../tools/sql/sqlTransform';
import type { SqlWorkerRequest, ToolWorkerResponse } from './protocol';

self.onmessage = (event: MessageEvent<SqlWorkerRequest>) => {
  const request = event.data;
  try {
    const output =
      request.action === 'format'
        ? formatSqlText(request.input, {
            dialect: request.dialect,
            indent: request.indent,
            keywordCase: request.keywordCase,
          })
        : minifySql(request.input, {
            dialect: request.dialect,
            removeComments: request.removeComments,
          });

    const response: ToolWorkerResponse = { id: request.id, ok: true, output };
    self.postMessage(response);
  } catch (error) {
    const response: ToolWorkerResponse = { id: request.id, ok: false, error: serializeError(error) };
    self.postMessage(response);
  }
};
