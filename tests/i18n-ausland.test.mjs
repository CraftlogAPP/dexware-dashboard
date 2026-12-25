// BETRIEBE AUSSERHALB DE/AT/CH im Büro-Dashboard (Mehrsprachigkeit Phase 3, 16.12.2026): Nachweise, Fahrtenbuch, Plan,
// Akte und Excel-Listen ohne Absturz, in der Zeit des Betriebs und mit dem Rechtstext seines Landes — Deutsch für DE/AT/CH
// Zeichen für Zeichen wie bisher.
//   [Recht]  Kopie der App (src/winterdex/appRecht = mobile/src/lib/recht*.ts, laender.ts, regionen.ts, data/*Grenzen.ts)
//            unverändert; Rechtstext je Land/Region des Orts wie die App; DE/AT/CH immer LEGAL_BASIS wie bisher
//   [Zone]   betriebsZone: DE/AT/CH wie bisher (gespeicherte Zone zählt dort nicht), sonst org.zeitzone, sonst Land,
//            sonst UTC — gleiche Tabelle wie Server (land_zone) und Kunden-Seite
//   [Uhr]    12/24 h nach dem Land des Betriebs (en-US/en-CA 12 h, fr-CA/sv/pl/Deutsch 24 h); UTC-Kürzel, wenn angenommen
//   [Bericht] USA, Kanada, Schweden, Polen, Finnland: Zone, Zonen-Hinweis, Recht — nichts von Wien/MEZ/„bzw.“
//   [Excel]  Listen und CSV in der Zone des Betriebs; DE/AT/CH wie bisher Europe/Berlin
//   [Import] Objekt-Import aus US/SE/PL/HU/CZ/BG-Listen (auch windows-1250/1251): kein Absturz, Sonderzeichen erhalten,
//            Überschriften in Landessprache, Räumzeiten wie die App, Doppelte/Vorhandene auch in kyrillischer Schrift
//   [Rückblick] Monatsrückblick in der Zone des Betriebs; DE/AT/CH gleiche Grenzen wie bisher
//   [DACH]   alle Nachweise und Listen für DE/AT/CH in drei Oberflächen-Sprachen gleich wie vor dem Umbau (Prüfsummen)
//   [Kopf]   Wege in die Dexware-Übersicht (Logo-Link, „Alle Dashboards“, Anmeldeseite, Kunden-Seite) nur wie die Pakete
//            (dexwareAngeboteSichtbar); mit WINTERDEX_WEB=<winterdex-web>: Sprachseiten der Website ohne Paket-Angebot
//   node tests/i18n-ausland.test.mjs        (mit WINTERDEX_MOBILE=<…/mobile>: Abgleich der Kopie mit der App;
//                                            mit WINTERDEX_SUPABASE=<…/supabase>: Abgleich der Zonen mit dem Server)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
// Wörterbücher wie im Browser nachladbar (spracheLaden; übrige Sprachen = Englisch + eigene Texte)
{
  const I18N = path.join(W, 'src/i18n');
  const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  const sprachen = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name);
  const EN = json('en');
  globalThis.__dexwareWb = Object.fromEntries(sprachen.map((s) => [s, s === 'en' ? EN : { ...EN, ...json(s) }]));
}
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const bau = (ui, land, wahl = '-', zone = '-', ort) =>
  JSON.parse(execFileSync(process.execPath, [path.join(here, 'i18n-bericht-bau.mjs'), ui, land, wahl, zone, ...(ort ? [ort] : [])], { encoding: 'utf8', maxBuffer: 1e8, cwd: W }));
const text = (html) => String(html ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
/** alle Kunden-Nachweise eines Laufs als Text (ohne fahrt/fahrtFrei/fahrtenbuch — dort gibt der Bau Wien fest vor) */
const NACHWEISE = ['nachweis', 'fahrtZone', 'fahrtenbuchZone', 'plan', 'akte', 'akteLeer'];
const alle = (j, ks = NACHWEISE) => ks.map((k) => text(j[k])).join(' ¶ ');

// ---------------------------------------------------------------------------------------------------------------- [Recht]
console.log('\n[Recht] Kopie der App, Rechtstext je Land/Region');
const KOPIE = {
  'lib/recht.ts': '225cab06d4b3b357ce370218802ba07238bbc72fd4d8e93d61c14a0bc9c91e2c', // App 7e9de9e (Sprach-Variante en-US)
  'lib/rechtLaender.ts': 'dc947dcac56d8d7262cbc182c1de3b9b1f9d89d7f6ff4d2ea131e1849980f544', // App 7e9de9e (NEUTRAL['en-US'])
  'lib/laender.ts': '375d22d4c440ad7010fc56b97a0988714fa2f1b4fbb84ee34822df2ea78b2991', // App 8e5746e (Wetter im Ausland 18.12.2026)
  'lib/regionen.ts': '64fadf4e46f852b7305b8fc057c85736ae8b87c319db46dede5f02b9bb6f195d',
  'data/laenderGrenzen.ts': '5eeb655dfdfdbba96dc80c832355530d3e7062408f84dc711993568229647dd0',
  'data/regionenGrenzen.ts': 'd713b3da77a858b5b1b275f30e066e5f2b252397bf1703ef1d79670901897343',
};
{
  const abw = Object.entries(KOPIE).filter(([f, h]) => sha(lies(`src/winterdex/appRecht/${f}`)) !== h);
  check('Kopie unverändert (Prüfsummen; Änderung nur als neue Kopie aus der App + neue Summen)', abw.length === 0, abw.map(([f]) => f));
  const mobile = process.env.WINTERDEX_MOBILE ?? [path.join(W, '../../../WinterDex-wt-intl/mobile'), path.join(W, '../../../WinterDex/mobile')].find((p) => existsSync(path.join(p, 'src/lib/recht.ts')));
  if (!mobile || !existsSync(path.join(mobile, 'src/lib/recht.ts'))) console.log('  (übersprungen: WinterDex-App mit lib/recht.ts nicht gefunden — WINTERDEX_MOBILE setzen)');
  else {
    const anders = Object.keys(KOPIE).filter((f) => readFileSync(path.join(mobile, 'src', f), 'utf8').replace(/\r\n/g, '\n') !== lies(`src/winterdex/appRecht/${f}`));
    check(`Gleichstand mit der App (${mobile})`, anders.length === 0, `neu kopieren: ${anders.join(', ')}`);
    const appTypen = readFileSync(path.join(mobile, 'src/types.ts'), 'utf8');
    check('… DutyTimes der App wie im Ersatz appRecht/types.ts', /export interface DutyTimes \{\s*mo_fr: string;\s*sa: string;\s*so: string;\s*\}/.test(appTypen) && /export interface DutyTimes \{\s*mo_fr: string;\s*sa: string;\s*so: string;\s*\}/.test(lies('src/winterdex/appRecht/types.ts')));
  }
  const importe = lies('src/winterdex/rechtBetrieb.ts');
  check('Grenzen laden erst bei Bedarf (rechtBetrieb: nur Typ-/dynamischer Import von recht.ts)', !/^import [^;]*from '\.\/appRecht\/lib\/recht';/m.test(importe) && importe.includes("import('./appRecht/lib/recht')"));
}
const K = await web('src/i18n/index.ts');
const RB = await web('src/winterdex/rechtBetrieb.ts');
const T = await web('src/winterdex/types.ts');
const RL = await web('src/winterdex/appRecht/lib/rechtLaender.ts');
{
  const vorher = T.rechtsBasis('SE', { lat: 59.33, lng: 18.07 });
  check('vor dem Laden, en-US: neutraler US-Satz ohne „gritting“; Englisch (britisch) der Satz der Quelle', RB.rechtTextFuer('SE', 'en-US') === RL.NEUTRAL['en-US'] && RB.rechtTextFuer('SE', 'en') === RL.NEUTRAL.en && RB.rechtTextFuer('SE', 'fr-CA') === RL.NEUTRAL.fr && !/grit/i.test(RL.NEUTRAL['en-US']) && /gritting/.test(RL.NEUTRAL.en),
    [RB.rechtTextFuer('SE', 'en-US'), RB.rechtTextFuer('SE', 'en')]);
  check('vor dem Laden: neutraler Satz (nie geratenes Recht)', vorher === `Rechtlicher Rahmen (allgemeiner Hinweis, keine Rechtsauskunft): ${RL.NEUTRAL.de}`, vorher);
  RB.rechtBetrieb({ land: 'SE' });
  check('rechtLaden lädt die Grenzen', (await RB.rechtLaden()) === true && RB.rechtGeladen());
  const auf = (s, f) => K.inSprache(s, f);
  for (const s of ['sv', 'pl', 'fr', 'en', 'fi']) await K.spracheLaden(s);
  check('Deutscher Betrieb: LEGAL_BASIS DE — auch mit Objekt in Österreich und in jeder Sprache', T.rechtsBasis('DE', { lat: 47.07, lng: 15.44 }) === T.LEGAL_BASIS.DE && T.rechtsBasis('DE', null) === T.LEGAL_BASIS.DE);
  check('Österreich/Schweiz ohne Ort und mit Ort: LEGAL_BASIS wie bisher', T.rechtsBasis('AT', { lat: 48.2, lng: 16.37 }) === T.LEGAL_BASIS.AT && T.rechtsBasis('CH', null) === T.LEGAL_BASIS.CH);
  const se = auf('sv', () => T.rechtsBasis('SE', { lat: 59.33, lng: 18.07 }));
  check('Schweden auf Schwedisch: Text der Recherche (lagen 1998:814)', se.includes(RL.RECHT.SE.text.sv), se);
  const pl = auf('pl', () => T.rechtsBasis('PL', { lat: 52.23, lng: 21.01 }));
  check('Polen auf Polnisch: art. 5 ust. 1 pkt 4', pl.includes(RL.RECHT.PL.text.pl), pl);
  const on = auf('en', () => T.rechtsBasis('CA', { lat: 43.65, lng: -79.38 }));
  const qc = auf('fr', () => T.rechtsBasis('CA', { lat: 45.5, lng: -73.57 }));
  check('Kanada: Toronto → Ontario (Occupiers’ Liability Act), Montréal → Québec (französisch)', on.includes(RL.RECHT['CA-ON'].text.en) && qc.includes(RL.RECHT['CA-QC'].text.fr), [on, qc]);
  const us = auf('en', () => T.rechtsBasis('US', { lat: 41.88, lng: -87.63 }));
  check('USA auf Englisch: Rahmen übersetzt + Text der Recherche', us.startsWith('Legal framework (general note, not legal advice): ') && us.includes(RL.RECHT.US.text.en), us);
  const usAt = auf('en', () => T.rechtsBasis('US', { lat: 47.07, lng: 15.44 }));
  check('Betrieb in den USA, Objekt in Österreich: österreichischer Rahmen (wie die App)', usAt === auf('en', () => T.LEGAL_BASIS.AT), usAt);
  const ohne = auf('en', () => T.rechtsBasis('EE', null));
  check('Land ohne eigenen Text (Estland): neutraler Satz', ohne.endsWith(RL.NEUTRAL.en), ohne);
  // en-US (App 7e9de9e): Nachweis eines US-Betriebs bzw. Browser „en-US“ → sprachTag 'en-US' → neutraler Satz ohne „gritting“
  const enWb = Object.assign({}, ...readdirSync(path.join(W, 'src/i18n/en')).filter((d) => d.endsWith('.json')).map((d) => JSON.parse(lies(`src/i18n/en/${d}`))));
  const US_V = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);
  const usVorher = globalThis.__dexwareEnUS;
  globalThis.__dexwareEnUS = US_V.ueberlagerung(enWb);
  K.browserRegionFuerTest(null);
  const tags = [auf('de', () => K.mitRegion('US', () => K.sprachTag())), auf('en', () => K.sprachTag()), auf('en', () => K.mitRegion('US', () => K.sprachTag())), auf('en', () => K.mitRegion('GB', () => K.sprachTag())), auf('fr', () => K.mitRegion('US', () => K.sprachTag()))];
  check('sprachTag wie die App: de · en (britisch) · en-US (US-Betrieb) · en (GB) · fr', tags.join(' ') === 'de en en-US en fr', tags);
  const usEe = auf('en', () => K.mitRegion('US', () => T.rechtsBasis('US', { lat: 59.44, lng: 24.75 })));
  const gbEe = auf('en', () => K.mitRegion('GB', () => T.rechtsBasis('GB', { lat: 59.44, lng: 24.75 })));
  check('US-Betrieb, Objekt ohne eigenen Text (Estland): neutraler US-Satz, kein „grit“; GB-Betrieb: Satz der Quelle', usEe.endsWith(RL.NEUTRAL['en-US']) && !/grit/i.test(usEe) && gbEe.endsWith(RL.NEUTRAL.en), [usEe, gbEe]);
  const usChi = auf('en', () => K.mitRegion('US', () => T.rechtsBasis('US', { lat: 41.88, lng: -87.63 })));
  check('US-Betrieb in Chicago: Text der Recherche (US) wie bisher', usChi.includes(RL.RECHT.US.text.en) && !/grit/i.test(usChi), usChi);
  K.browserRegionFuerTest('US');
  const browserUs = auf('en', () => T.rechtsBasis('EE', null));
  const browserUsAt = auf('en', () => K.mitRegion('AT', () => T.rechtsBasis('EE', null)));
  K.browserRegionFuerTest(null);
  check('Browser „en-US“: neutraler US-Satz; im Nachweis eines AT-Betriebs zählt dessen Land (britisch)', browserUs.endsWith(RL.NEUTRAL['en-US']) && browserUsAt.endsWith(RL.NEUTRAL.en), [browserUs, browserUsAt]);
  check('Deutsch unberührt (auch im Nachweis eines US-Betriebs): LEGAL_BASIS bzw. deutscher neutraler Satz', K.mitRegion('US', () => T.rechtsBasis('DE', null)) === T.LEGAL_BASIS.DE && K.mitRegion('US', () => T.rechtsBasis('EE', null)).endsWith(RL.NEUTRAL.de));
  if (usVorher === undefined) delete globalThis.__dexwareEnUS;
  else globalThis.__dexwareEnUS = usVorher;
  check('unbekanntes/fehlendes Land: kein Absturz, neutraler Satz', T.rechtsBasis('ZZ', null).endsWith(RL.NEUTRAL.de) && T.rechtsBasis(null, undefined).endsWith(RL.NEUTRAL.de));
  check('Schweiz auf Französisch: Text der Quelle (wie die App); auf Deutsch LEGAL_BASIS', auf('fr', () => T.rechtsBasis('CH', null)).includes(RL.RECHT.CH.text.fr) && T.rechtsBasis('CH', null) === T.LEGAL_BASIS.CH);
  const quelle = ['report.ts', 'routeReport.ts', 'schadenfallAkte.ts', 'winterdienstPlan.ts'].map((f) => lies(`src/winterdex/${f}`)).join('\n');
  check('alle Nachweise nehmen rechtsBasis (kein LEGAL_BASIS[org.land] mehr, das außerhalb DE/AT/CH abstürzt)', !/LEGAL_BASIS\[/.test(quelle) && (quelle.match(/rechtsBasis\(/g) ?? []).length === 5);
  check('WinterdexArea lädt die Rechtstexte für den Betrieb vor', /rechtBetrieb\(org\)/.test(lies('src/winterdex/WinterdexArea.tsx')));
  // Ganzjahres-Nachweis (ObjektDex), Teil Winterdienst: derselbe Rahmen — nie LEGAL_BASIS[land] ?? DE (deutsches Recht für LI & Co.)
  const jn = lies('src/objektdex/jahresnachweisPdf.ts');
  check('Ganzjahres-Nachweis: Winterdienst-Teil mit rechtsBasis(wd.betrieb.land, null), kein LEGAL_BASIS mehr', !/LEGAL_BASIS/.test(jn) && /<div class="legal">\$\{esc\(rechtsBasis\(wd\.betrieb\.land, null\)\)\}<\/div>/.test(jn));
  check('… damit: Liechtenstein nie deutsches Recht (§ 823 BGB), DE/AT/CH auf Deutsch wie bisher', !T.rechtsBasis('LI', null).includes('823') && T.rechtsBasis('LI', null) !== T.LEGAL_BASIS.DE &&
    T.rechtsBasis('DE', null) === T.LEGAL_BASIS.DE && T.rechtsBasis('AT', null) === T.LEGAL_BASIS.AT && T.rechtsBasis('CH', null) === T.LEGAL_BASIS.CH, T.rechtsBasis('LI', null));
}

// ---------------------------------------------------------------------------------------------------------------- [Zone]
console.log('\n[Zone] Zeitzone des Betriebs');
const NZ = await web('src/winterdex/nachweisZeit.ts');
const KS = await web('src/kunden/kundenSprache.ts');
{
  const z = NZ.betriebsZone;
  check('DE/AT/CH/ohne Land: wie bisher (gespeicherte Zone zählt nicht)', z({ land: 'AT', zeitzone: 'America/Chicago' }) === 'Europe/Vienna' && z({ land: 'DE', zeitzone: 'Asia/Tokyo' }) === 'Europe/Berlin' && z({ land: 'CH' }) === 'Europe/Zurich' && z(null) === 'Europe/Vienna' && z({}) === 'Europe/Vienna');
  check('… und genau nachweisZone(land)', ['AT', 'DE', 'CH', null, undefined, ''].every((l) => z({ land: l }) === NZ.nachweisZone(l)));
  check('Liechtenstein: Vaduz (wie Server)', z({ land: 'LI', zeitzone: 'Asia/Tokyo' }) === 'Europe/Vaduz');
  check('USA: gespeicherte Zone (Chicago); ohne → UTC (ausgewiesen)', z({ land: 'US', zeitzone: 'America/Chicago' }) === 'America/Chicago' && z({ land: 'US' }) === 'UTC' && z({ land: 'CA', zeitzone: 'America/Toronto' }) === 'America/Toronto' && z({ land: 'CA' }) === 'UTC');
  check('Schweden/Polen/Finnland ohne Zone: die des Landes', z({ land: 'SE' }) === 'Europe/Stockholm' && z({ land: 'PL' }) === 'Europe/Warsaw' && z({ land: 'FI', zeitzone: null }) === 'Europe/Helsinki');
  check('ungültige Zone → Land; unbekanntes Land → UTC', z({ land: 'SE', zeitzone: 'Mars/Olymp' }) === 'Europe/Stockholm' && z({ land: 'SE', zeitzone: "x'; drop" }) === 'Europe/Stockholm' && z({ land: 'JP' }) === 'UTC');
  const kunden = { ...KS.LAND_ZONE };
  const hier = { DE: 'Europe/Berlin', AT: 'Europe/Vienna', CH: 'Europe/Zurich', ...NZ.LAND_ZONE };
  check('gleiche Länder-Tabelle wie die Kunden-Seite (src/kunden/kundenSprache.ts)', JSON.stringify(Object.entries(hier).sort()) === JSON.stringify(Object.entries(kunden).sort()));
  const sql = process.env.WINTERDEX_SUPABASE ?? [path.join(W, '../../../WinterDex-wt-intl-server/supabase'), path.join(W, '../../../WinterDex/supabase')].find((p) => existsSync(path.join(p, 'NACHTRAG-PUSH-SPRACHE-ZEITZONE-2026-12-16.sql')));
  if (!sql || !existsSync(path.join(sql, 'NACHTRAG-PUSH-SPRACHE-ZEITZONE-2026-12-16.sql'))) console.log('  (übersprungen: Server-Nachtrag land_zone nicht gefunden — WINTERDEX_SUPABASE setzen)');
  else {
    const q = readFileSync(path.join(sql, 'NACHTRAG-PUSH-SPRACHE-ZEITZONE-2026-12-16.sql'), 'utf8');
    const a = q.indexOf('create or replace function public.land_zone(');
    const body = q.slice(a, q.indexOf('$$;', a));
    const server = Object.fromEntries([...body.matchAll(/when p_land = '([A-Z]{2})' then '([A-Za-z_/]+)'/g), ...body.matchAll(/\('([A-Z]{2})', '([A-Za-z_]+\/[A-Za-z_/]+)'\)/g)].map((m) => [m[1], m[2]]));
    const ohneUsCa = Object.fromEntries(Object.entries(server).filter(([l]) => l !== 'US' && l !== 'CA'));
    check(`gleiche Länder-Tabelle wie der Server (land_zone, ${Object.keys(server).length} Länder; USA/Kanada dort nur Vorgabe für Pushes)`, Object.keys(server).length >= 29 && JSON.stringify(Object.entries(ohneUsCa).sort()) === JSON.stringify(Object.entries(hier).sort()), { server: ohneUsCa, hier });
  }
  check('alle Stellen nehmen betriebsZone (kein nachweisZone(….land) mehr im WinterDex-Bereich)', !execFileSync('git', ['-C', W, 'grep', '-n', '-E', 'nachweisZone\\([^)]*\\.land\\)', '--', 'src/winterdex'], { encoding: 'utf8' }).split('\n').some((l) => l && !/^\s*(\*|\/\/)/.test(l.split(':').slice(2).join(':'))));
  const hinweis = (s, tz, land) => K.inSprache(s, () => NZ.zonenHinweis(tz, land, [Date.parse('2026-01-15T12:00:00Z'), Date.parse('2026-07-15T12:00:00Z')]));
  check('Hinweis Österreich auf Deutsch wie bisher (MEZ bzw. MESZ)', hinweis('de', 'Europe/Vienna', 'AT') === 'Alle Uhrzeiten in Ortszeit Österreich (Europe/Vienna, MEZ = UTC+1 bzw. MESZ = UTC+2)', hinweis('de', 'Europe/Vienna', 'AT'));
  const fi = hinweis('de', 'Europe/Helsinki', 'FI');
  check('Finnland auf Deutsch: Ländername, UTC+2/UTC+3 — keine „MESZ“', fi === 'Alle Uhrzeiten in Ortszeit Finnland (Europe/Helsinki, UTC+2 bzw. UTC+3)', fi);
  const usEn = hinweis('en', 'America/Chicago', 'US');
  check('USA auf Englisch: Name, Zone, UTC−6/UTC−5 — kein „MEZ“, kein „bzw.“', /United States/.test(usEn) && usEn.includes('America/Chicago') && /UTC−6 \/ UTC−5/.test(usEn) && !/MEZ|bzw\./.test(usEn), usEn);
  check('ohne Zone (UTC): ausgewiesen, nicht „Ortszeit“', hinweis('de', 'UTC', 'US') === 'Alle Uhrzeiten in UTC (koordinierte Weltzeit)' && /^All times in UTC/.test(hinweis('en', 'UTC', 'CA')));
  check('alle 31 Länder der App: Hinweis ohne Absturz, mit Ländernamen', ['DE', 'AT', 'CH', 'LI', 'FI', 'SE', 'NO', 'DK', 'PL', 'HU', 'CZ', 'RO', 'BG', 'IT', 'FR', 'BE', 'LU', 'GB', 'IE', 'EE', 'LV', 'LT', 'NL', 'HR', 'SI', 'SK', 'IS', 'US', 'CA', 'JP', 'KR'].every((l) => {
    const tz = NZ.betriebsZone({ land: l, zeitzone: l === 'US' ? 'America/Denver' : l === 'CA' ? 'America/Vancouver' : null });
    const h = hinweis('de', tz, l);
    return typeof h === 'string' && (tz === 'UTC' ? /UTC/.test(h) : h.includes(tz) && !/Ortszeit \(/.test(h));
  }));
}

// ---------------------------------------------------------------------------------------------------------------- [Uhr]
console.log('\n[Uhr] 12/24 h nach dem Land, UTC-Kürzel');
const F = await web('src/lib/format.ts');
const BE = await web('src/i18n/bericht.ts');
{
  const iso = '2026-11-26T04:50:00Z';
  const im = (org, f) => BE.imBericht(org, f);
  check('Deutsch: 24 h + „Uhr“ wie bisher (auch für Betriebe in den USA)', im({ land: 'US', berichtssprache: 'de' }, () => F.fmtTime(iso, 'America/Chicago')) === '22:50 Uhr' && im({ land: 'AT' }, () => F.fmtDateTime(iso, 'Europe/Vienna')) === '26.11.2026, 05:50 Uhr');
  const usEn = im({ land: 'US' }, () => F.fmtTime(iso, 'America/Chicago'));
  check('Englisch, Betrieb in den USA: 12 h (en-US)', /^10:50\s?PM/.test(usEn), usEn);
  const gbEn = im({ land: 'GB' }, () => F.fmtTime(iso, 'Europe/London'));
  check('Englisch, Betrieb in Großbritannien: 24 h (en-GB)', /^04:50/.test(gbEn), gbEn);
  const caEn = im({ land: 'CA' }, () => F.fmtTime(iso, 'America/Toronto'));
  const caFr = im({ land: 'CA', berichtssprache: 'fr' }, () => F.fmtTime(iso, 'America/Toronto'));
  check('Kanada: Englisch 12 h (en-CA), Französisch 24 h (fr-CA)', /11:50\s?p\.?m\.?/i.test(caEn) && /^23\s?h\s?50|^23:50/.test(caFr), [caEn, caFr]);
  const usFr = im({ land: 'US', berichtssprache: 'fr' }, () => F.fmtTime(iso, 'America/Chicago'));
  check('Französisch in den USA: 24 h', /^22[:\sh]+50/.test(usFr) && !/PM/i.test(usFr), usFr);
  const se = im({ land: 'SE' }, () => F.fmtDateTime(iso, 'Europe/Stockholm'));
  const pl = im({ land: 'PL' }, () => F.fmtDateTime(iso, 'Europe/Warsaw'));
  check('Schweden/Polen: 24 h, eigenes Datumsformat', /05:50/.test(se) && /2026-11-26|26\.11\.2026/.test(se) && /05:50/.test(pl) && /26\.11\.2026/.test(pl), [se, pl]);
  check('UTC (Zone nur angenommen): Kürzel hinter der Uhrzeit', im({ land: 'US' }, () => F.fmtTime(iso, 'UTC')).endsWith(' UTC') && im({ land: 'US', berichtssprache: 'de' }, () => F.fmtDateTime(iso, 'UTC')) === '26.11.2026, 04:50 Uhr UTC');
  check('andere Zonen: kein Kürzel (der Hinweis im Fuß nennt die Zone)', !/UTC/.test(im({ land: 'US' }, () => F.fmtTime(iso, 'America/Chicago'))) && F.fmtTime(iso, 'Europe/Vienna') === '05:50 Uhr');
  const FZ = await web('src/winterdex/fahrtZeit.ts');
  const ms = Date.parse(iso);
  check('Fahrt-Spannen: 12 h in den USA, UTC-Kürzel, Deutsch wie bisher', /PM/.test(im({ land: 'US' }, () => FZ.fmtSpanne(ms, ms + 6e5, 'America/Chicago'))) && im({ land: 'US' }, () => FZ.fmtSpanne(ms, ms + 6e5, 'UTC')).endsWith(' UTC') && FZ.fmtSpanne(ms, ms + 6e5, 'Europe/Vienna') === im({ land: 'AT' }, () => FZ.fmtSpanne(ms, ms + 6e5, 'Europe/Vienna')) && !/UTC|M$/.test(FZ.fmtSpanne(ms, ms + 6e5, 'Europe/Vienna')));
  check('Oberfläche außerhalb eines Nachweises: Gebietsschema wie bisher (Browser/Sprache, kein Land)', K.gebiet('de-DE') === 'de-DE' && K.inSprache('en', () => K.gebiet('de-DE')) === 'en-GB' && K.inSprache('en', () => K.mitRegion('US', () => K.gebiet('de-DE'))) === 'en-US' && K.inSprache('sv', () => K.mitRegion('FI', () => K.gebiet('de-DE'))) === 'sv-FI' && K.inSprache('fr', () => K.mitRegion('AT', () => K.gebiet('de-DE'))) === 'fr-FR');
}

// ---------------------------------------------------------------------------------------------------------------- [Bericht]
console.log('\n[Bericht] Nachweise außerhalb DE/AT/CH (je eigener Seitenaufruf)');
{
  // (GeoSphere Austria = Wetterquelle in den Beispiel-Daten der Akte)
  const ohneWien = (t) => !/Europe\/Vienna|Österreich|(?<!GeoSphere )Austria|MEZ|MESZ| bzw\. /.test(t);
  const us = bau('en', 'US', '-', 'America/Chicago');
  const tUs = alle(us);
  check('USA (Chicago), Englisch: läuft durch, Sprache en', us.sprache === 'en' && NACHWEISE.every((k) => typeof us[k] === 'string' && us[k].length > 500));
  check('… Zone America/Chicago mit UTC−6 im Hinweis, nichts von Wien/MEZ', tUs.includes('America/Chicago, UTC−6') && ohneWien(tUs), tUs.match(/All times[^)]*\)/g));
  check('… Uhrzeiten 12 h (PM/AM)', /\b\d{1,2}:\d\d\s?(AM|PM)\b/.test(tUs) && !/\b22:50\b/.test(tUs), tUs.match(/\d{1,2}:\d\d[^ ]*\s?\w*/g)?.slice(0, 6));
  check('… Rechtstext USA (englisch)', tUs.includes(RL.RECHT.US.text.en));
  const usDe = bau('en', 'US', 'de', 'America/Chicago');
  const tUsDe = alle(usDe);
  check('USA mit Berichtssprache Deutsch: 24 h „Uhr“, Zone, deutscher Rechtstext der Recherche', /\b22:50 Uhr\b/.test(tUsDe) && !/\b(AM|PM)\b/.test(tUsDe) && tUsDe.includes('Ortszeit Vereinigte Staaten (America/Chicago, UTC−6)') && tUsDe.includes(RL.RECHT.US.text.de) && !/Europe\/Vienna|Österreich|MEZ|MESZ/.test(tUsDe) && !/UTC−6 bzw\./.test(tUsDe), tUsDe.match(/Alle Uhrzeiten[^)]*\)/g));
  const usFr = bau('de', 'US', 'fr', 'America/Chicago');
  check('USA mit Berichtssprache Französisch: 24 h', /\b22[:h ]+50\b/.test(alle(usFr)) && !/\b(AM|PM)\b/.test(alle(usFr)));
  const usOhne = bau('de', 'US');
  const tUsOhne = alle(usOhne);
  check('USA ohne Zone: „All times in UTC“ + Kürzel an den Uhrzeiten, nie still Wien', tUsOhne.includes('All times in UTC (Coordinated Universal Time)') && /\d\s?(AM|PM) UTC/.test(tUsOhne) && ohneWien(tUsOhne), tUsOhne.match(/\d\d?:\d\d[^¶]{0,12}/g)?.slice(0, 4));
  const ca = bau('de', 'CA', '-', 'America/Toronto');
  const tCa = alle(ca);
  check('Kanada (Toronto), Englisch: en-CA 12 h, Zone Toronto, Ontario-Recht', ca.sprache === 'en' && /\d:\d\d\s?[ap]\.m\./i.test(tCa) && tCa.includes('America/Toronto') && tCa.includes(RL.RECHT['CA-ON'].text.en) && ohneWien(tCa), tCa.match(/\d\d?:\d\d[^¶]{0,8}/g)?.slice(0, 4));
  const qc = bau('de', 'CA', 'fr', 'America/Toronto', '45.5,-73.57');
  const tQc = alle(qc);
  check('Kanada (Montréal), Französisch: fr-CA 24 h, Québec-Recht', qc.sprache === 'fr' && /\b23\s?h\s?50\b|\b23:50\b/.test(tQc) && !/[ap]\.m\./i.test(tQc) && tQc.includes(RL.RECHT['CA-QC'].text.fr) && ohneWien(tQc), tQc.match(/\d\d?\s?[h:]\s?\d\d/g)?.slice(0, 4));
  const se = bau('de', 'SE');
  const tSe = alle(se);
  check('Schweden: Schwedisch, Europe/Stockholm (UTC+1), 24 h, schwedischer Rechtstext', se.sprache === 'sv' && tSe.includes('Europe/Stockholm, UTC+1') && /\b05:50\b/.test(tSe) && tSe.includes(RL.RECHT.SE.text.sv) && ohneWien(tSe), tSe.match(/Europe\/Stockholm[^)]*\)/g));
  const pl = bau('en', 'PL');
  const tPl = alle(pl);
  check('Polen: Polnisch, Europe/Warsaw (UTC+1), 24 h, polnischer Rechtstext', pl.sprache === 'pl' && tPl.includes('Europe/Warsaw, UTC+1') && /\b05:50\b/.test(tPl) && tPl.includes(RL.RECHT.PL.text.pl) && ohneWien(tPl));
  const fi = bau('fi', 'FI');
  const tFi = alle(fi);
  check('Finnland: Europe/Helsinki (UTC+2), keine „MESZ“', fi.sprache === 'fi' && tFi.includes('Europe/Helsinki, UTC+2') && /\b06[:.]50\b/.test(tFi) && ohneWien(tFi), tFi.match(/Europe\/Helsinki[^)]*\)/g));
  check('Oberfläche bleibt in ihrer Sprache, Module danach zurück', [us, usDe, se, pl, fi].every((j) => j.zurueck === 'true'));

  // ------------------------------------------------------------------------------------------------------------ [Excel]
  console.log('\n[Excel] Listen und CSV in der Zone des Betriebs');
  const XL = await web('src/winterdex/exportLists.ts');
  check('exportZone: DE/AT/CH und ohne Land Europe/Berlin wie bisher, sonst betriebsZone', XL.exportZone({ land: 'AT' }) === 'Europe/Berlin' && XL.exportZone({ land: 'CH', zeitzone: 'Asia/Tokyo' }) === 'Europe/Berlin' && XL.exportZone(null) === 'Europe/Berlin' && XL.exportZone({ land: 'US', zeitzone: 'America/Chicago' }) === 'America/Chicago' && XL.exportZone({ land: 'US' }) === 'UTC' && XL.exportZone({ land: 'SE' }) === 'Europe/Stockholm');
  const usDeUi = bau('de', 'US', '-', 'America/Chicago');
  const zeile = (csv) => csv.split('\n')[1] ?? '';
  check('CSV USA (Chicago): Beginn 22:50 am 25.11. (nicht 05:50 Wien)', /^25\.11\.2026;22:50;23:20;/.test(zeile(usDeUi.csvEinsaetze)), zeile(usDeUi.csvEinsaetze));
  check('CSV USA ohne Zone: UTC 04:50', /^26\.11\.2026;04:50;05:20;/.test(zeile(usOhne.csvEinsaetze)), zeile(usOhne.csvEinsaetze));
  const info = (j) => JSON.stringify([j.excelEinsaetze, j.excelFahrten]);
  check('Info-Blatt nennt die Zone (Chicago bzw. UTC), nicht „Mitteleuropa“', info(usDeUi).includes('Alle Zeiten in Ortszeit (America/Chicago).') && info(usOhne).includes('Alle Zeiten in UTC (koordinierte Weltzeit).') && !/Mitteleuropa/.test(info(usDeUi) + info(usOhne)));
  check('Schweden: CSV in Stockholmer Zeit', /^26\.11\.2026;05:50;/.test(zeile(bau('de', 'SE').csvEinsaetze)));
  const seiten = ['Operations', 'Properties', 'RouteDetail', 'Routes'].map((p) => lies(`src/winterdex/pages/${p}.tsx`));
  check('alle vier Excel-Knöpfe geben die Zone an saveSheets (Datei-Zeitstempel)', seiten.every((s) => /saveSheets\([\s\S]{0,400}?exportZone\(/.test(s)) && /timeZone: zone/.test(lies('src/winterdex/exportActions.ts')));
}

// ---------------------------------------------------------------------------------------------------------------- [Import]
console.log('\n[Import] Objekt-Import außerhalb DE/AT/CH (kein Absturz, Sonderzeichen, Doppelte, Räumzeiten wie die App)');
{
  const IO = await web('src/winterdex/importObjects.ts');
  const TI = await web('src/lib/tableImport.ts');
  const LA = await web('src/winterdex/appRecht/lib/laender.ts');
  // Räumzeiten-Vorschlag wie die App (dutyDefaults: DE/AT/CH eigene, sonst raeumzeiten des Landes, sonst DUTY_NEUTRAL)
  const abw = LA.LAENDER.filter((l) => JSON.stringify(T.dutyVorgabe(l.code)) !== JSON.stringify(LA.istDach(l.code) ? T.DUTY_DEFAULTS[l.code] : (l.raeumzeiten ?? T.DUTY_NEUTRAL))).map((l) => l.code);
  check(`Räumzeiten-Vorschlag für alle ${LA.LAENDER.length} Länder der App wie dort (DE/AT/CH eigene, sonst neutral)`, abw.length === 0 && T.dutyVorgabe('XX') === T.DUTY_NEUTRAL && T.dutyVorgabe(null) === T.DUTY_NEUTRAL, abw);
  check('DE/AT/CH unverändert (gleiche Vorgabe, gleicher Hinweis, gleicher Name)', ['DE', 'AT', 'CH'].every((l) => T.dutyVorgabe(l) === T.DUTY_DEFAULTS[l] && T.dutyHinweis(l) === T.DUTY_HINTS[l] && T.landLabel(l) === T.LAND_LABELS[l]) && T.landLabel('AT') === 'Österreich');
  const mobile = process.env.WINTERDEX_MOBILE ?? [path.join(W, '../../../WinterDex-wt-intl/mobile'), path.join(W, '../../../WinterDex/mobile')].find((p) => existsSync(path.join(p, 'src/i18n/de/recht.ts')));
  if (!mobile || !existsSync(path.join(mobile, 'src/i18n/de/recht.ts'))) console.log('  (übersprungen: App-Abgleich DUTY_NEUTRAL/Hinweis — WINTERDEX_MOBILE setzen)');
  else {
    const typen = readFileSync(path.join(mobile, 'src/types.ts'), 'utf8');
    const neutral = /export const DUTY_NEUTRAL: DutyTimes = (\{[^}]*\});/.exec(typen)?.[1].replace(/([a-z_]+):/g, '"$1":').replace(/'/g, '"');
    const hinweis = /'recht\.raeumzeiten\.neutral': '([^']*)'/.exec(readFileSync(path.join(mobile, 'src/i18n/de/recht.ts'), 'utf8'))?.[1];
    check('… gegen die App: DUTY_NEUTRAL und Hinweis „recht.raeumzeiten.neutral“ wortgleich', !!neutral && JSON.stringify(JSON.parse(neutral)) === JSON.stringify(T.DUTY_NEUTRAL) && hinweis === T.dutyHinweis('SE'), { neutral, hinweis });
  }
  check('Ländername über Intl in der Sprache der Oberfläche', T.landLabel('SE') === 'Schweden' && K.inSprache('en', () => T.landLabel('SE')) === 'Sweden' && K.inSprache('pl', () => T.landLabel('SE')) === 'Szwecja', [T.landLabel('SE'), K.inSprache('pl', () => T.landLabel('SE'))]);
  check('Vorlage: „PLZ“ übersetzt (Englisch „Postal code“), Deutsch wie bisher', IO.TEMPLATE_HEADER.includes('PLZ') && K.inSprache('en', () => IO.TEMPLATE_HEADER.includes('Postal code') && !IO.TEMPLATE_HEADER.includes('PLZ')));

  // Excel „CSV“ speichert in der Codepage des Landes: Text → Bytes in windows-125x
  const kodiere = (text, kod) => {
    const tab = new Map();
    const dec = new TextDecoder(kod);
    for (let b = 0; b < 256; b++) tab.set(dec.decode(Uint8Array.of(b)), b);
    return Uint8Array.from([...text].map((c) => {
      if (!tab.has(c)) throw new Error(`${kod}: „${c}“ nicht darstellbar`);
      return tab.get(c);
    }));
  };
  const utf8 = (t) => new TextEncoder().encode(t);
  const LISTEN = [
    { land: 'US', kod: 'utf-8', ansi: 'windows-1252', csv: 'Name,Street Address,City,ZIP,Customer,Phone\nMain Office,123 Main St,Springfield,62701,Acme Corp,+1 217 555 0100\nWarehouse,45 Elm Ave,Springfield,62702,Acme Corp,\nMain Office,123 Main St,Springfield,62701,Acme Corp,\n',
      adressen: ['123 Main St, Springfield 62701', '45 Elm Ave, Springfield 62702'], felder: ['name', 'street', 'city', 'zip', 'customer', 'phone'], dup: 1 },
    { land: 'SE', kod: 'utf-8', ansi: 'windows-1252', csv: '\uFEFFNamn;Gatuadress;Postnummer;Ort;Kund;Anteckningar\nKontoret;Storgatan 5;123 45;Göteborg;Åsa Ström AB;Port på baksidan\nLagret;Ågatan 12;582 22;Linköping;Östgöta Fastigheter;\n',
      adressen: ['Storgatan 5, 123 45 Göteborg', 'Ågatan 12, 582 22 Linköping'], felder: ['name', 'street', 'zip', 'city', 'customer', 'notes'], kunde: 'Åsa Ström AB' },
    { land: 'PL', kod: 'windows-1250', csv: 'Nazwa;Ulica;Nr domu;Kod pocztowy;Miejscowość;Zleceniodawca\nBiuro Łódź;Łąkowa;7;90-001;Łódź;Spółdzielnia „Źródło”\nSklep;Żeromskiego;15;00-950;Warszawa;\n',
      adressen: ['Łąkowa 7, 90-001 Łódź', 'Żeromskiego 15, 00-950 Warszawa'], felder: ['name', 'street', 'houseNo', 'zip', 'city', 'customer'], kunde: 'Spółdzielnia „Źródło”' },
    { land: 'HU', kod: 'windows-1250', csv: 'Megnevezés;Cím;Ügyfél\nIroda;Fő utca 1, 9730 Kőszeg;Kőszegi Ingatlan Kft.\nRaktár;Árpád út 23, 1042 Budapest;\n',
      adressen: ['Fő utca 1, 9730 Kőszeg', 'Árpád út 23, 1042 Budapest'], felder: ['name', 'address', 'customer'], kunde: 'Kőszegi Ingatlan Kft.' },
    { land: 'CZ', kod: 'utf-8', ansi: 'windows-1250', csv: 'Název;Ulice;Číslo domu;PSČ;Obec\nKancelář;Náměstí Míru;1;250 88;Čelákovice\nSklad;Žižkova;12;110 00;Praha\n',
      adressen: ['Náměstí Míru 1, 250 88 Čelákovice', 'Žižkova 12, 110 00 Praha'], felder: ['name', 'street', 'houseNo', 'zip', 'city'] },
    { land: 'BG', kod: 'windows-1251', csv: 'Име;Улица;Пощенски код;Град\nОфис Витоша;ул. Витоша 15;1000;София\nСклад;ул. Граф Игнатиев 15;1000;София\n',
      adressen: ['ул. Витоша 15, 1000 София', 'ул. Граф Игнатиев 15, 1000 София'], felder: ['name', 'street', 'zip', 'city'],
      vorhanden: [{ name: 'Офис Витоша', address: 'ул. Витоша 15, 1000 София' }], schonDa: 1 },
  ];
  for (const L of LISTEN) {
    let fehler = null;
    let plan = null;
    let land = null;
    let layout = null;
    try {
      check(`${L.land}: Windows-Zeichensatz nach Land`, IO.ansiKodierung(L.land) === (L.ansi ?? L.kod), IO.ansiKodierung(L.land));
      const bytes = L.kod === 'utf-8' ? utf8(L.csv) : kodiere(L.csv, L.kod);
      const table = await TI.readImportFile(new File([bytes], 'liste.csv'), 0, IO.ansiKodierung(L.land));
      layout = IO.detectLayout(table);
      land = IO.guessLand(layout.table, layout.hasHeader, layout.mapping, L.land);
      plan = IO.buildPlan({ table: layout.table, hasHeader: layout.hasHeader, mapping: layout.mapping, land, existing: L.vorhanden ?? [] });
      K.inSprache('pl', () => IO.buildPlan({ table: layout.table, hasHeader: layout.hasHeader, mapping: layout.mapping, land, existing: [] }));
    } catch (e) {
      fehler = e.stack ?? String(e);
    }
    check(`${L.land}: Datei lesen, Spalten, Plan — ohne Absturz (${L.kod})`, !fehler && !!plan, fehler);
    if (!plan) continue;
    const felder = Object.keys(layout.mapping).sort();
    check(`${L.land}: Überschriften in Landessprache erkannt`, JSON.stringify(felder) === JSON.stringify([...L.felder].sort()), layout.mapping);
    check(`${L.land}: Land für leere Pflichtzeiten = Land des Betriebs (nicht aus der PLZ geraten)`, land === L.land, land);
    const ok = plan.rows.filter((r) => r.input);
    check(`${L.land}: Adressen Zeichen für Zeichen (Sonderzeichen erhalten)`, JSON.stringify([...new Set(ok.map((r) => r.address))]) === JSON.stringify(L.adressen), ok.map((r) => r.address));
    if (L.kunde) check(`${L.land}: Auftraggeber Zeichen für Zeichen`, ok[0].input.customer_name === L.kunde, ok[0].input.customer_name);
    check(`${L.land}: leere Pflichtzeiten = neutraler Vorschlag wie die App`, ok.every((r) => r.dutyDefault && JSON.stringify(r.input.duty_times) === JSON.stringify(T.DUTY_NEUTRAL)), ok.map((r) => r.input.duty_times));
    const n = (s) => plan.rows.filter((r) => r.status === s).length;
    check(`${L.land}: Doppelte/Vorhandene richtig (dup ${L.dup ?? 0}, schon da ${L.schonDa ?? 0}, Rest neu)`, n('dup') === (L.dup ?? 0) && n('exists') === (L.schonDa ?? 0) && n('ok') === plan.rows.length - (L.dup ?? 0) - (L.schonDa ?? 0), plan.rows.map((r) => `${r.status} ${r.name}`));
  }

  // Ohne Überschriften (Update 2): PLZ, Straße und Ort auch in den Formen anderer Länder — nur für Betriebe außerhalb DE/AT/CH
  const OHNE = [
    { land: 'US', csv: 'Main Office,123 Main St,Springfield,IL,62701\nWarehouse,45 Elm Ave,Springfield,IL,62702-1234\n', felder: ['name', 'street', 'city', 'zip'], adressen: ['123 Main St, Springfield 62701', '45 Elm Ave, Springfield 62702-1234'] },
    { land: 'GB', csv: 'Office,10 Downing Street,London,SW1A 2AA\nDepot,1 Canada Square,London,E14 5AB\n', felder: ['name', 'street', 'city', 'zip'], adressen: ['10 Downing Street, London SW1A 2AA', '1 Canada Square, London E14 5AB'] },
    { land: 'CA', csv: 'Office,24 Sussex Dr,Ottawa,ON,K1M 1M4\nShop,1 Yonge St,Toronto,ON,M5E 1W7\n', felder: ['name', 'street', 'city', 'zip'], adressen: ['24 Sussex Dr, Ottawa K1M 1M4', '1 Yonge St, Toronto M5E 1W7'] },
    { land: 'SE', csv: 'Kontoret;Storgatan 5;123 45;Göteborg\nLagret;Ågatan 12;582 22;Linköping\n', felder: ['name', 'street', 'zip', 'city'], adressen: ['Storgatan 5, 123 45 Göteborg', 'Ågatan 12, 582 22 Linköping'] },
    { land: 'PL', csv: 'Biuro;Łąkowa 7;90-001;Łódź\nSklep;Żeromskiego 15;00-950;Warszawa\n', felder: ['name', 'street', 'zip', 'city'], adressen: ['Łąkowa 7, 90-001 Łódź', 'Żeromskiego 15, 00-950 Warszawa'] },
    { land: 'NL', csv: 'Kantoor;Damrak 1;1012 LG;Amsterdam\nMagazijn;Coolsingel 40;3011 AD;Rotterdam\n', felder: ['name', 'street', 'zip', 'city'], adressen: ['Damrak 1, 1012 LG Amsterdam', 'Coolsingel 40, 3011 AD Rotterdam'] },
    { land: 'CZ', csv: 'Kancelář;Žižkova;12;110 00;Praha\nSklad;Náměstí Míru;1;250 88;Čelákovice\n', felder: ['name', 'street', 'houseNo', 'zip', 'city'], adressen: ['Žižkova 12, 110 00 Praha', 'Náměstí Míru 1, 250 88 Čelákovice'] },
    { land: 'FR', csv: 'Bureau;5 rue de la Paix;75002;Paris\nDépôt;12 avenue Foch;69006;Lyon\n', felder: ['name', 'street', 'zip', 'city'], adressen: ['5 rue de la Paix, 75002 Paris', '12 avenue Foch, 69006 Lyon'] },
    { land: 'US', csv: 'Main Office,"123 Main St, Springfield, IL 62701"\nWarehouse,"45 Elm Ave, Springfield, IL 62702"\n', felder: ['name', 'address'], adressen: ['123 Main St, Springfield, IL 62701', '45 Elm Ave, Springfield, IL 62702'] },
    { land: 'SE', csv: 'Kontoret;Storgatan 5, 123 45 Göteborg\nLagret;Ågatan 12, 582 22 Linköping\n', felder: ['name', 'address'], adressen: ['Storgatan 5, 123 45 Göteborg', 'Ågatan 12, 582 22 Linköping'] },
  ];
  for (const L of OHNE) {
    const table = await TI.readImportFile(new File([utf8(L.csv)], 'liste.csv'), 0, IO.ansiKodierung(L.land));
    const lay = IO.detectLayout(table, L.land);
    const plan = lay.hasHeader ? null : IO.buildPlan({ table: lay.table, hasHeader: false, mapping: lay.mapping, land: L.land, existing: [] });
    const adr = plan ? plan.rows.filter((r) => r.input).map((r) => r.address) : [];
    check(`ohne Überschriften ${L.land} (${L.felder.join(', ')}): Spalten und Adressen erkannt`,
      !lay.hasHeader && JSON.stringify(Object.keys(lay.mapping).sort()) === JSON.stringify([...L.felder].sort()) && JSON.stringify(adr) === JSON.stringify(L.adressen), { mapping: lay.mapping, adr });
    const mitSchalter = IO.mappingFor(lay.table, false, L.land);
    check(`… ${L.land}: Schalter „Erste Zeile enthält Überschriften“ aus → dieselbe Zuordnung`, JSON.stringify(mitSchalter) === JSON.stringify(lay.mapping));
  }
  // DE/AT/CH und ohne Land: genau wie bisher (die alten Formen, keine neuen)
  const DACH_OHNE = [
    [['Büro', 'Hauptplatz 1', '8200', 'Gleisdorf'], ['Lager', 'Grazer Str. 5', '8010', 'Graz']],
    [['Haus A', 'Musterweg 3, 10115 Berlin'], ['Haus B', 'Lindenallee 7, D-80331 München']],
    [['1', 'Kirchgasse', '4', 'A-8010', 'Graz'], ['2', 'Bahnhofstr.', '12a', 'CH-8001', 'Zürich']],
    [['Main Office', '123 Main St', 'Springfield', 'IL', '62701'], ['Warehouse', '45 Elm Ave', 'Springfield', 'IL', '62702']],
    [['Biuro', 'Łąkowa 7', '90-001', 'Łódź'], ['Sklep', 'Żeromskiego 15', '00-950', 'Warszawa']],
    [['Kontoret', 'Storgatan 5', '123 45', 'Göteborg'], ['Lagret', 'Ågatan 12', '582 22', 'Linköping']],
  ];
  const dachAbw = [];
  for (const rows of DACH_OHNE) for (const l of ['DE', 'AT', 'CH', null, undefined, '', 'xx1']) {
    const a = JSON.stringify(IO.guessMappingFromData(rows));
    if (JSON.stringify(IO.guessMappingFromData(rows, l)) !== a) dachAbw.push(`${l}: ${a}`);
  }
  check('ohne Überschriften DE/AT/CH/ohne Land: Zuordnung wie bisher (auch für fremde Listen — erst das Land des Betriebs schaltet die neuen Formen frei)', dachAbw.length === 0
    && JSON.stringify(IO.guessMappingFromData(DACH_OHNE[0])) === JSON.stringify({ zip: 2, street: 1, city: 3, name: 0 })
    && JSON.stringify(IO.guessMappingFromData(DACH_OHNE[3])) === JSON.stringify({ zip: 4, name: 0 }), dachAbw);
  const piO = lies('src/winterdex/pages/PropertyImport.tsx');
  check('Import-Seite gibt das Land des Betriebs an die Spalten-Erkennung (Datei laden + Schalter)', piO.includes('const layout = detectLayout(t, orgLand);') && piO.includes('setMapping(mappingFor(table, on, orgLand));'));

  // Vergleichsform: deutsche Texte genau wie cmpKey; andere Schriften bleiben; Akzente zählen nicht
  const DEUTSCH = ['Hauptstraße 5, 8010 Graz', 'Müller & Söhne GmbH', 'Gnas 52, 8342 Gnas', 'A-8200 Gleisdorf', 'Straße der Einheit 1/3', 'ÖBB Bahnhof', 'Grüne Gasse 7a', 'Weißenbach 12'];
  check('vergleichsForm = cmpKey für deutsche Texte', DEUTSCH.every((s) => IO.vergleichsForm(s) === TI.cmpKey(s)), DEUTSCH.filter((s) => IO.vergleichsForm(s) !== TI.cmpKey(s)));
  check('vergleichsForm: Kyrillisch/Polnisch bleiben, Akzente zählen nicht', IO.vergleichsForm('ул. Витоша 15') === 'ул витоша 15' && IO.vergleichsForm('Łódź') === 'łodz' && IO.vergleichsForm('Genève') === IO.vergleichsForm('Geneve'), [IO.vergleichsForm('ул. Витоша 15'), IO.vergleichsForm('Łódź')]);
  const gleich = (a, b) => IO.sameAddress(IO.vergleichsForm(a), IO.vergleichsForm(b));
  const PAARE = [
    ['Storgatan 5', 'Storgatan 5, 123 45 Göteborg', true],
    ['Łąkowa 7', 'Łąkowa 7, 90-001 Łódź', true],
    ['10 Downing St', '10 Downing St, London SW1A 2AA', true],
    ['123 Main St', '123 Main St, Springfield IL 62701', true],
    ['123 Main St', '123 Main St, Springfield 62701-1234', true],
    ['ул. Витоша 15', 'ул. Витоша 15, 1000 София', true],
    ['Hauptplatz 1', 'Hauptplatz 1, 8200 Gleisdorf', true],
    ['Hauptstraße 5', 'Hauptstraße 5/2', false],
    ['Hauptstraße 5', 'Hauptstraße 5-7', false],
    ['ул. Витоша 15', 'ул. Граф Игнатиев 15', false],
    ['Storgatan 5', 'Storgatan 5 B', false],
  ];
  const falsch = PAARE.filter(([a, b, soll]) => gleich(a, b) !== soll);
  check(`gleiche Adresse mit/ohne PLZ und Ort in ${PAARE.length} Fällen (SE, PL, GB, US, BG, AT; andere Hausnummer = anderes Objekt)`, falsch.length === 0, falsch);

  const pi = lies('src/winterdex/pages/PropertyImport.tsx');
  check('Import-Seite: keine Tabellen-Zugriffe mit dem Land des Betriebs mehr (DUTY_DEFAULTS[…], DUTY_HINTS[…], LAND_LABELS[land])', !/DUTY_DEFAULTS\[|DUTY_HINTS\[|LAND_LABELS\[land\]/.test(pi) && pi.includes('dutyVorgabe(land)') && pi.includes('dutyHinweis(land)') && pi.includes('landLabel(land)'));
  check('Import-Seite: CSV im Zeichensatz des Landes; Standort-Suche im Land des Betriebs (17.12.: auch außerhalb DE/AT/CH, tests/geo-fremd.test.mjs)', pi.includes('readImportFile(f, 0, ansiKodierung(orgLand))') && pi.includes('const geoNow = geo && sucheGeht && rows.length <= GEO_MAX;') && pi.includes('const geoOn = geo && geoPossible && sucheGeht;') && pi.includes('const sucheGeht = standortSucheMoeglich(orgLand);'));
}

// ---------------------------------------------------------------------------------------------------------------- [Rückblick]
console.log('\n[Rückblick] Monatsrückblick in der Zone des Betriebs (App-Kopie unverändert, Zone über tz)');
{
  const MR = await web('src/winterdex/monatsRueckblick.ts');
  const RD = await web('src/winterdex/rueckblickDaten.ts');
  // DE/AT/CH: Berlin/Wien/Zürich = gleiche Grenzen wie die feste Wiener Zone bisher (alle Monate 2020–2030)
  const anders = [];
  for (const land of ['DE', 'AT', 'CH']) {
    const tz = NZ.betriebsZone({ land, zeitzone: 'America/Chicago' });
    for (let j = 2020; j <= 2030; j++) for (let m = 1; m <= 12; m++) {
      const a = MR.monatsGrenzen({ j, m }, tz);
      const b = MR.monatsGrenzen({ j, m });
      if (a.von !== b.von || a.bis !== b.bis) anders.push(`${land} ${j}-${m}`);
    }
  }
  check('DE/AT/CH: Monatsgrenzen 2020–2030 gleich wie bisher (fest Wien)', anders.length === 0, anders.slice(0, 5));
  // Betrieb in Finnland (UTC+2) und USA (Zone am Betrieb): Grenzen und Einsätze um Mitternacht im richtigen Monat
  const fake = (zeilen) => {
    const abfragen = [];
    const sb = {
      from(tabelle) {
        const q = { tabelle, gte: null, lt: null };
        abfragen.push(q);
        const b = {
          select: () => b, eq: () => b, order: () => b,
          gte: (_c, v) => ((q.gte = v), b), lt: (_c, v) => ((q.lt = v), b),
          range: async (von) => ({ data: tabelle === 'operation' && von === 0 ? zeilen.filter((z) => z.started_at >= q.gte && z.started_at < q.lt) : [], error: null }),
        };
        return b;
      },
    };
    return { sb, abfragen };
  };
  const op = (id, iso) => ({ id, property_id: 'p' + id, started_at: iso, action: 'cleared', grit_material: null, grit_amount: null, canceled: false });
  // 01.12.2026 00:30 in Helsinki = 30.11. 22:30 UTC (in Wien noch der 30.11. 23:30)
  const zeilen = [op(1, '2026-11-30T22:30:00.000Z'), op(2, '2026-12-15T10:00:00.000Z'), op(3, '2026-12-31T22:30:00.000Z')];
  const fi = fake(zeilen);
  const rFi = await RD.ladeRueckblick(fi.sb, 'o', { j: 2026, m: 12 }, Date.parse('2027-01-05T10:00:00Z'), NZ.betriebsZone({ land: 'FI' }));
  check('Finnland: Abfrage von Mitternacht Helsinki (1.11. = 31.10. 22:00 UTC) bis 1.1. Mitternacht', fi.abfragen[0].gte === '2026-10-31T22:00:00.000Z' && fi.abfragen[0].lt === '2026-12-31T22:00:00.000Z', fi.abfragen[0]);
  check('Finnland: Einsatz 1.12. 00:30 Ortszeit zählt im Dezember, 1.1. 00:30 nicht', rFi.einsaetze === 2, rFi.einsaetze);
  const wien = fake(zeilen.slice(0, 2)); // ohne den 1.1.-Einsatz: der fällt in Wien (31.12. 23:30) in den Dezember
  const rWien = await RD.ladeRueckblick(wien.sb, 'o', { j: 2026, m: 12 }, Date.parse('2027-01-05T10:00:00Z'));
  check('ohne Zone wie bisher Wien (der 1.12. 00:30 Helsinki ist dort noch November)', rWien.einsaetze === 1 && wien.abfragen[0].gte === '2026-10-31T23:00:00.000Z', [rWien.einsaetze, wien.abfragen[0]]);
  const us = fake([op(4, '2026-12-01T05:30:00.000Z')]);
  const rUs = await RD.ladeRueckblick(us.sb, 'o', { j: 2026, m: 11 }, Date.parse('2026-12-05T10:00:00Z'), NZ.betriebsZone({ land: 'US', zeitzone: 'America/Chicago' }));
  check('USA (Zone am Betrieb Chicago): 30.11. 23:30 Ortszeit zählt im November', rUs.einsaetze === 1 && us.abfragen[0].lt === '2026-12-01T06:00:00.000Z', [rUs.einsaetze, us.abfragen[0]]);
  check('Seite und Hinweis geben die Zone des Betriebs an ladeRueckblick', lies('src/winterdex/pages/Rueckblick.tsx').includes('ladeRueckblick(client, orgId, mo, Date.now(), tz)') && lies('src/winterdex/RueckblickHinweis.tsx').includes('ladeRueckblick(client, orgId, mo, Date.now(), tz)'));
  check('App-Kopie monatsRueckblick.ts unverändert (Standard-Zone Wien)', lies('src/winterdex/monatsRueckblick.ts').includes("export const RB_ZONE = 'Europe/Vienna';") && !/betriebsZone|nachweisZeit/.test(lies('src/winterdex/monatsRueckblick.ts')));
}

// ---------------------------------------------------------------------------------------------------------------- [DACH]
console.log('\n[DACH] DE/AT/CH Zeichen für Zeichen wie vor dem Umbau (Prüfsummen vom 16.12.2026)');
{
  // aufgenommen mit dem Stand vor diesem Umbau (Commit 1a0396f), je Oberflächen-Sprache × Land × gespeicherte Zone
  // zuletzt aufgenommen am 25.12.2026, Rechenweg unverändert
  const VORHER = {
    'de|AT|-': { bericht: '5b50ec342005eb1e840418e552e1bac5', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'de|AT|America/Chicago': { bericht: '5b50ec342005eb1e840418e552e1bac5', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'de|DE|-': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'de|DE|America/Chicago': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'de|CH|-': { bericht: '0776e9155cff06e92e2729e7ad6813c3', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'de|CH|America/Chicago': { bericht: '0776e9155cff06e92e2729e7ad6813c3', excel: 'fb30c781178229c138f2ee38d23b1162' },
    'en|AT|-': { bericht: '5b50ec342005eb1e840418e552e1bac5' },
    'en|AT|America/Chicago': { bericht: '5b50ec342005eb1e840418e552e1bac5' },
    'en|DE|-': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4' },
    'en|DE|America/Chicago': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4' },
    'en|CH|-': { bericht: '0776e9155cff06e92e2729e7ad6813c3' },
    'en|CH|America/Chicago': { bericht: '0776e9155cff06e92e2729e7ad6813c3' },
    'fi|AT|-': { bericht: '5b50ec342005eb1e840418e552e1bac5' },
    'fi|AT|America/Chicago': { bericht: '5b50ec342005eb1e840418e552e1bac5' },
    'fi|DE|-': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4' },
    'fi|DE|America/Chicago': { bericht: 'e39b3ce0355d10bac06be2f3cdb575b4' },
    'fi|CH|-': { bericht: '0776e9155cff06e92e2729e7ad6813c3' },
    'fi|CH|America/Chicago': { bericht: '0776e9155cff06e92e2729e7ad6813c3' },
  };
  const BER = ['nachweis', 'fahrt', 'fahrtFrei', 'fahrtZone', 'fahrtenbuch', 'fahrtenbuchZone', 'plan', 'akte', 'akteLeer', 'wasserzeichen', 'kundenMail'];
  const XLS = ['excelEinsaetze', 'csvEinsaetze', 'excelFahrten', 'excelObjekte'];
  const h = (o, ks) => sha(JSON.stringify(ks.map((k) => o[k]))).slice(0, 32);
  const anders = [];
  for (const [k, soll] of Object.entries(VORHER)) {
    const [ui, land, zone] = k.split('|');
    const j = bau(ui, land, '-', zone);
    const ist = { bericht: h(j, BER), ...(soll.excel ? { excel: h(j, XLS) } : {}) };
    if (JSON.stringify(ist) !== JSON.stringify(soll)) anders.push(k);
  }
  check(`Nachweis, Fahrt, Fahrtenbuch, Plan, Akte, Wasserzeichen, Kunden-Mail, Excel/CSV: ${Object.keys(VORHER).length} Fälle gleich`, anders.length === 0, anders);
}

// ----------------------------------------------------------------------------------------------------------------- [Kopf]
console.log('\n[Kopf] Wege in die Dexware-Übersicht (Prüf-Paket, Apps nur auf Deutsch) nur wie die Pakete');
{
  const WF = await web('src/winterdex/wetterFaehig.ts');
  const ND = await web('src/kunden/nachweisDaten.ts');
  // Regel = dexwareAngeboteSichtbar (deutsche Oberfläche und Betrieb in DE/AT/CH/LI oder ohne Land)
  K.spracheFuerTest('de', null);
  check('de + DE/AT/CH/LI oder Land unbekannt (vor der Anmeldung): Logo-Link, „Alle Dashboards“, Übersicht-Hinweis wie bisher',
    [null, 'DE', 'AT', 'CH', 'LI'].every((l) => WF.dexwareAngeboteSichtbar(l)));
  check('de + FI/US/GB/SE: ohne', ['FI', 'US', 'GB', 'SE'].every((l) => !WF.dexwareAngeboteSichtbar(l)));
  K.spracheFuerTest('fi', globalThis.__dexwareWb.fi);
  check('fi (Land unbekannt, FI, auch AT): ohne', [null, 'FI', 'AT'].every((l) => !WF.dexwareAngeboteSichtbar(l)));
  K.spracheFuerTest('en', globalThis.__dexwareWb.en);
  check('en (Land unbekannt, GB, US): ohne', [null, 'GB', 'US'].every((l) => !WF.dexwareAngeboteSichtbar(l)));
  K.spracheFuerTest('de', null);
  // Kopfzeile (AppArea, für alle Apps): Logo-Link und „Alle Dashboards“ nur mit dexwareLinks, Standard true
  const AA = lies('src/components/AppArea.tsx');
  check('AppArea: dexwareLinks Standard true (alle anderen Apps wie bisher)', /\n {2}dexwareLinks = true,\n/.test(AA));
  check('AppArea: Logo-Link nur mit dexwareLinks, sonst dieselbe Marke ohne Link',
    /\{dexwareLinks \? \(\s*<Link className="brand" to="\/"[\s\S]*?<\/Link>\s*\) : \(\s*\/\/[^\n]*\n\s*<span className="brand">\s*<img src="\/dexware\.webp"/.test(AA));
  check('AppArea: „Alle Dashboards“ nur mit dexwareLinks', /\{!app\.privatApp && dexwareLinks && \(\s*<Link\s+className="btn ghost small all-dash"\s+to="\/"/.test(AA));
  check('AppArea: sonst kein Weg nach „/“ (genau 2: Logo, Knopf)', (AA.match(/to="\/"/g) ?? []).length === 2 && !/href="\/"/.test(AA));
  const WA = lies('src/winterdex/WinterdexArea.tsx');
  check('WinterDex: dexwareLinks={dexwareAngeboteSichtbar(kopfLand)}, Land aus dem Betriebs-Kontext (KopfLand), beim Abmelden null; während des Ladens das gemerkte Land (Update 2, N4 a)',
    WA.includes('      dexwareLinks={dexwareAngeboteSichtbar(kopfLand)}\n') && /const \[kopfLand, setKopfLand\] = useState<string \| null>\(gemerktesKopfLand\);/.test(WA)
      && /<OrgProvider>\s*<BerichtsspracheLaden \/>\s*<KopfLand melden=\{setKopfLand\} \/>/.test(WA)
      && /function KopfLand\(\{ melden \}: \{ melden: \(land: string \| null\) => void \}\) \{\s*const \{ data, loading \} = useOrg\(\);\s*const land = data\?\.org\.land \?\? null;\s*useEffect\(\(\) => \{\s*\/\/[^\n]*\n\s*if \(loading\) return;\s*melden\(land\);/.test(WA)
      && /useEffect\(\(\) => \(\) => melden\(null\), \[melden\]\);/.test(WA));
  const setzer = readdirSync(path.join(W, 'src'), { recursive: true }).map((f) => String(f).replace(/\\/g, '/'))
    .filter((f) => /\.tsx$/.test(f) && f !== 'components/AppArea.tsx' && /dexwareLinks=\{/.test(readFileSync(path.join(W, 'src', f), 'utf8')));
  // TourDex, CraftDex, DokuDex und KfzDex (24.12.2026): den Kauf im Browser und die Dexware-Übersicht gibt es dort nur auf Deutsch — tests/tourdex-land.test.mjs, i18n-cd.test.mjs, i18n-dk.test.mjs, i18n-kd.test.mjs
  check('nur WinterDex (nach Land), TourDex, CraftDex, DokuDex und KfzDex (nach Sprache) setzen dexwareLinks (AppArea reicht es an die Kopfzeile weiter)', setzer.sort().join() === 'craftdex/CraftdexArea.tsx,dokudex/DokudexArea.tsx,kfzdex/KfzdexArea.tsx,tourdex/TourdexArea.tsx,winterdex/WinterdexArea.tsx' && AA.includes('dexwareLinks={dexwareLinks}>')
    && ['tourdex/TourdexArea.tsx', 'craftdex/CraftdexArea.tsx', 'dokudex/DokudexArea.tsx', 'kfzdex/KfzdexArea.tsx'].every((f) => lies(`src/${f}`).includes("dexwareLinks={$sprache() === 'de'}")), setzer);
  // Anmeldeseite (vor der Anmeldung: Land unbekannt)
  const LS = lies('src/auth/LoginScreen.tsx');
  check('Anmeldung: Hinweis „Zur Dashboard-Übersicht“ nur bei dexwareAngeboteSichtbar(null)',
    LS.includes('{!app.privatApp && dexwareAngeboteSichtbar(null) && <SuiteHint />}') && (LS.match(/<SuiteHint \/>/g) ?? []).length === 1 && (LS.match(/<Link to="\/">/g) ?? []).length === 1);
  check('Anmeldung: Fuß Impressum/Datenschutz/AGB in anderer Sprache = Rechtstexte der WinterDex-Seite (Deutsch, andere Apps: undefined)',
    LS.includes('seiten={fussRecht(app.landingUrl)} />') && /landingUrl === RECHT_WEB && !rechtDeutsch\(sprache\(\)\)\s*\? \{ impressum: rechtsUrl\('impressum', sprache\(\)\), datenschutz: rechtsUrl\('datenschutz', sprache\(\)\), agb: rechtsUrl\('agb', sprache\(\)\) \}\s*: undefined;/.test(LS));
  const LL = lies('src/components/LegalLinks.tsx');
  // Update 2 (U8): ohne base die dexware.app-Seite in der Sprache der Seite (lib/dexwareRecht.ts; Deutsch: genau wie bisher)
  check('LegalLinks: ohne seiten wie bisher (${base}/<seite>.html), ohne base dexwareRechtUrl (Deutsch = dexware.app/<seite>.html)', ['impressum', 'datenschutz', 'agb'].every((s) => LL.includes(`<a href={seiten?.${s} ?? (base ? \`\${base}/${s}.html\` : dexwareRechtUrl('${s}'))}`)));
  // Kunden-Seite: Marken-Link „Nachweis erstellt mit WinterDex“
  const UTM = '?utm_source=kunden-link&utm_medium=nachweis&utm_campaign=auftraggeber';
  check('Kunden-Seite Deutsch (de, de-AT, ohne Sprache): WINTERDEX_LINK wie bisher',
    ND.WINTERDEX_LINK === `https://winterdex.dexware.app/${UTM}` && ['de', 'de-AT', null, ''].every((s) => ND.winterdexLink(s) === ND.WINTERDEX_LINK));
  const SPR = ['en', 'fr', 'it', 'nl', 'fi', 'sv', 'nb', 'da', 'pl', 'hu', 'cs', 'ro', 'bg'];
  check('Kunden-Seite 13 Sprachen: Sprachseite der Website mit derselben Herkunft', SPR.every((s) => ND.winterdexLink(s) === `https://winterdex.dexware.app/${s}/${UTM}`), SPR.map((s) => ND.winterdexLink(s)));
  check('Kunden-Seite unbekannte Sprache: /en/', ND.winterdexLink('xx') === `https://winterdex.dexware.app/en/${UTM}`);
  const NS = lies('src/kunden/NachweisSeite.tsx');
  check('Kunden-Seite: Marken-Link über winterdexLink(f.sprache)', NS.includes('href={winterdexLink(f.sprache)}') && !NS.includes('href={WINTERDEX_LINK}'));
  const WEB = process.env.WINTERDEX_WEB;
  if (WEB) {
    const fehlt = SPR.filter((s) => !existsSync(path.join(WEB, s, 'index.html')));
    const paket = SPR.filter((s) => !fehlt.includes(s) && /Ganzjahres|ObjektDex|Prüf-Paket|pruefpaket|Kombi-Paket|dexware\.app\/kommunal/i.test(readFileSync(path.join(WEB, s, 'index.html'), 'utf8')));
    check(`Website (${WEB}): 13 Sprachseiten vorhanden, ohne Paket-Angebot`, !fehlt.length && !paket.length, { fehlt, paket });
  } else console.log('  –     ohne WINTERDEX_WEB: Sprachseiten der Website nicht abgeglichen');
}

// ---------------------------------------------------------------------------------------------------------------- [Wege]
console.log('\n[Wege] Update 2 (Gesamtprüfung R2b N4): keine Restwege auf die deutsche Dexware-Startseite');
{
  const WA = lies('src/winterdex/WinterdexArea.tsx');
  // (a) Laden: gemerktes Land (nur gültige Codes), gemerkt erst nach dem Laden; DACH bzw. ohne gemerktes Land wie bisher
  check('(a) gemerktes Land: wd-kopf-land, nur zwei Großbuchstaben, ohne Speicher null',
    WA.includes("const KOPF_LAND = 'wd-kopf-land';") && /function gemerktesKopfLand\(\): string \| null \{\s*try \{\s*const l = localStorage\.getItem\(KOPF_LAND\);\s*return l && \/\^\[A-Z\]\{2\}\$\/\.test\(l\) \? l : null;\s*\} catch \{\s*return null;/.test(WA)
      && /if \(land && \/\^\[A-Z\]\{2\}\$\/\.test\(land\)\) localStorage\.setItem\(KOPF_LAND, land\);/.test(WA) && /\}, \[land, loading, melden\]\);/.test(WA));
  const WF = await web('src/winterdex/wetterFaehig.ts');
  K.spracheFuerTest('de', null);
  check('(a) Wirkung: de + gemerkt FI → während des Ladens ohne Links; gemerkt DE/AT/CH/LI oder nichts → wie bisher mit',
    !WF.dexwareAngeboteSichtbar('FI') && [null, 'DE', 'AT', 'CH', 'LI'].every((l) => WF.dexwareAngeboteSichtbar(l)));
  // (b) falsche Adresse: Ziel nach der Sprache, die der WinterDex-Bereich wählen würde
  const AP = lies('src/App.tsx');
  check('(b) App.tsx: Sammel-Route → „/“ bei Deutsch, sonst /app/winterdex (genau eine Sammel-Route)',
    AP.includes(`<Route path="*" element={<Navigate to={winterdexSpracheDesBesuchers() === 'de' ? '/' : '/app/winterdex'} replace />} />`) && (AP.match(/path="\*"/g) ?? []).length === 1);
  const WL = await web('src/i18n/wahl.ts');
  const vorher = { ls: globalThis.localStorage, ss: globalThis.sessionStorage, loc: globalThis.location };
  const mit = (gespeichert, f, link = null) => {
    globalThis.localStorage = { getItem: (k) => (k === WL.SPRACH_SPEICHER ? gespeichert : null) };
    globalThis.sessionStorage = { getItem: (k) => (k === WL.LINK_SPEICHER ? link : null) };
    globalThis.location = { search: '', pathname: '/irgendwas' };
    try { return f(); } finally { globalThis.localStorage = vorher.ls; globalThis.sessionStorage = vorher.ss; globalThis.location = vorher.loc; }
  };
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  check('(b) Sprache des Besuchers wie das Inline-Skript (Pfad des Bereichs): gespeichert fi → fi, konto:en → en, de → de',
    mit('fi', WL.winterdexSpracheDesBesuchers) === 'fi' && mit('konto:en', WL.winterdexSpracheDesBesuchers) === 'en' && mit('de', WL.winterdexSpracheDesBesuchers) === 'de');
  if (['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich'].includes(zone)) check(`(b) ohne gespeicherte Wahl in der DACH-Zone (${zone}) → de (wie bisher „/“)`, mit(null, WL.winterdexSpracheDesBesuchers) === 'de');
  check('(b) Sprache aus einem Link (gemerkt für diesen Tab) geht auch hier vor: Link hu vor gespeichert fi → hu, Link de vor en → de',
    mit('fi', WL.winterdexSpracheDesBesuchers, 'hu') === 'hu' && mit('en', WL.winterdexSpracheDesBesuchers, 'de') === 'de');
  const WQ = lies('src/i18n/wahl.ts');
  const VQ = lies('vite.config.ts');
  check('(b) wahl.ts: Speicher, Link dieses Tabs, Zone, navigator.languages, location.search',
    /spracheErmitteln\(\{ pfad: '\/app\/winterdex', suche: location\.search, link: linkGemerkt\(\), gespeichert: g, browser: n, zone: z \}\)/.test(WQ)
      && WQ.includes("const n = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];"));
  check('(b) Inline-Skript (vite.config.ts): dieselbe Funktion mit denselben Angaben, Link aus demselben Speicher wie linkGemerkt',
    VQ.includes('spracheErmitteln({pfad:location.pathname,suche:location.search,link:k,gespeichert:g,browser:n,zone:z})')
      && VQ.includes('k=sessionStorage.getItem(${linkSpeicher})') && VQ.includes('g=localStorage.getItem(${speicher})')
      && VQ.includes("var n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];")
      && WQ.includes('return sessionStorage.getItem(LINK_SPEICHER);'));
  // (c) Website: Datenschutz verlinkt den WinterDex-Bereich, nicht die Wurzel (Update 2, Website-Zweig)
  const WEB = process.env.WINTERDEX_WEB;
  if (WEB && existsSync(path.join(WEB, 'en/privacy.html'))) {
    const p = readFileSync(path.join(WEB, 'en/privacy.html'), 'utf8');
    check('(c) Website en/privacy.html: kein Link auf die Dashboard-Wurzel', !/href="https:\/\/dashboard\.dexware\.app\/?"/.test(p), (p.match(/href="https:\/\/dashboard\.dexware\.app[^"]*"/g) ?? []));
    // dieselbe Regel für die Sprachfassungen der Datenschutzerklärung (seit 18.12.2026, sobald im winterdex-web-Stand vorhanden)
    const fassungen = ['fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'].filter((c) => existsSync(path.join(WEB, c, 'privacy.html')));
    if (fassungen.length) {
      const wurzel = fassungen.filter((c) => /href="https:\/\/dashboard\.dexware\.app\/?"/.test(readFileSync(path.join(WEB, c, 'privacy.html'), 'utf8')));
      check(`(c) Website <sprache>/privacy.html (${fassungen.length} Sprachen): kein Link auf die Dashboard-Wurzel`, wurzel.length === 0, wurzel);
    }
  } else console.log('  –     ohne WINTERDEX_WEB: en/privacy.html nicht geprüft');
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
