// Abmelde-Seite der Nachweis-Mails (WinterDex Auftraggeber-Bericht, 15.12.2026): /abmelden#<Schlüssel>.
// Ohne Browser, ohne Netz (fetch ist eine Attrappe), erfundene Daten.
//   [1] Abruf: POST an die Edge Function „auftraggeber-bericht“, Schlüssel nur im Rumpf, ohne Referrer/Cookies
//   [2] Antwort lesen: abgemeldet / aktiv / gesperrt / ungueltig / fehler
//   [3] Statische Seite abmelden.html (noindex, no-referrer, kein canonical), robots.txt, Route
//   [4] Quelltext-Wächter: abmelden erst mit dem Knopf (nicht beim Öffnen), keine Anmeldung/Supabase-Client, keine Werbung
//   [5] App-Kennung (19.12.2026): #o=<32 Zeichen> → ObjektDex-Projekt, Texte abm.od.* in 14 Sprachen, Rechtstexte objektdex.dexware.app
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
  check('abmelden.html: kein canonical, eigener Titel + Beschreibung (beide Apps)', !/rel="canonical"/.test(a) && a.includes('<title>Nachweis-Mails abbestellen</title>') && /content="Automatische Nachweis-Mails abbestellen — WinterDex, ObjektDex\."/.test(a));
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
  check('Schlüssel nur aus dem #-Anhang, „?“ nur für die Sprache', /abmeldenZiel\(window\.location\.hash\)/.test(seite) && (seite.match(/location\.search/g) ?? []).length === 1 && /spracheAusLink\(window\.location\.search\) \?\? 'de'/.test(seite));
  check('noindex + no-referrer, solange die Seite offen ist', /'robots', 'noindex, nofollow, noarchive'/.test(seite) && /'referrer', 'no-referrer'/.test(seite));
  check('keine Anmeldung, kein Supabase-Client, kein Speicher', !/supabase-js|createClient|useAuth|localStorage|sessionStorage/.test(seite + daten));
  // Texte seit 16.12.2026 in kundenTexte.ts (Schlüssel abm.*, Deutsch/Englisch)
  const abmTexte = (lies('src/kunden/kundenTexte.ts').match(/^ {2}'(abm\.[^']+|fuss\.(datenschutz|impressum))': '.*',$/gm) ?? []).join('\n');
  check('keine Werbung (nur „Nachweis erstellt mit WinterDex“, Datenschutz, Impressum)', !/utm_|dexware\.app\/\?|Pro\b|Abo|kostenlos|free|subscription plan/.test(seite + abmTexte) && /'abm\.fuss': 'Nachweis erstellt mit WinterDex'/.test(abmTexte) && /'abm\.fuss': 'Record created with WinterDex'/.test(abmTexte) && /t\(od \? 'abm\.od\.fuss' : 'abm\.fuss'\)/.test(seite)
    && /'abm\.od\.fuss': 'Nachweis erstellt mit ObjektDex'/.test(abmTexte) && /'abm\.od\.fuss': 'Service record created with ObjektDex'/.test(abmTexte));
  check('Datenschutz-Link auf den Abschnitt auftraggeber-bericht', /DATENSCHUTZ_LINK\.replace\(\/#\.\*\$\/, '#auftraggeber-bericht'\)/.test(seite));
  // seit 17.12.2026: Datenschutz/Impressum in der Sprache der Seite (lib/rechtsUrl.ts, Deutsch = wie bisher)
  check('Fuß: Datenschutz (auftraggeber-bericht) und Impressum in der Sprache der Seite, je App', /<Fuss t=\{t\} sprache=\{sprache\} app=\{appId\} \/>/.test(seite)
    && /href=\{od \? objektdexRechtsUrl\('datenschutz', sprache, 'auftraggeber-bericht'\) : datenschutzBerichtLink\(sprache\)\}/.test(seite)
    && /href=\{od \? objektdexRechtsUrl\('impressum', sprache\) : impressumLink\(sprache\)\}/.test(seite)
    && /export const datenschutzBerichtLink = \(sprache\?: string \| null\): string => rechtsUrl\('datenschutz', sprache, 'auftraggeber-bericht'\);/.test(lies('src/kunden/nachweisDaten.ts')));
  check('kein console.*', !/console\.(log|warn|error|info)/.test(seite + daten));
}

console.log('\n[5] App-Kennung (#o= → ObjektDex)');
{
  // Abmelde-Schlüssel wie im ObjektDex-SQL (auftraggeber_empfaenger.token ~ '^[A-Za-z0-9_-]{32}$')
  const OD = 'Qr7s-u0vWx3y_a6bCd9eFg2hIj5kLm8n';
  const HEX64 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  check('#<Schlüssel> → WinterDex wie bisher (auch #k=)', J(AD.abmeldenZiel('#' + TOKEN)) === J({ app: 'winterdex', token: TOKEN }) && J(AD.abmeldenZiel('#k=' + TOKEN)) === J({ app: 'winterdex', token: TOKEN }));
  check('#o=<32 Zeichen> → ObjektDex, Groß-/Kleinschreibung und „-“/„_“ bleiben', J(AD.abmeldenZiel('#o=' + OD)) === J({ app: 'objektdex', token: OD }) && J(AD.abmeldenZiel('#o=' + TOKEN)) === J({ app: 'objektdex', token: TOKEN }));
  check('ohne „o=“ bleibt derselbe Schlüssel WinterDex', AD.abmeldenZiel('#' + OD)?.app === 'winterdex');
  check('kaputt/unvollständig → null (o= zu kurz/zu lang, falsche Zeichen, leer, kaputtes %, o= + 64 hex)',
    ['#o=' + OD.slice(0, 31), '#o=' + OD + 'x', '#o=' + OD.slice(0, 31) + '.', '#o=', '', '#', '#%E0%A4%A', '#o=' + HEX64].every((h) => AD.abmeldenZiel(h) === null));
  const rufe = [];
  const f = async (url, init) => {
    rufe.push({ url, body: JSON.parse(init.body) });
    return new Response(J({ status: 'abgemeldet', betrieb: 'Hausbetreuung Huber', email: 'h…@hv-muster.de' }), { status: 200 });
  };
  const URL_OD = 'https://yugakdpkrbcenyqkzkad.supabase.co';
  const a = await AD.abmeldenSenden({ supabaseUrl: URL_OD, anonKey: 'anon', token: OD, wieder: false }, f);
  check('ObjektDex: POST an das ObjektDex-Projekt, Schlüssel nur im Rumpf', rufe[0].url === URL_OD + '/functions/v1/auftraggeber-bericht' && J(rufe[0].body) === J({ abmelden: OD }) && a.status === 'abgemeldet');
  const seite = lies('src/kunden/AbmeldenSeite.tsx');
  check('Seite nimmt Projekt + Texte aus der App-Kennung', /getApp\(appId\)/.test(seite) && !/getApp\('winterdex'\)/.test(seite)
    && /t\(od \? 'abm\.od\.start\.text' : 'abm\.start\.text'\)/.test(seite) && /t\(od \? 'abm\.od\.aktiv\.text' : 'abm\.aktiv\.text', \{ vonBetrieb/.test(seite));
  const reg = lies('src/apps/registry.ts');
  check('Registry: ObjektDex-Projekt = yugakdpkrbcenyqkzkad (wie ABMELDE_SEITE der ObjektDex-Funktion)', /const OBJEKTDEX_SUPABASE: SupabaseConfig = \{\s*url: 'https:\/\/yugakdpkrbcenyqkzkad\.supabase\.co'/.test(reg));
  // Rechtstexte: Deutsch wie bisher, Sprachen mit eigener Fassung → /<sp>/, sonst /en/ (Website-Zweig feat/international)
  const R = AD.objektdexRechtsUrl;
  check('Rechtstexte ObjektDex: de/ohne → datenschutz.html#auftraggeber-bericht + impressum.html',
    R('datenschutz', 'de', 'auftraggeber-bericht') === 'https://objektdex.dexware.app/datenschutz.html#auftraggeber-bericht' && R('datenschutz', null, 'auftraggeber-bericht') === 'https://objektdex.dexware.app/datenschutz.html#auftraggeber-bericht'
      && R('impressum', 'de') === 'https://objektdex.dexware.app/impressum.html');
  check('Rechtstexte ObjektDex: fi/fr-BE/nn → eigene Fassung, en/es → /en/',
    R('datenschutz', 'fi', 'auftraggeber-bericht') === 'https://objektdex.dexware.app/fi/privacy.html#auftraggeber-bericht' && R('impressum', 'fr-BE') === 'https://objektdex.dexware.app/fr/imprint.html'
      && R('impressum', 'nn') === 'https://objektdex.dexware.app/nb/imprint.html' && R('datenschutz', 'en', 'auftraggeber-bericht') === 'https://objektdex.dexware.app/en/privacy.html#auftraggeber-bericht'
      && R('impressum', 'es') === 'https://objektdex.dexware.app/en/imprint.html');
  // Texte in 14 Sprachen: vorhanden, ohne Winterdienst/WinterDex, Marke ObjektDex, Platzhalter vonBetrieb, keine Werbung
  const KT = await web('src/kunden/kundenTexte.ts');
  const WINTER = /winter|talvi|hiver|invernal|zimow|zimní|téli|deszăpezire|зимно|vinter/i;
  const fehlt = [];
  for (const sp of KT.SPRACHEN) {
    const t = KT.texteIn(sp);
    const s = t('abm.od.start.text'), w = t('abm.od.aktiv.text', { vonBetrieb: ' VB' }), m = t('abm.od.fuss');
    if (!s.trim() || !w.includes(' VB') || !/ObjektDex/.test(m) || /WinterDex/.test(s + w + m) || WINTER.test(s + w) || /\{\{/.test(s + w + m) || s === t('abm.start.text') || /utm_|https?:|Pro\b|Abo\b/.test(s + w + m)) fehlt.push(sp);
  }
  check('abm.od.* in allen 14 Sprachen: ObjektDex, ohne Winterdienst, mit {{vonBetrieb}}', fehlt.length === 0 && KT.SPRACHEN.length === 14, fehlt);
  check('Deutsch Sie-Form, wie der Zweig 16.12. (Leistungsnachweis für ein Objekt)', KT.texteIn('de')('abm.od.start.text') === 'Sie bekommen den Leistungsnachweis für ein Objekt automatisch per Mail. Möchten Sie diese Mails nicht mehr bekommen?'
    && KT.texteIn('de')('abm.od.aktiv.text', { vonBetrieb: ' von Huber' }) === 'Sie bekommen die Nachweis-Mails von Huber wieder.');
}

console.log(`\n${fail === 0 ? '✔' : '✘'} auftraggeber-abmelden: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
