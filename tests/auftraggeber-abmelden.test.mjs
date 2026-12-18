// Abmelde-Seite der Nachweis-Mails (WinterDex Auftraggeber-Bericht, 15.12.2026): /abmelden#<Schlüssel>.
// Ohne Browser, ohne Netz (fetch ist eine Attrappe), erfundene Daten.
//   [1] Abruf: POST an die Edge Function „auftraggeber-bericht“, Schlüssel nur im Rumpf, ohne Referrer/Cookies
//   [2] Antwort lesen: abgemeldet / aktiv / gesperrt / ungueltig / fehler
//   [3] Statische Seite abmelden.html (noindex, no-referrer, kein canonical), robots.txt, Route
//   [4] Quelltext-Wächter: abmelden erst mit dem Knopf (nicht beim Öffnen), keine Anmeldung/Supabase-Client, keine Werbung
//   Aufruf:  node tests/auftraggeber-abmelden.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
};
const J = (x) => JSON.stringify(x);

const AD = await web('src/kunden/abmeldenDaten.ts');
const RS = await import(pathToFileURL(path.join(here, '..', 'scripts/routen-seiten.mjs')).href);
const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const URL_WD = 'https://nppmhxpnynziuavvqmvd.supabase.co/';

console.log('\n[1] Abruf');
{
  const rufe = [];
  const f = async (url, init) => {
    rufe.push({ url, init, body: JSON.parse(init.body) });
    return new Response(J({ status: 'abgemeldet', betrieb: 'Winterdienst Huber', email: 'h…@hv-muster.at' }), { status: 200 });
  };
  const a = await AD.abmeldenSenden({ supabaseUrl: URL_WD, anonKey: 'anon', token: TOKEN, wieder: false }, f);
  check('POST an …/functions/v1/auftraggeber-bericht', rufe[0].url === 'https://nppmhxpnynziuavvqmvd.supabase.co/functions/v1/auftraggeber-bericht' && rufe[0].init.method === 'POST');
  check('Schlüssel nur im Rumpf ({abmelden}), nie in der Adresse', J(rufe[0].body) === J({ abmelden: TOKEN }) && !rufe[0].url.includes(TOKEN));
  check('ohne Referrer, ohne Cookies, nicht zwischenspeichern', rufe[0].init.referrerPolicy === 'no-referrer' && rufe[0].init.credentials === 'omit' && rufe[0].init.cache === 'no-store');
  check('Antwort: abgemeldet + Betrieb + maskierte Adresse', J(a) === J({ status: 'abgemeldet', betrieb: 'Winterdienst Huber', email: 'h…@hv-muster.at' }));
  await AD.abmeldenSenden({ supabaseUrl: URL_WD, anonKey: 'anon', token: TOKEN, wieder: true }, f);
  check('wieder anmelden → {anmelden}', J(rufe[1].body) === J({ anmelden: TOKEN }));
  const netz = await AD.abmeldenSenden({ supabaseUrl: URL_WD, anonKey: 'anon', token: TOKEN, wieder: false }, async () => {
    throw new Error('netz weg');
  });
  check('Netz weg → fehler', netz.status === 'fehler');
}

console.log('\n[2] Antwort lesen');
{
  check('aktiv / gesperrt', AD.abmeldenLesen(200, { status: 'aktiv', betrieb: 'B' }).status === 'aktiv' && AD.abmeldenLesen(200, { status: 'gesperrt' }).status === 'gesperrt');
  check('404 / ungueltig → ungueltig', AD.abmeldenLesen(404, null).status === 'ungueltig' && AD.abmeldenLesen(200, { status: 'ungueltig' }).status === 'ungueltig');
  check('503 nicht_bereit / kaputt → fehler', AD.abmeldenLesen(503, { status: 'nicht_bereit' }).status === 'fehler' && AD.abmeldenLesen(200, 'quatsch').status === 'fehler' && AD.abmeldenLesen(500, { status: 'abgemeldet' }).status === 'fehler');
  check('lange Texte gekürzt', AD.abmeldenLesen(200, { status: 'aktiv', betrieb: 'x'.repeat(500) }).betrieb.length === 120);
}

console.log('\n[3] Statische Seite, robots.txt, Route');
{
  const index = lies('index.html');
  const a = RS.abmeldeSeite(index);
  check('abmelden.html: noindex + no-referrer gleich nach charset', /<meta charset="UTF-8" \/>\s*<meta name="robots" content="noindex, nofollow, noarchive" \/>\s*<meta name="referrer" content="no-referrer" \/>/.test(a));
  check('abmelden.html: kein canonical, eigener Titel + Beschreibung', !/rel="canonical"/.test(a) && a.includes('<title>Nachweis-Mails abbestellen</title>') && /content="Automatische Winterdienst-Nachweise per Mail abbestellen/.test(a));
  check('nachweis.html unverändert (Titel Winterdienst-Nachweis)', RS.nachweisSeite(index).includes('<title>Winterdienst-Nachweis</title>'));
  check('Bau schreibt abmelden.html', /writeFileSync\(path\.join\(dist, 'abmelden\.html'\), abmeldeSeite\(/.test(lies('scripts/routen-seiten.mjs')));
  check('robots.txt sperrt /abmelden', /^Disallow: \/abmelden$/m.test(lies('public/robots.txt')));
  const app = lies('src/App.tsx');
  check('Route /abmelden (eigener Baustein, lazy)', /<Route path="\/abmelden" element=\{<AbmeldenSeite \/>\} \/>/.test(app) && /const AbmeldenSeite = lazy\(\(\) => import\('\.\/kunden\/AbmeldenSeite'\)\);/.test(app));
}

console.log('\n[4] Quelltext-Wächter');
{
  const seite = lies('src/kunden/AbmeldenSeite.tsx');
  const daten = lies('src/kunden/abmeldenDaten.ts');
  check('abgemeldet wird erst mit dem Knopf (kein Senden beim Öffnen)', !/useEffect\([^)]*senden/.test(seite) && /onClick=\{\(\) => void senden\(false\)\}/.test(seite) && /onClick=\{\(\) => void senden\(true\)\}/.test(seite) && (seite.match(/[^a-zA-Z]senden\(/g) ?? []).length === 2);
  // seit 16.12.2026: der Teil hinter „?“ trägt nur die Sprache (/abmelden?l=en#<Schlüssel>), nie den Schlüssel
  check('Schlüssel nur aus dem #-Anhang, „?“ nur für die Sprache', /tokenAusHash\(window\.location\.hash\)/.test(seite) && (seite.match(/location\.search/g) ?? []).length === 1 && /spracheAusLink\(window\.location\.search\) \?\? 'de'/.test(seite));
  check('noindex + no-referrer, solange die Seite offen ist', /'robots', 'noindex, nofollow, noarchive'/.test(seite) && /'referrer', 'no-referrer'/.test(seite));
  check('keine Anmeldung, kein Supabase-Client, kein Speicher', !/supabase-js|createClient|useAuth|localStorage|sessionStorage/.test(seite + daten));
  // Texte seit 16.12.2026 in kundenTexte.ts (Schlüssel abm.*, Deutsch/Englisch)
  const abmTexte = (lies('src/kunden/kundenTexte.ts').match(/^ {2}'(abm\.[^']+|fuss\.(datenschutz|impressum))': '.*',$/gm) ?? []).join('\n');
  check('keine Werbung (nur „Nachweis erstellt mit WinterDex“, Datenschutz, Impressum)', !/utm_|dexware\.app\/\?|Pro\b|Abo|kostenlos|free|subscription plan/.test(seite + abmTexte) && /'abm\.fuss': 'Nachweis erstellt mit WinterDex'/.test(abmTexte) && /'abm\.fuss': 'Record created with WinterDex'/.test(abmTexte) && /t\('abm\.fuss'\)/.test(seite));
  check('Datenschutz-Link auf den Abschnitt auftraggeber-bericht', /DATENSCHUTZ_LINK\.replace\(\/#\.\*\$\/, '#auftraggeber-bericht'\)/.test(seite));
  // seit 17.12.2026: Datenschutz/Impressum in der Sprache der Seite (lib/rechtsUrl.ts, Deutsch = wie bisher)
  check('Fuß: Datenschutz (auftraggeber-bericht) und Impressum in der Sprache der Seite', /<Fuss t=\{t\} sprache=\{sprache\} \/>/.test(seite)
    && /href=\{datenschutzBerichtLink\(sprache\)\}/.test(seite) && /href=\{impressumLink\(sprache\)\}/.test(seite)
    && /export const datenschutzBerichtLink = \(sprache\?: string \| null\): string => rechtsUrl\('datenschutz', sprache, 'auftraggeber-bericht'\);/.test(lies('src/kunden/nachweisDaten.ts')));
  check('kein console.*', !/console\.(log|warn|error|info)/.test(seite + daten));
}

console.log(`\n${fail === 0 ? '✔' : '✘'} auftraggeber-abmelden: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
