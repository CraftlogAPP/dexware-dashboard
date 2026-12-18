// Ländernamen wie die WinterDex-App (17.12.2026): src/winterdex/landNamen.ts entsteht aus den Wörterbüchern der App
// (mobile/src/i18n/<sprache>/typen.ts, Schlüssel typen.landName.<ISO>) — damit die Länder beim Anlegen eines Betriebs im
// Browser genauso heißen und genauso sortiert sind wie in der App (types.ts landAuswahl).
//   node tools/i18n/landnamen.mjs <…/mobile>             prüft (rc 1 bei Abweichung)
//   node tools/i18n/landnamen.mjs <…/mobile> --schreiben schreibt die Datei neu
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ZIEL = path.join(W, 'src/winterdex/landNamen.ts');
const SPRACHEN = ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'];

/** Ländernamen je Sprache aus den Wörterbüchern der App */
export function ausApp(mobile) {
  const tab = {};
  for (const s of SPRACHEN) {
    const src = readFileSync(path.join(mobile, 'src/i18n', s, 'typen.ts'), 'utf8');
    const namen = {};
    for (const m of src.matchAll(/^\s*'typen\.landName\.([A-Z]{2})':\s*'((?:[^'\\]|\\.)*)',?\s*$/gm)) namen[m[1]] = m[2].replace(/\\'/g, "'");
    if (!Object.keys(namen).length) throw new Error(`keine Ländernamen in ${s}/typen.ts`);
    tab[s] = namen;
  }
  return tab;
}

export function quelltext(tab) {
  const z = (t) => `'${String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const zeilen = SPRACHEN.map((s) => `  ${s}: { ${Object.entries(tab[s]).map(([k, v]) => `${k}: ${z(v)}`).join(', ')} },`);
  return [
    '// ERZEUGT von tools/i18n/landnamen.mjs aus den Wörterbüchern der WinterDex-App (mobile/src/i18n/<sprache>/typen.ts,',
    '// typen.landName.*) — nicht von Hand ändern. Abgleich: tests/onboarding-laender.test.mjs [Namen] (mit WINTERDEX_MOBILE).',
    "import type { Sprache } from '../i18n/index.ts';",
    '',
    'export const LAND_NAMEN: Readonly<Record<Sprache, Readonly<Record<string, string>>>> = {',
    ...zeilen,
    '};',
    '',
  ].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mobile = process.argv[2];
  if (!mobile) {
    console.error('Aufruf: node tools/i18n/landnamen.mjs <…/mobile> [--schreiben]');
    process.exit(2);
  }
  const soll = quelltext(ausApp(mobile));
  if (process.argv.includes('--schreiben')) {
    writeFileSync(ZIEL, soll);
    console.log('geschrieben:', path.relative(W, ZIEL));
  } else {
    let ist = '';
    try {
      ist = readFileSync(ZIEL, 'utf8').replace(/\r\n/g, '\n');
    } catch {}
    console.log(ist === soll ? 'gleich mit der App' : 'ABWEICHUNG — mit --schreiben neu erzeugen');
    process.exit(ist === soll ? 0 : 1);
  }
}
