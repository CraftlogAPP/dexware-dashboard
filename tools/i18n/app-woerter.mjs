// App-Wörterbücher (WinterDex mobile/src/i18n) laden und mit den deutschen Dashboard-Texten abgleichen.
// Gleicher deutscher Text (Zeichen für Zeichen, Platzhalter-Namen egal) → die Übersetzung der App gilt auch im Dashboard,
// damit Büro und Handy dieselben Wörter benutzen. Mehrzahl-Schlüssel der App (…_one/_few/_many/_other): nur, wenn kein
// gewöhnlicher Schlüssel passt — „_one“ für den Eins-Zweig, „_other“ für den Mehrzahl-Zweig samt den Formen few/many/one
// (ausAppMitFormen; welche Formen eine Sprache braucht: mehrzahl.mjs).
import { readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let haken = false;
function endungenErgaenzen() {
  if (haken) return;
  haken = true;
  // die App importiert ohne Endung ('./allg') — wie Metro/TypeScript: .ts ergänzen
  registerHooks({
    resolve(spec, ctx, next) {
      try {
        return next(spec, ctx);
      } catch (e) {
        if (/^\.\.?\//.test(spec) && !/\.\w+$/.test(spec)) {
          for (const end of ['.ts', '.tsx', '/index.ts']) {
            try {
              return next(spec + end, ctx);
            } catch {
              /* nächste Endung */
            }
          }
        }
        throw e;
      }
    },
  });
}

/** { de: {k: text}, en: {...}, … } aus <ordner>/<sprache>/index.ts (Standard-Export); nur = ['de'] lädt nur diese */
export async function appWoerterLaden(ordner, nur = null) {
  endungenErgaenzen();
  const sprachen = readdirSync(ordner, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name))
    .map((d) => d.name)
    .filter((s) => !nur || nur.includes(s))
    .sort();
  const out = {};
  for (const s of sprachen) out[s] = (await import(pathToFileURL(path.join(ordner, s, 'index.ts')).href)).default;
  return out;
}

const PH = /\{\{(\w+)\}\}/g;
const form = (t) => t.replace(PH, '{{#}}');

/**
 * App-Schlüssel mit gleichem deutschem Text, aber anderer Bedeutung als im Dashboard — nie übernehmen:
 *  - „{{h}} Uhr“ = volle Stunde („6 Uhr“ → „6:00“); im Dashboard ist „{{…}} Uhr“ immer eine fertige Uhrzeit („05:50 Uhr“ →
 *    „05:50“, nicht „05:50:00“) wie allg.uhr der App
 */
const ANDERE_BEDEUTUNG = new Set(['heuteNacht.sprich.uhr', 'team.stand.stundeVoll']);

/** Index: deutsche Form (Platzhalter neutral) → [{key, namen, mehrzahl?}] (mehrzahl: Stamm + Endung one/other der App) */
export function appIndex(appDe) {
  const idx = new Map();
  for (const [k, v] of Object.entries(appDe)) {
    if (typeof v !== 'string' || ANDERE_BEDEUTUNG.has(k)) continue;
    const pm = /^(.+)_(zero|one|two|few|many|other)$/.exec(k);
    // deutsche Mehrzahl-Schlüssel der App: nur one (Eins-Zweig) und other (Mehrzahl-Zweig)
    if (pm && pm[2] !== 'one' && pm[2] !== 'other') continue;
    const f = form(v);
    if (!idx.has(f)) idx.set(f, []);
    idx.get(f).push({ key: k, namen: [...v.matchAll(PH)].map((m) => m[1]), ...(pm ? { mehrzahl: { stamm: pm[1], art: pm[2] } } : {}) });
  }
  return idx;
}

/**
 * Übersetzung eines Dashboard-Texts aus der App (oder null).
 * Mehrere App-Schlüssel mit gleichem deutschem Text: die häufigste Übersetzung; bei Gleichstand die des ersten Schlüssels.
 */
export function ausApp(deText, idx, appL) {
  return ausAppMitFormen(deText, idx, appL)?.text ?? null;
}

/**
 * Wie ausApp, dazu bei einem Treffer auf „<stamm>_other“ der App die übrigen Formen der Sprache (few/many/one …) mit
 * denselben Platzhaltern: { text, formen: { few: …, many: … } }. Gewöhnliche Schlüssel gehen vor.
 */
export function ausAppMitFormen(deText, idx, appL) {
  const alle = idx.get(form(deText));
  if (!alle) return null;
  const gewoehnlich = alle.filter((x) => !x.mehrzahl);
  const r = gewaehlt(deText, gewoehnlich.length ? gewoehnlich : alle, appL);
  if (!r) return null;
  const mz = r.treffer.mehrzahl;
  if (!mz || mz.art !== 'other') return { text: r.text, formen: {} };
  const formen = {};
  for (const c of ['zero', 'one', 'two', 'few', 'many']) {
    const roh = appL[`${mz.stamm}_${c}`];
    if (typeof roh === 'string') formen[c] = roh.replace(PH, (m, n) => (r.um.has(n) ? `{{${r.um.get(n)}}}` : m));
  }
  return { text: r.text, formen };
}

function gewaehlt(deText, treffer, appL) {
  const unsere = [...deText.matchAll(PH)].map((m) => m[1]);
  const zaehl = new Map();
  for (const { key, namen, mehrzahl } of treffer) {
    const roh = appL[key];
    if (typeof roh !== 'string' || namen.length !== unsere.length) continue;
    // gleiche Stelle im deutschen Text = gleicher Platzhalter
    const um = new Map();
    let ok = true;
    namen.forEach((n, i) => {
      if (um.has(n) && um.get(n) !== unsere[i]) ok = false;
      um.set(n, unsere[i]);
    });
    if (!ok) continue;
    const t = roh.replace(PH, (m, n) => (um.has(n) ? `{{${um.get(n)}}}` : m));
    const z = zaehl.get(t) ?? { n: 0, treffer: { key, namen, mehrzahl }, um };
    z.n++;
    zaehl.set(t, z);
  }
  if (!zaehl.size) return null;
  const [text, z] = [...zaehl].sort((a, b) => b[1].n - a[1].n)[0];
  return { text, treffer: z.treffer, um: z.um };
}
