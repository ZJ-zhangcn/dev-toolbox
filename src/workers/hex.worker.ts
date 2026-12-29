import { serializeError } from '../lib/errors';
import {
  decodeHexInput,
  encodeTextInput,
  visualizeControlCharacters,
} from '../tools/hex/encodingTransform';
import type { HexWorkerRequest, ToolWorkerResponse } from './protocol';

self.onmessage = (event: MessageEvent<HexWorkerRequest>) => {
  const request = event.data;
  try {
    if (request.action === 'encode') {
      const output = encodeTextInput(request.input, request.charset, {
        uppercase: request.uppercase,
        separator: request.separator,
      });
      const response: ToolWorkerResponse = { id: request.id, ok: true, output };
      self.postMessage(response);
      return;
    }

    const result = decodeHexInput(request.input, request.charset);
    const displayOutput =
      result.controlCharacterCount > 0 ? visualizeControlCharacters(result.text) : result.text;
    const response: ToolWorkerResponse = {
      id: request.id,
      ok: true,
      output: displayOutput,
      copyOutput: result.text,
      meta: {
        bomRemoved: result.bomRemoved,
        controlCharacterCount: result.controlCharacterCount,
        byteLength: result.byteLength,
      },
    };
    self.postMessage(response);
  } catch (error) {
    const response: ToolWorkerResponse = { id: request.id, ok: false, error: serializeError(error) };
    self.postMessage(response);
  }
};
