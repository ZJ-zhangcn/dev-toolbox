import { serializeError } from '../lib/errors';
import { formatJson, minifyJson, validateJson } from '../tools/json/jsonTransform';
import type { JsonWorkerRequest, ToolWorkerResponse } from './protocol';

self.onmessage = (event: MessageEvent<JsonWorkerRequest>) => {
  const request = event.data;
  try {
    let output: string;
    if (request.action === 'format') output = formatJson(request.input, request.indent);
    else if (request.action === 'minify') output = minifyJson(request.input);
    else {
      validateJson(request.input);
      output = request.input;
    }

    const response: ToolWorkerResponse = { id: request.id, ok: true, output };
    self.postMessage(response);
  } catch (error) {
    const response: ToolWorkerResponse = { id: request.id, ok: false, error: serializeError(error) };
    self.postMessage(response);
  }
};
