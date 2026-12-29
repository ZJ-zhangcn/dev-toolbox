import { describe, expect, it } from 'vitest';
import { TransformError } from '../../lib/errors';
import { formatJson, minifyJson, tokenSignature, validateJson } from './jsonTransform';

describe('JSON transform', () => {
  it('formats without changing large integers, duplicate keys, or number lexemes', () => {
    const source = '{"id":900719925474099312345,"id":900719925474099312346,"value":1.2300e+04}';
    const formatted = formatJson(source, 2);

    expect(formatted).toContain('900719925474099312345');
    expect(formatted).toContain('900719925474099312346');
    expect(formatted).toContain('1.2300e+04');
    expect(tokenSignature(formatted)).toEqual(tokenSignature(source));
  });

  it('preserves escaped strings while formatting', () => {
    const source = '{"message":"line\\nquote: \\"","unicode":"\\u4e2d\\u6587"}';
    const formatted = formatJson(source, 4);
    expect(formatted).toContain('"line\\nquote: \\""');
    expect(formatted).toContain('"\\u4e2d\\u6587"');
    expect(tokenSignature(formatted)).toEqual(tokenSignature(source));
  });

  it('minifies without changing token boundaries', () => {
    const source = '{\n  "items": [true, false, null, {"ok": 1}]\n}';
    const minified = minifyJson(source);
    expect(minified).toBe('{"items":[true,false,null,{"ok":1}]}');
    expect(tokenSignature(minified)).toEqual(tokenSignature(source));
  });

  it('handles empty containers and nested structures', () => {
    expect(formatJson('{"a":[],"b":{}}', 2)).toBe('{\n  "a": [],\n  "b": {}\n}');
  });

  it('validates deeply nested structures without corrupting token boundaries', () => {
    const depth = 1200;
    const deeplyNested = `${'['.repeat(depth)}0${']'.repeat(depth)}`;
    expect(validateJson(deeplyNested)).toBe(true);

    const nestedObjects = `${'{"level":'.repeat(80)}0${'}'.repeat(80)}`;
    expect(tokenSignature(formatJson(nestedObjects, 2))).toEqual(tokenSignature(nestedObjects));
  });

  it('reports strict line and column information', () => {
    try {
      validateJson('{\n  "a": 1,\n}');
      throw new Error('expected validation failure');
    } catch (error) {
      expect(error).toBeInstanceOf(TransformError);
      expect(error).toMatchObject({ line: 3, column: 1 });
    }
  });

  it('rejects unescaped control characters and invalid escapes', () => {
    expect(() => validateJson('{"a":"line\nbreak"}')).toThrow('未转义的控制字符');
    expect(() => validateJson('{"a":"\\q"}')).toThrow('不支持的转义序列');
  });

  it('rejects empty input and trailing content', () => {
    expect(() => validateJson('')).toThrow('请输入 JSON 内容');
    expect(() => validateJson('{} {}')).toThrow('多余内容');
  });
});
