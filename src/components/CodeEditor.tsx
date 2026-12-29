import { useEffect, useRef } from 'react';
import { EditorView, keymap, placeholder as cmPlaceholder } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { basicSetup } from 'codemirror';
import { indentWithTab } from '@codemirror/commands';
import { sql, PostgreSQL } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

interface Props {
  value: string;
  onChange: (v: string) => void;
  language: 'sql' | 'python';
  label: string;
  onRun?: () => void;
  onSubmit?: () => void;
  minHeight?: number;
  schema?: Record<string, string[]>;
  placeholder?: string;
}

const lightTheme = EditorView.theme({
  '&': { backgroundColor: '#ffffff' },
  '.cm-gutters': { backgroundColor: '#f8fafc', borderRight: '1px solid #e2e8f0' },
});

export default function CodeEditor({ value, onChange, language, label, onRun, onSubmit, minHeight = 220, schema, placeholder }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cbs = useRef({ onChange, onRun, onSubmit });
  cbs.current = { onChange, onRun, onSubmit };
  const themeComp = useRef(new Compartment());

  useEffect(() => {
    if (!host.current) return;
    const isDark = () => document.documentElement.classList.contains('dark');
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              cbs.current.onRun?.();
              return true;
            },
          },
          {
            key: 'Mod-Shift-Enter',
            run: () => {
              cbs.current.onSubmit?.();
              return true;
            },
          },
          // Escape lets keyboard users leave the editor (Tab is captured for indentation).
          {
            key: 'Escape',
            run: (v) => {
              v.contentDOM.blur();
              return true;
            },
          },
          indentWithTab,
        ]),
        language === 'sql' ? sql({ dialect: PostgreSQL, schema, upperCaseKeywords: true }) : python(),
        themeComp.current.of(isDark() ? oneDark : lightTheme),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) cbs.current.onChange(u.state.doc.toString());
        }),
        EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true' }),
        EditorView.theme({
          '&': { fontSize: '13.5px', minHeight: `${minHeight}px` },
          '.cm-scroller': { fontFamily: 'var(--font-mono)', minHeight: `${minHeight}px` },
        }),
        ...(placeholder ? [cmPlaceholder(placeholder)] : []),
      ],
    });
    const v = new EditorView({ state, parent: host.current });
    view.current = v;
    const obs = new MutationObserver(() => {
      v.dispatch({ effects: themeComp.current.reconfigure(isDark() ? oneDark : lightTheme) });
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      obs.disconnect();
      v.destroy();
    };
    // The editor is created once per language/schema; value changes from outside are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, label]);

  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  return (
    <div>
      <div ref={host} className="overflow-hidden rounded-lg border border-slate-300 dark:border-ink-600" />
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Ctrl/Cmd + Enter to run{onSubmit ? ', Ctrl/Cmd + Shift + Enter to submit' : ''}. Press Esc, then Tab, to leave the editor.
      </p>
    </div>
  );
}
