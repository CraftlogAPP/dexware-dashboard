// Kunden-Link (02.12.2026) — öffentliche Nachweis-Seite /nachweis#<Schlüssel> und Verwaltung im WinterDex-Bereich.
// Ohne Browser, ohne Netz (fetch ist eine Attrappe), erfundene Daten.
//   [1] Schlüssel aus dem Adress-Anhang (#, nie ?), Abruf: POST an die Edge Function, Schlüssel nur im Rumpf, ohne Referrer
//   [2] Antwort lesen: ok / ruht / ungueltig / gedrosselt / fehler — nie eine halbe Seite
//   [3] Zeitraum-Auswahl (Saison ab 1. Oktober, Monat, Vormonat), Tage in Ortszeit des Betriebs, Kennzahlen
//   [4] Verwaltung: Link-Adresse, Begleittext ehrlich, Fehler-Zuordnung (Pro, wird freigeschaltet, Rolle), mailto
//   [5] Statische Seite nachweis.html (noindex, no-referrer, kein canonical), robots.txt
//   [6] Quelltext-Wächter: Seite ohne Anmeldung/Supabase-Client, Meta-Angaben, Fotos ohne Referrer, Demo nur im Dev-Server,
//       Rollen (nur Inhaber/Verwalter), keine Rechtsversprechen
//   Aufruf:  node tests/kunden-link.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'UTC'; // Gerät auf UTC: Tage müssen trotzdem in Wiener Zeit fallen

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

const ND = await web('src/kunden/nachweisDaten.ts');
const KL = await web('src/winterdex/kundenLink.ts');
const RS = await import(pathToFileURL(path.join(here, '..', 'scripts/routen-seiten.mjs')).href);
const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
const W = 'Europe/Vienna';

console.log('\n[1] Schlüssel + Abruf');
{
  check('„#<32 Zeichen>“ → Schlüssel', ND.tokenAusHash(`#${TOKEN}`) === TOKEN);
  check('„#k=<Schlüssel>“ und ohne # → Schlüssel', ND.tokenAusHash(`#k=${TOKEN}`) === TOKEN && ND.tokenAusHash(TOKEN) === TOKEN);
  check('leer / zu kurz / zu lang / fremde Zeichen → null',
    ND.tokenAusHash('') === null && ND.tokenAusHash('#abc') === null && ND.tokenAusHash(`#${TOKEN}x`) === null && ND.tokenAusHash(`#${TOKEN.slice(0, 31)}!`) === null);
  check('Adresse der Edge Function', ND.abrufAdresse('https://nppmhxpnynziuavvqmvd.supabase.co/') === 'https://nppmhxpnynziuavvqmvd.supabase.co/functions/v1/kunden-link');
  const aufrufe = [];
  const f = async (url, init) => {
    aufrufe.push({ url, init });
    return new Response(J({ status: 'ungueltig' }), { status: 404 });
  };
  const a = await ND.ladeNachweis({ supabaseUrl: 'https://x.supabase.co', anonKey: 'anon', token: TOKEN, von: '2026-11-01', bis: '2026-11-30' }, f);
  const c = aufrufe[0];
  check('POST an /functions/v1/kunden-link, Schlüssel NICHT in der Adresse', c.url === 'https://x.supabase.co/functions/v1/kunden-link' && c.init.method === 'POST' && !c.url.includes(TOKEN));
  check('Rumpf: Schlüssel + Zeitraum', J(JSON.parse(c.init.body)) === J({ token: TOKEN, von: '2026-11-01', bis: '2026-11-30' }));
  check('ohne Referrer, ohne Cookies, ohne Zwischenspeicher', c.init.referrerPolicy === 'no-referrer' && c.init.credentials === 'omit' && c.init.cache === 'no-store');
  check('404 → ungueltig', a.status === 'ungueltig');
  const b = await ND.ladeNachweis({ supabaseUrl: 'https://x.supabase.co', anonKey: 'anon', token: TOKEN }, async () => {
    throw new Error('offline');
  });
  check('Netzfehler → fehler', b.status === 'fehler');
  const d = await ND.ladeNachweis({ supabaseUrl: 'https://x.supabase.co', anonKey: 'anon', token: TOKEN }, async () => new Response('<html>', { status: 502 }));
  check('kaputte Antwort (502, kein JSON) → fehler', d.status === 'fehler');
}

console.log('\n[2] Antwort lesen');
{
  check('ungueltig', ND.antwortLesen(404, { status: 'ungueltig' }).status === 'ungueltig');
  const g = ND.antwortLesen(429, { status: 'gedrosselt', warten_s: 1799.2 });
  check('gedrosselt mit Wartezeit (aufgerundet)', g.status === 'gedrosselt' && g.warten_s === 1800, g);
  check('429 ohne Rumpf → gedrosselt 60 s', J(ND.antwortLesen(429, null)) === J({ status: 'gedrosselt', warten_s: 60 }));
  check('ruht → nur Namen', J(ND.antwortLesen(200, { status: 'ruht', betrieb: { name: 'B', logo: 'x' }, objekt: { name: 'O', adresse: 'a' } })) === J({ status: 'ruht', betrieb: { name: 'B' }, objekt: { name: 'O' } }));
  const okRoh = {
    status: 'ok',
    betrieb: { name: 'B', land: 'AT' },
    objekt: { name: 'O' },
    zeitraum: { von: '2026-10-01', bis: '2026-12-02' },
    link: { namen: 'aus' },
    einsaetze: [
      { id: '1', beginn: '2026-12-02T04:10:00Z', massnahme: 'gritted', gps: 'vor_ort', storniert: false, fotos: ['https://x.supabase.co/storage/v1/object/sign/photos/a?token=1', 5, null], fotos_gesamt: 3 },
      { id: '2', beginn: '2026-12-01T04:10:00Z', massnahme: 'quatsch', gps: 'vor_ort', storniert: false, fotos: [] },
      { id: '3', beginn: '2026-12-01T05:10:00Z', massnahme: 'cleared', gps: 'irgendwas' },
      'kein Objekt',
    ],
    gekuerzt: false,
    fotos_gekuerzt: false,
    stand: '2026-12-02T08:00:00Z',
  };
  const o = ND.antwortLesen(200, okRoh);
  check('ok: unbekannte Maßnahme/kaputte Einträge fallen weg, Fotos nur Text, gps unbekannt → ohne, storniert/fotos ergänzt',
    o.status === 'ok' && o.einsaetze.length === 2 && o.einsaetze[0].fotos.length === 1 && o.einsaetze[1].gps === 'ohne' && o.einsaetze[1].storniert === false && J(o.einsaetze[1].fotos) === '[]' && o.einsaetze[1].fotos_gesamt === 0, o);
  check('ok ohne objekt/zeitraum → fehler', ND.antwortLesen(200, { status: 'ok', einsaetze: [] }).status === 'fehler');
  check('unbekannter Status → fehler', ND.antwortLesen(200, { status: 'nicht_bereit' }).status === 'fehler' && ND.antwortLesen(503, null).status === 'fehler');
}

console.log('\n[3] Zeitraum, Tage, Kennzahlen');
{
  const z = ND.zeitraumWahl('2026-12-02');
  check('02.12.2026: Saison 2026/27 ab 01.10., Dezember, November ganz, Eigener', J(z.map((w) => [w.id, w.label, w.von, w.bis])) === J([
    ['saison', 'Saison 2026/27', '2026-10-01', '2026-12-02'],
    ['monat', 'Dezember 2026', '2026-12-01', '2026-12-02'],
    ['vormonat', 'November 2026', '2026-11-01', '2026-11-30'],
    ['eigen', 'Eigener Zeitraum', null, null],
  ]), z);
  const j = ND.zeitraumWahl('2027-01-15');
  check('15.01.2027: Saison 2026/27 ab 01.10.2026, Vormonat Dezember 2026 (31 Tage)', j[0].von === '2026-10-01' && j[0].label === 'Saison 2026/27' && j[2].von === '2026-12-01' && j[2].bis === '2026-12-31' && j[2].label === 'Dezember 2026');
  const m = ND.zeitraumWahl('2027-03-10');
  check('März: Vormonat Februar 2027 bis 28.02.', m[2].bis === '2027-02-28');
  check('tagUeberschrift: „Mittwoch, 02.12.2026“', ND.tagUeberschrift('2026-12-02') === 'Mittwoch, 02.12.2026');
  const e = (id, beginn, x = {}) => ({ id, beginn, massnahme: 'gritted', gps: 'vor_ort', storniert: false, fotos: [], fotos_gesamt: 0, ...x });
  const liste = [e('a', '2026-11-30T22:30:00Z'), e('b', '2026-12-01T05:00:00Z', { gps: 'ohne', fotos_gesamt: 2 }), e('c', '2026-12-01T04:00:00Z', { storniert: true }), e('d', '2026-11-30T06:00:00Z')];
  const t = ND.nachTagen(liste, W);
  check('Tage in Ortszeit (23:30 MEZ am 30.11. bleibt am 30.11.), neueste Tage zuerst, im Tag chronologisch',
    J(t.map((x) => [x.tag, x.einsaetze.map((y) => y.id)])) === J([['2026-12-01', ['c', 'b']], ['2026-11-30', ['d', 'a']]]), t.map((x) => [x.tag, x.einsaetze.map((y) => y.id)]));
  const k = ND.kennzahlen(liste, W);
  check('Kennzahlen: Storno zählt nicht, 2 Tage, vor Ort 2 von 3, 1 mit Foto, letzter = b', J(k) === J({ einsaetze: 3, tage: 2, vorOrt: 2, mitFoto: 1, storniert: 1, letzter: '2026-12-01T05:00:00Z' }), k);
  check('GPS-Texte ohne Koordinaten', ND.GPS_TEXT.vor_ort === 'Vor Ort per GPS bestätigt' && !/\d/.test(Object.values(ND.GPS_TEXT).join('')));
  check('Werbe-Link mit Herkunft (utm_source=kunden-link)', /^https:\/\/winterdex\.dexware\.app\/\?utm_source=kunden-link&/.test(ND.WINTERDEX_LINK));
}

console.log('\n[4] Verwaltung');
{
  check('Link-Adresse mit #, ohne ?', KL.kundenLinkUrl(TOKEN) === `https://dashboard.dexware.app/nachweis#${TOKEN}` && !KL.kundenLinkUrl(TOKEN).includes('?'));
  check('Kurzform zeigt nicht den ganzen Schlüssel', !KL.kundenLinkKurz(TOKEN).includes(TOKEN) && KL.kundenLinkKurz(TOKEN).startsWith('dashboard.dexware.app/nachweis#Ab3dEf'));
  const text = KL.begleittext('WEG Lindenweg 4', 'Muster GmbH', KL.kundenLinkUrl(TOKEN));
  check('Begleittext: Objekt, Link, Betrieb, „ohne Konto“, Weitergabe-Hinweis', text.includes('WEG Lindenweg 4') && text.includes(KL.kundenLinkUrl(TOKEN)) && text.endsWith('Muster GmbH') && /Konto brauchen Sie dafür nicht/.test(text) && /nur an Personen weiter/.test(text));
  check('Begleittext ohne Rechtsversprechen', !/rechtssicher|gerichtsfest|beweis|garantiert/i.test(text));
  check('Begleittext wortgleich mit der App (Satzanfang)', text.startsWith('Guten Tag,\n\nunter diesem Link sehen Sie jederzeit die dokumentierten Winterdienst-Einsätze für WEG Lindenweg 4 – mit Datum, Uhrzeit, Maßnahme, Wetterlage und Fotos – und können den Nachweis als PDF speichern:'));
  const mail = KL.kundenLinkMailto('WEG A&B', 'Muster', TOKEN, 'hv@beispiel.at');
  check('mailto: Empfänger, Betreff, Text kodiert (Schlüssel nur im Text)', mail.startsWith('mailto:hv%40beispiel.at?subject=Winterdienst-Nachweise%20WEG%20A%26B&body=') && decodeURIComponent(mail.split('body=')[1]).includes(KL.kundenLinkUrl(TOKEN)));
  const art = (e) => KL.kundenLinkFehlerArt(e);
  check('Fehler-Zuordnung: Pro, freischaltung (PGRST202/42883/Text), Rolle, Objekt, Eingabe, fehlt, sonst',
    art({ hint: 'kunden_link_pro', message: 'x' }) === 'pro' && art({ code: 'PGRST202', message: 'Could not find the function public.kunden_link_stand' }) === 'freischaltung' &&
    art({ code: '42883', message: 'x' }) === 'freischaltung' && art({ message: 'function public.kunden_link_liste() does not exist' }) === 'freischaltung' &&
    art({ hint: 'kunden_link_rolle' }) === 'rolle' && art({ hint: 'kunden_link_objekt' }) === 'objekt' && art({ hint: 'kunden_link_eingabe' }) === 'eingabe' &&
    art({ hint: 'kunden_link_fehlt' }) === 'fehlt' && art({ message: 'irgendwas' }) === 'sonst');
  check('kundenLinkLesen: kaputter Schlüssel → null, Felder sauber', KL.kundenLinkLesen({ token: 'kurz' }) === null && KL.kundenLinkLesen(null) === null &&
    J(KL.kundenLinkLesen({ property_id: 'p', token: TOKEN, namen: 'quatsch', gueltig_bis: '2027-04-30', abrufe: 3, zuletzt_abgerufen_at: null, abgelaufen: true, erstellt_at: 'x' })) ===
      J({ propertyId: 'p', token: TOKEN, namen: 'aus', gueltigBis: '2027-04-30', erstelltAt: 'x', abrufe: 3, zuletztAbgerufenAt: null, abgelaufen: true }));
  check('Saisonende: Dezember → 30.04. nächstes Jahr, März → 30.04. dieses Jahr', KL.saisonEnde(new Date(2026, 11, 2)) === '2027-04-30' && KL.saisonEnde(new Date(2027, 2, 1)) === '2027-04-30');
  check('abrufText: nie / zuletzt + Anzahl', KL.abrufText({ abrufe: 0, zuletztAbgerufenAt: null }) === 'Noch nie geöffnet' && /^Zuletzt geöffnet: \d\d\.\d\d\.\d{4}, \d\d:\d\d Uhr · 7× abgerufen$/.test(KL.abrufText({ abrufe: 7, zuletztAbgerufenAt: '2026-12-02T07:41:00Z' })));
  // RPC-Aufrufe mit Attrappe
  const rufe = [];
  const sb = { rpc: async (name, args) => (rufe.push([name, args]), name === 'kunden_link_stand' ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } : { data: { token: TOKEN, property_id: 'p' }, error: null }) };
  let fehler = null;
  try {
    await KL.kundenLinkStand(sb, 'p');
  } catch (e) {
    fehler = e;
  }
  check('Nachtrag fehlt → KundenLinkFehler „wird gerade freigeschaltet“', fehler instanceof KL.KundenLinkFehler && fehler.art === 'freischaltung' && fehler.message === KL.TEXT_FREISCHALTUNG);
  await KL.kundenLinkErzeugen(sb, 'p', true);
  await KL.kundenLinkEinstellen(sb, 'p', 'kuerzel', null);
  check('RPC-Namen + Parameter wie im Nachtrag', J(rufe.slice(1)) === J([['kunden_link_erzeugen', { p_property: 'p', p_neu: true }], ['kunden_link_einstellen', { p_property: 'p', p_namen: 'kuerzel', p_gueltig_bis: null }]]), rufe);
}

console.log('\n[5] Statische Seite + robots.txt');
{
  const index = lies('index.html');
  const n = RS.nachweisSeite(index);
  check('nachweis.html: noindex + no-referrer gleich nach charset', /<meta charset="UTF-8" \/>\s*<meta name="robots" content="noindex, nofollow, noarchive" \/>\s*<meta name="referrer" content="no-referrer" \/>/.test(n));
  check('nachweis.html: kein canonical, Titel „Winterdienst-Nachweis“, eigene Beschreibung', !/rel="canonical"/.test(n) && n.includes('<title>Winterdienst-Nachweis</title>') && /content="Nachweis der dokumentierten Winterdienst-Einsätze/.test(n));
  check('nachweis.html: Skript/Einstieg unverändert (gleiche App)', (index.match(/<script[^>]*>/g) ?? []).join() === (n.match(/<script[^>]*>/g) ?? []).join());
  let wirft = false;
  try {
    RS.nachweisSeite(index.replace('<meta charset="UTF-8" />', '<meta charset="utf-8">'));
  } catch {
    wirft = true;
  }
  check('index.html geändert (charset anders) → Bau bricht ab statt Seite ohne noindex', wirft);
  check('robots.txt sperrt /nachweis', /^Disallow: \/nachweis$/m.test(lies('public/robots.txt')));
  check('postbuild schreibt nachweis.html', /writeFileSync\(path\.join\(dist, 'nachweis\.html'\), nachweisSeite\(/.test(lies('scripts/routen-seiten.mjs')));
  const dist = path.join(here, '..', 'dist');
  if (existsSync(path.join(dist, 'nachweis.html')) && existsSync(path.join(dist, 'index.html'))) {
    const d = readFileSync(path.join(dist, 'nachweis.html'), 'utf8');
    check('dist/nachweis.html (nach dem Bau): noindex + no-referrer, gleicher Einstieg wie index.html',
      /name="robots" content="noindex/.test(d) && /name="referrer" content="no-referrer"/.test(d) &&
      (readFileSync(path.join(dist, 'index.html'), 'utf8').match(/<script[^>]*>/g) ?? []).join() === (d.match(/<script[^>]*>/g) ?? []).join());
  } else {
    console.log('  (dist/nachweis.html fehlt — nach `npm run build` prüft dieser Test auch die gebaute Seite)');
  }
}

console.log('\n[6] Quelltext-Wächter');
{
  const app = lies('src/App.tsx');
  const seite = lies('src/kunden/NachweisSeite.tsx');
  const daten = lies('src/kunden/nachweisDaten.ts');
  const karte = lies('src/winterdex/KundenLinkKarte.tsx');
  const liste = lies('src/winterdex/pages/KundenLinks.tsx');
  const area = lies('src/winterdex/WinterdexArea.tsx');
  check('Route /nachweis außerhalb der App-Bereiche (ohne Anmeldung)', /<Route path="\/nachweis" element={<NachweisSeite \/>} \/>/.test(app) && /lazy\(\(\) => import\('\.\/kunden\/NachweisSeite'\)\)/.test(app));
  check('Nachweis-Seite: keine Anmeldung, kein Supabase-Client, kein Speicher im Browser', !/AppAuth|createClient|@supabase|localStorage|sessionStorage|indexedDB/.test(seite + daten));
  check('Nachweis-Seite setzt noindex + no-referrer und entfernt canonical', /\['robots', 'noindex, nofollow, noarchive'\]/.test(seite) && /\['referrer', 'no-referrer'\]/.test(seite) && /canonical\?\.remove\(\)/.test(seite));
  check('Fotos/Logo nur über isSafeImgSrc, Fotos ohne Referrer', /e\.fotos\.filter\(isSafeImgSrc\)/.test(seite) && (seite.match(/referrerPolicy="no-referrer"/g) ?? []).length >= 2 && /isSafeImgSrc\(d\.betrieb\.logo\)/.test(seite));
  // in der Sprache der Seite (lib/rechtsUrl.ts): Deutsch = die bisherigen Links, Sprachen mit eigenen Rechtstexten (seit 18.12.2026)
  // = /<sprache>/…, sonst die englische Fassung
  check('Fuß: Datenschutz (#kunden-link) und Impressum verlinkt, in der Sprache der Seite', /href={datenschutzLink\(f\.sprache\)}/.test(seite) && /href={impressumLink\(f\.sprache\)}/.test(seite)
    && ND.DATENSCHUTZ_LINK.endsWith('datenschutz.html#kunden-link') && ND.datenschutzLink('de') === ND.DATENSCHUTZ_LINK && ND.impressumLink('de') === ND.IMPRESSUM_LINK
    && ND.datenschutzLink('en') === 'https://winterdex.dexware.app/en/privacy.html#kunden-link' && ND.impressumLink('fi') === 'https://winterdex.dexware.app/fi/imprint.html'
    && ND.datenschutzLink('fr') === 'https://winterdex.dexware.app/fr/privacy.html#kunden-link');
  check('externer Link mit noopener noreferrer', /href={winterdexLink\(f\.sprache\)} target="_blank" rel="noopener noreferrer"/.test(seite));
  // Texte seit 16.12.2026 in kundenTexte.ts (Deutsch/Englisch, tests/kunden-sprache.test.mjs)
  const tabelle = lies('src/kunden/kundenTexte.ts');
  check('Fuß nennt die Adresse ausgeschrieben (auch im gedruckten PDF lesbar)', /'fuss\.marke': 'Nachweis erstellt mit \{\{winterdex\}\} – die App für den Winterdienst · winterdex\.dexware\.app'/.test(tabelle) && /'fuss\.marke': '[^']*· winterdex\.dexware\.app'/.test(tabelle.slice(tabelle.indexOf('const en'))) && /f\.t\('fuss\.marke'\)/.test(seite));
  check('Hinweis auf weitere Apps: dexware.app mit Herkunft, ohne Referrer', /^https:\/\/dexware\.app\/\?utm_source=kunden-link&utm_medium=nachweis&/.test(ND.DEXWARE_LINK) && /href={DEXWARE_LINK} target="_blank" rel="noopener noreferrer"/.test(seite));
  check('Beispieldaten nur im Dev-Server', /const demoLaden = import\.meta\.env\.DEV \? \(\) => import\('\.\/nachweisDemo'\) : null;/.test(seite));
  check('kein console.* in Seite/Daten', !/console\./.test(seite + daten));
  check('Mitarbeiter nur, wenn der Server sie liefert (kein eigener Name-Text)', /e\.mitarbeiter &&/.test(seite) && !/performer/.test(seite + daten));
  check('Karte nur für Inhaber/Verwalter, Mitarbeiter sehen nichts', /const darf = org\?\.role === 'owner' \|\| org\?\.role === 'admin';/.test(karte) && /if \(!darf\) return null;/.test(karte));
  check('Übersicht/Navigation nur für Inhaber/Verwalter', /role === 'owner' \|\| role === 'admin'/.test(liste) && /\(data\?\.role === 'owner' \|\| data\?\.role === 'admin'\) && \(\s*<NavLink to={`\$\{base\}\/kunden-links`}>/.test(area));
  check('Widerrufen + neu erzeugen nur mit Rückfrage', (karte.match(/window\.confirm\(/g) ?? []).length === 2 && /window\.confirm\(/.test(liste));
  const texte = seite + daten + karte + liste + lies('src/winterdex/kundenLink.ts') + tabelle;
  check('keine Rechtsversprechen (rechtssicher/gerichtsfest/beweissicher, auch englisch)', !/rechtssicher|gerichtsfest|beweissicher|garantiert|court-proof|legally (compliant|binding)|tamper-proof|guarantee/i.test(texte));
  check('ehrlicher Wortlaut „Nachweis der dokumentierten Einsätze“', /'fuss\.titel': 'Nachweis der dokumentierten Einsätze\.'/.test(tabelle) && /f\.t\('fuss\.titel'\)/.test(seite));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
