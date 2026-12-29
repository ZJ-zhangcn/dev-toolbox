import { format as formatSql } from 'sql-formatter';
import { TransformError } from '../../lib/errors';

export type SqlDialect = 'mysql' | 'postgresql' | 'standard';
export type SqlKeywordCase = 'upper' | 'lower' | 'preserve';

export interface SqlFormatOptions {
  dialect: SqlDialect;
  indent: 2 | 4;
  keywordCase?: SqlKeywordCase;
}

export interface SqlMinifyOptions {
  dialect: SqlDialect;
  removeComments?: boolean;
}

type SqlTokenKind =
  | 'word'
  | 'number'
  | 'string'
  | 'identifier'
  | 'line-comment'
  | 'comment'
  | 'protected-comment'
  | 'operator'
  | 'punctuation';

interface SqlToken {
  kind: SqlTokenKind;
  value: string;
  start: number;
  hadWhitespaceBefore: boolean;
}

const wordStart = /[A-Za-z_\u0080-\uFFFF]/;
const wordPart = /[A-Za-z0-9_$\u0080-\uFFFF]/;
const numberPattern = /(?:0[xX][0-9a-fA-F]+|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)/y;
const operatorChars = new Set('+-*/%<>=!~^&|:@?');
const punctuationChars = new Set(',;()[]{}.');

function locationAt(source: string, offset: number) {
  const before = source.slice(0, offset);
  const lastNewline = before.lastIndexOf('\n');
  return {
    offset,
    line: before.split('\n').length,
    column: offset - lastNewline,
  };
}

function sqlError(source: string, message: string, offset: number): TransformError {
  return new TransformError(message, locationAt(source, offset));
}

function scanQuoted(
  source: string,
  start: number,
  quote: string,
  backslashEscapes: boolean,
  prefixLength = 0,
): number {
  let index = start + prefixLength + 1;

  while (index < source.length) {
    const char = source[index];

    if (char === quote) {
      if (source[index + 1] === quote) {
        index += 2;
        continue;
      }
      return index + 1;
    }

    if (backslashEscapes && char === '\\') {
      if (index + 1 >= source.length) {
        break;
      }
      index += 2;
      continue;
    }

    index += 1;
  }

  throw sqlError(source, '引号字符串或标识符没有闭合', start);
}

function tokenizeSql(source: string, dialect: SqlDialect): SqlToken[] {
  const tokens: SqlToken[] = [];
  let index = 0;

  const push = (kind: SqlTokenKind, end: number, hadWhitespaceBefore: boolean) => {
    tokens.push({ kind, value: source.slice(index, end), start: index, hadWhitespaceBefore });
    index = end;
  };

  while (index < source.length) {
    let hadWhitespaceBefore = false;

    while (index < source.length && /\s/.test(source[index])) {
      hadWhitespaceBefore = true;
      index += 1;
    }

    if (index >= source.length) {
      break;
    }

    const char = source[index];
    const next = source[index + 1];

    if (char === '-' && next === '-') {
      const newline = source.indexOf('\n', index + 2);
      push('line-comment', newline === -1 ? source.length : newline, hadWhitespaceBefore);
      continue;
    }

    if (char === '#' && dialect === 'mysql') {
      const newline = source.indexOf('\n', index + 1);
      push('line-comment', newline === -1 ? source.length : newline, hadWhitespaceBefore);
      continue;
    }

    if (char === '/' && next === '*') {
      const close = source.indexOf('*/', index + 2);
      if (close === -1) {
        throw sqlError(source, '块注释没有闭合', index);
      }
      const protectedComment = source[index + 2] === '+' || source[index + 2] === '!';
      push(protectedComment ? 'protected-comment' : 'comment', close + 2, hadWhitespaceBefore);
      continue;
    }

    if (dialect === 'postgresql' && char === '$') {
      const tagMatch = source.slice(index).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (tagMatch) {
        const tag = tagMatch[0];
        const close = source.indexOf(tag, index + tag.length);
        if (close === -1) {
          throw sqlError(source, 'PostgreSQL dollar-quoted 内容没有闭合', index);
        }
        push('string', close + tag.length, hadWhitespaceBefore);
        continue;
      }
    }

    if (dialect === 'postgresql' && (char === 'E' || char === 'e') && next === "'") {
      const end = scanQuoted(source, index, "'", true, 1);
      push('string', end, hadWhitespaceBefore);
      continue;
    }

    if (char === "'") {
      const end = scanQuoted(source, index, "'", dialect === 'mysql');
      push('string', end, hadWhitespaceBefore);
      continue;
    }

    if (char === '"') {
      const end = scanQuoted(source, index, '"', dialect === 'mysql');
      push('identifier', end, hadWhitespaceBefore);
      continue;
    }

    if (char === '`' && dialect === 'mysql') {
      const end = scanQuoted(source, index, '`', true);
      push('identifier', end, hadWhitespaceBefore);
      continue;
    }

    numberPattern.lastIndex = index;
    const numberMatch = numberPattern.exec(source);
    if (numberMatch && (index === 0 || !wordPart.test(source[index - 1]))) {
      push('number', numberPattern.lastIndex, hadWhitespaceBefore);
      continue;
    }

    if (wordStart.test(char)) {
      let end = index + 1;
      while (end < source.length && wordPart.test(source[end])) {
        end += 1;
      }
      push('word', end, hadWhitespaceBefore);
      continue;
    }

    if (punctuationChars.has(char)) {
      push('punctuation', index + 1, hadWhitespaceBefore);
      continue;
    }

    if (operatorChars.has(char)) {
      let end = index + 1;
      while (end < source.length && operatorChars.has(source[end])) {
        end += 1;
      }
      push('operator', end, hadWhitespaceBefore);
      continue;
    }

    push('operator', index + 1, hadWhitespaceBefore);
  }

  return tokens;
}

function spaceBefore(previous: SqlToken, current: SqlToken, hadWhitespace: boolean): string {
  if (!hadWhitespace) {
    return '';
  }

  const noSpaceBefore = new Set([',', ';', ')', ']', '}']);
  const noSpaceAfter = new Set(['(', '[', '{', ',', ';']);

  if (noSpaceBefore.has(current.value) || noSpaceAfter.has(previous.value)) {
    return '';
  }

  return ' ';
}

export function formatSqlText(source: string, options: SqlFormatOptions): string {
  if (!source.trim()) {
    throw new TransformError('请输入 SQL 内容');
  }

  const language = options.dialect === 'mysql' ? 'mysql' : options.dialect === 'postgresql' ? 'postgresql' : 'sql';

  try {
    return formatSql(source, {
      language,
      tabWidth: options.indent,
      useTabs: false,
      keywordCase: options.keywordCase ?? 'upper',
      linesBetweenQueries: 1,
    }).trim();
  } catch (error) {
    throw new TransformError(error instanceof Error ? `SQL 解析失败：${error.message}` : 'SQL 解析失败');
  }
}

export function minifySql(source: string, options: SqlMinifyOptions): string {
  if (!source.trim()) {
    throw new TransformError('请输入 SQL 内容');
  }

  const tokens = tokenizeSql(source, options.dialect);
  const removeComments = options.removeComments ?? true;
  const output: string[] = [];
  let previous: SqlToken | undefined;
  let removedBoundary = false;

  for (const token of tokens) {
    const removable = removeComments && (token.kind === 'comment' || token.kind === 'line-comment');
    if (removable) {
      removedBoundary = true;
      continue;
    }

    const hadWhitespace = token.hadWhitespaceBefore || removedBoundary;
    removedBoundary = false;

    if (previous?.kind === 'line-comment') {
      output.push('\n');
    } else if (previous) {
      output.push(spaceBefore(previous, token, hadWhitespace));
    }

    output.push(token.value);
    previous = token;
  }

  return output.join('').trim();
}

export function sqlTokenKinds(source: string, dialect: SqlDialect): string[] {
  return tokenizeSql(source, dialect).map((token) => token.kind);
}
