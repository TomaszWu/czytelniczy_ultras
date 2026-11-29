/**
 * npm run import:instagram -- <archiwum.zip|katalog> [...więcej] [--dry-run] [--ai]
 *
 * Tworzy wyłącznie SZKICE (prywatne). Nic nie jest publikowane. Ponowne uruchomienie nie dubluje treści.
 * Wygodniejsza droga z przeglądem i poprawkami: npm run editor → „Importuj z Instagrama”.
 */
import { existsSync } from 'node:fs';
import { workspace } from '../core/paths.ts';
import { count, FORMS } from '../core/plural.ts';
import { createStore } from '../core/store.ts';
import { createAiClassifier } from '../importer/ai.ts';
import { applyPlan, report } from '../importer/apply.ts';
import { savePlan, scan } from '../importer/plan.ts';

if (existsSync('.env')) process.loadEnvFile('.env');

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const paths = args.filter((a) => !a.startsWith('--'));
const unknown = [...flags].filter((f) => !['--dry-run', '--ai'].includes(f));
if (!paths.length || unknown.length) {
  console.log('Użycie: npm run import:instagram -- <archiwum.zip|katalog> [--dry-run] [--ai]');
  process.exit(1);
}
const dryRun = flags.has('--dry-run');
const store = createStore(workspace());

try {
  const ai = flags.has('--ai') ? await createAiClassifier() : undefined;
  if (ai) console.log('Analiza AI włączona: zdjęcia i opisy postów zostaną wysłane do Anthropic (usługa płatna).');
  const plan = await scan(store, paths, {
    ai,
    onProgress: (done, total) => process.stdout.isTTY && process.stdout.write(`\rAnaliza: ${done}/${total}`),
  });
  console.log(`\nPliki z publikacjami: ${plan.files.join(', ')}`);
  console.log(`Do zaimportowania: ${plan.groups.length} pozycji. Już zaimportowane posty: ${plan.alreadyImported}.\n`);
  for (const group of plan.groups) {
    const media = group.posts.flatMap((p) => p.media);
    console.log(
      `• ${group.posts[0]!.timestamp.slice(0, 10)}  ${group.title || '(bez tytułu)'} — ${group.authors.join(', ') || '?'}  ` +
        `[${count(group.posts.length, FORMS.post)}, zdjęcia: ${media.filter((m) => m.kind === 'cover' || m.kind === 'extra').length}, błędy: ${media.filter((m) => m.kind === 'error').length}]`,
    );
  }
  for (const warning of plan.warnings) console.log(`⚠ ${warning}`);

  if (dryRun) {
    const { results } = await applyPlan(store, plan, { groupIds: plan.groups.map((g) => g.id), dryRun: true });
    console.log('\nTRYB PRÓBNY (--dry-run): niczego nie zapisano.\n');
    console.log(report(plan, plan.groups, results).split('### Post')[0]);
    const summary = (action: string) => results.filter((r) => r.action === action).length;
    console.log(`Utworzono by: ${summary('utworzono')}, uzupełniono by: ${summary('uzupełniono')}, pominięto by: ${summary('pominięto')}.`);
  } else if (plan.groups.length) {
    await savePlan(store, plan);
    const { results, reportFile } = await applyPlan(store, plan, { groupIds: plan.groups.map((g) => g.id) });
    for (const r of results) console.log(`${r.action.padEnd(12)} ${r.title}${r.slug ? ` → ${r.slug}` : ''} ${r.notes.join(' ')}`);
    console.log(`\nRaport: ${reportFile}\nSzkice czekają na sprawdzenie: npm run editor`);
  } else console.log('Nie ma nic nowego do zaimportowania.');
} catch (error) {
  console.error(`\nImport przerwany: ${(error as Error).message}`);
  process.exit(1);
}
