import { useEffect, useState } from 'preact/hooks';
import type { Category, Settings } from '../../core/schema.ts';
import { slugify } from '../../core/slug.ts';
import { api } from './api.ts';
import { MarkdownEditor } from './MarkdownEditor.tsx';
import { dirtyGuard, Field, move, useToast } from './ui.tsx';

interface About {
  title: string;
  lead: string;
  approved: boolean;
  body: string;
}
interface Loaded {
  settings: Settings;
  categories: Category[];
  about: About;
}

const FIELDS: [keyof Settings, string, string?][] = [
  ['siteUrl', 'Adres opublikowanej strony', 'np. https://nazwa.github.io/ultras/ — potrzebny do kopiowania linków i RSS'],
  ['kicker', 'Napis nad logotypem'],
  ['tagline', 'Hasło pod logotypem'],
  ['speech', 'Tekst w dymku'],
  ['description', 'Opis strony (dla wyszukiwarek)'],
  ['instagramUrl', 'Instagram'],
  ['youtubeUrl', 'Materiał źródłowy (YouTube)'],
];

export function SettingsView({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [value, setValue] = useState<Loaded | null>(null);
  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState('');
  dirtyGuard.dirty = dirty;

  useEffect(() => {
    api<Loaded>('GET', '/api/settings').then(setValue, (e) => toast(e.message, 'error'));
    return () => {
      dirtyGuard.dirty = false;
    };
  }, []);
  if (!value) return <p class="muted">Wczytuję…</p>;

  const change = (patch: Partial<Loaded>) => {
    setValue({ ...value, ...patch });
    setDirty(true);
  };

  async function save() {
    try {
      await api('PUT', '/api/settings', { settings: value!.settings });
      await api('PUT', '/api/categories', { categories: value!.categories });
      await api('PUT', '/api/about', value!.about);
      setDirty(false);
      await reload();
      toast('Zapisano. Na stronie pojawi się po publikacji.');
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }

  function addCategory() {
    const id = slugify(name);
    if (!id || value!.categories.some((c) => c.id === id)) return toast('Podaj nową, unikalną nazwę.', 'error');
    change({ categories: [...value!.categories, { id, label: name.trim() }] });
    setName('');
  }

  return (
    <>
      <div class="head">
        <h1>Ustawienia</h1>
        <button class="primary" disabled={!dirty} onClick={() => void save()}>Zapisz ustawienia</button>
      </div>
      <section class="panel">
        <h2>Strona</h2>
        <div class="grid">
          {FIELDS.map(([key, label, hint]) => (
            <Field label={label} hint={hint} wide>
              {key === 'speech' || key === 'description' ? (
                <textarea rows={2} value={value.settings[key]} onInput={(e) => change({ settings: { ...value.settings, [key]: e.currentTarget.value } })} />
              ) : (
                <input value={value.settings[key]} onInput={(e) => change({ settings: { ...value.settings, [key]: e.currentTarget.value } })} />
              )}
            </Field>
          ))}
        </div>
      </section>
      <section class="panel">
        <h2>Kategorie błędów</h2>
        <ul class="categories">
          {value.categories.map((category, i) => (
            <li key={category.id} class="row">
              <input aria-label={`Nazwa kategorii ${category.id}`} value={category.label} onInput={(e) => { const label = e.currentTarget.value; change({ categories: value.categories.map((c) => (c.id === category.id ? { ...c, label } : c)) }); }} />
              <button aria-label="Wyżej" disabled={i === 0} onClick={() => change({ categories: move(value.categories, i, i - 1) })}>↑</button>
              <button aria-label="Niżej" disabled={i === value.categories.length - 1} onClick={() => change({ categories: move(value.categories, i, i + 1) })}>↓</button>
              <button class="danger" onClick={() => confirm(`Usunąć kategorię „${category.label}”?`) && change({ categories: value.categories.filter((c) => c.id !== category.id) })}>Usuń</button>
            </li>
          ))}
        </ul>
        <div class="row">
          <input aria-label="Nowa kategoria" placeholder="Nowa kategoria" value={name} onInput={(e) => setName(e.currentTarget.value)} />
          <button onClick={addCategory}>Dodaj</button>
        </div>
      </section>
      <section class="panel">
        <h2>Strona „O Ultrasie”</h2>
        <div class="grid">
          <Field label="Tytuł" wide><input value={value.about.title} onInput={(e) => change({ about: { ...value.about, title: e.currentTarget.value } })} /></Field>
          <Field label="Wstęp" wide><textarea rows={2} value={value.about.lead} onInput={(e) => change({ about: { ...value.about, lead: e.currentTarget.value } })} /></Field>
        </div>
        <MarkdownEditor label="Treść strony O Ultrasie" value={value.about.body} onChange={(body) => change({ about: { ...value.about, body } })} />
        <label class="check"><input type="checkbox" checked={value.about.approved} onChange={(e) => change({ about: { ...value.about, approved: e.currentTarget.checked } })} /> Tekst sprawdzony i zaakceptowany przeze mnie</label>
      </section>
    </>
  );
}
