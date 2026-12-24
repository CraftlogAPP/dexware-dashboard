// Büro-Prüfung in den 8 Orts-Prüf-Apps: kein Zeitpunkt in der Zukunft (01.12.2026); jeder Punkt auf „Mangel“ wird mit der
// Prüfung als offener Mangel gespeichert (24.12.2026). Vorher fragte ein Fenster „gleich melden?“ — bei „nur speichern“
// ging der Mangel verloren, und das Teil stand überall auf „Geprüft“.
//   Aufruf:  node tests/pruefen-buero-pruefung.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const B = await lade('src/pruefen/bueroPruefung.ts');
const { mangelIdFuer } = await lade('src/pruefen/rows.ts');

const jetzt = Date.parse('2026-12-01T10:00:00.000Z');
let f = null;
try { B.pruefeZeitpunkt('2026-12-02T08:00:00.000Z', jetzt); } catch (e) { f = e; }
check('Zeitpunkt morgen → abgelehnt', /nicht in der Zukunft/.test(f?.message ?? ''));
f = null;
try { B.pruefeZeitpunkt('2026-12-01T10:03:00.000Z', jetzt); B.pruefeZeitpunkt('2026-11-20T07:00:00.000Z', jetzt); } catch (e) { f = e; }
check('jetzt (+3 Min Uhrenspielraum) und Vergangenheit → erlaubt', f === null, f?.message);

const dialog = quelle('src/pruefen/BueroMaengel.tsx');
check('erst einstufen, dann speichern: „Zurück“ speichert nichts', /if \(!antwort\) throw new Error\('Noch nicht gespeichert\.'\);[\s\S]*await a\.pruefung\(v\.id\);/.test(dialog) && dialog.includes('onClick={() => antwort(null)}'));
check('zweiter Versuch: gleiche Kennungen, die Prüfung nur einmal', dialog.includes('id: mangelIdFuer(v.id, m.id)') && /await a\.pruefung\(v\.id\);\n\s*v\.offene = liste;/.test(dialog) && dialog.includes('if (!v.offene) {'));
check('Sperre wie beim Melden (bueroMangel.ts)', dialog.includes('sperreBeimMelden(cfg, m.severity, m.blocked, hatEinheit(m), frage)'));

const PRUEFUNG = '3f2a9c10-1b2c-4d3e-8f40-a1b2c3d4e5f6';
const APPS = {
  leiterdex: { fk: 'ladder_id', sperre: 'ladder_blocked' },
  feuerdex: { fk: 'extinguisher_id', sperre: 'extinguisher_blocked' },
  toredex: { fk: 'gate_id', sperre: 'gate_blocked' },
  gurtdex: { fk: 'item_id', sperre: 'item_blocked' },
  hebedex: { fk: 'item_id', sperre: 'item_blocked' },
  geruestdex: { fk: 'scaffold_id', sperre: 'scaffold_blocked', add: 'addDamages', tab: 'damage', ort: 'site_id' },
  regaldex: { fk: 'rack_id', sperre: 'rack_blocked', add: 'addDamages', tab: 'damage', ort: 'warehouse_id', seite: 'Damages' },
  spieldex: { fk: 'equipment_id', sperre: 'equipment_blocked', ort: 'playground_id' },
};
for (const [a, { fk, sperre, add = 'addDefects', tab = 'defect', ort = 'site_id', seite = 'Defects' }] of Object.entries(APPS)) {
  const insp = quelle(`src/${a}/pages/Inspections.tsx`);
  check(`${a}: Zeitpunkt geprüft, Mangel-Punkte werden mitgespeichert, Dialog eingebaut`,
    insp.includes('pruefeZeitpunkt(started);') && /await buero\.speichern\(\{/.test(insp) && insp.includes('{buero.dialog}') && insp.includes(`${add}(`) && insp.includes('inspection_id: inspectionId') && !/mangelNachfrage|meldenPfad/.test(insp));
  check(`${a}: der alte Umweg über die Mängel-Seite ist weg`, !/meldenVorwahl|melden=1/.test(quelle(`src/${a}/pages/${seite}.tsx`)));

  const api = await lade(`src/${a}/api.ts`);
  const cfg = (await lade(`src/${a}/vorOrt.ts`))[`${a.toUpperCase()}_VOR_ORT`];
  check(`${a}: Spalten wie in der Vor-Ort-Konfiguration`, cfg.cols.unitFk === fk && cfg.cols.blocked === sperre && cfg.tables.defect === tab, [cfg.cols, cfg.tables.defect]);
  const eingabe = ['punkt1', 'punkt2'].map((p) => ({ id: mangelIdFuer(PRUEFUNG, p), inspection_id: PRUEFUNG, [ort]: 'o1', [fk]: ort === 'site_id' && a !== 'geruestdex' ? 'e1' : null, title: p, description: null, severity: cfg.defaultSeverity, [sperre]: false, reporter_name: null }));
  const sb = fakeClient({});
  await api[add](sb, 'org1', 'u1', eingabe);
  const zeilen = sb.tabellen[tab] ?? [];
  check(`${a}: ein Einfügen für alle (alle oder keiner), mit Prüfung, Kennung und Sperre`,
    sb.calls.length === 1 && zeilen.length === 2 && zeilen.every((z, i) => z.id === eingabe[i].id && z.inspection_id === PRUEFUNG && z[ort] === 'o1' && z[sperre] === false && z.reported_by === 'u1' && z.org_id === 'org1'), zeilen);
  const mitFehler = (code) => ({ from: () => ({ insert: async () => ({ error: { code, message: code } }) }) });
  let fehler = null;
  try { await api[add](mitFehler('23505'), 'org1', 'u1', eingabe); await api.addInspection(mitFehler('23505'), 'org1', 'u1', { id: PRUEFUNG, checklist: {} }); } catch (e) { fehler = e; }
  check(`${a}: „gibt es schon“ (23505) gilt beim zweiten Versuch als gespeichert`, fehler === null, fehler?.message);
  fehler = null;
  try { await api[add](mitFehler('42501'), 'org1', 'u1', eingabe); } catch (e) { fehler = e; }
  check(`${a}: jede andere Ablehnung wird gemeldet`, fehler !== null);
}
ende();
