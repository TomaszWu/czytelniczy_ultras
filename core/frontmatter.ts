import { parse, stringify } from 'yaml';

export function parseDocument(source: string): { data: Record<string, unknown>; body: string } {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!match) throw new Error('Brak nagłówka YAML (---) na początku pliku');
  const data = parse(match[1]!) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('Nagłówek YAML nie jest obiektem');
  return { data: data as Record<string, unknown>, body: match[2]!.replace(/^\r?\n/, '') };
}

/** Usuwa puste wartości, żeby pliki pozostały czytelne. */
function prune(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prune);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
        .map(([k, v]) => [k, prune(v)]),
    );
  }
  return value;
}

/** Treść recenzji zapisywana jest dokładnie tak, jak ją wpisano (ujednolicamy tylko końce linii). */
export function serializeDocument(data: object, body: string): string {
  const yaml = stringify(prune(data), { lineWidth: 0, version: '1.1' });
  const text = body.replace(/\r\n?/g, '\n');
  return `---\n${yaml}---\n\n${text}${text && !text.endsWith('\n') ? '\n' : ''}`;
}
