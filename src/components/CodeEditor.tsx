import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { json } from '@codemirror/lang-json';
import { MySQL, PostgreSQL, StandardSQL, sql } from '@codemirror/lang-sql';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { SqlDialect } from '../tools/sql/sqlTransform';

export type EditorLanguage = 'json' | 'sql' | 'xml' | 'hex' | 'cron' | 'text';

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language: EditorLanguage;
  sqlDialect?: SqlDialect;
  readOnly?: boolean;
  label: string;
  placeholderText?: string;
  lineWrapping?: boolean;
}

const hexLanguage = StreamLanguage.define({
  token(stream) {
    if (stream.match(/^0[xX]/)) return 'meta';
    if (stream.match(/^[0-9a-fA-F]{2}/)) return 'number';
    if (stream.match(/^[0-9a-fA-F]+/)) return 'invalid';
    if (stream.match(/^[\s,;:-]+/)) return null;
    stream.next();
    return 'invalid';
  },
});

interface XmlStreamState {
  mode: 'text' | 'tag' | 'comment' | 'cdata' | 'pi' | 'doctype';
  expectTagName: boolean;
  quote: '"' | "'" | null;
  doctypeBrackets: number;
}

const xmlNameStreamPattern = /^[\p{L}_:][\p{L}\p{N}\p{M}._:-]*/u;

const xmlLanguage = StreamLanguage.define<XmlStreamState>({
  startState: () => ({ mode: 'text', expectTagName: false, quote: null, doctypeBrackets: 0 }),
  token(stream, state) {
    if (state.mode === 'comment') {
      if (stream.skipTo('-->')) {
        stream.match('-->');
        state.mode = 'text';
      } else {
        stream.skipToEnd();
      }
      return 'comment';
    }

    if (state.mode === 'cdata') {
      if (stream.skipTo(']]>')) {
        stream.match(']]>');
        state.mode = 'text';
      } else {
        stream.skipToEnd();
      }
      return 'string';
    }

    if (state.mode === 'pi') {
      if (stream.skipTo('?>')) {
        stream.match('?>');
        state.mode = 'text';
      } else {
        stream.skipToEnd();
      }
      return 'meta';
    }

    if (state.mode === 'doctype') {
      if (state.quote) {
        const quote = state.quote;
        while (!stream.eol()) {
          if (stream.next() === quote) {
            state.quote = null;
            break;
          }
        }
        return 'string';
      }
      if (stream.match('[')) {
        state.doctypeBrackets += 1;
        return 'meta';
      }
      if (stream.match(']')) {
        state.doctypeBrackets = Math.max(0, state.doctypeBrackets - 1);
        return 'meta';
      }
      if (stream.match('>')) {
        if (state.doctypeBrackets === 0) state.mode = 'text';
        return 'meta';
      }
      const quote = stream.peek();
      if (quote === '"' || quote === "'") {
        stream.next();
        state.quote = quote;
        return 'string';
      }
      if (stream.match(/^[^"'[\]>]+/)) return 'meta';
      stream.next();
      return 'meta';
    }

    if (state.mode === 'tag') {
      if (state.quote) {
        const quote = state.quote;
        while (!stream.eol()) {
          if (stream.next() === quote) {
            state.quote = null;
            break;
          }
        }
        return 'string';
      }
      if (stream.match(/^\s+/)) return null;
      if (stream.match(/^\/?>/)) {
        state.mode = 'text';
        state.expectTagName = false;
        return 'punctuation';
      }
      if (stream.match(/^=/)) return 'operator';
      const quote = stream.peek();
      if (quote === '"' || quote === "'") {
        stream.next();
        state.quote = quote;
        return 'string';
      }
      if (stream.match(xmlNameStreamPattern)) {
        if (state.expectTagName) {
          state.expectTagName = false;
          return 'tag';
        }
        return 'attribute';
      }
      stream.next();
      return 'punctuation';
    }

    if (stream.match('<!--')) {
      state.mode = 'comment';
      return 'comment';
    }
    if (stream.match('<![CDATA[')) {
      state.mode = 'cdata';
      return 'string';
    }
    if (stream.match('<?')) {
      state.mode = 'pi';
      return 'meta';
    }
    if (stream.match('<!DOCTYPE')) {
      state.mode = 'doctype';
      state.doctypeBrackets = 0;
      return 'meta';
    }
    if (stream.match('</')) {
      state.mode = 'tag';
      state.expectTagName = true;
      return 'punctuation';
    }
    if (stream.match('<')) {
      state.mode = 'tag';
      state.expectTagName = true;
      return 'punctuation';
    }
    if (stream.match(/^&[^;\s<&]+;/)) return 'atom';
    if (stream.match(/^[^<&]+/)) return null;
    stream.next();
    return null;
  },
});

const cronLanguage = StreamLanguage.define({
  token(stream) {
    if (stream.match(/^\s+/)) return null;
    if (stream.match(/^@[A-Za-z]+/)) return 'meta';
    if (stream.match(/^[*?]/)) return 'operator';
    if (stream.match(/^[0-9]+/)) return 'number';
    if (stream.match(/^[A-Za-z]+/)) return 'keyword';
    if (stream.match(/^[,\-/]/)) return 'punctuation';
    stream.next();
    return 'invalid';
  },
});
const toolboxHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.tagName], color: 'var(--syntax-keyword)', fontWeight: '650' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.integer, tags.float], color: 'var(--syntax-number)' },
  { tag: [tags.bool, tags.null, tags.atom], color: 'var(--syntax-atom)' },
  { tag: [tags.propertyName, tags.attributeName], color: 'var(--syntax-property)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: [tags.operator, tags.operatorKeyword], color: 'var(--syntax-operator)' },
  { tag: [tags.punctuation, tags.bracket], color: 'var(--syntax-punctuation)' },
  { tag: tags.invalid, color: 'var(--danger)', textDecoration: 'underline wavy' },
]);

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--text)',
    backgroundColor: 'transparent',
    fontSize: '13px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: '1.65',
    overflow: 'auto',
  },
  '.cm-content': {
    padding: '16px 0 20px',
    caretColor: 'var(--accent)',
  },
  '.cm-line': {
    padding: '0 18px',
  },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--text-subtle)',
    border: 'none',
    borderRight: '1px solid var(--border-subtle)',
    paddingLeft: '4px',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '32px',
    padding: '0 10px 0 8px',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--editor-active-line)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--editor-active-line)',
    color: 'var(--text-muted)',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--selection) !important',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--accent)',
  },
  '.cm-panels': {
    backgroundColor: 'var(--surface-raised)',
    color: 'var(--text)',
    borderColor: 'var(--border)',
  },
  '.cm-panels.cm-panels-top': {
    borderBottom: '1px solid var(--border)',
  },
  '.cm-searchMatch': {
    backgroundColor: 'var(--warning-soft)',
    outline: '1px solid var(--warning)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'var(--accent-soft)',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--surface-raised)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    boxShadow: 'var(--shadow-md)',
    overflow: 'hidden',
  },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--text)',
  },
  '.cm-placeholder': {
    color: 'var(--text-subtle)',
    fontStyle: 'normal',
  },
});

function languageExtension(language: EditorLanguage, dialect: SqlDialect = 'standard'): Extension {
  if (language === 'json') return json();
  if (language === 'sql') {
    const sqlDialect = dialect === 'mysql' ? MySQL : dialect === 'postgresql' ? PostgreSQL : StandardSQL;
    return sql({ dialect: sqlDialect });
  }
  if (language === 'xml') return xmlLanguage;
  if (language === 'hex') return hexLanguage;
  if (language === 'cron') return cronLanguage;
  return [];
}

export function CodeEditor({
  value,
  onChange,
  language,
  sqlDialect = 'standard',
  readOnly = false,
  label,
  placeholderText,
  lineWrapping = false,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const syncingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const languageCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const wrappingCompartment = useRef(new Compartment());


  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        syntaxHighlighting(toolboxHighlightStyle),
        editorTheme,
        EditorView.contentAttributes.of({
          'aria-label': label,
          spellcheck: 'false',
          autocapitalize: 'off',
          autocomplete: 'off',
        }),
        placeholderText ? placeholder(placeholderText) : [],
        languageCompartment.current.of(languageExtension(language, sqlDialect)),
        readOnlyCompartment.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
        wrappingCompartment.current.of(lineWrapping ? EditorView.lineWrapping : []),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !syncingRef.current) {
            onChangeRef.current?.(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The editor instance is intentionally created once; changing props reconfigure compartments below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.contentDOM.setAttribute('aria-label', label);
  }, [label]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: languageCompartment.current.reconfigure(languageExtension(language, sqlDialect)),
    });
  }, [language, sqlDialect]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrappingCompartment.current.reconfigure(lineWrapping ? EditorView.lineWrapping : []),
    });
  }, [lineWrapping]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;

    syncingRef.current = true;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
    syncingRef.current = false;
  }, [value]);

  return <div ref={hostRef} className={`code-editor ${readOnly ? 'code-editor--readonly' : ''}`} />;
}
