// BETRIEB IM BROWSER IN ALLEN ZIEL-LÄNDERN ANLEGEN (Büro-Dashboard, Release-Pflicht 17.12.2026) — wie die App
// (mobile/src/screens/OnboardingScreen.tsx, types.ts landAuswahl, supabaseRepository.ts createOrg + zoneMelden,
// i18n/bericht.ts berichtsSpracheBeimAnlegen). Ohne das bliebe ein Finne oder Amerikaner, der im Browser startet, hängen.
//   [Deutsch] deutsche Oberfläche: Liste DE/AT/CH, Vorauswahl Deutschland, Namen wie bisher; DE/AT/CH/LI ohne Zusatz-Anfragen
//             (Quelltext Zeichen für Zeichen: tests/i18n-deutsch-unveraendert.test.mjs mit hand.json)
//   [Liste]   wählbare Länder = Länder-Tabelle der App (appRecht/lib/laender.ts ohne „auswahl: false“), DE/AT/CH zuerst,
//             dann nach den Namen der App; Vorauswahl aus dem Browser
//   [Namen]   landNamen.ts = Ländernamen der App (mit WINTERDEX_MOBILE byte-gleich mit der Erzeugung); DE/AT/CH = LAND_LABELS
//   [Anlegen] Berichtssprache je Land × Oberfläche wie die App; Zeitzone nur USA/Kanada; wirft nie
//   [Schritt] ohne Wetter-Dienste kein Schritt „Wetter-Guide & Mitteilungen“; DE/AT/CH weiter mit
//   node tests/onboarding-laender.test.mjs   (WINTERDEX_MOBILE=<…/mobile>: Abgleich der Namen mit der App, im Release Pflicht)
import { readdirSync, readFileSync } from 'node:fs';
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
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const K = await web('src/i18n/index.ts');
await web('src/i18n/de/wd.ts');
const I18N = path.join(W, 'src/i18n');
const json = (s) => Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))));
const EN = json('en');
const WB = (s) => (s === 'en' ? EN : { ...EN, ...json(s) });
const ui = (s) => K.spracheFuerTest(s, s === 'de' ? null : WB(s));

const O = await web('src/winterdex/onboardingLaender.ts');
const { LAND_NAMEN } = await web('src/winterdex/landNamen.ts');
const T = await web('src/winterdex/types.ts');
const B = await web('src/i18n/bericht.ts');
const LR = await web('src/winterdex/appRecht/lib/laender.ts');
const RE = await web('src/winterdex/appRecht/lib/recht.ts');
const { faehigFuer } = await web('src/winterdex/wetterFaehig.ts');
const DACH = ['DE', 'AT', 'CH'];
const FREMD = K.SPRACHEN.filter((s) => s !== 'de');

/** Anfragen aufzeichnen; art = 'ok' | 'fehler' (Server antwortet mit error) | 'wirft' (Netz) */
const client = (art = 'ok') => {
  const rufe = [];
  return {
    rufe,
    rpc: async (fn, args) => {
      rufe.push([fn, args]);
      if (art === 'wirft') throw new Error('Failed to fetch');
      return art === 'fehler' ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } : { data: { ok: true }, error: null };
    },
  };
};

console.log('\n[Deutsch] deutsche Oberfläche wie bisher');
ui('de');
check('Liste genau DE/AT/CH (wie bisher)', gleich(O.landAuswahlWeb(DACH), DACH), O.landAuswahlWeb(DACH));
check('„Anderes Land …“ (19.12.2026): IT, LU, BE, FR dahinter, nicht DE/AT/CH', ['IT', 'LU', 'BE', 'FR'].every((c) => O.landAuswahlWeitereWeb().includes(c)) && !O.landAuswahlWeitereWeb().some((c) => DACH.includes(c)), O.landAuswahlWeitereWeb());
check('Vorauswahl Deutschland — auch mit Browser fi-FI / en-US / de', ['fi-FI', 'en-US', 'de', 'de-DE'].every((b) => O.startLand(DACH, [b], 'Europe/Berlin') === 'DE' && O.startLand(DACH, [b], null) === 'DE'));
check('Österreich und die Schweiz: das eigene Land — aus der Sprache (de-AT, de-CH) oder der Zeitzone (Browser „de-DE“ in Wien/Zürich)',
  O.startLand(DACH, ['de-AT', 'de'], null) === 'AT' && O.startLand(DACH, ['de-CH'], 'Europe/Berlin') === 'CH' && O.startLand(DACH, ['de-DE', 'de', 'en-US'], 'Europe/Vienna') === 'AT' && O.startLand(DACH, ['de'], 'Europe/Zurich') === 'CH');
check('deutsche Oberfläche bleibt bei DE/AT/CH (Rom, Helsinki, unbekannte Zone → Deutschland)', ['Europe/Rome', 'Europe/Helsinki', 'Asia/Tokyo'].every((z) => O.startLand(DACH, ['de'], z) === 'DE'));
check('Namen wie bisher: Deutschland, Österreich, Schweiz (LAND_LABELS)',
  gleich(DACH.map(O.landNameWeb), ['Deutschland', 'Österreich', 'Schweiz']) && DACH.every((l) => O.landNameWeb(l) === T.LAND_LABELS[l]));
{
  const ohne = [];
  for (const s of K.SPRACHEN) {
    ui(s);
    for (const l of [...DACH, 'LI']) {
      const c = client();
      const g = await O.nachDemAnlegen(c, 'org-1', l, 'Europe/Vienna');
      if (g.length || c.rufe.length) ohne.push(`${s}/${l}: ${JSON.stringify(c.rufe)}`);
    }
  }
  check('DE/AT/CH/LI: nach dem Anlegen keine Zusatz-Anfrage (Berichtssprache/Zone) — in allen 14 Oberflächen', ohne.length === 0, ohne);
}
ui('de');
check('DE/AT/CH behalten den Schritt „Wetter-Guide & Mitteilungen“ (faehigFuer)', DACH.every((l) => faehigFuer(l).glaetteWeckung));

console.log('\n[Liste] wie die App (Länder-Tabelle, DE/AT/CH zuerst, dann nach Namen)');
{
  const app = LR.LAENDER.filter((l) => l.auswahl !== false && !LR.istDach(l.code)).map((l) => l.code).sort();
  check('WAEHLBAR = Länder-Tabelle der App ohne „auswahl: false“ (18 Länder, mit LI)', gleich([...O.WAEHLBAR].sort(), app) && app.length === 18 && app.includes('LI'), { web: O.WAEHLBAR, app });
  check('… ohne die Länder, die raus sind (EE, HR, IS, LT, LV, NL, SI, SK)', ['EE', 'HR', 'IS', 'LT', 'LV', 'NL', 'SI', 'SK'].every((c) => !O.WAEHLBAR.includes(c)));
  ui('en');
  check('Englisch: keine „Anderes Land“-Liste (alles steht schon in der Auswahl)', O.landAuswahlWeitereWeb().length === 0);
  check('Englisch: DE/AT/CH zuerst, dann nach englischem Namen', gleich(O.landAuswahlWeb(DACH), [
    'DE', 'AT', 'CH', 'BE', 'BG', 'CA', 'CZ', 'DK', 'FI', 'FR', 'HU', 'IE', 'IT', 'LI', 'LU', 'NO', 'PL', 'RO', 'SE', 'GB', 'US',
  ]), O.landAuswahlWeb(DACH));
  const falsch = [];
  for (const s of FREMD) {
    ui(s);
    const l = O.landAuswahlWeb(DACH);
    const rest = [...O.WAEHLBAR].sort((a, b) => LAND_NAMEN[s][a].localeCompare(LAND_NAMEN[s][b]));
    if (!gleich(l, [...DACH, ...rest])) falsch.push(`${s}: ${l.join(',')}`);
  }
  check('alle 13 anderen Oberflächen: DE/AT/CH + 18 Länder nach den Namen der App', falsch.length === 0, falsch);
  ui('en');
  check('Vorauswahl aus dem Browser: en-US → US, en-GB → GB, de-AT → AT, fr-CA → CA',
    O.startLand(DACH, ['en-US'], 'America/New_York') === 'US' && O.startLand(DACH, ['en-GB', 'en'], null) === 'GB' && O.startLand(DACH, ['de-AT'], null) === 'AT' && O.startLand(DACH, ['fr-CA'], 'America/Toronto') === 'CA');
  check('Browser nur auf „en-US“ gestellt, Rechner in Helsinki/London → Finnland/Großbritannien; „da-DK“ schlägt eine ungenaue Zone',
    O.startLand(DACH, ['en-US', 'en'], 'Europe/Helsinki') === 'FI' && O.startLand(DACH, ['en-US'], 'Europe/London') === 'GB' && O.startLand(DACH, ['da-DK', 'en-US'], 'Europe/Paris') === 'DK');
  check('… ohne Gebiet oder nicht wählbar (en, nl-NL, ja-JP) → erstes Land der Liste (Deutschland, wie die App)',
    [['en'], ['nl-NL'], ['ja-JP', 'ja'], []].every((b) => O.startLand(DACH, b, null) === 'DE' && O.landVorwahl(DACH, b, 'Europe/Amsterdam') === null));
  check('jedes Land der Zeitzonen steht zur Wahl', ['Europe/Oslo', 'Europe/Warsaw', 'Europe/Prague', 'Europe/Budapest', 'Europe/Bucharest', 'Europe/Sofia', 'Europe/Rome', 'Europe/Dublin', 'Europe/Brussels', 'Europe/Luxembourg', 'Europe/Vaduz', 'Europe/Stockholm', 'Europe/Copenhagen', 'Europe/Paris'].every((z) => O.landAuswahlWeb(DACH).includes(O.landVorwahl(DACH, [], z))));
  ui('fi');
  check('Finnisch, Browser fi-FI → Suomi vorgewählt', O.startLand(DACH, ['fi-FI', 'fi', 'en-US'], null) === 'FI' && O.landNameWeb('FI') === 'Suomi');
}

console.log('\n[Namen] wie die App');
{
  const fehlt = [];
  for (const s of K.SPRACHEN) for (const l of [...DACH, ...O.WAEHLBAR]) if (!LAND_NAMEN[s]?.[l]) fehlt.push(`${s}/${l}`);
  check('jede Oberflächen-Sprache hat einen Namen für jedes wählbare Land', fehlt.length === 0, fehlt);
  const anders = [];
  for (const s of K.SPRACHEN) {
    ui(s);
    for (const l of DACH) if (T.LAND_LABELS[l] !== LAND_NAMEN[s][l]) anders.push(`${s}/${l}: ${T.LAND_LABELS[l]} ≠ ${LAND_NAMEN[s][l]}`);
  }
  check('DE/AT/CH: LAND_LABELS des Dashboards = Namen der App in allen 14 Sprachen', anders.length === 0, anders);
  ui('en');
  check('Englisch: Czechia, United Kingdom, United States (App-Namen, nicht Intl)', O.landNameWeb('CZ') === 'Czechia' && O.landNameWeb('GB') === 'United Kingdom' && O.landNameWeb('US') === 'United States');
  const mobile = process.env.WINTERDEX_MOBILE;
  if (mobile) {
    const L = await import(pathToFileURL(path.join(W, 'tools/i18n/landnamen.mjs')).href);
    check('landNamen.ts byte-gleich mit der Erzeugung aus den Wörterbüchern der App (WINTERDEX_MOBILE)', lies('src/winterdex/landNamen.ts') === L.quelltext(L.ausApp(mobile)));
    const typen = readFileSync(path.join(mobile, 'src/types.ts'), 'utf8');
    check('… App wählt weiterhin so (landAuswahl: Deutsch DE/AT/CH, sonst Tabelle ohne „auswahl: false“, nach Namen)',
      typen.includes("if (sprache() === 'de' || (cloud && !SERVER_LAND_ISO)) return [...DACH_LAENDER];") &&
        typen.includes('const rest = LAENDER.filter((l) => l.auswahl !== false).map((l) => l.code).filter((c) => !istDach(c));') &&
        typen.includes('return [...DACH_LAENDER, ...rest.sort((a, b) => name(a).localeCompare(name(b)))];'));
  } else {
    console.log('  (übersprungen: Abgleich mit der App — WINTERDEX_MOBILE=<…/mobile> setzen; im Release Pflicht)');
  }
}

console.log('\n[Anlegen] Berichtssprache und Zeitzone wie die App');
{
  // Regel der App (mobile/src/i18n/bericht.ts) mit den PDF-Sprachen der App-Kopie (appRecht/lib/recht.ts pdfSprachen)
  const appFuerLand = (l) => {
    if (['DE', 'AT', 'CH', 'LI'].includes(l)) return 'de';
    for (const s of RE.pdfSprachen(l)) if (K.SPRACHEN.includes(s)) return s;
    return 'en';
  };
  const appBeimAnlegen = (l, s) => (['DE', 'AT', 'CH', 'LI'].includes(l) ? null : RE.pdfSprachen(l).includes(s) && K.SPRACHEN.includes(s) ? s : appFuerLand(l));
  const falsch = [];
  for (const l of [...DACH, ...O.WAEHLBAR]) for (const s of K.SPRACHEN) if (B.berichtsSpracheBeimAnlegen(l, s) !== appBeimAnlegen(l, s)) falsch.push(`${l}/${s}: ${B.berichtsSpracheBeimAnlegen(l, s)} ≠ ${appBeimAnlegen(l, s)}`);
  check('berichtsSpracheBeimAnlegen = Regel der App für alle Länder × 14 Oberflächen', falsch.length === 0, falsch);
  const fall = async (s, land, zone, erwartet, art = 'ok', org = 'org-1') => {
    ui(s);
    const c = client(art);
    let wirft = false;
    let g = null;
    try {
      g = await O.nachDemAnlegen(c, org, land, zone);
    } catch {
      wirft = true;
    }
    const ist = c.rufe.map(([fn, a]) => `${fn}:${a.p_sprache ?? a.p_zone}${a.p_org !== undefined ? '@' + a.p_org : ''}`);
    check(`${s}-Oberfläche, ${land}${zone ? ' (' + zone + ')' : ''}${art !== 'ok' ? ' [' + art + ']' : ''} → ${erwartet.join(', ') || 'nichts'}`, !wirft && gleich(ist, erwartet) && g.length === erwartet.length, { ist, wirft });
  };
  await fall('en', 'FI', 'Europe/Helsinki', ['set_berichtssprache:fi']);
  await fall('fi', 'FI', 'Europe/Helsinki', ['set_berichtssprache:fi']);
  await fall('sv', 'FI', 'Europe/Helsinki', ['set_berichtssprache:sv']);
  await fall('nl', 'BE', 'Europe/Brussels', ['set_berichtssprache:nl']);
  await fall('en', 'BE', 'Europe/Brussels', ['set_berichtssprache:fr']);
  await fall('pl', 'PL', 'Europe/Warsaw', ['set_berichtssprache:pl']);
  await fall('en', 'GB', 'Europe/London', ['set_berichtssprache:en']);
  await fall('en', 'US', 'America/Chicago', ['set_berichtssprache:en', 'set_betrieb_zeitzone:America/Chicago@org-1']);
  await fall('fr', 'CA', 'America/Montreal', ['set_berichtssprache:fr', 'set_betrieb_zeitzone:America/Montreal@org-1']);
  await fall('en', 'CA', 'America/Vancouver', ['set_berichtssprache:en', 'set_betrieb_zeitzone:America/Vancouver@org-1']);
  await fall('en', 'US', null, ['set_berichtssprache:en']);
  await fall('en', 'US', 'America/Chicago', ['set_berichtssprache:en'], 'ok', null);
  await fall('en', 'US', 'America/Chicago', ['set_berichtssprache:en', 'set_betrieb_zeitzone:America/Chicago@org-1'], 'fehler');
  await fall('en', 'US', 'America/Chicago', ['set_berichtssprache:en', 'set_betrieb_zeitzone:America/Chicago@org-1'], 'wirft');
  await fall('de', 'FI', 'Europe/Helsinki', ['set_berichtssprache:fi']);
}

console.log('\n[Schritt] Onboarding im Quelltext');
{
  const ob = lies('src/winterdex/Onboarding.tsx');
  const code = ob.replace(/^\s*\/\/.*$/gm, '');
  const i = (s) => code.indexOf(s);
  check('Anlegen mit dem gewählten (sichtbaren) Land, danach nachDemAnlegen, erst dann Empfehlungs-Code',
    i("client.rpc('create_org_with_owner', { p_name: name.trim(), p_land: gewaehlt, p_address: address.trim() })") > 0 &&
      i('if (e) throw new Error(e.message);\n      await nachDemAnlegen(client, neu, gewaehlt);') > i('create_org_with_owner') &&
      i("client.rpc('redeem_referral'") > i('await nachDemAnlegen('));
  check('ohne Wetter-Dienste: OhneWetterSchritt VOR dem Schritt „Wetter-Guide & Mitteilungen“ (nur nach dem Anlegen)',
    code.includes("if (fertig === 'inhaber' && !faehigFuer(gewaehlt).glaetteWeckung) return <OhneWetterSchritt refNote={refNote} onWeiter={org.reload} />;\n  if (fertig) return <WetterGuideSchritt") );
  check('Länder-Knöpfe aus landAuswahlWeb mit landNameWeb; Hinweis DE/AT/CH wie bisher, sonst neutral (dutyHinweis wie die App)',
    code.includes('{auswahl.map((l) => (') && code.includes('{landNameWeb(l)}') && !code.includes('LANDS.map') &&
      code.includes('{istLand(gewaehlt) ? DUTY_HINTS[gewaehlt] : dutyHinweis(gewaehlt)}'));
  check('gewählt bleibt in der Liste (Sprachwechsel): sonst das erste Land', code.includes('const gewaehlt = auswahl.includes(land) ? land : auswahl[0];'));
  ui('en');
  check('neutraler Hinweis = Text der App (recht.raeumzeiten.neutral)', T.dutyHinweis('FI') === 'Suggestion — please enter the times required by your contract and local regulations.');
  check('Finnland, USA, Kanada, Liechtenstein: keine Glätte-Frühwarnung (Schritt entfällt)', ['FI', 'US', 'CA', 'LI', 'GB'].every((l) => !faehigFuer(l).glaetteWeckung));
  const ow = lies('src/winterdex/OhneWetterSchritt.tsx').replace(/^\s*\/\/.*$/gm, '');
  check('OhneWetterSchritt: kein Wetter-/Mitteilungs-Versprechen, ohne Hinweis gleich weiter (einmal)',
    !/wetter|mitteilung|ErklaerListe|PRO_HINWEIS/i.test(ow.replace(/OhneWetterSchritt/g, '')) && ow.includes('if (refNote || los.current) return;') && ow.includes('if (!refNote) return null;'));
  check('Onboarding lädt die Länder-Tabelle samt Grenzen nicht (appRecht nur bei Bedarf)',
    !/appRecht/.test(lies('src/winterdex/onboardingLaender.ts').replace(/^\s*\/\/.*$/gm, '')) && !/appRecht/.test(code));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
