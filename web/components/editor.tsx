'use client';
import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorState, Compartment, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { StreamLanguage, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { yaml } from '@codemirror/legacy-modes/mode/yaml';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import type { Issue } from '@/lib/api';
const lang = (p: string): Extension => /\.swift$/.test(p) ? StreamLanguage.define(swift) : /\.(tsx?|jsx?|mjs|cjs)$/.test(p) ? javascript({ jsx: true, typescript: /\.tsx?$/.test(p) }) : /\.(html?|vue|svelte|xml|plist|svg)$/.test(p) ? html() : /\.(css|scss)$/.test(p) ? css() : /\.(json|xcstrings)$/.test(p) ? json() : /\.ya?ml$/.test(p) ? StreamLanguage.define(yaml) : [];
const look = EditorView.theme({ '&': { height: '100%', backgroundColor: '#0c0e0d', fontSize: '13px' }, '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' }, '.cm-gutters': { backgroundColor: '#0c0e0d', border: 0, color: '#5f6962' }, '.cm-cursor': { borderLeftColor: '#b7f36b' }, '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: '#2f3d2a !important' }, '.cm-panels, .cm-tooltip': { backgroundColor: '#181c19', color: '#f5f7f5', borderColor: '#303731' }, '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: '#141715' }, '&.cm-focused': { outline: 'none' }, '@media (max-width: 767px)': { '.cm-content': { fontSize: '16px' } } }, { dark: true });
export default function Editor({ path, text, issues, jump, onChange, onSave }: { path: string; text: string; issues: Issue[]; jump: { line: number; n: number } | null; onChange: (t: string) => void; onSave: () => void }) {
  const box = useRef<HTMLDivElement>(null), view = useRef<EditorView | null>(null), cb = useRef({ onChange, onSave }); cb.current = { onChange, onSave };
  useEffect(() => {
    const v = new EditorView({ parent: box.current!, state: EditorState.create({ doc: text, extensions: [keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => (cb.current.onSave(), true) }]), basicSetup, lintGutter(), indentUnit.of(/\.swift$/.test(path) ? '    ' : '  '), new Compartment().of(lang(path)), syntaxHighlighting(oneDarkHighlightStyle), look, EditorView.lineWrapping, EditorView.contentAttributes.of({ 'aria-label': `Код файла ${path}`, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }), EditorView.updateListener.of(u => { if (u.docChanged) cb.current.onChange(u.state.doc.toString()); })] }) });
    view.current = v; return () => { v.destroy(); view.current = null; };
  }, [path]); // eslint-disable-line
  // текст поменялся не руками: применили ответ ИИ или обновили файлы
  useEffect(() => { const v = view.current; if (v && v.state.doc.toString() !== text) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } }); }, [text]);
  useEffect(() => { const v = view.current; if (!v) return; v.dispatch(setDiagnostics(v.state, issues.filter(i => i.line <= v.state.doc.lines).map(i => { const l = v.state.doc.line(i.line); return { from: Math.min(l.from + i.col - 1, l.to), to: l.to, severity: i.level, message: i.text }; }))); }, [issues, path]);
  useEffect(() => { const v = view.current; if (!v || !jump) return; const l = v.state.doc.line(Math.min(jump.line, v.state.doc.lines)); v.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) }); if (matchMedia('(min-width:768px)').matches) v.focus(); }, [jump, path]);
  return <div ref={box} className="h-full min-h-0 overflow-hidden" />;
}
