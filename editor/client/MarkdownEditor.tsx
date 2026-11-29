import { Marked } from 'marked';
import { useMemo, useRef, useState } from 'preact/hooks';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Szybki podgląd formatowania. Surowy HTML i podejrzane odnośniki nie są wykonywane.
const marked = new Marked({
  renderer: {
    html: ({ text }) => escape(text),
    link({ href, tokens }) {
      const safe = /^(https?:|mailto:|\/|#)/i.test(href) ? href : '#';
      return `<a href="${escape(safe)}" target="_blank" rel="noopener noreferrer">${this.parser.parseInline(tokens)}</a>`;
    },
    image: ({ text }) => escape(`[obraz: ${text}]`),
  },
});

export function MarkdownEditor({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(true);
  const html = useMemo(() => (preview ? (marked.parse(value) as string) : ''), [value, preview]);
  const words = useMemo(() => value.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, [value]);

  /** Wstawia znaczniki wokół zaznaczenia (z zachowaniem historii cofania). */
  function edit(transform: (selected: string) => string, wholeLines = false) {
    const el = area.current!;
    let { selectionStart: start, selectionEnd: end } = el;
    if (wholeLines) {
      start = el.value.lastIndexOf('\n', start - 1) + 1;
      const next = el.value.indexOf('\n', end);
      end = next < 0 ? el.value.length : next;
    }
    const insert = transform(el.value.slice(start, end));
    el.focus();
    el.setSelectionRange(start, end);
    if (!document.execCommand('insertText', false, insert)) el.setRangeText(insert, start, end, 'end');
    onChange(el.value);
  }

  const wrap = (mark: string, placeholder: string) => () => edit((s) => `${mark}${s || placeholder}${mark}`);
  const prefix = (make: (i: number) => string) => () =>
    edit((s) => (s || 'tekst').split('\n').map((line, i) => make(i) + line.replace(/^(#{1,6} |> |- |\d+\. )/, '')).join('\n'), true);

  const tools: [string, string, () => void][] = [
    ['B', 'Pogrubienie', wrap('**', 'pogrubienie')],
    ['I', 'Kursywa', wrap('*', 'kursywa')],
    ['Nagłówek', 'Nagłówek', prefix(() => '## ')],
    ['Śródtytuł', 'Mniejszy nagłówek', prefix(() => '### ')],
    ['Cytat', 'Cytat', prefix(() => '> ')],
    ['• Lista', 'Lista punktowana', prefix(() => '- ')],
    ['1. Lista', 'Lista numerowana', prefix((i) => `${i + 1}. `)],
    ['Link', 'Odnośnik', () => {
      const url = prompt('Adres odnośnika (https://…)');
      if (url) edit((s) => `[${s || 'tekst odnośnika'}](${url.trim()})`);
    }],
  ];

  return (
    <div class="md">
      <div class="toolbar" role="toolbar" aria-label="Formatowanie">
        {tools.map(([text, title, run]) => (
          <button type="button" title={title} onClick={run}>{text}</button>
        ))}
        <label class="check">
          <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.currentTarget.checked)} /> Podgląd obok
        </label>
      </div>
      <div class={preview ? 'md__panes' : 'md__panes md__panes--single'}>
        <textarea
          ref={area}
          aria-label={label}
          value={value}
          spellcheck
          onInput={(e) => onChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (!(e.metaKey || e.ctrlKey)) return;
            if (e.key === 'b') { e.preventDefault(); wrap('**', 'pogrubienie')(); }
            if (e.key === 'i') { e.preventDefault(); wrap('*', 'kursywa')(); }
          }}
        />
        {preview && <div class="md__preview" dangerouslySetInnerHTML={{ __html: html }} />}
      </div>
      <small>Słowa: {words}. Pusta linia rozpoczyna nowy akapit. Twój tekst jest zapisywany dokładnie tak, jak go wpiszesz.</small>
    </div>
  );
}
