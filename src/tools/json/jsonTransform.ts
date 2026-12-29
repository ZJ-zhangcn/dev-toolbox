import { TransformError } from '../../lib/errors';

type JsonTokenType = 'string' | 'number' | 'literal' | 'punctuation';

interface JsonToken {
  type: JsonTokenType;
  value: string;
  start: number;
  end: number;
}

const whitespace = new Set([' ', '\t', '\r', '\n']);
const punctuation = new Set(['{', '}', '[', ']', ':', ',']);
const numberPattern = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

function locationAt(source: string, offset: number) {
  const before = source.slice(0, offset);
  const lastNewline = before.lastIndexOf('\n');
  return {
    offset,
    line: before.split('\n').length,
    column: offset - lastNewline,
  };
}

function jsonError(source: string, message: string, offset: number): TransformError {
  return new TransformError(message, locationAt(source, offset));
}

function scanString(source: string, start: number): JsonToken {
  let index = start + 1;

  while (index < source.length) {
    const code = source.charCodeAt(index);

    if (code === 0x22) {
      return { type: 'string', value: source.slice(start, index + 1), start, end: index + 1 };
    }

    if (code < 0x20) {
      throw jsonError(source, '字符串中包含未转义的控制字符', index);
    }

    if (code === 0x5c) {
      const escaped = source[index + 1];
      if (!escaped) {
        throw jsonError(source, '字符串转义序列不完整', index);
      }

      if (escaped === 'u') {
        const digits = source.slice(index + 2, index + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(digits)) {
          throw jsonError(source, 'Unicode 转义必须包含 4 位十六进制数', index);
        }
        index += 6;
        continue;
      }

      if (!'"\\/bfnrt'.includes(escaped)) {
        throw jsonError(source, `不支持的转义序列 \\${escaped}`, index);
      }
      index += 2;
      continue;
    }

    index += 1;
  }

  throw jsonError(source, '字符串缺少结束引号', source.length);
}

function tokenize(source: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  let index = 0;

  while (index < source.length) {
    const char = source[index];

    if (whitespace.has(char)) {
      index += 1;
      continue;
    }

    if (char === '"') {
      const token = scanString(source, index);
      tokens.push(token);
      index = token.end;
      continue;
    }

    if (punctuation.has(char)) {
      tokens.push({ type: 'punctuation', value: char, start: index, end: index + 1 });
      index += 1;
      continue;
    }

    numberPattern.lastIndex = index;
    const numberMatch = numberPattern.exec(source);
    if (numberMatch) {
      tokens.push({
        type: 'number',
        value: numberMatch[0],
        start: index,
        end: numberPattern.lastIndex,
      });
      index = numberPattern.lastIndex;
      continue;
    }

    const literal = ['true', 'false', 'null'].find((candidate) =>
      source.startsWith(candidate, index),
    );
    if (literal) {
      tokens.push({ type: 'literal', value: literal, start: index, end: index + literal.length });
      index += literal.length;
      continue;
    }

    throw jsonError(source, `无法识别的 JSON 字符 ${JSON.stringify(char)}`, index);
  }

  return tokens;
}

function validateTokens(source: string, tokens: JsonToken[]): void {
  if (tokens.length === 0) {
    throw jsonError(source, '请输入 JSON 内容', 0);
  }

  let index = 0;
  const current = () => tokens[index];
  const offsetOfCurrent = () => current()?.start ?? source.length;

  const expectPunctuation = (value: string) => {
    const token = current();
    if (!token || token.type !== 'punctuation' || token.value !== value) {
      throw jsonError(source, `此处应为 ${value}`, offsetOfCurrent());
    }
    index += 1;
  };

  const parseValue = (): void => {
    const token = current();
    if (!token) {
      throw jsonError(source, 'JSON 值不完整', source.length);
    }

    if (token.type === 'string' || token.type === 'number' || token.type === 'literal') {
      index += 1;
      return;
    }

    if (token.value === '{') {
      parseObject();
      return;
    }

    if (token.value === '[') {
      parseArray();
      return;
    }

    throw jsonError(source, '此处应为一个 JSON 值', token.start);
  };

  const parseObject = (): void => {
    expectPunctuation('{');
    if (current()?.value === '}') {
      index += 1;
      return;
    }

    while (true) {
      const key = current();
      if (!key || key.type !== 'string') {
        throw jsonError(source, '对象键必须是双引号字符串', offsetOfCurrent());
      }
      index += 1;
      expectPunctuation(':');
      parseValue();

      if (current()?.value === '}') {
        index += 1;
        return;
      }

      expectPunctuation(',');
    }
  };

  const parseArray = (): void => {
    expectPunctuation('[');
    if (current()?.value === ']') {
      index += 1;
      return;
    }

    while (true) {
      parseValue();

      if (current()?.value === ']') {
        index += 1;
        return;
      }

      expectPunctuation(',');
    }
  };

  parseValue();

  if (index < tokens.length) {
    throw jsonError(source, 'JSON 顶层值之后存在多余内容', tokens[index].start);
  }
}

export function parseJsonTokens(source: string): JsonToken[] {
  const tokens = tokenize(source);
  validateTokens(source, tokens);
  return tokens;
}

export function validateJson(source: string): true {
  parseJsonTokens(source);
  return true;
}

export function formatJson(source: string, indent: 2 | 4): string {
  const tokens = parseJsonTokens(source);
  const unit = ' '.repeat(indent);
  let depth = 0;
  let output = '';

  const newline = (level = depth) => `\n${unit.repeat(Math.max(level, 0))}`;

  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    const next = tokens[index + 1];

    if (token.value === '{' || token.value === '[') {
      output += token.value;
      depth += 1;
      if (next && ((token.value === '{' && next.value === '}') || (token.value === '[' && next.value === ']'))) {
        return;
      }
      output += newline();
      return;
    }

    if (token.value === '}' || token.value === ']') {
      depth -= 1;
      if (previous && !['{', '[', ','].includes(previous.value)) {
        output += newline();
      }
      output += token.value;
      return;
    }

    if (token.value === ',') {
      output += `,${newline()}`;
      return;
    }

    if (token.value === ':') {
      output += ': ';
      return;
    }

    output += token.value;
  });

  return output;
}

export function minifyJson(source: string): string {
  return parseJsonTokens(source)
    .map((token) => token.value)
    .join('');
}

export function tokenSignature(source: string): string[] {
  return parseJsonTokens(source).map((token) => `${token.type}:${token.value}`);
}
