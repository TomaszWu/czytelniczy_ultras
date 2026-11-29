import { useRef, useState } from 'preact/hooks';
import type { Photo } from '../../core/schema.ts';
import { api } from './api.ts';
import { Dropzone, move, useToast } from './ui.tsx';

interface Props {
  slug: string;
  kind: 'cover' | 'error';
  photos: Photo[];
  /** Funkcja aktualizująca — przesyłanie trwa, a lista może się w tym czasie zmienić. */
  onChange: (update: (photos: Photo[]) => Photo[]) => void;
}

export const media = (slug: string, file: string, width = 360) =>
  `/media/${encodeURIComponent(slug)}/${encodeURIComponent(file.replace(/^\.\//, ''))}?w=${width}`;

export async function upload(slug: string, file: File, kind: 'cover' | 'error') {
  return api<{ file: string; duplicates: string[] }>('POST', `/api/entries/${slug}/photos?kind=${kind}`, file);
}

export function Photos({ slug, kind, photos, onChange }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const dragged = useRef<number | null>(null);

  async function add(files: File[], replace?: number) {
    for (const [i, file] of files.entries()) {
      setBusy(`Przetwarzam ${i + 1} z ${files.length}: ${file.name}`);
      try {
        const result = await upload(slug, file, kind);
        if (result.duplicates.length) toast(`Uwaga: takie zdjęcie jest już we wpisie: ${result.duplicates.join(', ')}`, 'error');
        onChange((current) => {
          if (current.some((p) => p.file === result.file)) {
            toast('To zdjęcie już tu jest.', 'error');
            return current;
          }
          const photo: Photo = { file: result.file, alt: '', fit: 'auto' };
          if (replace === undefined) return [...current, photo];
          return current.map((p, j) => (j === replace ? { ...photo, alt: p.alt, fit: p.fit } : p));
        });
      } catch (error) {
        toast(`${file.name}: ${(error as Error).message}`, 'error');
      }
    }
    setBusy('');
  }

  const patch = (index: number, change: Partial<Photo>) =>
    onChange((current) => current.map((p, i) => (i === index ? { ...p, ...change } : p)));

  return (
    <div class="photos">
      <ul>
        {photos.map((photo, i) => (
          <li
            key={photo.file}
            class="photo"
            draggable
            onDragStart={() => (dragged.current = i)}
            onDragEnd={() => (dragged.current = null)}
            onDragOver={(e) => dragged.current !== null && e.preventDefault()}
            onDrop={(e) => {
              const from = dragged.current;
              if (from === null) return;
              e.preventDefault();
              onChange((current) => move(current, from, i));
            }}
          >
            <a href={media(slug, photo.file, 800)} target="_blank" rel="noopener">
              <img src={media(slug, photo.file)} alt={photo.alt || 'Podgląd zdjęcia'} draggable={false} />
            </a>
            {kind === 'cover' && i === 0 && <span class="tag">Główna</span>}
            <input aria-label="Opis alternatywny" placeholder="Opis alternatywny (co widać)" value={photo.alt} onInput={(e) => patch(i, { alt: e.currentTarget.value })} />
            {kind === 'cover' && i === 0 && (
              <select aria-label="Sposób kadrowania na liście" value={photo.fit} onChange={(e) => patch(i, { fit: e.currentTarget.value as Photo['fit'] })}>
                <option value="auto">Na liście: automatycznie</option>
                <option value="contain">Na liście: całe zdjęcie</option>
                <option value="cover">Na liście: wypełnij kadr 3:4 (przytnie brzegi)</option>
              </select>
            )}
            <div class="row">
              <button type="button" title="Przesuń wcześniej" disabled={i === 0} onClick={() => onChange((c) => move(c, i, i - 1))}>←</button>
              <button type="button" title="Przesuń dalej" disabled={i === photos.length - 1} onClick={() => onChange((c) => move(c, i, i + 1))}>→</button>
              {kind === 'cover' && i > 0 && (
                <button type="button" onClick={() => onChange((c) => move(c, i, 0))}>Ustaw jako główną</button>
              )}
              <label class="button">
                Podmień
                <input type="file" class="sr" accept="image/*,.heic" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) void add([f], i); e.currentTarget.value = ''; }} />
              </label>
              <button type="button" class="danger" onClick={() => confirm('Usunąć to zdjęcie z wpisu? Po zapisaniu trafi do kosza.') && onChange((c) => c.filter((_, j) => j !== i))}>Usuń</button>
            </div>
          </li>
        ))}
      </ul>
      <Dropzone onFiles={(files) => void add(files)} label={busy || 'Przeciągnij zdjęcia tutaj albo kliknij, aby wybrać (można wiele naraz)'} />
    </div>
  );
}
