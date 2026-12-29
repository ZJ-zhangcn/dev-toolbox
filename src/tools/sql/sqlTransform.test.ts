import { describe, expect, it } from 'vitest';
import { TransformError } from '../../lib/errors';
import { formatSqlText, minifySql, sqlTokenKinds } from './sqlTransform';

describe('SQL transform', () => {
  it('formats supported dialects and keyword case', () => {
    const source = 'select id, name from users where active = true';
    expect(formatSqlText(source, { dialect: 'mysql', indent: 2 })).toContain('SELECT');
    expect(formatSqlText(source, { dialect: 'postgresql', indent: 4, keywordCase: 'lower' })).toContain('select');
    expect(formatSqlText(source, { dialect: 'standard', indent: 2 })).toContain('FROM');
  });

  it('minifies while preserving strings and quoted identifiers', () => {
    const source = "SELECT 'a  -- not comment', `odd name` FROM users WHERE note = 'x, y';";
    const output = minifySql(source, { dialect: 'mysql', removeComments: true });
    expect(output).toContain("'a  -- not comment'");
    expect(output).toContain('`odd name`');
    expect(output).toContain("'x, y'");
    expect(output).not.toContain('users  WHERE');
  });

  it('removes ordinary comments but protects hints and executable comments', () => {
    const source = 'SELECT /* ordinary */ /*+ INDEX(t idx) */ /*! STRAIGHT_JOIN */ id FROM t; -- tail';
    const output = minifySql(source, { dialect: 'mysql', removeComments: true });
    expect(output).not.toContain('ordinary');
    expect(output).not.toContain('-- tail');
    expect(output).toContain('/*+ INDEX(t idx) */');
    expect(output).toContain('/*! STRAIGHT_JOIN */');
  });

  it('keeps comments when requested', () => {
    const output = minifySql('SELECT -- keep\n id FROM t', { dialect: 'mysql', removeComments: false });
    expect(output).toContain('-- keep');
    expect(output).toContain('\n');
  });

  it('protects PostgreSQL dollar-quoted bodies', () => {
    const source = 'SELECT $$a  b -- x$$, $fn$hello; world$fn$; -- comment';
    const output = minifySql(source, { dialect: 'postgresql', removeComments: true });
    expect(output).toContain('$$a  b -- x$$');
    expect(output).toContain('$fn$hello; world$fn$');
    expect(output).not.toContain('-- comment');
    expect(sqlTokenKinds(source, 'postgresql').filter((kind) => kind === 'string')).toHaveLength(2);
  });

  it('reports unclosed strings and comments', () => {
    expect(() => minifySql("SELECT 'oops", { dialect: 'mysql' })).toThrow(TransformError);
    expect(() => minifySql('SELECT /* oops', { dialect: 'standard' })).toThrow('块注释没有闭合');
    expect(() => minifySql('SELECT $tag$oops', { dialect: 'postgresql' })).toThrow('没有闭合');
  });

  it('is idempotent after minification', () => {
    const standard = minifySql('SELECT  a , b FROM t WHERE x = 1', { dialect: 'standard' });
    expect(minifySql(standard, { dialect: 'standard' })).toBe(standard);

    const mysql = minifySql(
      "SELECT /* ordinary */ /*+ INDEX(t idx) */ /*! STRAIGHT_JOIN */ a FROM t WHERE note = 'x  y';",
      { dialect: 'mysql' },
    );
    expect(minifySql(mysql, { dialect: 'mysql' })).toBe(mysql);

    const postgres = minifySql(
      'SELECT $a  b$, $tag$x; y$tag$ FROM t -- remove',
      { dialect: 'postgresql' },
    );
    expect(minifySql(postgres, { dialect: 'postgresql' })).toBe(postgres);
  });
});
