import { describe, expect, it } from 'vitest';
import { TransformError } from '../../lib/errors';
import { formatXml, minifyXml, validateXml } from './xmlTransform';

describe('XML transform', () => {
  it('formats declaration, doctype, comments, attributes, CDATA, and nested elements', () => {
    const source =
      '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE catalog [<!ENTITY nbsp "&#160;">]><!-- top --><catalog version="1.0"><book id="b1" lang=\'zh\'><title>XML &amp; Tools</title><meta><![CDATA[<raw> & data]]></meta><empty/></book></catalog>';

    expect(formatXml(source, 2)).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE catalog [<!ENTITY nbsp "&#160;">]>',
        '<!-- top -->',
        '<catalog version="1.0">',
        '  <book id="b1" lang=\'zh\'>',
        '    <title>XML &amp; Tools</title>',
        '    <meta><![CDATA[<raw> & data]]></meta>',
        '    <empty/>',
        '  </book>',
        '</catalog>',
      ].join('\n'),
    );
  });

  it('preserves mixed content and whitespace-only text content', () => {
    const mixed = '<p>Hello <b>XML</b> &amp; <i>tools</i>!</p>';
    expect(formatXml(mixed, 4)).toBe(mixed);
    expect(minifyXml(mixed)).toBe(mixed);

    const inlineSpaces = '<root> <a/> <b/> </root>';
    expect(formatXml(inlineSpaces, 2)).toBe(inlineSpaces);
    expect(minifyXml(inlineSpaces)).toBe(inlineSpaces);

    const whitespaceText = '<text>   </text>';
    expect(formatXml(whitespaceText, 2)).toBe(whitespaceText);
    expect(minifyXml(whitespaceText)).toBe(whitespaceText);
  });

  it('minifies inter-element whitespace and removes comments while protecting CDATA and PIs', () => {
    const source = `<?xml version="1.0"?>
<!-- remove -->
<root>
  <item a = "1" b='2'> value </item>
  <raw><![CDATA[a  < b]]></raw>
  <?keep data?>
</root>`;

    expect(minifyXml(source)).toBe(
      '<?xml version="1.0"?><root><item a="1" b=\'2\'> value </item><raw><![CDATA[a  < b]]></raw><?keep data?></root>',
    );
  });

  it('keeps comments when requested and remains idempotent', () => {
    const source = '<root>\n  <!-- keep -->\n  <item/>\n</root>';
    const minified = minifyXml(source, { removeComments: false });
    expect(minified).toBe('<root><!-- keep --><item/></root>');
    expect(minifyXml(minified, { removeComments: false })).toBe(minified);

    const formatted = formatXml(source, 2);
    expect(formatted).toBe('<root>\n  <!-- keep -->\n  <item/>\n</root>');
    expect(formatXml(formatted, 2)).toBe(formatted);
  });

  it('preserves BOM and supports namespaces and Unicode names', () => {
    const source = '\uFEFF<ns:根 属性="值"><子/></ns:根>';
    expect(validateXml(source)).toBe(true);
    expect(formatXml(source, 2)).toBe('\uFEFF<ns:根 属性="值">\n  <子/>\n</ns:根>');
    expect(minifyXml(source)).toBe('\uFEFF<ns:根 属性="值"><子/></ns:根>');
  });

  it('reports precise structural errors', () => {
    try {
      validateXml('<root>\n  <item>\n</root>');
      throw new Error('expected validation failure');
    } catch (error) {
      expect(error).toBeInstanceOf(TransformError);
      expect(error).toMatchObject({ line: 3, column: 1 });
      expect((error as Error).message).toContain('不匹配');
    }

    expect(() => validateXml('<root a="1" a="2"/>')).toThrow('重复');
    expect(() => validateXml('<a/><b/>')).toThrow('一个根元素');
    expect(() => validateXml('<root><item/>')).toThrow('没有闭合');
    expect(() => validateXml('hello<root/>')).toThrow('根元素之外');
    expect(() => validateXml(' <?xml version="1.0"?><root/>')).toThrow('文档开头');
  });

  it('rejects malformed entities, comments, CDATA, and doctypes', () => {
    expect(() => validateXml('<root>&amp</root>')).toThrow('实体引用');
    expect(() => validateXml('<root>&#0;</root>')).toThrow('有效的 XML 字符');
    expect(() => validateXml('<root>]]></root>')).toThrow(']]>');
    expect(() => validateXml('<root><!-- a -- b --></root>')).toThrow('注释中不能包含');
    expect(() => validateXml('<root><![CDATA[oops</root>')).toThrow('CDATA 区块没有闭合');
    expect(() => validateXml('<!DOCTYPE root [<!ENTITY a "x">')).toThrow('DOCTYPE 没有闭合');
    expect(() => validateXml('<?xml version="1.0"?>')).toThrow('根元素');
  });
});
