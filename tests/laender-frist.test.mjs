// Prüfabstand nach dem Land des Betriebs (src/pruefen/abstand.ts, Tabellen src/<app>/recht.ts):
//   [1] DE, AT, CH, ohne Land und Länder ohne eigene Vorgabe: keine Landesregel, alles rechnet wie bisher
//   [2] Länder mit Vorgabe: Kalendermonate bzw. Tage, auch an Monatsenden
//   [3] Alle Stellen zeigen denselben Tag: „Vor Ort“, Übersicht, Excel-Prüfbuch und die Startseite
//   [4] Fehlt das Land in der Datenbank, bleibt es bei der Frist der App; andere Fehler werden nicht verschluckt
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/laender-frist.test.mjs
import { existsSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

/** Hat die App hier schon ihre Landestabelle? Die Apps kommen einzeln dazu. */
const mitLaendern = (app) => existsSync(path.join(WURZEL, `src/${app}/recht.ts`));

// Feste Uhr: Am 29. bis 31. August gäbe es für „vor 6 Monaten“ keinen passenden Prüftag (Februar), der Test wäre dann rot.
const Uhr = Date;
const JETZT = new Uhr(2027, 2, 15, 10, 30).getTime();
globalThis.Date = class extends Uhr {
  constructor(...a) {
    if (a.length) super(...a);
    else super(JETZT);
  }
  static now() {
    return JETZT;
  }
};

const A = await lade('src/pruefen/abstand.ts');
const D = await lade('src/pruefen/due.ts');
const PX = await lade('src/lib/pruefExport.ts');
const CF = await lade('src/pruefen/config.ts');
const S = await lade('src/duechecks/shared.ts');

const tag = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);
const heute = new Date();
/** Uhrzeit mittags an einem Tag, der `n` Kalendertage zurückliegt */
const vorTagen = (n) => new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() - n, 12);

/** App → Konfiguration, Startseiten-Prüfung, Länder mit eigener Frist der Fälligkeits-Art: Abstand je gespeicherter Art */
const APPS = {
  regaldex: { cfg: 'REGALDEX_VOR_ORT', tabelle: 'warehouse', eigen: { BG: { '': { monate: 6 } } }, text: { BG: 'alle 6 Monate' } },
  toredex: {
    cfg: 'TOREDEX_VOR_ORT', tabelle: 'gate', art: 'drive_type',
    eigen: { FR: { Kraftbetätigt: { monate: 6 }, Handbetätigt: null, Unbekannt: null } },
    text: { FR: 'alle 6 Monate (kraftbetätigt), sonst alle 12 Monate' },
  },
  feuerdex: {
    cfg: 'FEUERDEX_VOR_ORT', tabelle: 'extinguisher', wieDE: ['LI'],
    eigen: { ...Object.fromEntries(['GB', 'IE', 'FR', 'BE', 'NL', 'DK', 'SE', 'NO', 'PL', 'CZ', 'HU', 'RO', 'BG'].map((l) => [l, { '': { monate: 12 } }])), IT: { '': { monate: 6 } }, LI: { '': { monate: 24 } } },
    text: { ...Object.fromEntries(['GB', 'IE', 'FR', 'BE', 'NL', 'DK', 'SE', 'NO', 'PL', 'CZ', 'HU', 'RO', 'BG'].map((l) => [l, 'alle 12 Monate'])), IT: 'alle 6 Monate', LI: 'alle 2 Jahre' },
  },
  gurtdex: { cfg: 'GURTDEX_VOR_ORT', tabelle: 'psa_item', eigen: { GB: { '': { monate: 6 } } }, text: { GB: 'alle 6 Monate' } },
  geruestdex: {
    cfg: 'GERUESTDEX_VOR_ORT', tabelle: 'scaffold', bald: 'in den nächsten 3 Tagen',
    eigen: { GB: { '': { tage: 7 } }, IE: { '': { tage: 7 } }, FI: { '': { tage: 7 } } },
    text: { GB: 'alle 7 Tage', IE: 'alle 7 Tage', FI: 'alle 7 Tage' },
  },
};

console.log('[2] Kalender');
const T = (j, m, t) => new Date(j, m - 1, t, 9, 30);
for (const [von, a, soll] of [
  [T(2026, 11, 5), { monate: 6 }, '2027-05-05'],
  [T(2026, 8, 31), { monate: 6 }, '2027-02-28'],
  [T(2027, 8, 31), { monate: 6 }, '2028-02-29'],
  [T(2028, 2, 29), { monate: 12 }, '2029-02-28'],
  [T(2026, 1, 31), { monate: 1 }, '2026-02-28'],
  [T(2027, 3, 27), { tage: 7 }, '2027-04-03'],
  [new Date(2026, 9, 24, 23, 59), { tage: 7 }, '2026-10-31'],
]) check(`${tag(von)} + ${JSON.stringify(a)} = ${soll}`, tag(A.naechsterTag(von, a)) === soll, tag(A.naechsterTag(von, a)));
check('Texte', ['jeden Monat', 'alle 6 Monate', 'alle 12 Monate', 'alle 2 Jahre', 'alle 7 Tage'].join() === [{ monate: 1 }, { monate: 6 }, { monate: 12 }, { monate: 24 }, { tage: 7 }].map(A.abstandText).join());

check('„bald fällig“ höchstens in der halben Frist', [[7, 14, 3], [30, 30, 15], [183, 30, 30], [365, 30, 30], [0, 30, 0]].every(([n, soon, soll]) => D.vorlauf(vorTagen(n), heute, soon) === soll));
for (const [vor, soll] of [[7, 'overdue'], [4, 'soon'], [3, 'ok'], [0, 'ok']]) {
  const i = D.dueInfo(vorTagen(vor).toISOString(), 30, 14, (last) => A.naechsterTag(last, { tage: 7 }));
  check(`7-Tage-Prüfung vor ${vor} Tagen: ${soll}`, i.state === soll, i);
}

for (const [app, x] of Object.entries(APPS)) {
  if (!mitLaendern(app)) {
    console.log(`${app}: noch ohne Länder`);
    continue;
  }
  console.log(app);
  const cfg = (await lade(`src/${app}/vorOrt.ts`))[x.cfg];
  const spec = (await lade(`src/${app}/exportLists.ts`))[`${app.toUpperCase()}_EXPORT`];
  const { RECHT } = await lade(`src/${app}/recht.ts`);
  const start = (await lade(`src/duechecks/${app}.ts`))[`${app}Due`];
  const ortsModus = CF.isSiteMode(cfg);
  const arten = [...new Set(Object.values(x.eigen).flatMap((e) => Object.keys(e)))];
  const zeile = (art) => (x.art ? { [x.art]: art } : {});

  // [1]
  check('DE, AT und CH stehen nicht in der Landestabelle', !['DE', 'AT', 'CH'].some((l) => l in RECHT));
  const ohne = [undefined, null, '', ' ', 'XX', 'DE', 'AT', 'CH', 'de', ...Object.keys(RECHT).filter((l) => !(l in x.eigen))];
  const falsch = ohne.filter((land) => A.fristRegel(cfg, { land }) !== undefined || A.landFristText(cfg, { land }, 'sonst') !== null);
  check(`${ohne.length} Fälle ohne Landesregel (DE, AT, CH, kein Land, ${ohne.length - 9} weitere Länder)`, !falsch.length, falsch);
  check('ohne Betrieb und ohne Spalte', A.fristRegel(cfg, {}) === undefined && A.landVon(null) === null && A.landVon(undefined) === null);
  check('in unitSelect geladen', !x.art || new RegExp(`\\b${x.art}\\b`).test(cfg.unitSelect));
  check('Stammdaten je Einheit kommen mit', !x.art || CF.needsUnitRow(cfg));

  for (const [land, jeArt] of Object.entries(x.eigen)) {
    const org = { id: 'o', name: 'Muster', land };
    const regel = A.fristRegel(cfg, org);
    const app365 = cfg.dueIntervalDays(org);
    for (const art of arten) {
      const a = jeArt[art];
      const last = vorTagen(170);
      const info = D.dueInfo(last.toISOString(), app365, undefined, regel, zeile(art));
      const soll = a ? tag(A.naechsterTag(last, a)) : tag(D.dueInfo(last.toISOString(), app365).dueAt);
      check(`${land} ${art || 'alle'}: ${a ? A.abstandText(a) : 'Frist der App'}`, tag(info.dueAt) === soll, [tag(info.dueAt), soll]);
    }
    if (x.art) check(`${land}: Art unbekannt oder leer → Frist der App`, [undefined, {}, { [x.art]: null }, { [x.art]: 'Neu' }].every((r) => regel(vorTagen(10), r) === null));
    check(`${land}: Text der Frist`, A.landFristText(cfg, org, 'alle 12 Monate') === x.text[land], A.landFristText(cfg, org, 'alle 12 Monate'));

    // [3] je Einheit eine Prüfung: Tag davor, genau am Tag, Tag danach — Startseite, Übersicht und Prüfbuch wie „Vor Ort“
    const faelle = [];
    for (const art of arten) {
      // jüngste Prüfung so legen, dass der Termin auf gestern/heute/morgen fällt (rückwärts gesucht, Monate sind ungleich lang)
      for (const ziel of [-1, 0, 1]) {
        for (let n = 1; n < 800; n++) {
          const i = D.dueInfo(vorTagen(n).toISOString(), app365, undefined, regel, zeile(art));
          if (i.daysLeft === ziel) { faelle.push({ id: `${art || 'x'}${ziel}`, art, ziel, last: vorTagen(n).toISOString() }); break; }
        }
      }
    }
    const site = { id: 's1', name: 'Ort 1', address: null, active: true, operator_name: null };
    const sites = ortsModus ? faelle.map((f) => ({ ...site, id: f.id, name: f.id })) : [site];
    const units = ortsModus ? [] : faelle.map((f) => ({ id: f.id, [cfg.cols.siteFk ?? 'site_id']: 's1', name: f.id, retired: false, ...zeile(f.art) }));
    const fk = CF.dueFkOf(cfg);
    const insp = faelle.map((f) => ({ id: `i${f.id}`, site_id: 's1', [fk]: f.id, type: cfg.dueKind, started_at: f.last, canceled: false, checklist: {}, cancel_reason: null, notes: null, inspector_name: 'M' }));
    const due = PX.dueOverview(spec, { org, sites, units, inspections: insp, openDefects: [] });
    const zustand = new Map(due.rows.map((r) => [r.id, r.stand.main]));
    check(`${land}: Übersicht nennt denselben Tag`, faelle.length === arten.length * 3 && faelle.every((f) => zustand.get(f.id).daysLeft === f.ziel), [...zustand].map(([k, v]) => [k, v.daysLeft]));
    check(`${land}: Übersicht nennt die Frist`, due.mainTitle.endsWith(`(${x.text[land]})`), due.mainTitle);
    const buch = PX.buildPruefbuch(spec, { org, sites, units, inspections: insp, openDefects: [] });
    const info = buch.find((b) => b.name === 'Info').rows.find((r) => r[0]?.v === 'Frist');
    check(`${land}: Prüfbuch nennt die Frist`, info[1].includes(` ${x.text[land]} ab der letzten`), info[1]);

    check(`${land}: Prüfbuch nennt „bald fällig“`, info[1].includes(`„bald fällig“ = ${x.bald ?? 'in den nächsten 30 Tagen'}.`), info[1]);

    const tabellen = { org: [org], [x.tabelle]: ortsModus ? sites : units, site: ortsModus ? sites : [site], inspection: insp };
    const { items } = await start(client(tabellen));
    const da = new Map(items.filter((i) => i.id.endsWith(`:${cfg.dueKind}`)).map((i) => [i.id.split(':')[0], i.sublabel]));
    // ohne eigene Vorgabe gilt auf der Startseite die bisherige Rechnung in Tagen (erst nach Ablauf der 365 Tage)
    const mit = faelle.filter((f) => jeArt[f.art]);
    check(`${land}: Startseite meldet gestern und heute, morgen nicht`, mit.length >= 3 && mit.every((f) => da.has(f.id) === f.ziel <= 0), [...da]);
    check(`${land}: Startseite sagt „heute fällig“ und „überfällig“`, mit.every((f) => f.ziel > 0 || new RegExp(f.ziel === 0 ? 'heute fällig$' : 'überfällig$').test(da.get(f.id))), [...da]);
    const de = await start(client({ ...tabellen, org: [{ ...org, land: 'DE' }] }));
    if (x.wieDE?.includes(land)) continue; // gleiche Frist, dort also genauso überfällig
    check(`${land}: dieselben Daten in Deutschland: nichts davon fällig`, !de.items.some((i) => mit.some((f) => i.id === `${f.id}:${cfg.dueKind}`)), de.items.map((i) => i.id));
  }
}

if (mitLaendern('pruefdex')) {
  console.log('pruefdex');
  const I = await lade('src/pruefdex/intervall.ts');
  const G = await lade('src/pruefdex/importDevices.ts');
  const { parseMeasure } = await lade('src/pruefdex/vorOrt/dguv.ts');
  const DACH = [undefined, null, {}, { land: null }, { land: '' }, { land: 'DE' }, { land: 'AT' }, { land: 'CH' }];
  check('DE, AT, CH und ohne Land: 6 Monate, Hinweis mit DGUV', DACH.every((o) => I.startIntervall(o) === 6 && /DGUV Vorschrift 3/.test(I.intervallHinweis(o)) && I.intervallLeer(o) === '6 Monate (Richtwert DGUV Vorschrift 3)'));
  check('Frankreich, Niederlande, Dänemark, Tschechien, Ungarn: 12 Monate', ['FR', 'NL', 'DK', 'CZ', 'HU'].every((land) => I.startIntervall({ land }) === 12));
  check('anderes Land ohne eigene Angabe: 6 Monate', ['SE', 'BG', 'LU', 'XX'].every((land) => I.startIntervall({ land }) === 6));
  check('außerhalb von DE, AT, CH keine DGUV', !/DGUV/.test(I.intervallHinweis({ land: 'FR' }) + I.intervallLeer({ land: 'FR' }) + JSON.stringify(G.deviceTemplateSheets({ land: 'FR' }).find((b) => b.name === 'Info').rows.find((r) => r[0]?.v === 'Prüfintervall'))));
  const zeile = { table: { rows: [['Bohrmaschine']], lines: [1] }, hasHeader: false, mapping: { [G.F.name]: 0 }, target: '', customers: [], devices: [] };
  const monate = (mehr) => G.planDevices({ ...zeile, ...mehr }).rows[0].payload.input.interval_months;
  check('Import ohne Spalte „Prüfintervall“', monate({}) === 6 && monate({ intervall: I.startIntervall({ land: 'FR' }) }) === 12);
  check('Import: Hinweis der Zuordnung', G.deviceFields({ land: 'DE' }) === G.DEVICE_FIELDS && G.deviceFields({ land: 'FR' }).find((f) => f.key === G.F.interval).hint === 'leer = 12 Monate (wie im Formular)');
  check('Messwerte: englische Schreibweise', parseMeasure('1,234.5') === 1234.5 && parseMeasure('12,345,678.9') === 12345678.9);
  check('Messwerte: deutsche Schreibweise unverändert', parseMeasure('1.234,5') === 1234.5 && parseMeasure('1,234') === 1.234 && parseMeasure('1.500') === 1.5 && parseMeasure('1,2,3') === null && parseMeasure('1.000.000') === null);
}

console.log('[4] Land fehlt in der Datenbank');
const orgAntwort = (antwort) => ({ from: () => { const b = { select: () => b, limit: () => b, maybeSingle: () => Promise.resolve(antwort) }; return b; } });
check('Spalte fehlt → wie bisher', (await S.ladeLand(orgAntwort({ data: null, error: { code: '42703', message: 'column org.land does not exist' } }))) === null);
check('kein Betrieb → wie bisher', (await S.ladeLand(orgAntwort({ data: null, error: null }))) === null);
check('Land wird gelesen', (await S.ladeLand(orgAntwort({ data: { land: 'bg' }, error: null }))) === 'BG');
let fehler = null;
await S.ladeLand(orgAntwort({ data: null, error: { code: '57014', message: 'timeout' } })).catch((e) => (fehler = e));
check('anderer Fehler: die App wird übersprungen statt falsch gerechnet', fehler !== null);

console.log('Seiten');
for (const [datei, muster] of [
  ['src/pruefen/Scope.tsx', /const dueDate = fristRegel\(cfg, orgRow\);/],
  ['src/pruefen/pages/Standort.tsx', /dueInfo\(last\.get\(u\.id\), intervalDays, DUE_SOON_DAYS, dueDate, zeileMitPlan\(u\.row, plan\.get\(u\.id\)\)\)/],
  ['src/pruefen/pages/Standorte.tsx', /dueInfo\(last\.get\(u\.id\), intervalDays, DUE_SOON_DAYS, dueDate, zeileMitPlan\(u\.row, plan\.get\(u\.id\)\)\)/],
  ['src/pruefen/pages/Pruefen.tsx', /dueInfo\(info\.at, intervalDays, undefined, dueDate, subject\.row\)/],
  ['src/pruefen/pages/Orte.tsx', /dueInfo\(last\.get\(siteId\), intervalDays, cfg\.dueSoonDays, dueDate\)/],
]) check(`${datei} rechnet mit der Regel des Betriebs`, muster.test(quelle(datei)));
ende();

/** Kleiner Nachbau der Abfragen mit Sortierung, Grenze und Seiten (loadAll liest seitenweise bis zur leeren Seite) */
function client(tabellen) {
  return {
    from(tabelle) {
      const filter = [];
      const ordnung = [];
      let von = 0;
      let bis = Infinity;
      const zeilen = () => {
        const z = (tabellen[tabelle] ?? []).filter((r) => filter.every((f) => f(r)));
        z.sort((a, b) => { for (const [c, auf] of ordnung) if (a[c] !== b[c]) return (a[c] < b[c] ? -1 : 1) * (auf ? 1 : -1); return 0; });
        return structuredClone(z.slice(von, bis + 1));
      };
      const b = {
        select: () => b,
        eq: (c, v) => (filter.push((z) => z[c] === v), b),
        in: (c, l) => (filter.push((z) => l.includes(z[c])), b),
        gte: (c, v) => (filter.push((z) => z[c] >= v), b),
        lt: (c, v) => (filter.push((z) => z[c] < v), b),
        order: (c, o = {}) => (ordnung.push([c, o.ascending !== false]), b),
        limit: (n) => ((bis = von + n - 1), b),
        range: (a, e) => ((von = a), (bis = e), b),
        maybeSingle: async () => ({ data: zeilen()[0] ?? null, error: null }),
        then: (ok, nein) => Promise.resolve().then(() => ({ data: zeilen(), error: null })).then(ok, nein),
      };
      return b;
    },
  };
}
