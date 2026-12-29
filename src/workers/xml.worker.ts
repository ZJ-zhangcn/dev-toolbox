import { serializeError } from '../lib/errors';
import { formatXml, minifyXml } from '../tools/xml/xmlTransform';
import type { ToolWorkerResponse, XmlWorkerRequest } from './protocol';

self.onmessage = (event: MessageEvent<XmlWorkerRequest>) => {
  const request = event.data;
  try {
    const output =
      request.action === 'format'
        ? formatXml(request.input, request.indent)
        : minifyXml(request.input, { removeComments: request.removeComments });

    const response: ToolWorkerResponse = { id: request.id, ok: true, output };
    self.postMessage(response);
  } catch (error) {
    const response: ToolWorkerResponse = { id: request.id, ok: false, error: serializeError(error) };
    self.postMessage(response);
  }
};
