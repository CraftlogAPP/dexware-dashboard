// WETTER-FUNKTIONEN UND PAKETE NUR IN IHREN LÄNDERN (Büro-Dashboard, Gesamtprüfung B1, 17.12.2026) — dieselbe Regel wie die
// App (mobile/src/lib/wetterFaehig.ts): Glätte-Frühwarnung, „Wecken bei“, Wetter-Guide/„Heute Nacht“ und amtliche Warnungen
// nur für Betriebe in DE/AT/CH; Ganzjahres-/Kombi-Paket, „Nach dem Winter“ und Dankeschön nur DE/AT/CH/LI in deutscher
// Oberfläche. Land unbekannt: deutsche Oberfläche wie bisher, sonst nichts davon.
//   [Regel]   src/winterdex/wetterFaehig.ts = faehig() der App-Kopie (appRecht/lib/laender.ts) für jedes Land
//   [Sprache] Regel für „unbekannt“ und für die Pakete je Oberflächen-Sprache
//   [Stellen] jede Wetter-/Paket-Stelle des Dashboards fragt die Regel (Team-Karte, Heute Nacht, Morgen-Kopf, Hinweis
//             „Wecken bei“, Glocke, Mitteilungen, Abo-Seite, Dankeschön/Nach dem Winter, Beitritt im Onboarding)
//   [Routen]  /dankeschoen und /nach-dem-winter: außerhalb DE/AT/CH/LI oder in nicht-deutscher Oberfläche Umleitung auf die
//             Übersicht (NurAngebote, gleiche Regel wie die Menüeinträge; 17.12.2026)
//   [Plan]    Winterdienst-Plan: Finnland/USA ohne Frühwarnung, „Wecken bei“ und „Nachts wecken“; Österreich mit
//             (DE/AT/CH Zeichen für Zeichen: tests/i18n-ausland.test.mjs [DACH] und i18n-deutsch-unveraendert)
//   [DWD]     Fußzeile „Heute Nacht“ in Deutschland: DWD-Warnungen eingerechnet, in jeder Sprache (Korrektur aus master)
//   [Kunden]  Nachweis-Seite (Kunden-Link): Hinweis „Weitere Apps für Objektbetreuung und Prüfpflichten: dexware.app“ nach
//             derselben Regel (src/kunden/dexwareHinweis.ts, 17.12.2026)
//   node tests/wetter-faehig.test.mjs
import { execFileSync } from 'node:child_process';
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
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 800)}`);
};
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');

const K = await web('src/i18n/index.ts');
const WF = await web('src/winterdex/wetterFaehig.ts');
const L = await web('src/winterdex/appRecht/lib/laender.ts');

// ----------------------------------------------------------------------------------------------------------------- [Regel]
console.log('\n[Regel] wetterFaehig.ts = faehig() der App-Kopie');
{
  const codes = [...L.LAENDER.map((l) => l.code), 'LI', 'XX', 'JP', 'de', 'at', 'fi', 'us', '', null, undefined, 'DEU', 'D', '1A'];
  const abw = codes.filter((c) => JSON.stringify(WF.faehigLand(c)) !== JSON.stringify(L.faehig(c)));
  check(`gleich für ${codes.length} Werte (alle Länder der Tabelle, Kleinschreibung, leer, Unsinn)`, abw.length === 0, abw);
  const w = (c) => WF.faehigLand(c);
  check('DE/AT/CH: alles', ['DE', 'AT', 'CH'].every((c) => Object.values(w(c)).every(Boolean)));
  check('LI: kein Wetter, aber Pakete', !w('LI').glaetteWeckung && !w('LI').wetterGuide && !w('LI').amtlicheWarnungen && w('LI').pakete);
  check('FI/SE/PL/US/CA/FR/IT/GB: nichts', ['FI', 'SE', 'PL', 'US', 'CA', 'FR', 'IT', 'GB'].every((c) => !Object.values(w(c)).some(Boolean)));
  check('ohne Land: alles (wie bisher)', Object.values(w(null)).every(Boolean));
}

// --------------------------------------------------------------------------------------------------------------- [Sprache]
console.log('\n[Sprache] „unbekannt“ und Pakete je Oberflächen-Sprache');
{
  K.spracheFuerTest('de', null);
  check('de, Land unbekannt: alles wie bisher', Object.values(WF.faehigFuer(null)).every(Boolean) && WF.dexwareAngeboteSichtbar(null));
  check('de, AT/DE/CH/LI: Pakete', ['AT', 'DE', 'CH', 'LI'].every((c) => WF.dexwareAngeboteSichtbar(c)));
  check('de, FI/US: keine Pakete, kein Wetter', ['FI', 'US'].every((c) => !WF.dexwareAngeboteSichtbar(c) && !WF.faehigFuer(c).wetterGuide));
  K.spracheFuerTest('en', {});
  check('en, Land unbekannt: nichts', !Object.values(WF.faehigFuer(null)).some(Boolean) && !WF.dexwareAngeboteSichtbar(null));
  check('en, AT: Wetter ja (Land zählt), Pakete nein (nur deutsche Oberfläche)', WF.faehigFuer('AT').wetterGuide && !WF.dexwareAngeboteSichtbar('AT'));
  check('en, US: nichts', !WF.faehigFuer('US').glaetteWeckung && !WF.dexwareAngeboteSichtbar('US'));
  K.spracheFuerTest('fr', {});
  check('fr, CH: Wetter ja', WF.faehigFuer('CH').glaetteWeckung && WF.faehigFuer('CH').wetterGuide);
  K.spracheFuerTest('de', null);
}

// ---------------------------------------------------------------------------------------------------------------- [Stellen]
console.log('\n[Stellen] jede Wetter-/Paket-Stelle fragt die Regel');
{
  const hat = (f, ...muster) => {
    const t = lies(f);
    const fehlt = muster.filter((m) => !(m instanceof RegExp ? m.test(t) : t.includes(m)));
    check(`${f}`, fehlt.length === 0, fehlt.map(String));
  };
  hat('src/components/TeamPage.tsx', "faehigFuer(orgCtx.org.land).glaetteWeckung && <GlaetteFruehwarnung");
  hat('src/winterdex/HeuteNacht.tsx', /export function HeuteNacht\(p: [^)]*\) \{\n {2}if \(!faehigFuer\(p\.land\)\.wetterGuide\) return null;/, 'function HeuteNachtLaden({');
  hat('src/winterdex/MorgenKopf.tsx', 'const wetter = faehigFuer(useOrgOptional()?.data?.org.land ?? null).wetterGuide;', '(wetter ? ladeHeuteNachtGeteilt(client, orgId) : null)');
  hat('src/winterdex/pages/Overview.tsx', 'faehigFuer(orgCtx.org.land).glaetteWeckung && <NeuWeckerHinweis', /<HeuteNacht\n\s+client=\{client\}\n\s+orgId=\{orgCtx\.org\.id\}\n\s+land=\{orgCtx\.org\.land\}/);
  hat('src/winterdex/aussendienst/Aussendienst.tsx', /<HeuteNacht\n\s+client=\{auth\.client\}\n\s+orgId=\{org\.org\.id\}\n\s+land=\{org\.org\.land\}/);
  hat('src/winterdex/MitteilungsCenter.tsx', 'if (!faehigFuer(land).wetterGuide && st.liste.length === 0) return null;');
  hat('src/winterdex/pages/Mitteilungen.tsx', 'leerText(wetter ? st.pro : null)', '{wetter && <p className="muted small">{quellenZeileFuer(land)}</p>}');
  hat('src/components/AboPage.tsx', 'const angebote = dexwareAngeboteSichtbar(orgCtx?.org.land ?? null);', 'angebote && !kaufFertig && kasse', 'const paketInfo = angebote ? paketInfoText(');
  hat('src/winterdex/WinterdexArea.tsx', 'const angebote = dexwareAngeboteSichtbar(data?.org.land ?? null);', '{angebote && (dank.data === true', '{OBJEKTDEX_OEFFENTLICH && angebote && (');
  hat('src/winterdex/Onboarding.tsx', "if (!faehigFuer(beigetreten?.org.land ?? null).wetterGuide) {");
  hat('src/winterdex/winterdienstPlan.ts', 'const wetter = faehigLand(e.org.land).glaetteWeckung;');
  // Wetter-Karten nur an diesen Stellen eingebunden (neue Stelle → hier und in wetterFaehig.ts nachziehen)
  const QUELLEN = readdirSync(path.join(W, 'src'), { recursive: true })
    .map((f) => `src/${String(f).replace(/\\/g, '/')}`)
    .filter((f) => /\.tsx$/.test(f) && !f.startsWith('src/dev/'));
  const einbindungen = (name) => QUELLEN.filter((f) => new RegExp(`<${name}[\\s>]`).test(lies(f))).sort();
  const sollGlaette = ['src/components/TeamPage.tsx'];
  check('<GlaetteFruehwarnung> nur auf der Team-Seite', JSON.stringify(einbindungen('GlaetteFruehwarnung')) === JSON.stringify(sollGlaette), einbindungen('GlaetteFruehwarnung'));
  const sollHn = ['src/winterdex/aussendienst/Aussendienst.tsx', 'src/winterdex/pages/Overview.tsx'];
  check('<HeuteNacht> nur Übersicht + Außendienst (beide mit land)', JSON.stringify(einbindungen('HeuteNacht')) === JSON.stringify(sollHn), einbindungen('HeuteNacht'));
  check('<GanzjahrKasse> nur auf der Abo-Seite', JSON.stringify(einbindungen('GanzjahrKasse')) === JSON.stringify(['src/components/AboPage.tsx']), einbindungen('GanzjahrKasse'));
  check('<NeuWeckerHinweis> nur auf der Übersicht', JSON.stringify(einbindungen('NeuWeckerHinweis')) === JSON.stringify(['src/winterdex/pages/Overview.tsx']), einbindungen('NeuWeckerHinweis'));
}

// ------------------------------------------------------------------------------------------------------------------- [Plan]
console.log('\n[Plan] Winterdienst-Plan ohne Wetter-Zeilen außerhalb DE/AT/CH');
{
  const bau = (ui, land) =>
    JSON.parse(execFileSync(process.execPath, [path.join(here, 'i18n-bericht-bau.mjs'), ui, land], { encoding: 'utf8', maxBuffer: 1e8, cwd: W }));
  const wb = (s) => (s === 'de' ? null : JSON.parse(readFileSync(path.join(W, `src/i18n/${s}/wd.json`), 'utf8')));
  const DE = await web('src/i18n/de/wd.ts');
  void DE;
  const text = (s, k) => (s === 'de' ? K.deutscheTexte()[k] : wb(s)[k]);
  const KEYS = ['wd.winterdienstPlan.glaetteFruehwarnungHandy', 'wd.winterdienstPlan.nachtsWecken', 'wd.weckEmpfindlichkeit.weckenBei'];
  for (const [ui, land, sprache, soll] of [
    ['de', 'AT', 'de', true],
    ['en', 'DE', 'de', true],
    ['fi', 'FI', 'fi', false],
    ['en', 'US', 'en', false],
    ['en', 'GB', 'en', false],
    ['de', 'LI', 'de', false],
  ]) {
    const plan = bau(ui, land).plan;
    const da = KEYS.map((k) => plan.includes(text(sprache, k)));
    check(
      `Oberfläche ${ui}, Betrieb ${land}: Frühwarnung/„Nachts wecken“/„Wecken bei“ ${soll ? 'drin' : 'nicht drin'}`,
      da.every((x) => x === soll),
      Object.fromEntries(KEYS.map((k, i) => [k, da[i]])),
    );
    if (!soll) {
      // Tabelle bleibt rechteckig: Kopf und jede Zeile der Team-Tabelle mit gleich vielen Zellen
      const ende = plan.indexOf('<table class="pl-einst"');
      const team = plan.slice(plan.lastIndexOf('<table><thead>', ende), ende).match(/<thead><tr>((?:<th>[^<]*<\/th>)+)<\/tr><\/thead><tbody>((?:<tr>.*?<\/tr>)+)<\/tbody>/s);
      const kopf = team ? (team[1].match(/<th>/g) ?? []).length : -1;
      const zeilen = team ? team[2].split('</tr>').filter(Boolean).map((z) => (z.match(/<td>/g) ?? []).length) : [];
      check(`  ${land}: Team-Tabelle 3 Spalten, jede Zeile 3 Zellen`, kopf === 3 && zeilen.length > 0 && zeilen.every((n) => n === 3), { kopf, zeilen });
    }
  }
}

// ----------------------------------------------------------------------------------------------------------------- [Routen]
console.log('\n[Routen] Dankeschön und Nach dem Winter nur, wo es die Angebote gibt');
{
  const na = lies('src/winterdex/NurAngebote.tsx');
  check('NurAngebote: gleiche Regel wie die Menüeinträge (dexwareAngeboteSichtbar), sonst Umleitung (replace, kein Zurück in die Sperre)',
    na.includes('if (!dexwareAngeboteSichtbar(data?.org.land ?? null)) return <Navigate to={zu} replace />;') && na.includes('return <>{children}</>;'));
  const wa = lies('src/winterdex/WinterdexArea.tsx');
  const route = (pfad) => {
    const i = wa.indexOf(`path="${pfad}"`);
    return i < 0 ? '' : wa.slice(i, wa.indexOf('/>\n', wa.indexOf('</Suspense>', i)));
  };
  const dank = route('dankeschoen');
  const ndw = route('nach-dem-winter');
  check('Route dankeschoen: Seite nur in NurAngebote, Ziel = Übersicht (/app/<id>, index-Route)',
    /<NurAngebote zu=\{`\/app\/\$\{app\.id\}`\}>\s*<Dankeschoen \/>\s*<\/NurAngebote>/.test(dank) && (wa.match(/<Dankeschoen \/>/g) ?? []).length === 1, dank);
  check('Route nach-dem-winter: Seite nur in NurAngebote, Ziel = Übersicht',
    /<NurAngebote zu=\{`\/app\/\$\{app\.id\}`\}>\s*<NachDemWinter \/>\s*<\/NurAngebote>/.test(ndw) && (wa.match(/<NachDemWinter \/>/g) ?? []).length === 1, ndw);
  check('Übersicht ist die index-Route derselben Shell', /<Route element=\{<Shell \/>\}>\s*<Route index element=\{<Overview \/>\} \/>/.test(wa));
  // Regel je Fall (die Sperre lässt genau durch, was das Menü zeigt)
  const faelle = [
    ['de', 'DE', true], ['de', 'AT', true], ['de', 'CH', true], ['de', 'LI', true], ['de', null, true],
    ['de', 'FI', false], ['de', 'US', false], ['de', 'IT', false],
    ['en', 'DE', false], ['en', 'AT', false], ['en', null, false], ['fr', 'CH', false], ['it', 'CH', false], ['fi', 'FI', false],
  ];
  const falsch = [];
  for (const [ui, land, soll] of faelle) {
    K.spracheFuerTest(ui, ui === 'de' ? null : {});
    if (WF.dexwareAngeboteSichtbar(land) !== soll) falsch.push(`${ui}/${land}`);
  }
  K.spracheFuerTest('de', null);
  check(`Sperre je Fall: Deutsch in DE/AT/CH/LI und ohne Land offen, sonst Umleitung (${faelle.length} Fälle)`, falsch.length === 0, falsch);
}

// ------------------------------------------------------------------------------------------------------------------- [DWD]
console.log('\n[DWD] Fußzeile „Heute Nacht“: amtliche Warnungen in Deutschland in jeder Sprache (Korrektur aus master 17.12.2026)');
{
  const HN = await web('src/winterdex/heuteNachtDaten.ts');
  const DEMO = await web('src/winterdex/wetterDemo.ts');
  const de = HN.heuteNachtLesen(DEMO.HN_PROBE_DE);
  const I = path.join(W, 'src/i18n');
  const teile = readdirSync(path.join(I, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const wb = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  const falsch = [];
  for (const s of ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg']) {
    const w = s === 'de' ? null : wb(s);
    K.spracheFuerTest(s, w);
    const dt = HN.amtlichHinweis(de, 'DE');
    const ch = HN.amtlichHinweis(de, 'CH');
    const soll = s === 'de' ? 'Amtliche Warnungen des Deutschen Wetterdienstes sind eingerechnet.' : w['wd.heuteNachtDaten.amtlicheWarnungenDesDeutschen'];
    const nichtAngebunden = s === 'de' ? 'nicht angebunden' : w['wd.heuteNachtDaten.amtlicheWarnungenNichtAngebunden'].replace(/^.*\{\{wo\}\}\s*:?\s*/, '');
    if (!soll || dt !== soll || !/Deutsche[rn]? Wetterdienst/.test(dt) || dt.includes(nichtAngebunden) || ch === dt || !ch.includes(nichtAngebunden)) falsch.push(`${s}: ${dt} | ${ch}`);
  }
  K.spracheFuerTest('de', null);
  check('DE: „… Deutschen Wetterdienstes sind eingerechnet“ in Deutsch + 13 Sprachen (Name Deutscher Wetterdienst bleibt), CH weiter „nicht angebunden“',
    falsch.length === 0, falsch);
  check('kein Schlüssel „für Deutschland“ mehr (nur noch Schweiz / dieser Standort)', !('wd.heuteNachtDaten.fuerDeutschland' in K.deutscheTexte()));
  // im Übersetzungs-Speicher, sonst fiele der Satz bei einem neuen Lauf von tools/i18n/sprachen.mjs auf Englisch zurück
  const k = 'wd.heuteNachtDaten.amtlicheWarnungenDesDeutschen';
  const ohne = ['cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'].filter((s) => {
    const e = JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'))[k];
    return e?.de !== K.deutscheTexte()[k] || e?.t !== wb(s)[k];
  });
  check('DWD-Satz in 12 Sprachen im Übersetzungs-Speicher (Deutsch + Text wie im Wörterbuch)', ohne.length === 0, ohne);
}

// ---------------------------------------------------------------------------------------------------------------- [Kunden]
console.log('\n[Kunden] Nachweis-Seite: Hinweis auf andere Dexware-Apps nur, wo es sie gibt');
{
  const KH = await web('src/kunden/dexwareHinweis.ts');
  const seite = lies('src/kunden/NachweisSeite.tsx');
  check('Fuß: „Weitere Apps … dexware.app“ nur mit dexwareHinweisZeigen(Seitensprache, Land des Betriebs)',
    /\{dexwareHinweisZeigen\(f\.sprache, d\?\.betrieb\.land\) && \(\n\s*<p className="kl-mehr">\n\s*\{f\.t\('fuss\.mehr'\)\}/.test(seite) && (seite.match(/kl-mehr/g) ?? []).length === 1);
  // dieselbe Antwort wie die Menü-Regel des Dashboards (Seitensprache = Oberflächen-Sprache), für jedes Land der App-Tabelle
  const laender = [null, undefined, '', 'xx', 'D', 'DEU', 'li', 'at', ...L.LAENDER.map((l) => l.code), 'LI', 'JP'];
  const falsch = [];
  for (const ui of ['de', 'en', 'fr', 'it', 'fi']) {
    K.spracheFuerTest(ui, ui === 'de' ? null : {});
    for (const land of laender) if (KH.dexwareHinweisZeigen(ui, land) !== WF.dexwareAngeboteSichtbar(land)) falsch.push(`${ui}/${land}`);
  }
  K.spracheFuerTest('de', null);
  check(`gleiche Regel wie dexwareAngeboteSichtbar (5 Sprachen × ${laender.length} Länder)`, falsch.length === 0 && laender.length > 30, falsch.slice(0, 10));
  check('deutsche Seite in DE/AT/CH/LI und ohne Land: Hinweis wie bisher; FI/US/IT und andere Sprachen: ohne',
    ['DE', 'AT', 'CH', 'LI', null].every((l) => KH.dexwareHinweisZeigen('de', l)) && !['FI', 'US', 'IT'].some((l) => KH.dexwareHinweisZeigen('de', l)) &&
      !['en', 'fr', 'it'].some((s) => KH.dexwareHinweisZeigen(s, 'CH')));
}

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
