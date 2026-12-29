import { describe, expect, it } from 'vitest';
import { TransformError } from '../../lib/errors';
import {
  decodeHexInput,
  encodeTextInput,
  formatHex,
  parseHexInput,
  visualizeControlCharacters,
} from './encodingTransform';

describe('Hex and charset transform', () => {
  it('parses common separators and optional prefixes', () => {
    expect(Array.from(parseHexInput('0x41, 0X42:43-44'))).toEqual([0x41, 0x42, 0x43, 0x44]);
    expect(Array.from(parseHexInput('41\n42'))).toEqual([0x41, 0x42]);
  });

  it('formats hex with case and separators', () => {
    expect(formatHex(new Uint8Array([0xab, 0xcd]), { uppercase: true, separator: 'none' })).toBe('ABCD');
    expect(formatHex(new Uint8Array([0xab, 0xcd]), { separator: 'newline' })).toBe('ab\ncd');
  });

  it('decodes known GBK and UTF-8 byte vectors', () => {
    expect(decodeHexInput('D6 D0 CE C4', 'gbk').text).toBe('中文');
    expect(decodeHexInput('E4 B8 AD E6 96 87', 'utf-8').text).toBe('中文');
  });

  it('uses the standard four-byte UTF-8 and GB18030 vectors for supplementary characters', () => {
    expect(decodeHexInput('F0 9F 98 80', 'utf-8').text).toBe('😀');
    expect(decodeHexInput('94 39 FC 36', 'gb18030').text).toBe('😀');
    expect(encodeTextInput('😀', 'gb18030', { uppercase: true, separator: 'space' })).toBe('94 39 FC 36');
  });

  it('round-trips Chinese and GB18030 supplementary characters', () => {
    for (const charset of ['utf-8', 'gbk', 'gb18030'] as const) {
      const text = charset === 'gbk' ? '中文测试' : '中文测试😀';
      const hex = encodeTextInput(text, charset);
      expect(decodeHexInput(hex, charset).text).toBe(text);
    }
  });

  it('removes a UTF-8 BOM and reports it', () => {
    const result = decodeHexInput('EF BB BF 41', 'utf-8');
    expect(result.text).toBe('A');
    expect(result.bomRemoved).toBe(true);
    expect(result.byteLength).toBe(1);
  });

  it('preserves and counts control characters while visualizing display text', () => {
    const result = decodeHexInput('41 00 7F 42', 'utf-8');
    expect(result.text).toBe('A\u0000\u007fB');
    expect(result.controlCharacterCount).toBe(2);
    expect(visualizeControlCharacters(result.text)).toBe('A␀␡B');
  });

  it('rejects odd nibble counts, invalid characters, and bad prefixes', () => {
    expect(() => parseHexInput('ABC')).toThrow('奇数');
    expect(() => parseHexInput('GG')).toThrow('无法识别');
    expect(() => parseHexInput('0x')).toThrow('缺少');
    expect(() => parseHexInput('4 0x1')).toThrow('边界');
  });

  it('rejects invalid byte sequences without replacement characters', () => {
    expect(() => decodeHexInput('FF', 'utf-8')).toThrow(TransformError);
    expect(() => decodeHexInput('81', 'gbk')).toThrow(TransformError);
    expect(() => decodeHexInput('80', 'gb18030')).toThrow(TransformError);
  });

  it('suggests the XML-declared charset when decoding fails', () => {
    const xml = '<?xml version="1.0" encoding="GBK"?><root>中文</root>';
    const hex = encodeTextInput(xml, 'gbk', { separator: 'none' });
    let failure: TransformError | undefined;
    try {
      decodeHexInput(hex, 'utf-8');
    } catch (error) {
      failure = error as TransformError;
    }
    expect(failure).toBeInstanceOf(TransformError);
    expect(failure?.message).toBe('字节序列无法按 UTF-8 解码');
    expect(failure?.offset).toBe(xml.indexOf('中'));
    expect(failure?.hint).toBe('XML 声明 encoding="GBK"');
    expect(failure?.action).toEqual({ kind: 'charset', value: 'gbk', label: '改用 GBK 解码' });
  });

  it('suggests a candidate charset from strict decoding when no declaration exists', () => {
    let failure: TransformError | undefined;
    try {
      decodeHexInput('D6 D0 CE C4', 'utf-8');
    } catch (error) {
      failure = error as TransformError;
    }
    expect(failure?.offset).toBe(0);
    expect(failure?.hint).toBe('整段字节按 GBK 可完整解码');
    expect(failure?.action).toEqual({ kind: 'charset', value: 'gbk', label: '改用 GBK 解码' });
  });

  it('suggests GB18030 when four-byte sequences fail under GBK', () => {
    const hex = encodeTextInput('中文😀', 'gb18030', { separator: 'space' });
    let failure: TransformError | undefined;
    try {
      decodeHexInput(hex, 'gbk');
    } catch (error) {
      failure = error as TransformError;
    }
    expect(failure?.action).toEqual({ kind: 'charset', value: 'gb18030', label: '改用 GB18030 解码' });
  });

  it('reads HTML meta charset declarations', () => {
    const html = '<meta charset="gbk"><p>中文</p>';
    const hex = encodeTextInput(html, 'gbk', { separator: 'space' });
    let failure: TransformError | undefined;
    try {
      decodeHexInput(hex, 'utf-8');
    } catch (error) {
      failure = error as TransformError;
    }
    expect(failure?.hint).toBe('HTML meta charset="gbk"');
    expect(failure?.action?.value).toBe('gbk');
  });

  it('does not guess a charset when the declaration names an unsupported encoding', () => {
    const xml = '<?xml version="1.0" encoding="Big5"?><root>中文</root>';
    const hex = encodeTextInput(xml, 'gbk', { separator: 'space' });
    let failure: TransformError | undefined;
    try {
      decodeHexInput(hex, 'utf-8');
    } catch (error) {
      failure = error as TransformError;
    }
    expect(failure?.action).toBeUndefined();
    expect(failure?.hint).toBe('XML 声明 encoding="Big5"，当前仅支持 UTF-8、GBK、GB18030');
  });

  it('rejects characters that the target charset cannot represent', () => {
    expect(() => encodeTextInput('中文😀', 'gbk')).toThrow('无法表示');
    expect(() => encodeTextInput('\ud800', 'utf-8')).toThrow('孤立代理项');
  });
});
