// App-Wörterbücher (WinterDex mobile/src/i18n) laden und mit den deutschen Dashboard-Texten abgleichen.
// Gleicher deutscher Text (Zeichen für Zeichen, Platzhalter-Namen egal) → die Übersetzung der App gilt auch im Dashboard,
// damit Büro und Handy dieselben Wörter benutzen. Mehrzahl-Schlüssel der App (…_one/_other) werden nicht übernommen.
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

/** Index: deutsche Form (Platzhalter neutral) → [{key, namen}] */
export function appIndex(appDe) {
  const idx = new Map();
  for (const [k, v] of Object.entries(appDe)) {
    if (typeof v !== 'string' || /_(zero|one|two|few|many|other)$/.test(k) || ANDERE_BEDEUTUNG.has(k)) continue;
    const f = form(v);
    if (!idx.has(f)) idx.set(f, []);
    idx.get(f).push({ key: k, namen: [...v.matchAll(PH)].map((m) => m[1]) });
  }
  return idx;
}

/**
 * Übersetzung eines Dashboard-Texts aus der App (oder null).
 * Mehrere App-Schlüssel mit gleichem deutschem Text: die häufigste Übersetzung; bei Gleichstand die des ersten Schlüssels.
 */
export function ausApp(deText, idx, appL) {
  const treffer = idx.get(form(deText));
  if (!treffer) return null;
  const unsere = [...deText.matchAll(PH)].map((m) => m[1]);
  const zaehl = new Map();
  for (const { key, namen } of treffer) {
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
    zaehl.set(t, (zaehl.get(t) ?? 0) + 1);
  }
  if (!zaehl.size) return null;
  return [...zaehl].sort((a, b) => b[1] - a[1])[0][0];
}
