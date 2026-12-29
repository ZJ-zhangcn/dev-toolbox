import iconv from 'iconv-lite';
import { TransformError, type ErrorAction } from '../../lib/errors';

export type TextCharset = 'utf-8' | 'gbk' | 'gb18030';
export type HexSeparator = 'none' | 'space' | 'newline';

export interface HexOutputOptions {
  uppercase?: boolean;
  separator?: HexSeparator;
}

export interface DecodeResult {
  text: string;
  byteLength: number;
  bomRemoved: boolean;
  controlCharacterCount: number;
}

const separatorPattern = /[\s,:;-]/;
const hexDigitPattern = /^[0-9a-fA-F]$/;

function errorAtChar(source: string, message: string, offset: number): TransformError {
  return new TransformError(message, { offset, column: offset + 1 });
}

export function parseHexInput(source: string): Uint8Array {
  const nibbles: number[] = [];
  const nibbleOffsets: number[] = [];
  let index = 0;
  let expectingDigitAfterPrefix = false;

  while (index < source.length) {
    const char = source[index];

    if (separatorPattern.test(char)) {
      if (expectingDigitAfterPrefix) {
        throw errorAtChar(source, '0x 前缀后缺少十六进制数字', index);
      }
      index += 1;
      continue;
    }

    if (char === '0' && (source[index + 1] === 'x' || source[index + 1] === 'X')) {
      if (expectingDigitAfterPrefix || nibbles.length % 2 !== 0) {
        throw errorAtChar(source, '0x 前缀只能出现在完整字节的边界', index);
      }
      expectingDigitAfterPrefix = true;
      index += 2;
      continue;
    }

    if (!hexDigitPattern.test(char)) {
      throw errorAtChar(source, `无法识别的十六进制字符 ${JSON.stringify(char)}`, index);
    }

    expectingDigitAfterPrefix = false;
    nibbles.push(Number.parseInt(char, 16));
    nibbleOffsets.push(index);
    index += 1;
  }

  if (expectingDigitAfterPrefix) {
    throw errorAtChar(source, '0x 前缀后缺少十六进制数字', source.length);
  }

  if (nibbles.length % 2 !== 0) {
    throw errorAtChar(source, '十六进制数字数量为奇数，无法组成完整字节', nibbleOffsets.at(-1) ?? 0);
  }

  const bytes = new Uint8Array(nibbles.length / 2);
  for (let byteIndex = 0; byteIndex < bytes.length; byteIndex += 1) {
    bytes[byteIndex] = nibbles[byteIndex * 2] * 16 + nibbles[byteIndex * 2 + 1];
  }
  return bytes;
}

export function formatHex(bytes: Uint8Array, options: HexOutputOptions = {}): string {
  const uppercase = options.uppercase ?? false;
  const separator = options.separator ?? 'space';
  const values = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  const rendered = uppercase ? values.map((value) => value.toUpperCase()) : values;
  const joiner = separator === 'space' ? ' ' : separator === 'newline' ? '\n' : '';
  return rendered.join(joiner);
}

function sequenceLength(bytes: Uint8Array, offset: number, charset: TextCharset): number {
  const first = bytes[offset];

  if (charset === 'utf-8') {
    if (first <= 0x7f) return 1;
    if (first >= 0xc2 && first <= 0xdf) return 2;
    if (first >= 0xe0 && first <= 0xef) return 3;
    if (first >= 0xf0 && first <= 0xf4) return 4;
    return 1;
  }

  if (charset === 'gbk') {
    if (first <= 0x7f || first === 0x80) return 1;
    if (first >= 0x81 && first <= 0xfe) return 2;
    return 1;
  }

  if (first <= 0x7f) return 1;
  if (first >= 0x81 && first <= 0xfe) {
    const second = bytes[offset + 1];
    if (second !== undefined && second >= 0x30 && second <= 0x39) return 4;
    return 2;
  }
  return 1;
}

function isStructurallyValid(bytes: Uint8Array, offset: number, length: number, charset: TextCharset): boolean {
  if (offset + length > bytes.length) return false;
  const first = bytes[offset];

  if (charset === 'utf-8') {
    if (length === 1) return first <= 0x7f;
    const continuation = (value: number | undefined) => value !== undefined && value >= 0x80 && value <= 0xbf;
    if (length === 2) return first >= 0xc2 && first <= 0xdf && continuation(bytes[offset + 1]);
    if (length === 3) {
      const second = bytes[offset + 1];
      const third = bytes[offset + 2];
      if (second === undefined || third === undefined || !continuation(third)) return false;
      if (first === 0xe0) return second >= 0xa0 && second <= 0xbf;
      if (first === 0xed) return second >= 0x80 && second <= 0x9f;
      return continuation(second);
    }
    const second = bytes[offset + 1];
    const third = bytes[offset + 2];
    const fourth = bytes[offset + 3];
    if (second === undefined || third === undefined || fourth === undefined) return false;
    if (!continuation(third) || !continuation(fourth)) return false;
    if (first === 0xf0) return second >= 0x90 && second <= 0xbf;
    if (first === 0xf4) return second >= 0x80 && second <= 0x8f;
    return continuation(second);
  }

  if (charset === 'gbk') {
    if (length === 1) return first <= 0x80;
    const second = bytes[offset + 1];
    return first >= 0x81 && first <= 0xfe && second >= 0x40 && second <= 0xfe && second !== 0x7f;
  }

  if (length === 1) return first <= 0x7f;
  if (length === 2) {
    const second = bytes[offset + 1];
    return first >= 0x81 && first <= 0xfe && second >= 0x40 && second <= 0xfe && second !== 0x7f;
  }
  const second = bytes[offset + 1];
  const third = bytes[offset + 2];
  const fourth = bytes[offset + 3];
  return (
    first >= 0x81 &&
    first <= 0xfe &&
    second >= 0x30 &&
    second <= 0x39 &&
    third >= 0x81 &&
    third <= 0xfe &&
    fourth >= 0x30 &&
    fourth <= 0x39
  );
}

const charsetLabels: Record<TextCharset, string> = {
  'utf-8': 'UTF-8',
  gbk: 'GBK',
  gb18030: 'GB18030',
};

const declarationScanLimit = 1024;
const xmlEncodingPattern = /<\?xml\b[^>]*?\bencoding\s*=\s*["']([A-Za-z0-9._-]+)["']/i;
const metaCharsetPattern = /<meta\b[^>]*?\bcharset\s*=\s*["']?\s*([A-Za-z0-9._-]+)/i;

interface DeclaredEncoding {
  name: string;
  source: 'xml' | 'meta';
}

interface CharsetSuggestion {
  charset: TextCharset;
  reason: 'declaration' | 'validation';
}

function decoderLabel(charset: TextCharset): string {
  return charset === 'utf-8' ? 'utf-8' : charset;
}

function charsetLabel(charset: TextCharset): string {
  return charsetLabels[charset];
}

function normalizeCharsetName(name: string): TextCharset | undefined {
  const normalized = name.trim().toLowerCase().replace(/_/g, '-');
  if (normalized === 'utf-8' || normalized === 'utf8') return 'utf-8';
  if (
    normalized === 'gbk' ||
    normalized === 'gb2312' ||
    normalized === 'gb-2312' ||
    normalized === 'cp936' ||
    normalized === 'x-gbk'
  ) {
    return 'gbk';
  }
  if (normalized === 'gb18030' || normalized === 'gb-18030') return 'gb18030';
  return undefined;
}

function detectDeclaredEncoding(bytes: Uint8Array): DeclaredEncoding | undefined {
  const limit = Math.min(bytes.length, declarationScanLimit);
  let head = '';
  for (let index = 0; index < limit; index += 1) head += String.fromCharCode(bytes[index]);

  const xml = xmlEncodingPattern.exec(head);
  if (xml) return { name: xml[1], source: 'xml' };

  const meta = metaCharsetPattern.exec(head);
  if (meta) return { name: meta[1], source: 'meta' };

  return undefined;
}

function declaredEncodingLabel(declared: DeclaredEncoding): string {
  return declared.source === 'xml'
    ? `XML 声明 encoding="${declared.name}"`
    : `HTML meta charset="${declared.name}"`;
}

function canDecode(bytes: Uint8Array, charset: TextCharset): boolean {
  return locateDecodeFailure(bytes, charset) === undefined;
}

function detectCharsetSuggestion(
  bytes: Uint8Array,
  current: TextCharset,
  declared: DeclaredEncoding | undefined,
): CharsetSuggestion | undefined {
  if (declared) {
    const declaredCharset = normalizeCharsetName(declared.name);
    if (!declaredCharset) return undefined;
    if (declaredCharset !== current && canDecode(bytes, declaredCharset)) {
      return { charset: declaredCharset, reason: 'declaration' };
    }
    return undefined;
  }

  const candidates: TextCharset[] =
    current === 'utf-8' ? ['gbk', 'gb18030'] : current === 'gbk' ? ['utf-8', 'gb18030'] : ['utf-8', 'gbk'];
  const match = candidates.find((candidate) => canDecode(bytes, candidate));
  return match ? { charset: match, reason: 'validation' } : undefined;
}

function locateDecodeFailure(bytes: Uint8Array, charset: TextCharset): number | undefined {
  const decoder = new TextDecoder(decoderLabel(charset), { fatal: true });
  let offset = 0;

  while (offset < bytes.length) {
    const length = sequenceLength(bytes, offset, charset);
    if (!isStructurallyValid(bytes, offset, length, charset)) {
      return offset;
    }

    try {
      decoder.decode(bytes.subarray(offset, offset + length));
    } catch {
      return offset;
    }
    offset += length;
  }

  return undefined;
}

function decodeBytes(bytes: Uint8Array, charset: TextCharset): string {
  const invalidOffset = locateDecodeFailure(bytes, charset);
  if (invalidOffset !== undefined) {
    const declared = detectDeclaredEncoding(bytes);
    const suggestion = detectCharsetSuggestion(bytes, charset, declared);
    let hint: string | undefined;
    let action: ErrorAction | undefined;

    if (suggestion) {
      hint =
        suggestion.reason === 'declaration' && declared
          ? declaredEncodingLabel(declared)
          : `整段字节按 ${charsetLabel(suggestion.charset)} 可完整解码`;
      action = {
        kind: 'charset',
        value: suggestion.charset,
        label: `改用 ${charsetLabel(suggestion.charset)} 解码`,
      };
    } else if (declared) {
      const supported = normalizeCharsetName(declared.name) !== undefined;
      hint = supported
        ? `${declaredEncodingLabel(declared)}，但字节与该声明不一致`
        : `${declaredEncodingLabel(declared)}，当前仅支持 UTF-8、GBK、GB18030`;
    }

    throw new TransformError(
      `字节序列无法按 ${charsetLabel(charset)} 解码`,
      { offset: invalidOffset },
      { hint, action },
    );
  }
  return new TextDecoder(decoderLabel(charset), { fatal: true }).decode(bytes);
}

export function countControlCharacters(text: string): number {
  let count = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const allowedWhitespace = code === 0x09 || code === 0x0a || code === 0x0d;
    if ((code < 0x20 && !allowedWhitespace) || code === 0x7f) {
      count += 1;
    }
  }
  return count;
}

export function visualizeControlCharacters(text: string): string {
  let output = '';
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const allowedWhitespace = code === 0x09 || code === 0x0a || code === 0x0d;
    if (code < 0x20 && !allowedWhitespace) {
      output += String.fromCodePoint(0x2400 + code);
    } else if (code === 0x7f) {
      output += '\u2421';
    } else {
      output += char;
    }
  }
  return output;
}

export function decodeHexInput(source: string, charset: TextCharset): DecodeResult {
  let bytes = parseHexInput(source);
  let bomRemoved = false;

  if (charset === 'utf-8' && bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    bytes = bytes.subarray(3);
    bomRemoved = true;
  }

  const text = decodeBytes(bytes, charset);
  return {
    text,
    byteLength: bytes.length,
    bomRemoved,
    controlCharacterCount: countControlCharacters(text),
  };
}

function findUnpairedSurrogate(text: string): number {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return index;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return index;
    }
  }
  return -1;
}

export function encodeTextInput(text: string, charset: TextCharset, options: HexOutputOptions = {}): string {
  let bytes: Uint8Array;

  if (charset === 'utf-8') {
    const invalidSurrogate = findUnpairedSurrogate(text);
    if (invalidSurrogate !== -1) {
      throw new TransformError('文本包含无法编码的孤立代理项', { offset: invalidSurrogate });
    }
    bytes = new TextEncoder().encode(text);
  } else {
    const encoded = iconv.encode(text, charset);
    bytes = Uint8Array.from(encoded);
    const decoded = iconv.decode(encoded, charset);
    if (decoded !== text) {
      let offset = 0;
      while (offset < text.length && text[offset] === decoded[offset]) offset += 1;
      throw new TransformError(`文本包含 ${charset.toUpperCase()} 无法表示的字符`, { offset });
    }
  }

  return formatHex(bytes, options);
}

export function hexToBytes(source: string): Uint8Array {
  return parseHexInput(source);
}
