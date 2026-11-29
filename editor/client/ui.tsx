import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Issue } from './api.ts';

export const Toast = createContext<(message: string, kind?: 'ok' | 'error') => void>(() => {});
export const useToast = () => useContext(Toast);

/** Ochrona przed utratą niezapisanych zmian przy zmianie widoku i zamykaniu karty. */
export const dirtyGuard = { dirty: false };

export function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return <p class="ok">✓ Nie znaleziono problemów.</p>;
  return (
    <ul class="issues">
      {issues.map((i) => (
        <li class={i.level}>
          <strong>{i.level === 'error' ? 'Trzeba poprawić' : 'Uwaga'}:</strong> {i.slug ? `[${i.slug}] ` : ''}
          {i.message}
        </li>
      ))}
    </ul>
  );
}

export function Field(props: { label: string; hint?: string; children: ComponentChildren; wide?: boolean }) {
  return (
    <label class={props.wide ? 'field field--wide' : 'field'}>
      <span>{props.label}</span>
      {props.children}
      {props.hint && <small>{props.hint}</small>}
    </label>
  );
}

const split = (text: string) => text.split(';').map((v) => v.trim()).filter(Boolean);

/** Lista wartości (autorzy, tłumacze, tagi) wpisywana po średniku, z podpowiedziami. */
export function ListInput(props: { value: string[]; onChange: (v: string[]) => void; suggestions?: string[]; id: string; placeholder?: string }) {
  const [text, setText] = useState(props.value.join('; '));
  const last = useRef(props.value.join('\u0000'));
  useEffect(() => {
    const incoming = props.value.join('\u0000');
    if (incoming !== last.current) {
      last.current = incoming;
      setText(props.value.join('; '));
    }
  }, [props.value]);
  const prefix = text.includes(';') ? `${text.slice(0, text.lastIndexOf(';') + 1)} ` : '';
  return (
    <>
      <input
        value={text}
        list={props.suggestions ? props.id : undefined}
        placeholder={props.placeholder}
        onInput={(e) => {
          const next = e.currentTarget.value;
          setText(next);
          const values = split(next);
          last.current = values.join('\u0000');
          props.onChange(values);
        }}
      />
      {props.suggestions && (
        <datalist id={props.id}>
          {props.suggestions.map((s) => (
            <option value={prefix + s} />
          ))}
        </datalist>
      )}
    </>
  );
}

export function Dropzone(props: { onFiles: (files: File[]) => void; label: string; multiple?: boolean; accept?: string }) {
  const [over, setOver] = useState(false);
  const accept = props.accept ?? 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/tiff,.heic';
  return (
    <label
      class={over ? 'dropzone dropzone--over' : 'dropzone'}
      onDragOver={(e) => {
        if (!e.dataTransfer?.types.includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = [...(e.dataTransfer?.files ?? [])];
        if (files.length) props.onFiles(props.multiple === false ? files.slice(0, 1) : files);
      }}
    >
      <input
        type="file"
        class="sr"
        accept={accept}
        multiple={props.multiple !== false}
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])];
          e.currentTarget.value = '';
          if (files.length) props.onFiles(files);
        }}
      />
      {props.label}
    </label>
  );
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
