/**
 * Wysyłka posta na Instagram — uruchamia go GitHub Action `instagram.yml` (docs/instagram.md).
 * Bierze opis i zdjęcia z OPUBLIKOWANEJ strony (/instagram/<adres>.json), czyli dokładnie to, co widać w podglądzie
 * panelu po wysłaniu zmian. Nie zmienia niczego w repozytorium.
 *
 * Zmienne: INSTAGRAM_TOKEN (sekret), SLUG, PONOWNIE ("true" = pomiń sprawdzanie, czy post już jest),
 * SITE_URL (opcjonalnie; domyślnie `siteUrl` z src/data/settings.yaml), INSTAGRAM_API_VERSION (opcjonalnie),
 * INSTAGRAM_ACCOUNT (opcjonalnie: nazwa konta, gdy token obejmuje kilka kont).
 *
 * Uruchamiany samym Node (bez zależności), więc tylko wbudowane moduły i typy wymazywalne.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import type { PublishedPost } from '../core/instagram.ts';

// Instagram API z Unified Login (nowe aplikacje Meta od 2026 nie mogą używać logowania przez Instagram / graph.instagram.com).
const API = `https://graph.facebook.com/${process.env.INSTAGRAM_API_VERSION || 'v27.0'}`;
const token = process.env.INSTAGRAM_TOKEN ?? '';
const slug = (process.env.SLUG ?? '').trim();
const again = process.env.PONOWNIE === 'true';

function fail(message: string): never {
  console.error(`::error::${message}`);
  summary(`❌ ${message}`);
  process.exit(1);
}

function summary(line: string) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`);
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function graph<T>(method: 'GET' | 'POST', path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams({ ...params, access_token: token });
  const response = await fetch(method === 'GET' ? `${API}${path}?${query}` : `${API}${path}`, {
    method,
    ...(method === 'POST' && { body: query }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
  if (!response.ok || data.error) {
    const error = data.error ?? {};
    if (error.code === 190) fail('Token Instagrama wygasł albo jest nieprawidłowy. Wygeneruj nowy i zapisz go w sekrecie INSTAGRAM_TOKEN (docs/instagram.md).');
    fail(`Instagram odrzucił żądanie (${path}): ${error.message ?? `HTTP ${response.status}`}`);
  }
  return data as T;
}

/** Instagram przetwarza zdjęcie chwilę po utworzeniu kontenera — czekamy na FINISHED. */
async function ready(container: string) {
  for (let i = 0; i < 40; i++) {
    const { status_code: status } = await graph<{ status_code?: string }>('GET', `/${container}`, { fields: 'status_code' });
    if (status === 'FINISHED') return;
    if (status === 'ERROR' || status === 'EXPIRED') fail(`Instagram nie przetworzył zdjęcia (status ${status}).`);
    await sleep(3000);
  }
  fail('Instagram zbyt długo przetwarza zdjęcia — spróbuj ponownie za kilka minut.');
}

if (!token) fail('Brak sekretu INSTAGRAM_TOKEN w ustawieniach repozytorium (docs/instagram.md).');
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) fail(`Nieprawidłowy adres wpisu: „${slug}”.`);

const siteUrl = (process.env.SITE_URL || /^siteUrl:\s*["']?([^"'\s]+)/m.exec(readFileSync('src/data/settings.yaml', 'utf8'))?.[1] || '').replace(/\/?$/, '/');
if (!siteUrl.startsWith('https://')) fail('Brak adresu strony (siteUrl w Ustawieniach panelu).');

const jsonUrl = new URL(`instagram/${slug}.json`, siteUrl);
const response = await fetch(jsonUrl, { cache: 'no-store' });
if (response.status === 404) fail(`Na stronie nie ma posta dla „${slug}” (${jsonUrl}). Wpis musi być opublikowany i wdrożony, a nie zaimportowany z Instagrama.`);
if (!response.ok) fail(`Nie udało się pobrać ${jsonUrl} (HTTP ${response.status}).`);
const post = (await response.json()) as PublishedPost;

const blocking = post.problems.filter((p) => p.level === 'error');
if (blocking.length) fail(`Post ma problemy do poprawienia: ${blocking.map((p) => p.message).join(' ')}`);
const images = post.images.map((image) => new URL(image, jsonUrl).href);
if (!images.length) fail('Post nie ma zdjęć.');

// Konto Instagrama przypisane do tokenu (Unified Login: /me nie zwraca konta Instagrama).
const accounts = await graph<{ data: { id: string; username?: string }[] }>('GET', '/me/assigned_instagram_accounts', { fields: 'id,username' });
const wanted = (process.env.INSTAGRAM_ACCOUNT ?? '').replace(/^@/, '');
const account = wanted ? accounts.data.find((a) => a.username === wanted) : accounts.data[0];
if (!account) fail(wanted ? `Token nie obejmuje konta @${wanted}.` : 'Token nie obejmuje żadnego konta na Instagramie.');
if (!wanted && accounts.data.length > 1) fail(`Token obejmuje kilka kont (${accounts.data.map((a) => `@${a.username}`).join(', ')}) — ustaw zmienną INSTAGRAM_ACCOUNT w workflow.`);
const me = { user_id: account.id, username: account.username ?? account.id };
console.log(`Konto: @${me.username}, wpis: ${slug}, zdjęć: ${images.length}`);

if (!again) {
  const recent = await graph<{ data: { caption?: string; permalink?: string }[] }>('GET', `/${me.user_id}/media`, { fields: 'caption,permalink', limit: '50' });
  const same = recent.data.find((m) => m.caption && normalize(m.caption) === normalize(post.caption));
  if (same) fail(`Ten post już jest na Instagramie: ${same.permalink ?? '(bez linku)'}. Żeby wysłać mimo to, zaznacz „ponownie”.`);
}

let creation: string;
if (images.length === 1) {
  creation = (await graph<{ id: string }>('POST', `/${me.user_id}/media`, { image_url: images[0]!, caption: post.caption })).id;
} else {
  const children: string[] = [];
  for (const url of images) {
    const { id } = await graph<{ id: string }>('POST', `/${me.user_id}/media`, { image_url: url, is_carousel_item: 'true' });
    await ready(id);
    children.push(id);
  }
  creation = (await graph<{ id: string }>('POST', `/${me.user_id}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption: post.caption })).id;
}
await ready(creation);
const { id: media } = await graph<{ id: string }>('POST', `/${me.user_id}/media_publish`, { creation_id: creation });
const { permalink } = await graph<{ permalink?: string }>('GET', `/${media}`, { fields: 'permalink' });
console.log(`Opublikowano: ${permalink ?? media}`);
summary(`✅ Opublikowano na Instagramie: ${permalink ?? media}`);

