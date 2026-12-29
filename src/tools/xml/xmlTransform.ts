import { TransformError } from '../../lib/errors';

export interface XmlFormatOptions {
  indent: 2 | 4;
}

export interface XmlMinifyOptions {
  removeComments?: boolean;
}

type XmlAttribute = {
  name: string;
  value: string;
  quote: '"' | "'";
};

type XmlRawKind = 'comment' | 'cdata' | 'processing-instruction' | 'declaration' | 'doctype';

type XmlElementNode = {
  type: 'element';
  name: string;
  attributes: XmlAttribute[];
  selfClosing: boolean;
  children: XmlNode[];
  start: number;
};

type XmlTextNode = {
  type: 'text';
  raw: string;
  start: number;
};

type XmlRawNode = {
  type: 'raw';
  kind: XmlRawKind;
  raw: string;
  start: number;
};

type XmlNode = XmlElementNode | XmlTextNode | XmlRawNode;

type XmlToken =
  | {
      type: 'start-tag';
      name: string;
      attributes: XmlAttribute[];
      selfClosing: boolean;
      start: number;
    }
  | { type: 'end-tag'; name: string; start: number }
  | { type: 'text'; raw: string; start: number }
  | { type: 'raw'; kind: XmlRawKind; raw: string; start: number };

interface XmlDocument {
  nodes: XmlNode[];
  bom: boolean;
}

const xmlWhitespacePattern = /^[ \t\r\n]*$/;
const xmlNamePattern = /[\p{L}_:][\p{L}\p{N}\p{M}._:-]*/uy;
const xmlEntityPattern = /&(?:#x([0-9a-fA-F]+)|#([0-9]+)|([\p{L}_:][\p{L}\p{N}\p{M}._:-]*));/uy;
const xmlDeclarationPattern =
  /^<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(?:"1\.[0-9]+"|'1\.[0-9]+')(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(?:"[A-Za-z][A-Za-z0-9._-]*"|'[A-Za-z][A-Za-z0-9._-]*'))?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\r\n]*\?>$/;

function isXmlWhitespace(value: string): boolean {
  return xmlWhitespacePattern.test(value);
}

function isXmlWhitespaceChar(value: string | undefined): boolean {
  return value === ' ' || value === '\t' || value === '\r' || value === '\n';
}

function skipWhitespace(source: string, start: number): number {
  let index = start;
  while (index < source.length && isXmlWhitespaceChar(source[index])) index += 1;
  return index;
}

function locationAt(source: string, offset: number) {
  const before = source.slice(0, offset);
  const lastNewline = before.lastIndexOf('\n');
  return {
    offset,
    line: before.split('\n').length,
    column: offset - lastNewline,
  };
}

function xmlError(source: string, message: string, offset: number): TransformError {
  return new TransformError(message, locationAt(source, offset));
}

function scanName(source: string, start: number): number {
  xmlNamePattern.lastIndex = start;
  return xmlNamePattern.exec(source) ? xmlNamePattern.lastIndex : start;
}

function isValidXmlCodePoint(value: number): boolean {
  return (
    value === 0x9 ||
    value === 0xa ||
    value === 0xd ||
    (value >= 0x20 && value <= 0xd7ff) ||
    (value >= 0xe000 && value <= 0xfffd) ||
    (value >= 0x10000 && value <= 0x10ffff)
  );
}

function scanEntity(source: string, start: number): number {
  xmlEntityPattern.lastIndex = start;
  const match = xmlEntityPattern.exec(source);
  if (!match) {
    throw xmlError(source, '实体引用格式无效', start);
  }

  const hex = match[1];
  const decimal = match[2];
  if (hex !== undefined || decimal !== undefined) {
    const value = Number.parseInt(hex ?? decimal, hex !== undefined ? 16 : 10);
    if (!Number.isFinite(value) || !isValidXmlCodePoint(value)) {
      throw xmlError(source, '数字字符引用不是有效的 XML 字符', start);
    }
  }

  return xmlEntityPattern.lastIndex;
}

function validateXmlData(source: string, start: number, end: number, rejectCdataEnd: boolean): void {
  for (let index = start; index < end; index += 1) {
    const char = source[index];
    if (char === '&') {
      index = scanEntity(source, index) - 1;
      continue;
    }
    if (char === '<') {
      throw xmlError(source, '文本或属性值中不能出现未转义的 <', index);
    }
    if (rejectCdataEnd && char === ']' && source.startsWith(']]>', index)) {
      throw xmlError(source, '文本中不能出现未转义的 ]]>', index);
    }
  }
}

function scanStartTag(source: string, start: number): { token: Extract<XmlToken, { type: 'start-tag' }>; next: number } {
  let index = start + 1;
  const nameEnd = scanName(source, index);
  if (nameEnd === index) {
    throw xmlError(source, '开始标签缺少元素名', index);
  }

  const name = source.slice(index, nameEnd);
  index = nameEnd;
  const attributes: XmlAttribute[] = [];
  const seenAttributes = new Set<string>();

  while (true) {
    const beforeWhitespace = index;
    index = skipWhitespace(source, index);
    const hadWhitespace = index > beforeWhitespace;

    if (index >= source.length) {
      throw xmlError(source, `开始标签 <${name}> 没有闭合`, start);
    }

    if (source[index] === '>') {
      return {
        token: { type: 'start-tag', name, attributes, selfClosing: false, start },
        next: index + 1,
      };
    }

    if (source[index] === '/' && source[index + 1] === '>') {
      return {
        token: { type: 'start-tag', name, attributes, selfClosing: true, start },
        next: index + 2,
      };
    }

    if (!hadWhitespace) {
      throw xmlError(source, '标签属性之间缺少空白', index);
    }

    const attributeStart = index;
    const attributeEnd = scanName(source, index);
    if (attributeEnd === index) {
      throw xmlError(source, '属性名无效', index);
    }

    const attributeName = source.slice(index, attributeEnd);
    if (seenAttributes.has(attributeName)) {
      throw xmlError(source, `属性名 ${attributeName} 重复`, attributeStart);
    }
    seenAttributes.add(attributeName);
    index = skipWhitespace(source, attributeEnd);

    if (source[index] !== '=') {
      throw xmlError(source, `属性 ${attributeName} 缺少等号`, index);
    }

    index = skipWhitespace(source, index + 1);
    const quote = source[index];
    if (quote !== '"' && quote !== "'") {
      throw xmlError(source, `属性 ${attributeName} 必须使用引号包裹`, index);
    }

    const valueStart = index + 1;
    const valueEnd = source.indexOf(quote, valueStart);
    if (valueEnd === -1) {
      throw xmlError(source, `属性 ${attributeName} 的引号没有闭合`, index);
    }

    validateXmlData(source, valueStart, valueEnd, false);
    attributes.push({
      name: attributeName,
      value: source.slice(valueStart, valueEnd),
      quote,
    });
    index = valueEnd + 1;
  }
}

function scanEndTag(source: string, start: number): { token: Extract<XmlToken, { type: 'end-tag' }>; next: number } {
  let index = start + 2;
  const nameEnd = scanName(source, index);
  if (nameEnd === index) {
    throw xmlError(source, '结束标签缺少元素名', index);
  }

  const name = source.slice(index, nameEnd);
  index = skipWhitespace(source, nameEnd);
  if (source[index] !== '>') {
    throw xmlError(source, `结束标签 </${name}> 格式无效`, index);
  }

  return {
    token: { type: 'end-tag', name, start },
    next: index + 1,
  };
}

function scanComment(source: string, start: number): { token: Extract<XmlToken, { type: 'raw' }>; next: number } {
  const close = source.indexOf('-->', start + 4);
  if (close === -1) {
    throw xmlError(source, 'XML 注释没有闭合', start);
  }

  const content = source.slice(start + 4, close);
  if (content.includes('--') || content.endsWith('-')) {
    throw xmlError(source, 'XML 注释中不能包含 -- 或以 - 结尾', start);
  }

  return {
    token: { type: 'raw', kind: 'comment', raw: source.slice(start, close + 3), start },
    next: close + 3,
  };
}

function scanCdata(source: string, start: number): { token: Extract<XmlToken, { type: 'raw' }>; next: number } {
  const close = source.indexOf(']]>', start + 9);
  if (close === -1) {
    throw xmlError(source, 'CDATA 区块没有闭合', start);
  }

  return {
    token: { type: 'raw', kind: 'cdata', raw: source.slice(start, close + 3), start },
    next: close + 3,
  };
}

function scanProcessingInstruction(
  source: string,
  start: number,
  bomOffset: number,
): { token: Extract<XmlToken, { type: 'raw' }>; next: number } {
  const targetStart = start + 2;
  const targetEnd = scanName(source, targetStart);
  if (targetEnd === targetStart) {
    throw xmlError(source, '处理指令缺少目标名', targetStart);
  }

  const target = source.slice(targetStart, targetEnd);
  if (target.toLowerCase() === 'xml') {
    if (target !== 'xml' || start !== bomOffset) {
      throw xmlError(source, 'XML 声明只能以 <?xml 开头并位于文档开头', start);
    }
  }

  const close = source.indexOf('?>', targetEnd);
  if (close === -1) {
    throw xmlError(source, '处理指令没有闭合', start);
  }

  if (targetEnd < close && !isXmlWhitespaceChar(source[targetEnd])) {
    throw xmlError(source, '处理指令目标名后缺少空白', targetEnd);
  }

  const raw = source.slice(start, close + 2);
  if (target === 'xml') {
    if (!xmlDeclarationPattern.test(raw)) {
      throw xmlError(source, 'XML 声明格式无效', start);
    }
    return { token: { type: 'raw', kind: 'declaration', raw, start }, next: close + 2 };
  }

  return {
    token: { type: 'raw', kind: 'processing-instruction', raw, start },
    next: close + 2,
  };
}

function scanDoctype(source: string, start: number): { token: Extract<XmlToken, { type: 'raw' }>; next: number } {
  let index = start + 9;
  if (!isXmlWhitespaceChar(source[index])) {
    throw xmlError(source, 'DOCTYPE 后缺少空白和根元素名', index);
  }

  index = skipWhitespace(source, index);
  const nameEnd = scanName(source, index);
  if (nameEnd === index) {
    throw xmlError(source, 'DOCTYPE 缺少根元素名', index);
  }
  index = nameEnd;

  let quote: '"' | "'" | undefined;
  let bracketDepth = 0;

  while (index < source.length) {
    const char = source[index];

    if (quote) {
      if (char === quote) quote = undefined;
      index += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      index += 1;
      continue;
    }

    if (source.startsWith('<!--', index)) {
      const close = source.indexOf('-->', index + 4);
      if (close === -1) {
        throw xmlError(source, 'DOCTYPE 内的注释没有闭合', index);
      }
      index = close + 3;
      continue;
    }

    if (source.startsWith('<?', index)) {
      const close = source.indexOf('?>', index + 2);
      if (close === -1) {
        throw xmlError(source, 'DOCTYPE 内的处理指令没有闭合', index);
      }
      index = close + 2;
      continue;
    }

    if (char === '[') {
      bracketDepth += 1;
      index += 1;
      continue;
    }

    if (char === ']') {
      if (bracketDepth > 0) bracketDepth -= 1;
      index += 1;
      continue;
    }

    if (char === '>' && bracketDepth === 0) {
      return {
        token: { type: 'raw', kind: 'doctype', raw: source.slice(start, index + 1), start },
        next: index + 1,
      };
    }

    index += 1;
  }

  throw xmlError(source, 'DOCTYPE 没有闭合', start);
}

function tokenizeXml(source: string): { tokens: XmlToken[]; bom: boolean } {
  const bom = source.charCodeAt(0) === 0xfeff;
  const bomOffset = bom ? 1 : 0;
  const tokens: XmlToken[] = [];
  let index = bomOffset;

  while (index < source.length) {
    if (source[index] !== '<') {
      const nextTag = source.indexOf('<', index);
      const end = nextTag === -1 ? source.length : nextTag;
      validateXmlData(source, index, end, true);
      tokens.push({ type: 'text', raw: source.slice(index, end), start: index });
      index = end;
      continue;
    }

    if (source.startsWith('<!--', index)) {
      const result = scanComment(source, index);
      tokens.push(result.token);
      index = result.next;
      continue;
    }

    if (source.startsWith('<![CDATA[', index)) {
      const result = scanCdata(source, index);
      tokens.push(result.token);
      index = result.next;
      continue;
    }

    if (source.startsWith('<?', index)) {
      const result = scanProcessingInstruction(source, index, bomOffset);
      tokens.push(result.token);
      index = result.next;
      continue;
    }

    if (source.startsWith('<!DOCTYPE', index)) {
      const result = scanDoctype(source, index);
      tokens.push(result.token);
      index = result.next;
      continue;
    }

    if (source.startsWith('</', index)) {
      const result = scanEndTag(source, index);
      tokens.push(result.token);
      index = result.next;
      continue;
    }

    if (source.startsWith('<!', index)) {
      throw xmlError(source, '不支持的 XML 声明', index);
    }

    const result = scanStartTag(source, index);
    tokens.push(result.token);
    index = result.next;
  }

  return { tokens, bom };
}

function parseXml(source: string): XmlDocument {
  if (isXmlWhitespace(source)) {
    throw new TransformError('请输入 XML 内容');
  }

  const { tokens, bom } = tokenizeXml(source);
  const nodes: XmlNode[] = [];
  const stack: XmlElementNode[] = [];
  let rootSeen = false;
  let doctypeSeen = false;

  for (const token of tokens) {
    if (token.type === 'start-tag') {
      if (stack.length === 0) {
        if (rootSeen) {
          throw xmlError(source, 'XML 文档只能包含一个根元素', token.start);
        }
        rootSeen = true;
      }

      const element: XmlElementNode = {
        type: 'element',
        name: token.name,
        attributes: token.attributes,
        selfClosing: token.selfClosing,
        children: [],
        start: token.start,
      };

      if (stack.length > 0) {
        stack[stack.length - 1].children.push(element);
      } else {
        nodes.push(element);
      }

      if (!token.selfClosing) {
        stack.push(element);
      }
      continue;
    }

    if (token.type === 'end-tag') {
      if (stack.length === 0) {
        throw xmlError(source, `多余的结束标签 </${token.name}>`, token.start);
      }

      const open = stack[stack.length - 1];
      if (open.name !== token.name) {
        throw xmlError(source, `结束标签 </${token.name}> 与 <${open.name}> 不匹配`, token.start);
      }
      stack.pop();
      continue;
    }

    if (token.type === 'text') {
      if (stack.length > 0) {
        stack[stack.length - 1].children.push({ type: 'text', raw: token.raw, start: token.start });
      } else if (!isXmlWhitespace(token.raw)) {
        throw xmlError(source, '根元素之外不能有文本内容', token.start);
      }
      continue;
    }

    const rawNode: XmlRawNode = { type: 'raw', kind: token.kind, raw: token.raw, start: token.start };

    if (token.kind === 'doctype') {
      if (stack.length > 0 || rootSeen) {
        throw xmlError(source, 'DOCTYPE 必须位于根元素之前', token.start);
      }
      if (doctypeSeen) {
        throw xmlError(source, 'XML 文档只能包含一个 DOCTYPE', token.start);
      }
      doctypeSeen = true;
      nodes.push(rawNode);
      continue;
    }

    if (token.kind === 'cdata') {
      if (stack.length === 0) {
        throw xmlError(source, 'CDATA 只能出现在元素内部', token.start);
      }
      stack[stack.length - 1].children.push(rawNode);
      continue;
    }

    if (token.kind === 'declaration') {
      if (token.start !== (bom ? 1 : 0)) {
        throw xmlError(source, 'XML 声明只能出现在文档开头', token.start);
      }
      nodes.push(rawNode);
      continue;
    }

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(rawNode);
    } else {
      nodes.push(rawNode);
    }
  }

  if (stack.length > 0) {
    const open = stack[stack.length - 1];
    throw xmlError(source, `元素 <${open.name}> 没有闭合`, open.start);
  }

  if (!rootSeen) {
    throw new TransformError('XML 文档必须包含一个根元素');
  }

  return { nodes, bom };
}

function renderStartTag(element: XmlElementNode): string {
  let output = `<${element.name}`;
  for (const attribute of element.attributes) {
    output += ` ${attribute.name}=${attribute.quote}${attribute.value}${attribute.quote}`;
  }
  return `${output}${element.selfClosing ? '/>' : '>'}`;
}

function isStructuredNode(node: XmlNode): boolean {
  return (
    node.type === 'element' ||
    (node.type === 'raw' && (node.kind === 'comment' || node.kind === 'processing-instruction'))
  );
}

function isSignificantContent(node: XmlNode): boolean {
  if (node.type === 'raw') return node.kind === 'cdata';
  if (node.type === 'text') {
    return !isXmlWhitespace(node.raw) || !/[\r\n]/.test(node.raw);
  }
  return false;
}

function isInlineElement(element: XmlElementNode): boolean {
  if (!element.children.some(isStructuredNode)) return true;
  return element.children.some(isSignificantContent);
}

function isIgnorableInterElementWhitespace(value: string): boolean {
  return isXmlWhitespace(value) && /[\r\n]/.test(value);
}

function renderChildrenInline(children: XmlNode[]): string {
  let output = '';
  for (const child of children) {
    if (child.type === 'element') {
      output += renderElementInline(child);
    } else {
      output += child.raw;
    }
  }
  return output;
}

function renderElementInline(element: XmlElementNode): string {
  const open = renderStartTag(element);
  if (element.selfClosing) return open;
  return `${open}${renderChildrenInline(element.children)}</${element.name}>`;
}

function formatElement(element: XmlElementNode, depth: number, unit: string): string {
  const pad = unit.repeat(depth);
  const open = renderStartTag(element);
  if (element.selfClosing) return `${pad}${open}`;

  if (isInlineElement(element)) {
    return `${pad}${open}${renderChildrenInline(element.children)}</${element.name}>`;
  }

  const lines = [`${pad}${open}`];
  for (const child of element.children) {
    if (child.type === 'text' && isIgnorableInterElementWhitespace(child.raw)) continue;
    if (child.type === 'element') {
      lines.push(formatElement(child, depth + 1, unit));
    } else {
      lines.push(`${unit.repeat(depth + 1)}${child.raw}`);
    }
  }
  lines.push(`${pad}</${element.name}>`);
  return lines.join('\n');
}

export function validateXml(source: string): true {
  parseXml(source);
  return true;
}

export function formatXml(source: string, indent: 2 | 4 = 2): string {
  const document = parseXml(source);
  const unit = ' '.repeat(indent);
  const output = document.nodes
    .map((node) => (node.type === 'element' ? formatElement(node, 0, unit) : node.raw))
    .join('\n');
  return `${document.bom ? '\uFEFF' : ''}${output}`;
}

function minifyNode(node: XmlNode, removeComments: boolean): string {
  if (node.type === 'element') return minifyElement(node, removeComments);
  if (node.type === 'raw' && node.kind === 'comment' && removeComments) return '';
  return node.raw;
}

function minifyElement(element: XmlElementNode, removeComments: boolean): string {
  const open = renderStartTag(element);
  if (element.selfClosing) return open;

  let children = '';
  if (isInlineElement(element)) {
    for (const child of element.children) {
      children += minifyNode(child, removeComments);
    }
  } else {
    for (const child of element.children) {
      if (child.type === 'text' && isIgnorableInterElementWhitespace(child.raw)) continue;
      children += minifyNode(child, removeComments);
    }
  }

  return `${open}${children}</${element.name}>`;
}

export function minifyXml(source: string, options: XmlMinifyOptions = {}): string {
  const document = parseXml(source);
  const removeComments = options.removeComments ?? true;
  const output = document.nodes.map((node) => minifyNode(node, removeComments)).join('');
  return `${document.bom ? '\uFEFF' : ''}${output}`;
}
