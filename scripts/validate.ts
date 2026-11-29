/** npm run validate — sprawdza wszystko, co trafi na stronę. Kod wyjścia 1 przy błędach. */
import { execFileSync } from 'node:child_process';
import { workspace } from '../core/paths.ts';
import { createStore } from '../core/store.ts';
import { validateSite } from '../core/validate.ts';
import { count, FORMS } from '../core/plural.ts';

if (process.env.ULTRAS_PREVIEW === '1') {
  console.error('Nie wolno budować strony w trybie podglądu (ULTRAS_PREVIEW=1) — zawierałaby szkice.');
  process.exit(1);
}

const store = createStore(workspace());
const issues = await validateSite(store);

// Zabezpieczenie przed wyciekiem: prywatne katalogi nie mogą być śledzone przez Git.
try {
  const tracked = execFileSync('git', ['ls-files', '--', 'content-private', 'demo', '.env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (tracked) issues.push({ level: 'error', message: `Prywatne pliki są w repozytorium: ${tracked.split('\n').slice(0, 5).join(', ')}. Usuń je poleceniem git rm --cached.` });
} catch {
  /* projekt bez Gita */
}
const errors = issues.filter((i) => i.level === 'error');
const warnings = issues.filter((i) => i.level === 'warning');
for (const issue of [...errors, ...warnings]) {
  console.log(`${issue.level === 'error' ? '✖ BŁĄD' : '⚠ uwaga'}  ${issue.slug ? `[${issue.slug}] ` : ''}${issue.message}`);
}
const { entries } = await store.list(['published']);
console.log(`\nSprawdzono: ${count(entries.length, FORMS.ksiazka)}. Błędy: ${errors.length}, uwagi: ${warnings.length}.`);
process.exit(errors.length ? 1 : 0);
