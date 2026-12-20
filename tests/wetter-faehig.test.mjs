// WETTER-FUNKTIONEN UND PAKETE NUR IN IHREN LÄNDERN (Büro-Dashboard, Gesamtprüfung B1, 17.12.2026) — dieselbe Regel wie die
// App (mobile/src/lib/wetterFaehig.ts): Glätte-Frühwarnung, „Wecken bei“ und amtliche Warnungen nur für Betriebe in DE/AT/CH;
// Wetter-Guide/„Heute Nacht“ seit 18.12.2026 auch in den übrigen Ländern der App-Tabelle (Vorhersage); Ganzjahres-/Kombi-
// Paket, „Nach dem Winter“ und Dankeschön nur DE/AT/CH/LI in deutscher Oberfläche. Land unbekannt: deutsche Oberfläche wie
// bisher, sonst nichts davon.
//   [Regel]   src/winterdex/wetterFaehig.ts = faehig() der App-Kopie (appRecht/lib/laender.ts) für jedes Land
//   [Sprache] Regel für „unbekannt“ und für die Pakete je Oberflächen-Sprache
//   [Stellen] jede Wetter-/Paket-Stelle des Dashboards fragt die Regel (Team-Karte, Heute Nacht, Morgen-Kopf, Hinweis
//             „Wecken bei“, Glocke, Mitteilungen, Abo-Seite, Dankeschön/Nach dem Winter, Beitritt im Onboarding)
//   [Routen]  /dankeschoen und /nach-dem-winter: außerhalb DE/AT/CH/LI oder in nicht-deutscher Oberfläche Umleitung auf die
//             Übersicht (NurAngebote, gleiche Regel wie die Menüeinträge; 17.12.2026)
//   [Plan]    Winterdienst-Plan: Finnland/USA ohne Frühwarnung, „Wecken bei“ und „Nachts wecken“; Österreich mit
//             (DE/AT/CH Zeichen für Zeichen: tests/i18n-ausland.test.mjs [DACH] und i18n-deutsch-unveraendert)
//   [DWD]     Fußzeile „Heute Nacht“ in Deutschland: DWD-Warnungen eingerechnet, in jeder Sprache (Korrektur aus master)
//   [Ausland] Wetter im Ausland (18.12.2026): Anzeige an, Frühwarnung/Wecken/amtlich aus; Guide-Mitteilungen erst mit Freigabe
//             des Servers; keine deutschen Sätze und keine DACH-Quellen; USA in °F und Zoll — und DE/AT/CH vorher = nachher
//   [Quellen] Quellenzeile als Liste aus dem Server-Wert (Verfahren des DWD, weitere Quellen mit eigener Nennung), Karte ohne
//             Werte „nicht verfügbar“, Listen/Excel/Kundenseite im Ausland — DE/AT/CH (auch ICON-D2) wie bisher
//   [Abo-Ausland] Pro im Ausland wie in DE/AT/CH (Alex 18.12.2026): Karte für alle, Mitteilungen aufs Handy mit Pro; die
//             Abo-Seite nennt sie erst, wenn der Server Karte, Schnee und Eisregen freigegeben hat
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
  check('LI: Wetter-Guide (Vorhersage) und Pakete, sonst nichts', !w('LI').glaetteWeckung && w('LI').wetterGuide && !w('LI').amtlicheWarnungen && w('LI').pakete);
  const uebrige = L.LAENDER.map((l) => l.code).filter((c) => !['DE', 'AT', 'CH', 'LI'].includes(c));
  check(`${uebrige.length} übrige Länder der Tabelle: nur der Wetter-Guide (Vorhersage)`,
    uebrige.length >= 25 && uebrige.every((c) => w(c).wetterGuide && !w(c).glaetteWeckung && !w(c).amtlicheWarnungen && !w(c).pakete));
  check('gültiger Code ohne Eintrag in der Tabelle (XX, JP): nichts', ['XX', 'JP'].every((c) => !Object.values(w(c)).some(Boolean)));
  check('ohne Land: alles (wie bisher)', Object.values(w(null)).every(Boolean));
}

// --------------------------------------------------------------------------------------------------------------- [Sprache]
console.log('\n[Sprache] „unbekannt“ und Pakete je Oberflächen-Sprache');
{
  K.spracheFuerTest('de', null);
  check('de, Land unbekannt: alles wie bisher', Object.values(WF.faehigFuer(null)).every(Boolean) && WF.dexwareAngeboteSichtbar(null));
  check('de, AT/DE/CH/LI: Pakete', ['AT', 'DE', 'CH', 'LI'].every((c) => WF.dexwareAngeboteSichtbar(c)));
  check('de, FI/US: keine Pakete, keine Frühwarnung', ['FI', 'US'].every((c) => !WF.dexwareAngeboteSichtbar(c) && !WF.faehigFuer(c).glaetteWeckung));
  K.spracheFuerTest('en', {});
  check('en, Land unbekannt: nichts', !Object.values(WF.faehigFuer(null)).some(Boolean) && !WF.dexwareAngeboteSichtbar(null));
  check('en, AT: Wetter ja (Land zählt), Pakete nein (nur deutsche Oberfläche)', WF.faehigFuer('AT').wetterGuide && !WF.dexwareAngeboteSichtbar('AT'));
  check('en, US: keine Frühwarnung, keine Pakete', !WF.faehigFuer('US').glaetteWeckung && !WF.dexwareAngeboteSichtbar('US'));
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
  hat('src/winterdex/HeuteNacht.tsx', /export function HeuteNacht\(p: [^)]*\) \{\n {2}if \(!faehigFuer\(p\.land\)\.wetterGuide\) return null;/, 'function HeuteNachtLaden({',
    'const ladung = state.data ? ladungFuerLand(state.data, land) : state.data;', 'd.morgen.pro && darf && guideMitteilungen(land, d.guide_live_arten);',
    'if (guideImAusland(land)) {\n    if (!guideMitteilungen(land, d.guide_live_arten)) return null;', 'standortAnzeige(stand.d, stand.alt, tz, serverSaetzeZeigen(land))');
  hat('src/winterdex/MorgenKopf.tsx', 'const wetter = faehigFuer(land).wetterGuide;', 'const l = hn.data ? ladungFuerLand(hn.data, land) : hn.data;', '(wetter ? ladeHeuteNachtGeteilt(client, orgId) : null)');
  hat('src/winterdex/pages/Overview.tsx', 'faehigFuer(orgCtx.org.land).glaetteWeckung && <NeuWeckerHinweis', /<HeuteNacht\n\s+client=\{client\}\n\s+orgId=\{orgCtx\.org\.id\}\n\s+land=\{orgCtx\.org\.land\}/);
  hat('src/winterdex/aussendienst/Aussendienst.tsx', /<HeuteNacht\n\s+client=\{auth\.client\}\n\s+orgId=\{org\.org\.id\}\n\s+land=\{org\.org\.land\}/);
  hat('src/winterdex/MitteilungsCenter.tsx', 'if (!faehigFuer(land).glaetteWeckung && st.liste.length === 0) return null;',
    'const warnung = faehigFuer(org?.land ?? null).glaetteWeckung;', 'if (stand === null && st?.da && uid && warnung) setStand(', 'roh.liste.map((m) => mitteilungAnzeige(m, false))');
  hat('src/winterdex/pages/Mitteilungen.tsx', 'const wetter = faehig.glaetteWeckung;', 'leerText(wetter ? st.pro : null)',
    '{(wetter || (faehig.wetterGuide && st.liste.length > 0)) && <p className="muted small">{[quellenZeileFuer(land, messung), weitere.join(\' · \')].filter(Boolean).join(\' \')}</p>}', '{GRUPPE_TEXT[g.gruppe]}</h2>');
  hat('src/components/AboPage.tsx', 'const angebote = dexwareAngeboteSichtbar(orgCtx?.org.land ?? null);', 'angebote && !kaufFertig && kasse', 'const paketInfo = angebote ? paketInfoText(');
  hat('src/winterdex/WinterdexArea.tsx', 'const angebote = dexwareAngeboteSichtbar(data?.org.land ?? null);', '{angebote && (dank.data === true', '{OBJEKTDEX_OEFFENTLICH && angebote && (');
  hat('src/winterdex/Onboarding.tsx', "if (!faehigFuer(beigetreten?.org.land ?? null).glaetteWeckung) {", "fertig === 'inhaber' && !faehigFuer(gewaehlt).glaetteWeckung");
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

// --------------------------------------------------------------------------------------------------------------- [Ausland]
console.log('\n[Ausland] Wetter als Vorhersage außerhalb DE/AT/CH; DE/AT/CH vorher = nachher');
{
  const HN = await web('src/winterdex/heuteNachtDaten.ts');
  const MT = await web('src/winterdex/mitteilungenDaten.ts');
  const MD = await web('src/winterdex/morgenDaten.ts');
  const SW = await web('src/winterdex/standortWetterDaten.ts');
  const WG = await web('src/winterdex/wetterGuide.ts');
  const DEMO = await web('src/winterdex/wetterDemo.ts');
  const US = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);
  const I = path.join(W, 'src/i18n');
  const teile = readdirSync(path.join(I, 'de')).filter((x) => x.endsWith('.ts')).map((x) => x.replace(/\.ts$/, ''));
  const wb = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  const SPRACHEN = ['de', 'en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'];
  const WB = Object.fromEntries(SPRACHEN.map((s) => [s, s === 'de' ? null : wb(s)]));
  const ui = (s) => K.spracheFuerTest(s, WB[s]);
  const AUSLAND = L.LAENDER.map((l) => l.code).filter((c) => !['DE', 'AT', 'CH'].includes(c));
  const H = 3_600_000;

  // Antwort des Servers mit allem, was es nur in DE/AT/CH gibt — im Ausland darf davon nichts stehen bleiben
  const roh = JSON.parse(JSON.stringify(DEMO.HN_PROBE)); // Österreich, mit amtlicher Warnung
  roh.karte_live = true;
  roh.guide_live_arten = ['K1', 'K2', 'K4', 'K5', 'K7', 'K8', 'K9', 'K10'];
  roh.quellen = ['dwd'];
  roh.quelle = null;
  roh.quelle_text = 'Datenbasis: Deutscher Wetterdienst, eigene Berechnungen';
  roh.ausland = { land: 'FI', zone: 'Europe/Helsinki', modell: 'icon-eu' };
  roh.lage = { satz: 'In der Nacht Schneefall, danach Glätte', betroffen_orte: 2 };
  roh.morgen = { ...roh.morgen, pro: true, erwartet: 'ja', grund: 'Schneefall bis 04:00', gesendet_at: '2026-11-25T22:00:00Z' };
  const d = HN.heuteNachtLesen(roh);
  check('Probe-Antwort lesbar (mit Frühwarnung, amtlicher Warnung und allen Arten)', !!d && d.amtlich?.length === 3 && d.guide_live_arten.length === 8 && !!d.lage.satz && d.morgen.erwartet === 'ja', d && { a: d.amtlich, g: d.guide_live_arten });

  // --- DE/AT/CH vorher = nachher
  const anders = [];
  for (const s of SPRACHEN) {
    ui(s);
    for (const land of ['DE', 'AT', 'CH', 'de', 'at', ...(s === 'de' ? [null, undefined, ''] : [])]) {
      const ok1 = { art: 'ok', d, abgerufen: 1 };
      const alt = { art: 'fehler', alt: { d, abgerufen: 1 } };
      if (HN.fuerLand(d, land) !== d || HN.ladungFuerLand(ok1, land) !== ok1 || HN.ladungFuerLand(alt, land) !== alt) anders.push(`${s}/${land} fuerLand`);
      if (!WF.serverSaetzeZeigen(land) || WF.guideImAusland(land) || !WF.guideMitteilungen(land, []) || !WF.guideMitteilungen(land, null)) anders.push(`${s}/${land} Regel`);
      const m = { id: '1', kart: 'K4', art_name: 'Schnee kommt', titel: 'T', text: 'X', kurz: 'X', ms: 1, kritisch: false };
      if (MT.mitteilungAnzeige(m, WF.serverSaetzeZeigen(land)) !== m) anders.push(`${s}/${land} Mitteilung`);
    }
  }
  check('DE/AT/CH (14 Sprachen) und Deutsch ohne Land: dasselbe Objekt, jede Regel wie bisher', anders.length === 0, anders);
  ui('de');
  // Formeln vor dem 18.12.2026 — auf Deutsch Zeichen für Zeichen gleich
  const z1 = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 0 });
  const VORHER = {
    grad: (t) => { const r = Math.round(t); return `${r < 0 ? '−' : ''}${Math.abs(r)}°`; },
    genau: (t) => { const r = Math.round(t * 10) / 10; return `${r < 0 ? '−' : ''}${z1(Math.abs(r))}\u00a0°C`; },
    menge: (s) => (s.art === 'schnee' ? (s.schnee[0] === s.schnee[1] ? `${z1(s.schnee[0])} cm` : `${z1(s.schnee[0])}–${z1(s.schnee[1])} cm`) : `${z1(s.mm)} mm`),
    ort: (v) => `${Math.round(v) === 0 ? 0 : Math.round(v)} °C`.replace('-', '−'),
    cm: (v) => String(Math.round(v * 10) / 10).replace('.', ','),
  };
  const zahlen = [];
  for (let i = -350; i <= 350; i++) {
    const t = i / 10 + 0.04;
    if (HN.gradText(t) !== VORHER.grad(t) || HN.temperaturGenau(t) !== VORHER.genau(t)) zahlen.push(['°C', t, HN.gradText(t), HN.temperaturGenau(t)]);
    if (i > 0) {
      for (const s of [{ art: 'schnee', schnee: [t, t * 2], mm: null }, { art: 'schnee', schnee: [t, t], mm: null }, { art: 'regen', schnee: null, mm: t }]) if (HN.mengeText(s) !== VORHER.menge(s)) zahlen.push(['Menge', s, HN.mengeText(s)]);
    }
    const a = SW.standortAnzeige({ risk: { risk: true, reason: 'Grund', min_c: t, snow_cm: i > 2 ? t : 0 }, moment: { temp_c: t }, at: Date.parse('2026-12-18T05:00:00Z') }, false, 'Europe/Vienna');
    if (!JSON.stringify(a).includes(VORHER.ort(t)) || (i > 2 && !JSON.stringify(a).includes(`ca. ${VORHER.cm(t)} cm`)) || a.grund !== 'Grund') zahlen.push(['Standort', t, a]);
  }
  check('Deutsch: Temperatur, Menge und Standort-Werte wie bisher (701 Werte je Formel)', zahlen.length === 0, zahlen.slice(0, 3));
  const stunden = [];
  for (let h = 0; h < 48; h++) {
    const von = Date.parse('2026-12-18T00:00:00Z') + h * H;
    for (const tz of ['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich']) {
      const v = HN.uhrzeit(von, tz).slice(0, 2), b = HN.uhrzeit(von + 2 * H, tz).slice(0, 2);
      if (HN.stundenSpanne(von, null, tz) !== v || HN.stundenSpanne(von, von + 2 * H, tz) !== `${v}–${b}`) stunden.push([h, tz]);
    }
  }
  check('Deutsch: Stunden der Leiste „17“ / „17–19“ wie bisher', stunden.length === 0, stunden.slice(0, 5));
  check('Deutsch: „am stärksten 17–19 und 21–23 Uhr“ — Aufzählung wie bisher mit „und“',
    new Intl.ListFormat('de-DE', { type: 'conjunction' }).format(['17–19', '21–23']) === '17–19 und 21–23' && new Intl.ListFormat('de-DE', { type: 'conjunction' }).format(['17–19']) === '17–19');
  check('Deutsch: Quellenzeile je Land wie bisher (DE: Deutscher Wetterdienst zuerst; AT/CH/ohne Land gleich)',
    /Deutsche[rn]? Wetterdienst/.test(WG.quellenZeileFuer('DE')) && WG.quellenZeileFuer('AT') === WG.quellenZeileFuer(null) && WG.quellenZeileFuer('CH') === WG.quellenZeileFuer('AT') && WG.quellenZeileFuer('AT').includes('GeoSphere'));

  // --- Ausland: Anzeige an, Frühwarnung/Wecken/amtlich/Pakete aus
  const falsch = [];
  for (const s of SPRACHEN) {
    ui(s);
    for (const land of AUSLAND) {
      const g = WF.faehigFuer(land);
      const x = HN.fuerLand(d, land);
      const fehler = [
        !g.wetterGuide && 'Karte fehlt', g.glaetteWeckung && 'Frühwarnung', g.amtlicheWarnungen && 'amtlich', WF.dexwareAngeboteSichtbar(land) && !(s === 'de' && land === 'LI') && 'Pakete',
        !WF.guideImAusland(land) && 'nicht als Ausland erkannt',
        x.morgen.erwartet !== null && 'Morgen-Satz', x.morgen.gesendet_at !== null && 'gesendet', x.amtlich !== null && 'amtliche Warnung',
        x.guide_live_arten.join() !== 'K4,K5,K7,K8' && `Arten ${x.guide_live_arten}`,
        (x.ereignisse ?? []).some((e) => e.art === 'amtlich') && 'amtliches Ereignis',
        x.stunden !== d.stunden && 'Stunden verändert',
        WF.guideMitteilungen(land, []) && 'Mitteilungen ohne Freigabe', WF.guideMitteilungen(land, ['K1', 'K2', 'K9', 'K10']) && 'Mitteilungen durch K1/K2/K9/K10', !WF.guideMitteilungen(land, ['K4']) && 'Mitteilungen mit Freigabe fehlen',
        WF.serverSaetzeZeigen(land) !== (s === 'de') && 'Server-Sätze',
      ].filter(Boolean);
      if (fehler.length) falsch.push(`${s}/${land}: ${fehler.join(', ')}`);
    }
  }
  check(`Karte an, Frühwarnung, Wecken, amtliche Warnungen und Pakete aus; Mitteilungen erst mit K4/K5/K7/K8 vom Server (${SPRACHEN.length} Sprachen × ${AUSLAND.length} Länder)`, falsch.length === 0, falsch.slice(0, 5));
  check('die Antwort selbst bleibt unverändert (fuerLand arbeitet auf einer Kopie)', d.amtlich.length === 3 && d.guide_live_arten.length === 8 && !!d.lage.satz && d.morgen.erwartet === 'ja');

  // --- keine deutschen Sätze des Servers, keine Quellen/Dienste aus DE/AT/CH
  // (der Deutsche Wetterdienst ist im Ausland nur die Datenquelle: erlaubt allein als „Datenbasis: Deutscher Wetterdienst … (CC BY
  // 4.0)“ und in „… nicht beteiligt“ — ohneQuelle nimmt genau diese Stellen heraus)
  const DACH_WORT = /GeoSphere|ZAMG|DWD|Deutsche[rn]? Wetterdienst|MeteoSchweiz|MeteoSuisse|MeteoSvizzera/i;
  const ohneQuelle = (s) => s.replace(/Deutscher Wetterdienst(?: \([^()]*\))?, [^()]*\(CC BY 4\.0\)/g, '').replace(/(WinterDex[^.]*?; (?:der |le |il |a |de )?)Deutscher? Wetterdienst/g, '$1');
  const jetzt = Date.parse(d.stand_at) + 5 * 60_000;
  const tz = 'Europe/Helsinki';
  const texte = [];
  for (const s of SPRACHEN.filter((x) => x !== 'de')) {
    ui(s);
    const x = HN.fuerLand(d, 'FI');
    const sp = HN.streifen(x.stunden, 12);
    const alles = [
      HN.vorleseSatz(x, jetzt, tz, jetzt), HN.fussZeile(x, jetzt, tz), HN.amtlichHinweis(x, 'FI'), HN.bandKernsatz(sp, tz), ...(x.ereignisse ?? []).map((e) => HN.ereignisZeile(e, jetzt, tz)),
      ...sp.flatMap((q) => Object.values(HN.stundenTipp(q, tz, x.glaette?.arten))), JSON.stringify({ l: x.lage, g: x.glaette, la: x.lage_art, o: x.je_ort.map((o) => o.grund), q: x.quelle_text }), WG.quellenZeileFuer('FI'),
    ].filter(Boolean).join(' | ');
    if (DACH_WORT.test(ohneQuelle(alles))) texte.push(`${s}: DACH-Quelle: ${ohneQuelle(alles).match(DACH_WORT)[0]}`);
    if (/\b(trocken|zeitweise|jetzt|und|Schnee|Schneefall|Frühwarnung|Wetterdaten|Uhr)\b|Glätte/.test(alles)) texte.push(`${s}: Deutsch: ${alles}`);
    if (!/Deutscher Wetterdienst \([^)]*ICON-EU[^)]*\)[^·]*\(CC BY 4\.0\)/.test(HN.fussZeile(x, jetzt, tz)) || !/Deutscher Wetterdienst, [^()]+\(CC BY 4\.0\)/.test(WG.quellenZeileFuer('FI')) || /ICON|MOSMIX/.test(WG.quellenZeileFuer('FI')) || /Open-Meteo/i.test(alles)) texte.push(`${s}: Quelle fehlt: ${HN.fussZeile(x, jetzt, tz)}`);
  }
  check('13 Sprachen: kein deutscher Satz, kein Dienst aus DE/AT/CH; Quelle DWD (CC BY 4.0) genannt, an der Karte mit dem Namen vom Server, kein Open-Meteo', texte.length === 0, texte.slice(0, 6));
  ui('fi');
  const fuss = (x, land) => HN.fussZeile(HN.fuerLand(HN.heuteNachtLesen({ ...roh, ...x }), land), jetzt, tz);
  check('anderer Dienst vom Server (Open-Meteo als Reserve): dieser steht da, auch neben dem DWD',
    /Open-Meteo\.com \(CC BY 4\.0\)/.test(fuss({ quelle: 'open-meteo', quellen: ['open-meteo'] }, 'FI')) && !/Wetterdienst/.test(fuss({ quelle: 'open-meteo', quellen: [] }, 'FI')) && /Deutscher Wetterdienst.*Open-Meteo\.com/.test(fuss({ quellen: ['dwd', 'open-meteo'] }, 'FI')),
    fuss({ quellen: ['dwd', 'open-meteo'] }, 'FI'));
  ui('de');
  const DWD_FUSS = (m) => `· Datenbasis: Deutscher Wetterdienst (Vorhersage ${m}), eigene Berechnungen (CC BY 4.0) · ohne Gewähr`;
  const DWD_OHNE = '· Datenbasis: Deutscher Wetterdienst, eigene Berechnungen (CC BY 4.0) · ohne Gewähr';
  check('deutsche Oberfläche im Ausland (z. B. Luxemburg): Sätze des Servers bleiben, Quelle DWD mit Modell ICON-EU, ICON oder beiden',
    HN.fuerLand(d, 'LU').lage.satz === d.lage.satz && fuss({}, 'LU').endsWith(DWD_FUSS('ICON-EU')) && fuss({ ausland: { modell: 'icon' } }, 'US').endsWith(DWD_FUSS('ICON')) && fuss({ ausland: { modell: 'icon-eu+icon' } }, 'LU').endsWith(DWD_FUSS('ICON-EU/ICON')), fuss({}, 'LU'));
  const WQ = await web('src/winterdex/wetterQuelle.ts');
  const NAMEN = [['mosmix', 'MOSMIX'], ['mosmix+icon-eu', 'MOSMIX/ICON-EU'], ['icon-eu+icon+mosmix', 'ICON-EU/ICON/MOSMIX'], ['MOSMIX_L', 'MOSMIX'], [['mosmix', 'icon'], 'MOSMIX/ICON'], ['icon-eu+icon-eu', 'ICON-EU'], ['aicon', 'AICON'], ['dwd+mosmix', 'MOSMIX']];
  check('Name flexibel aus dem Server-Wert (MOSMIX, Kombinationen, Liste, neue Namen; wie die App)',
    NAMEN.every(([m, soll]) => WQ.modellName(m) === soll && fuss({ ausland: { modell: m } }, 'LU').endsWith(DWD_FUSS(soll))), NAMEN.filter(([m, soll]) => WQ.modellName(m) !== soll));
  check('ohne brauchbaren Namen: im Ausland nur „Deutscher Wetterdienst“ (kein geratener Name), nie ohne Quelle',
    [{ ausland: null }, { ausland: { modell: 'dwd' } }, { ausland: { modell: '<b>x</b>' } }, { ausland: { modell: 7 } }, { ausland: null, quellen: [], quelle_text: null }, { ausland: {}, quellen: ['staatlich'] }].every((x) => fuss(x, 'LU').endsWith(DWD_OHNE)), fuss({ ausland: null }, 'LU'));
  check('aus dem gemerkten Stand des Browsers derselbe Name', HN.fussZeile(HN.fuerLand(HN.heuteNachtLesen(JSON.parse(JSON.stringify(HN.heuteNachtLesen({ ...roh, ausland: { modell: 'icon-eu+mosmix' } })))), 'FI'), jetzt, tz).includes('ICON-EU/MOSMIX') || HN.fussZeile(HN.fuerLand(HN.heuteNachtLesen(JSON.parse(JSON.stringify(HN.heuteNachtLesen({ ...roh, ausland: { modell: 'icon-eu+mosmix' } })))), 'FI'), jetzt, tz));
  check('DE/AT/CH: Fußzeile ohne Modellname wie bisher', ['DE', 'AT', 'CH'].every((l) => fuss({}, l).endsWith('· Datenbasis: Deutscher Wetterdienst, eigene Berechnungen · ohne Gewähr')), fuss({}, 'AT'));

  // --- Mitteilungen in der Sprache der Oberfläche
  const mt = (kart, extra = {}) => ({ id: kart, kart, art_name: 'Schnee kommt', titel: 'Ab 22:00 Schnee', text: 'Deutscher Text', kurz: 'Deutscher Text', ms: 1, kritisch: false, ...extra });
  const mtFalsch = [];
  for (const s of SPRACHEN.filter((x) => x !== 'de')) {
    ui(s);
    for (const k of ['K4', 'K5', 'K7', 'K8']) {
      const a = MT.mitteilungAnzeige(mt(k), false);
      if (a.text === 'Deutscher Text' || a.titel === 'Ab 22:00 Schnee' || a.kurz !== a.text || !a.titel || a.titel[0] !== a.titel[0].toUpperCase() || a.art_name !== WG.ART_NAME[k]) mtFalsch.push(`${s}/${k}`);
      if (MT.mitteilungAnzeige(mt(k, { sprache: s }), false).text !== 'Deutscher Text') mtFalsch.push(`${s}/${k} sprache`);
      if (MT.mitteilungAnzeige(mt(k, { sprache: 'de' }), false).text === 'Deutscher Text') mtFalsch.push(`${s}/${k} sprache de`);
    }
  }
  ui('de');
  check('Mitteilungen K4/K5/K7/K8: Name und Satz in der Sprache der Oberfläche; liefert der Server genau diese Sprache, bleibt sein Text', mtFalsch.length === 0, mtFalsch.slice(0, 6));

  // --- neue Texte in allen Sprachen, auch im Übersetzungs-Speicher
  const NEU = ['wd.HeuteNacht.jetzt', 'wd.HeuteNacht.standOfflineAusland', 'wd.HeuteNacht.schneeEisregenAufsHandyMit', 'wd.HeuteNacht.schneeEisregenAufsHandyPro', 'wd.HeuteNacht.wetterGuideAktivAusland',
    'wd.heuteNachtDaten.trocken', 'wd.heuteNachtDaten.zeitweise2', 'wd.heuteNachtDaten.caMenge', 'wd.mitteilungenDaten.auslandSchneeKommt', 'wd.mitteilungenDaten.auslandEisregen',
    'wd.mitteilungenDaten.auslandSchneefallVorbei', 'wd.mitteilungenDaten.auslandUpdate', 'wd.wetterGuide.datenbasisDwdAusland', 'wd.wetterGuide.datenbasisDwdAuslandMessung', 'wd.heuteNachtDaten.datenbasisDwdModell', 'wd.heuteNachtDaten.datenbasisDwd', 'wd.AboWetterAusland.text'];
  const DE = K.deutscheTexte();
  const VERBOTEN = /Frühwarnung|early warning|préalerte|preallerta|garant|rechtssicher|lückenlos/i;
  const luecken = [];
  for (const k of NEU) {
    if (!DE[k]) luecken.push(`de ${k}`);
    for (const s of SPRACHEN.filter((x) => x !== 'de')) {
      const v = WB[s][k];
      const platz = (x) => (String(x).match(/\{\{\w+\}\}/g) ?? []).sort().join();
      if (!v || platz(v) !== platz(DE[k]) || VERBOTEN.test(v) || DACH_WORT.test(ohneQuelle(v))) luecken.push(`${s} ${k}: ${v}`);
      if (s === 'en') continue;
      const e = JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'))[k];
      if (e?.de !== DE[k] || e?.t !== v) luecken.push(`${s} ${k}: nicht im Übersetzungs-Speicher`);
    }
  }
  check(`${NEU.length} neue Texte in 14 Sprachen (Platzhalter gleich, ohne „Frühwarnung“, im Übersetzungs-Speicher)`, luecken.length === 0, luecken.slice(0, 6));

  // --- USA: °F und Zoll (nur amerikanisches Englisch), britisches Englisch metrisch
  const ortTag = { risk: { risk: true, reason: 'x', min_c: -5, snow_cm: 5.08 }, moment: { temp_c: 0 }, at: Date.parse('2026-12-18T22:00:00Z') };
  const enUS = globalThis.__dexwareEnUS;
  globalThis.__dexwareEnUS = US.ueberlagerung(WB.en);
  ui('en');
  const u = K.mitRegion('US', () => ({
    grad: HN.gradText(-5), genau: HN.temperaturGenau(-2.5), schnee: HN.mengeText({ art: 'schnee', schnee: [2.54, 5.08], mm: null }), regen: HN.mengeText({ art: 'regen', schnee: null, mm: 5.08 }),
    kopf: MD.gradText(-10), ort: JSON.stringify(SW.standortAnzeige(ortTag, false, 'America/New_York', false)), stunde: HN.stundenSpanne(Date.parse('2026-12-18T22:00:00Z'), null, 'America/New_York'),
    spanne: HN.stundenSpanne(Date.parse('2026-12-18T22:00:00Z'), Date.parse('2026-12-19T00:00:00Z'), 'America/New_York'), nacht: HN.stundenSpanne(Date.parse('2026-12-18T15:00:00Z'), Date.parse('2026-12-18T17:00:00Z'), 'America/New_York'),
    linie: K.$t('wd.HeuteNacht.t0CLinie'), klasse: K.$t('wd.heuteNachtDaten.ueber10Cm'),
  }));
  check('USA: 23°, 27.5 °F, 1–2 in, 0.2 in, 14 °F, 32-°F-Linie, „5pm“, „5–7pm“, „10am–12pm“',
    u.grad === '23°' && u.genau === '27.5\u00a0°F' && u.schnee === '1–2 in' && u.regen === '0.2 in' && /14\s°F/.test(u.kopf) && /32\s°F/.test(u.ort) && /23\s°F/.test(u.ort) && /2 in/.test(u.ort) && !/°C| cm/.test(u.ort)
      && u.stunde === '5pm' && u.spanne === '5–7pm' && u.nacht === '10am–12pm' && u.linie.includes('32 °F') && u.klasse === 'over 4 in', u);
  check('Großbritannien: weiter °C und cm, 24-Stunden-Uhr', K.mitRegion('GB', () => HN.gradText(-5) === '−5°' && HN.temperaturGenau(-2.5) === '−2.5\u00a0°C' && HN.mengeText({ art: 'schnee', schnee: [1, 2], mm: null }) === '1–2 cm' && HN.stundenSpanne(Date.parse('2026-12-18T17:00:00Z'), null, 'Europe/London') === '17'));
  if (enUS === undefined) delete globalThis.__dexwareEnUS;
  else globalThis.__dexwareEnUS = enUS;
  ui('de');
}

// ----------------------------------------------------------------------------------------------------------- [Abo-Ausland]
console.log('\n[Abo-Ausland] Pro im Ausland wie in DE/AT/CH; Abo-Seite nennt die Mitteilungen erst nach der Freigabe');
{
  const falsch = [];
  for (const s of ['de', 'en', 'fr', 'fi']) {
    K.spracheFuerTest(s, s === 'de' ? null : {});
    for (const land of [null, '', ...L.LAENDER.map((l) => l.code), 'XX']) {
      const aus = WF.guideImAusland(land);
      for (const [karte, arten, soll] of [[false, ['K4', 'K5'], false], [true, [], false], [true, null, false], [true, ['K4'], false], [true, ['K5', 'K7', 'K8'], false], [true, ['K1', 'K2', 'K9', 'K10'], false], [true, ['K4', 'K5'], aus], [true, ['K4', 'K5', 'K7', 'K8'], aus]])
        if (WF.mitteilungenImAusland(land, karte, arten) !== soll) falsch.push(`${s}/${land}/${karte}/${arten}`);
      if (['DE', 'AT', 'CH', null, ''].includes(land) && WF.mitteilungenImAusland(land, true, ['K4', 'K5'])) falsch.push(`DACH ${s}/${land}`);
    }
  }
  K.spracheFuerTest('de', null);
  check('Regel: nur Ausland, nur mit Karte UND Schnee (K4) UND Eisregen (K5); DE/AT/CH und ohne Land nie', falsch.length === 0, falsch.slice(0, 6));
  const ab = lies('src/components/AboPage.tsx');
  const aw = lies('src/winterdex/AboWetterAusland.tsx');
  check('Abo-Seite: nur WinterDex, nur Ausland, nur Inhaber ohne Pro (Server klar „nein“), nie neben einem laufenden Tarif',
    ab.includes("{app.id === 'winterdex' && orgCtx && guideImAusland(orgCtx.org.land) && !notOwner && !kaufFertig && kasseBetriebKlar && !suiteActive && !proActive && !viaOrg && (") && ab.split('<AboWetterAusland ').length === 2);
  check('… der Satz selbst erst nach der Antwort des Servers (karte_live + guide_live_arten), sonst nichts',
    aw.includes("if (l?.art !== 'ok' || !mitteilungenImAusland(land, l.d.karte_live, l.d.guide_live_arten)) return null;") && (aw.match(/\$t\(/g) ?? []).length === 1);
  const t = K.deutscheTexte()['wd.AboWetterAusland.text'];
  check('… Wortlaut: Karte immer, Mitteilungen mit Pro, Grenzen genannt; kein Wecken, keine amtlichen Warnungen, kein „vorbei“',
    t === 'Die Karte „Heute Nacht“ siehst du immer, hier und in der App. Mit Pro kommt zusätzlich eine Mitteilung aufs Handy, wenn bei deinen Objekten Schnee oder Eisregen vorhergesagt ist. Nicht jeder Schneefall wird vorher gemeldet, Eisregen nur tagsüber.'
      && !/weck|Frühwarn|amtlich|vorbei|garantiert|rechtssicher/i.test(t), t);
  const hn = lies('src/winterdex/HeuteNacht.tsx');
  check('Pro-Grenze der Karte im Ausland wie in DE/AT/CH: Pro sagt der Server (d.morgen.pro), ohne Pro nur der Weg zur Abo-Seite bzw. „Pro schließt der Inhaber ab“',
    /if \(guideImAusland\(land\)\) \{\s*if \(!guideMitteilungen\(land, d\.guide_live_arten\)\) return null;\s*if \(!d\.morgen\.pro\)\s*return \(\s*<Info icon=\{Bell\}>\s*\{rolle === 'owner' \? <Link to=\{links\.abo\}>/.test(hn));
}

// --------------------------------------------------------------------------------------------------------------- [Quellen]
console.log('\n[Quellen] Wetter im Ausland: Quellen als Liste vom Server, ohne Werte „nicht verfügbar“, Listen ohne Wetterwerte ohne Quelle');
{
  const HN = await web('src/winterdex/heuteNachtDaten.ts');
  const WQ = await web('src/winterdex/wetterQuelle.ts');
  const LB = await web('src/winterdex/labels.ts');
  const SW = await web('src/winterdex/standortWetterDaten.ts');
  const KS = await web('src/kunden/kundenSprache.ts');
  const XL = await web('src/winterdex/exportLists.ts');
  const tz = 'Europe/Helsinki';
  const jetzt = Date.parse('2026-12-18T16:00:00Z');
  const ui = (s) => K.spracheFuerTest(s, s === 'de' ? null : JSON.parse(readFileSync(path.join(W, 'src/i18n', s, 'wd.json'), 'utf8')));
  const FMI = 'Finnish Meteorological Institute (CC BY 4.0)';
  const std = (x) => Array.from({ length: 12 }, (_, i) => ({ ts: new Date(jetzt + i * 3_600_000).toISOString(), t: -2, mm: 0, art: 'trocken', ampel: 0, ...x }));
  const roh = (x) => ({ v: 1, karte_live: true, stand_at: '2026-12-18T15:45:00Z', quelle: null, quellen: ['dwd'], gebiet: { zellen: 1, objekte: 1 }, stunden: std({}), ampel_gesamt: 0, morgen: {}, lage: {}, ...x });
  const karte = (x, land = 'FI') => HN.fuerLand(HN.heuteNachtLesen(roh(x)), land);
  const fuss = (x, land) => HN.fussZeile(karte(x, land), jetzt, tz);
  const DWD = (m) => `Datenbasis: Deutscher Wetterdienst (Vorhersage ${m}), eigene Berechnungen (CC BY 4.0)`;
  ui('de');
  check('weitere Quellen stehen unverändert und einmal hinter dem DWD', fuss({ ausland: { modell: 'icon-eu+mosmix', nennungen: [FMI, FMI, ' MET Norway (CC BY 4.0) ', 7] } }).endsWith(` · ${DWD('ICON-EU/MOSMIX')} · ${FMI} · MET Norway (CC BY 4.0) · ohne Gewähr`), fuss({ ausland: { modell: 'icon-eu+mosmix', nennungen: [FMI] } }));
  check('Verfahren auch aus quellen; unbekannte Kennung ohne Nennung als Kürzel; Zustandswörter nie',
    fuss({ quellen: ['dwd-icon-eu', 'dwd-mosmix'] }).endsWith(` · ${DWD('ICON-EU/MOSMIX')} · ohne Gewähr`) && fuss({ quellen: ['dwd', 'fmi'], ausland: { modell: 'icon' } }).endsWith(` · ${DWD('ICON')} · FMI · ohne Gewähr`) &&
      fuss({ quellen: ['dwd', 'staatlich', 'modell'], ausland: { modell: 'icon' } }).endsWith(` · ${DWD('ICON')} · ohne Gewähr`) && !/Wetterdienst/.test(fuss({ quellen: ['fmi'] })), [fuss({ quellen: ['dwd', 'fmi'], ausland: { modell: 'icon' } }), fuss({ quellen: ['fmi'] })]);
  check('gemerkter Stand des Browsers behält die Nennungen', HN.fussZeile(HN.fuerLand(HN.heuteNachtLesen(JSON.parse(JSON.stringify(HN.heuteNachtLesen(roh({ ausland: { modell: 'icon', nennungen: [FMI] } }))))), 'FI'), jetzt, tz).includes(FMI));
  const falsch = [];
  for (const s of K.SPRACHEN ?? ['de', 'en', 'bg', 'cs', 'da', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv']) {
    ui(s);
    for (const [name, x] of [['ohne Stand', { stand_at: null }], ['mit Stand', {}], ['ohne Stunden', { stand_at: null, stunden: [] }]]) {
      const d = karte({ quellen: [], ampel_gesamt: null, stunden: std({ t: null, mm: null, art: null, ampel: null }), ...x });
      const k = HN.kartenKopf(d, jetzt, tz);
      if (HN.hnZustand(d) !== 'ohne_werte' || k.amp.klasse !== 'hn-au' || /Wetterdienst|Open-Meteo/.test(HN.fussZeile(d, jetzt, tz)) || HN.szeneArt(d, jetzt, tz) !== 'ruhig') falsch.push([s, name, HN.hnZustand(d), k.amp, HN.fussZeile(d, jetzt, tz)]);
    }
  }
  ui('de');
  check('Karte ohne einen einzigen Wert (14 Sprachen): „nicht verfügbar“, Stufe unbekannt (nie grün), keine Quelle', falsch.length === 0, falsch.slice(0, 3));
  const leer = roh({ quellen: [], stand_at: null, ampel_gesamt: null, stunden: std({ t: null, mm: null, art: null, ampel: null }) });
  check('… DE/AT/CH: „Wetter wird geladen“ wie bisher, dasselbe Objekt', ['DE', 'AT', 'CH', null].every((l) => { const d = HN.heuteNachtLesen(leer); return HN.fuerLand(d, l) === d && HN.hnZustand(d) === 'neu'; }));
  check('… ein Wert genügt: Karte wie sonst, mit Quelle', HN.hnZustand(karte({ ampel_gesamt: null, stunden: std({ mm: null, art: null, ampel: null }) })) === 'karte' && /Wetterdienst/.test(fuss({ quellen: [], ampel_gesamt: null, stunden: std({ mm: null, art: null, ampel: null }) })));
  const hnq = lies('src/winterdex/HeuteNacht.tsx');
  check('… Wortlaut und Stelle auf der Karte', K.deutscheTexte()['wd.HeuteNacht.wetterGeradeNichtVerfuegbar'].startsWith('Wetter gerade nicht verfügbar – Wetterlage bitte selbst prüfen.') && /zustand === 'ohne_werte' \? \(\s*gestoert === null && offlineSeit === null && \(/.test(hnq));

  // Quellen nur der Mitteilungen (ausland.nennungen_guide): unter der Liste, nie auf der Karte; ohne sie kein Wort von Messungen
  {
    const NOAA = 'aviationweather.gov (NOAA/National Weather Service)';
    const g = HN.heuteNachtLesen(roh({ ausland: { modell: 'icon-eu', nennungen: [], nennungen_guide: [NOAA] } }));
    check('ausland.nennungen_guide gelesen, Fußzeile der Karte ohne sie', g.ausland_nennungen_guide?.[0] === NOAA && !/NOAA/.test(HN.fussZeile(HN.fuerLand(g, 'FI'), jetzt, tz)));
    // beide Richtungen: Kartenwerte → Fußzeile und Liste; Mitteilungen → nur Liste und Eisregen-Ereignis
    const FMI = 'Finnish Meteorological Institute (CC BY 4.0)';
    const lies2 = (a) => HN.heuteNachtLesen(roh({ ausland: { modell: 'icon-eu', ...a } }));
    const fuss = (d) => HN.fussZeile(HN.fuerLand(d, 'FI'), jetzt, tz);
    const [nurKarte, nurGuide, beides, doppelt, keins] = [{ nennungen: [FMI] }, { nennungen_guide: [NOAA] }, { nennungen: [FMI], nennungen_guide: [NOAA] }, { nennungen: [FMI, NOAA], nennungen_guide: [NOAA, FMI] }, {}].map(lies2);
    const J = (d) => HN.quellenDerMitteilungen(d).join('|');
    check('nennungen → Fußzeile der Karte und Liste; nennungen_guide → nur Liste', fuss(nurKarte).includes(FMI) && J(nurKarte) === FMI && !fuss(nurGuide).includes(NOAA) && J(nurGuide) === NOAA && fuss(nurGuide) === fuss(keins), [fuss(nurKarte), fuss(nurGuide)]);
    check('… beide: Karte nur ihre, Liste beide ohne Doppelte; ohne neues Feld wie bisher', fuss(beides).includes(FMI) && !fuss(beides).includes(NOAA) && J(beides) === `${FMI}|${NOAA}` && J(doppelt) === `${FMI}|${NOAA}` && J(keins) === '', [fuss(beides), J(beides), J(doppelt)]);
    check('… am Ereignis der Karte: nur bei Eisregen, nur die Quelle der Mitteilungen, in DE/AT/CH nie', HN.ereignisQuelle({ art: 'eisregen' }, beides, 'FI') === NOAA && HN.ereignisQuelle({ art: 'schnee' }, beides, 'FI') === null && HN.ereignisQuelle({ art: 'eisregen' }, nurKarte, 'FI') === null && ['DE', 'AT', 'CH', null].every((l) => HN.ereignisQuelle({ art: 'eisregen' }, beides, l) === null));
    check('… Karte zeigt sie hinter der Ereigniszeile', /\{ereignisZeile\(e, jetzt, tz\)\}\s*\{ereignisQuelle\(e, d, land\) && <span className="muted"> · \{ereignisQuelle\(e, d, land\)\}<\/span>\}/.test(hnq));
    check('… leer, fehlt oder unbrauchbar: kein Feld', [undefined, null, [], 'x'].every((v) => !('ausland_nennungen_guide' in HN.heuteNachtLesen(roh({ ausland: { modell: 'icon-eu', nennungen_guide: v } })))));
    const WG = await web('src/winterdex/wetterGuide.ts');
    const saetze = [];
    for (const s of ['de', 'en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da']) {
      ui(s);
      const [a, b] = [WG.quellenZeileFuer('FI'), WG.quellenZeileFuer('FI', true)].map((x) => x.split(/(?<=[.!?])\s/));
      if (a.length !== b.length || a.filter((x, i) => x !== b[i]).length !== 1) saetze.push(s);
    }
    ui('de');
    check('… Vermerk: genau ein Satz anders, in allen Sprachen', saetze.length === 0, saetze);
    check('… Deutsch „Vorhersagen und einzelne Messungen“; DE/AT/CH unverändert', /Das sind Vorhersagen und einzelne Messungen, keine amtlichen Warnungen für dein Land\.$/.test(WG.quellenZeileFuer('FI', true)) && ['DE', 'AT', 'CH', null].every((l) => WG.quellenZeileFuer(l, true) === WG.quellenZeileFuer(l)));
  }

  // Höhe des Wettermodells (hoehe_modell): jeder Betrieb mit einem Ort außerhalb DE/AT/CH, egal wo er sitzt (wie App)
  {
    const SATZ = 'Die Werte gelten für die Höhe des Wettermodells. Liegt dein Objekt deutlich höher, kann es dort kälter sein.';
    const SATZ_DACH = 'Für Objekte außerhalb von Österreich, Deutschland und der Schweiz gelten die Werte für die Höhe des Wettermodells. Liegt dein Objekt deutlich höher, kann es dort kälter sein.';
    const K3 = (x, land) => HN.fuerLand(HN.heuteNachtLesen(roh(x)), land);
    check('Höhen-Satz: Sitz in DE/AT/CH „Für Objekte außerhalb …“, Sitz im Ausland wie bisher, ohne solchen Ort nie', ['AT', 'DE', 'CH', null, 'IT', 'FI'].every((l) => HN.hoehenHinweis(K3({ hoehe_modell: true }, l), l) === (l === 'IT' || l === 'FI' ? SATZ : SATZ_DACH) && HN.hoehenHinweis(K3({}, l), l) === null && HN.fussZeile(K3({ hoehe_modell: true }, l), jetzt, tz) === HN.fussZeile(K3({}, l), jetzt, tz)));
    check('… nur bei true; ohne Feld kein neuer Schlüssel; ohne einen einzigen Wert kein Satz', [undefined, false, null, 1, 'true'].every((v) => !('hoehe_modell' in HN.heuteNachtLesen(roh({ hoehe_modell: v })))) && HN.hoehenHinweis({ hoehe_modell: true, ohne_werte: true }, 'AT') === null);
    const sp = [];
    for (const s of ['en', 'bg', 'cs', 'da', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv']) { ui(s); const [x, y] = ['FI', 'AT'].map((l) => HN.hoehenHinweis({ hoehe_modell: true }, l)); if (!x || !y || x === y || /wd\.|Höhe des/.test(x + y) || x.split('. ')[1] !== y.split('. ')[1]) sp.push(s); }
    ui('de');
    check('… 13 Sprachen vollständig', sp.length === 0, sp);
    check('… Karte: hinter der Quelle und nur aufgeklappt', /\{hoehenHinweis\(d, land\) && auf \? `\. \$\{hoehenHinweis\(d, land\)\}` : ''\}\s*<\/p>/.test(hnq));
  }

  // Frost-Hinweis (ausland.frost): ab +1 °C nur „möglich“, ohne Temperatur, nicht neben Glätte; DE/AT/CH nie (wie App)
  {
    const ab = '2026-12-18T20:00:00Z';
    const zl = (frost, x = {}, land = 'FI') => HN.frostZeile(karte({ ausland: { modell: 'icon-eu', frost }, ...x }, land), jetzt, tz);
    const spaeter = 'Frost möglich ab ca. 22:00';
    check('Frost-Zeile: „Frost möglich ab ca. 22:00“, läuft die Stunde schon „Frost möglich“ — auch bei −15 °C nur „möglich“', zl({ ab, t: 0.8 }) === spaeter && zl({ ab, t: -15 }) === spaeter && zl({ ab: '2026-12-18T16:00:00Z', t: 1 }) === 'Frost möglich', [zl({ ab, t: 0.8 }), zl({ ab, t: -15 })]);
    // mehrere Wetter-Orte (gebiet.zellen) → „an mindestens einem Ort“; mehrere Objekte an EINEM Ort nicht (wie App)
    const orte = (n) => ({ gebiet: { zellen: n, objekte: 3 } });
    check('… mehrere Wetter-Orte: „Frost möglich an mindestens einem Ort (ab ca. …)“, sonst ohne Ort', zl({ ab, t: 0.8 }, orte(2)) === 'Frost möglich an mindestens einem Ort ab ca. 22:00' && zl({ ab: '2026-12-18T16:00:00Z', t: 1 }, orte(2)) === 'Frost möglich an mindestens einem Ort' && [1, 0, null, undefined, 'x'].every((n) => zl({ ab, t: 0.8 }, orte(n)) === spaeter), [zl({ ab, t: 0.8 }, orte(2)), zl({ ab, t: 0.8 }, orte(1))]);
    check('… ohne Angabe (alter Server), unbrauchbar oder über +1 °C: nichts', [undefined, null, {}, { ab, t: 1.4 }, { ab: 'x', t: 0 }, 'ja'].every((f) => zl(f) === null));
    const basis = karte({ ausland: { modell: 'icon-eu', frost: { ab, t: -2 } } });
    const eis = { art: 'eisregen', status: 'laeuft', beginn: '2026-12-18T15:00:00Z', ende: '2026-12-18T22:00:00Z', menge_klasse: null, mitteilung: null };
    const nie = [{ ampel_gesamt: 1 }, { ampel_gesamt: 3 }, { glaette: { g: 'r', titel: 'Reif', umfang: null, satz: null } }, { lage_art: { k: 'b', titel: 'Bestehende Glätte', satz: null } }, { lage: { satz: 'Frost bis −2 °C.', betroffen_orte: null } }, { ereignisse: [eis] }];
    check('… nicht doppelt: ab gelb, Glätte-Art, Lage-Art, laufender Eisregen oder Satz mit Frost', HN.frostZeile(basis, jetzt, tz) === spaeter && nie.every((x) => HN.frostZeile({ ...basis, ...x }, jetzt, tz) === null), nie.map((x) => HN.frostZeile({ ...basis, ...x }, jetzt, tz)));
    check('… neben „Glätte unwahrscheinlich“, unbekannter Ampel oder vergangenem Eisregen steht sie', [{ ampel_gesamt: 0 }, { ampel_gesamt: null }, { ereignisse: [{ ...eis, status: 'beendet' }] }].every((x) => HN.frostZeile({ ...basis, ...x }, jetzt, tz) === spaeter));
    check('… DE/AT/CH/ohne Land: nie, dasselbe Objekt', ['DE', 'AT', 'CH', null].every((l) => { const d = HN.heuteNachtLesen(roh({ ausland: { frost: { ab, t: -3 } }, ...orte(2) })); return HN.fuerLand(d, l) === d && HN.frostZeile(d, jetzt, tz) === null; }));
    const ohne = karte({ ausland: { modell: 'icon-eu' } });
    const gemerkt = HN.fuerLand(HN.heuteNachtLesen(JSON.parse(JSON.stringify(HN.heuteNachtLesen(roh({ ausland: { frost: { ab, t: 0.8 } } }))))), 'FI');
    const vor = HN.vorleseSatz(basis, jetzt, tz);
    check('… Ampel unverändert, gemerkter Stand gleich, Vorlese-Satz sonst wie ohne', basis.ampel_gesamt === 0 && JSON.stringify(HN.kartenKopf(basis, jetzt, tz).amp) === JSON.stringify(HN.kartenKopf(ohne, jetzt, tz).amp) && HN.frostZeile(gemerkt, jetzt, tz) === spaeter && vor.includes(`${spaeter}. `) && vor.replace(`${spaeter}. `, '') === HN.vorleseSatz(ohne, jetzt, tz), vor);
    const schlecht = [];
    for (const s of ['en', 'bg', 'cs', 'da', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv']) {
      ui(s);
      const z = [zl({ ab, t: -4 }), zl({ ab: '2026-12-18T16:00:00Z', t: -4 })];
      const zO = [zl({ ab, t: -4 }, orte(2)), zl({ ab: '2026-12-18T16:00:00Z', t: -4 }, orte(2))];
      if (zO.some((x) => !x || /\{\{|wd\.|möglich\b|°/.test(x)) || zO[1] === z[1] || !zO[1].startsWith(z[1]) || !zO[0].startsWith(zO[1])) schlecht.push([s, zO]);
      if (z.some((x) => !x || /\{\{|wd\.|möglich\b|°/.test(x)) || z[0] === z[1] || /\d/.test(z[1])) schlecht.push([s, z]);
    }
    ui('de');
    check('… 13 Sprachen vollständig, kein Deutsch, nirgends eine Temperatur', schlecht.length === 0, schlecht.slice(0, 2));
    const block = /\{frost && \([\s\S]*?\n\s+\)\}/.exec(hnq)?.[0] ?? '';
    check('… Karte zeigt die Zeile nur im Zustand „karte“, nicht bei altem Stand und ohne Ampelfarbe', /const frost = zustand === 'karte' && !zuAlt \? frostZeile\(d, jetzt, tz\) : null;/.test(hnq) && /<p className="hn-zustand">/.test(block) && !/hn-zustand-warn|hn-a\d|hn-[123]/.test(block), block);
  }

  // Momentwert am Einsatz: Vermerk in der Sprache der Oberfläche bzw. der Kundenseite, nie der deutsche Satz des Servers
  const W1 = { temp_c: -3, source: 'dwd', modell: 'ICON-EU', today_min_c: null, quelle_text: 'Datenbasis: Deutscher Wetterdienst (ICON-EU), eigene Berechnungen (CC BY 4.0)' };
  const D2 = { temp_c: -1, source: 'dwd', modell: 'ICON-D2', quelle_text: 'Datenbasis: Deutscher Wetterdienst, eigene Berechnungen (CC BY 4.0)' };
  check('Deutschland (ICON-D2 am Datensatz): Vermerk Zeichen für Zeichen wie bisher', WQ.auslandTeile(D2) === null && JSON.stringify(WQ.momentVermerke([D2])) === JSON.stringify([D2.quelle_text]));
  ui('en');
  check('Englisch: „Data basis: … (ICON-EU forecast)“, weitere Quelle dahinter, kein deutscher Satz, kein Open-Meteo',
    /^Data basis: Deutscher Wetterdienst \(ICON-EU forecast\), own calculations \(CC BY 4\.0\) · Finnish/.test(LB.quelleFuer([{ ...W1, source: 'dwd+fmi', nennungen: [FMI] }])) && !/Datenbasis|Open-Meteo/.test(LB.quelleFuer([W1]) + LB.quelleFuerHtml([W1])), LB.quelleFuer([W1]));
  check('… Standort-Wetter nennt Verfahren und Lizenz', SW.standortAnzeige({ at: jetzt, lat: 60, lng: 25, risk: null, moment: W1 }, false, tz, false).fuss.includes('Deutscher Wetterdienst (ICON-EU forecast)'));
  check('… Nennung im HTML escaped', !/<i>/.test(LB.quelleFuerHtml([{ ...W1, nennungen: ['<i>X</i>'] }])));
  ui('de');
  const kunden = [];
  for (const s of ['en', 'bg', 'cs', 'da', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv']) {
    const q = KS.kundenFormat(s, 'FI', tz).quelle([{ ...W1, nennungen: [FMI] }]);
    const ohneModell = KS.kundenFormat(s, 'FI', tz).quelle([{ temp_c: -3, source: 'dwd' }]); // so kommt es heute vom Server (nur source)
    if (!q.includes('Deutscher Wetterdienst (ICON-EU)') || !q.includes(FMI) || /Datenbasis|eigene|Open-Meteo/.test(q) || !/Deutscher Wetterdienst/.test(ohneModell) || /Datenbasis|Open-Meteo/.test(ohneModell)) kunden.push([s, q, ohneModell]);
  }
  check('Kundenseite (13 Sprachen): DWD mit Verfahren und weitere Quelle in der Sprache der Seite', kunden.length === 0, kunden.slice(0, 3));

  // Listen und Excel ohne einen einzigen Wetterwert
  const ohne = [[], [null, undefined]];
  check('Listen ohne Wetterwerte: keine Quelle – Ausland (FI, US, LU, LI) und seit 20.12. auch DE/AT/CH und ohne Land', ['FI', 'US', 'LU', 'LI', 'DE', 'AT', 'CH', null, undefined, ''].every((l) => ohne.every((ws) => LB.quelleListe(ws, l) === '')));
  check('… DE/AT/CH und ohne Land mit Werten genau wie quelleFuer', ['DE', 'AT', 'CH', null, undefined, ''].every((l) => [[W1], [null, W1], [{ source: 'open-meteo', temp_c: 1 }]].every((ws) => LB.quelleListe(ws, l) === LB.quelleFuer(ws) && LB.quelleListe(ws, l) !== '')));
  check('… Ausland mit Werten: Quelle je Datensatz (neu DWD, alt Open-Meteo)', /Wetterdienst/.test(LB.quelleListe([null, W1], 'FI')) && /Open-Meteo/.test(LB.quelleListe([{ source: 'open-meteo', temp_c: 1 }], 'FI')));
  const op = (weather) => ({ id: 'o1', org_id: 'x', property_id: 'p1', started_at: '2026-12-18T04:00:00Z', ended_at: '2026-12-18T04:30:00Z', action: 'cleared', canceled: false, performer_name: 'A', weather });
  const blatt = (land, weather) => JSON.stringify(XL.operationSheets({ org: { id: 'x', name: 'Betrieb', land }, properties: [{ id: 'p1', name: 'Objekt' }], ops: [op(weather)], period: { from: '2026-12-01', to: '2026-12-31' }, propertyId: null, wetter: null }));
  check('Excel-Info-Blatt: Ausland ohne Werte ohne Zeile „Wetter“ und ohne Open-Meteo; mit Wert DWD', !/Open-Meteo/.test(blatt('FI', null)) && /Deutscher Wetterdienst \(Vorhersage ICON-EU\)/.test(blatt('FI', W1)));
  check('… DE/AT/CH und ohne Land ohne Werte: keine Zeile „Wetter“, kein Open-Meteo (seit 20.12.)', ['DE', 'AT', 'CH', null].every((l) => !/Open-Meteo/.test(blatt(l, null))));
  check('… DE/AT/CH mit altem Open-Meteo-Wert: Quelle bleibt genannt', ['DE', 'AT', 'CH'].every((l) => /Open-Meteo\.com/.test(blatt(l, { source: 'open-meteo', temp_c: 1 }))));
  const seiten = ['Operations', 'Overview', 'PropertyDetail'].map((f) => lies(`src/winterdex/pages/${f}.tsx`));
  check('Seiten mit Liste nehmen quelleListe mit dem Land des Betriebs (leere Zeile entfällt)', seiten.every((q) => /\{quelleListe\([^}]*org\.land\) && <p /.test(q) && !/quelleFuer\(/.test(q)));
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
