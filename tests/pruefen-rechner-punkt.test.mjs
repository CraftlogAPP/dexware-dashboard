// Ablegereife-Rechner und sein Prüfpunkt in „Vor Ort“ (HebeDex, 26.12.2026). Der Rechner rechnet bei jedem Tastendruck: Bei 8 mm
// Nenndicke ist „7,6“ nach der „7“ schon rot. Bis dahin blieb der Punkt danach auf „Mangel“, und „Trotzdem speichern“ trug einen
// Mangel an einem guten Teil ein. Der Test zeichnet die echte Seite (src/pruefen/pages/Pruefen.tsx) und tippt Zeichen für Zeichen;
// nachgebaut sind nur Server, Gerätespeicher, Ortung und Fotos.
//   node tests/pruefen-rechner-punkt.test.mjs [anderer Ordner mit src/, z. B. der Stand davor: dort muss der Test rot sein]
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { check, ende, quelle } from './q-helfer.mjs';
import { attrappe, buehne, oeffne, React, text, WURZEL } from './buehne.mjs';

const wurzel = process.argv[2] ? path.resolve(process.argv[2]) : WURZEL;
const kopie = (x) => JSON.parse(JSON.stringify(x));

console.log('[1] Regel');
if (!process.argv[2]) {
  const STAND = 'e5c0670c925287fb04d670da1fcc6840fa17b59b';
  let app = null;
  try {
    app = execFileSync('git', ['-C', 'C:/Users/2easy/Desktop/HebeDex', 'show', `${STAND}:mobile/src/lib/rechnerPunkt.ts`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch { /* App-Repo nicht da */ }
  if (app === null) console.log('  --    HebeDex-Repo nicht da, Vergleich übersprungen');
  else check('dieselbe Regel wie in der App, nur der Pfad des Typs ist anders', quelle('src/pruefen/rechnerPunkt.ts') === app.replace("from '../types'", "from './config'"));
}

// ---------------------------------------------------------------- Umgebung
const horcher = {};
const horche = (n, f) => (horcher[n] ??= new Set()).add(f);
const weg = (n, f) => horcher[n]?.delete(f);
globalThis.window = { addEventListener: horche, removeEventListener: weg, scrollTo() {}, confirm: () => true };
globalThis.document = { addEventListener: horche, removeEventListener: weg, visibilityState: 'visible' };

const TEILE = [
  { id: 'kette', name: 'Kette 1', row: { kind: 'chain', nominal_mm: 8 } },
  { id: 'kette2', name: 'Kette 2', row: { kind: 'chain', nominal_mm: 13 } },
  { id: 'kette3', name: 'Kette ohne Nenndicke', row: { kind: 'chain' } },
  { id: 'seil', name: 'Seil', row: { kind: 'wire_rope', rope_kind: 'strand' } },
  { id: 'haken', name: 'Haken', row: { kind: 'hook' } },
].map((t) => ({ info: '', retired: false, siteId: 's1', ...t, row: { id: t.id, site_id: 's1', name: t.name, ...t.row } }));
let adresse, server, entwuerfe, nr;
const daten = () => ({ sites: [{ id: 's1', name: 'Lager', active: true }], units: TEILE, openDefects: [], offline: true });
const kontext = {};
const { lade } = buehne({
  wurzel,
  echt: /^src\/(pruefen\/(pages\/Pruefen|config|rechnerPunkt|mangelPunkte|due|ohneEintrag|rows|endPosition|abstand|landTexte)|hebedex\/(vorOrt|rechner|types|recht)|lib\/format)\b/,
  ersatz: {
    'react-router-dom': attrappe({ useParams: () => ({ unitId: adresse }) }),
    'src/pruefen/context.tsx': attrappe({ usePruef: () => kontext, usePendingSync: () => ({ pending: [], sending: false, sendNow: async () => {} }) }),
    'src/winterdex/einsatz/gps.ts': attrappe({ GPS_GOOD_M: 25, GPS_WEAK_M: 100, useGpsStamp: () => ({ gps: { status: 'ok', lat: 47, lng: 12, accuracy: 5, at: '2026-12-26T09:00:00.000Z' }, lastFixRef: React.useRef(null), retry() {} }) }),
    'src/pruefen/data.ts': attrappe({
      getPrefs: () => ({ name: 'Prüfer', qualification: '', signature: '' }), newId: () => `id${++nr}`, loadLastMeasurements: async () => ({}), loadPruefData: async () => daten(), withPendingDefects: (offen) => offen,
    }),
    'src/pruefen/send.ts': attrappe({
      offenerEntwurf: async (_be, _app, _user, unitId) => entwuerfe.get(unitId) ?? null, defectsMissing: () => 0,
      submit: async (_be, _cfg, p) => (server.push(p), { result: 'synced', onDevice: false, pending: p }),
    }),
    'src/pruefen/store.ts': attrappe({
      draftKey: (_a, _u, unitId) => unitId, pendingKey: (_a, id) => id, listPending: async () => [], deleteDraft: async (_a, _u, unitId) => entwuerfe.delete(unitId),
      saveDraft: async (d) => (entwuerfe.set(d.unitId, kopie(d)), true),
    }),
  },
});
const cfg = lade('src/hebedex/vorOrt.ts').HEBEDEX_VOR_ORT;
Object.assign(kontext, { be: {}, cfg, userId: 'u', orgId: 'o', base: '/app/hebedex/vor-ort', org: { land: 'DE' }, intervalDays: 365 });
const { Pruefen } = lade('src/pruefen/pages/Pruefen.tsx');

const ruhe = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const PUNKT = { kette: 'chainWear', kette2: 'chainWear', kette3: 'chainWear', seil: 'wireBreaks', haken: 'opening' };
/** Prüfung eines Teils öffnen. behalten: angefangene Prüfungen auf dem Gerät bleiben liegen. */
async function pruefung(teil, { behalten = false } = {}) {
  adresse = teil;
  if (!behalten) { server = []; entwuerfe = new Map(); nr = 0; }
  const s = oeffne(Pruefen);
  await ruhe();
  const knopf = (t) => s.eins((x) => x.type === 'button' && text(x).trim() === t);
  const p = { s, knopf };
  p.oeffne = async (id) => { adresse = id; s.finde(() => false); await ruhe(); };
  const feld = (k) => s.eins((x) => x.type === 'input' && x.props['data-testid'] === `pv-m-${k}`);
  p.feld = (k) => feld(k).props.value;
  const zeichen = (k, value) => { feld(k).props.onChange({ target: { value } }); s.finde(() => false); };
  /** Zeichen für Zeichen, wie auf der Tastatur. Vorher löschen, auch Zeichen für Zeichen. */
  p.tippe = (k, wert) => {
    for (let alt = feld(k).props.value; alt; ) { alt = alt.slice(0, -1); zeichen(k, alt); }
    for (let i = 1; i <= wert.length; i++) zeichen(k, wert.slice(0, i));
    return p.stand();
  };
  const zeile = (id) => {
    const label = cfg.checklistFor(TEILE.find((t) => t.id === adresse).row).find((c) => c.id === id).label;
    return s.eins((x) => x.props.role === 'group' && x.props['aria-label'] === `${label}: Ergebnis`).props.children;
  };
  p.stand = (id = PUNKT[adresse]) => zeile(id).find((b) => b.props['aria-pressed']).key;
  p.waehle = (wert, id = PUNKT[adresse]) => (zeile(id).find((b) => b.key === wert).props.onClick(), p.stand(id));
  p.rot = () => s.finde((x) => x.type === 'button' && text(x).trim() === cfgText.redAction)[0];
  p.dialog = () => s.finde((x) => x.type === 'Modal')[0]?.props.title;
  p.druecke = async (t) => { knopf(t).props.onClick(); await ruhe(); };
  p.speichern = () => p.druecke('Prüfung speichern');
  /** Mangel-Fenster öffnen und so übernehmen, wie es vorbelegt ist */
  p.mangel = async (oeffnen) => { oeffnen(); await p.druecke('Mangel übernehmen'); };
  /** Seite wird vom Handy neu geladen (Kamera, Browser zu): letzter Stand liegt auf dem Gerät */
  p.weg = async () => { s.finde(() => false); horcher.pagehide.forEach((f) => f()); await ruhe(); };
  return p;
}
const cfgText = cfg.measure({ kind: 'chain' }).texts;
const maengel = () => server[0]?.defects ?? [];
const geprueft = () => server[0]?.inspection;

console.log('[2] Nur der Rechner hat den Punkt gesetzt: Er nimmt ihn zurück');
{
  const p = await pruefung('kette');
  check('Kette 8 mm: nach der „7“ ist der Rechner rot und der Punkt auf „Mangel“', p.stand() === 'ok' && p.tippe('d1', '7') === 'defect' && !!p.rot(), p.stand());
  check('Kette 8 mm: „7,6“ fertig getippt, der Punkt ist wieder OK', p.tippe('d1', '7,6') === 'ok' && !p.rot(), p.stand());
  await p.speichern();
  check('gespeichert ohne Rückfrage und ohne Mangel', !p.dialog() && server.length === 1 && maengel().length === 0, { d: p.dialog(), server });
  check('in der Prüfung stehen der Messwert und der Punkt auf OK', geprueft()?.measurements?.d1 === '7,6' && geprueft()?.checklist?.chainWear === 'ok', geprueft());
}
{
  const p = await pruefung('kette');
  check('Messwert wieder ganz gelöscht: Punkt zurück auf OK', p.tippe('d1', '7') === 'defect' && p.tippe('d1', '') === 'ok', p.stand());
  check('zweiter Messwert macht das Mittel gut: zurück', p.tippe('d1', '7,1') === 'defect' && p.tippe('d2', '7,9') === 'ok', p.stand());
  check('Teilung: „27“ statt 24 ist rot, „24,5“ nicht mehr', p.tippe('pitchMeasured', '27') === 'defect' && p.tippe('pitchMeasured', '24,5') === 'ok', p.stand());
}
{
  const p = await pruefung('seil');
  check('Drahtseil: 6 Brüche auf 6d rot, auf 1 verbessert wieder OK', p.tippe('b6', '6') === 'defect' && p.tippe('b6', '1') === 'ok', p.stand());
  check('Drahtseil: aus „14“ auf 30d wird wieder „1“', p.tippe('b30', '14') === 'defect' && p.tippe('b30', '1') === 'ok', p.stand());
  check('Drahtseil: 8 Brüche sind beim Litzenseil rot, beim Kabelschlagseil nicht', p.tippe('b6', '8') === 'defect' && (p.knopf('Kabelschlagseil').props.onClick(), p.stand()) === 'ok', p.stand());
}
{
  const p = await pruefung('haken');
  p.tippe('openingMeasured', '28');
  check('Haken: erst gemessen, dann neu. „27“ ist nach der „2“ rot, danach wieder OK', p.tippe('openingNew', '27') === 'ok', p.stand());
  check('Haken: Neumaß 25 bleibt rot, gemessen 26 ist gut', p.tippe('openingNew', '25') === 'defect' && p.tippe('openingMeasured', '26') === 'ok', p.stand());
}
{
  const p = await pruefung('kette3');
  p.tippe('d1', '7,6');
  check('Nenndicke verbessert (10, dann 8): rot und wieder zurück', p.tippe('nominal', '10') === 'defect' && p.tippe('nominal', '8') === 'ok', p.stand());
}
{
  const p = await pruefung('kette');
  check('Punkt stand vorher auf „n. z.“: geht dorthin zurück, nicht auf OK', p.waehle('na') === 'na' && p.tippe('d1', '7') === 'defect' && p.tippe('d1', '7,6') === 'na', p.stand());
}

console.log('[3] Der Kunde hat entschieden: Es bleibt, wie es ist');
{
  const p = await pruefung('kette');
  check('selbst auf „Mangel“ gestellt, dann gute Messwerte: bleibt „Mangel“', p.waehle('defect') === 'defect' && p.tippe('d1', '7,9') === 'defect', p.stand());
  check('… auch wenn der Rechner zwischendurch rot war', p.tippe('d1', '7') === 'defect' && p.tippe('d1', '7,6') === 'defect', p.stand());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  check('Rechner rot, Kunde wählt „n. z.“: bleibt so, auch nach dem guten Messwert', p.waehle('na') === 'na' && p.tippe('d1', '7,1') === 'na' && p.tippe('d1', '7,6') === 'na', p.stand());
  p.tippe('d1', '7');
  await p.speichern();
  check('… beim Speichern mit rotem Rechner fragt die Seite trotzdem', p.dialog() === cfgText.redAskTitle && server.length === 0, p.dialog());
  await p.druecke('Trotzdem speichern');
  if (p.dialog()) await p.druecke('Ja, gesperrt');
  check('… und trägt den roten Mangel ein', maengel().length === 1 && maengel()[0].row.severity === 'red', maengel());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  check('Rechner rot, Kunde bestätigt „Mangel“ selbst: seine Wahl bleibt', p.waehle('defect') === 'defect' && p.tippe('d1', '7,6') === 'defect', p.stand());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  await p.mangel(() => p.rot().props.onClick());
  check('Mangel aus dem Rechner erfasst, dann guter Messwert: bleibt „Mangel“', p.tippe('d1', '7,6') === 'defect', p.stand());
  await p.druecke('Entfernen');
  check('… Mangel wieder entfernt: der Punkt geht zurück auf OK', p.stand() === 'ok', p.stand());
}
{
  const p = await pruefung('kette');
  p.waehle('defect', 'marking');
  await p.mangel(() => p.knopf('Mangel erfassen').props.onClick());
  check('ein Mangel zu einem anderen Punkt hält den Punkt des Rechners nicht fest', p.tippe('d1', '7') === 'defect' && p.tippe('d1', '7,6') === 'ok' && p.stand('marking') === 'defect', p.stand());
}

console.log('[4] Bleibt rot');
{
  const p = await pruefung('kette');
  check('„7“ fertig getippt und auf „6,8“ geändert: bleibt „Mangel“', p.tippe('d1', '7') === 'defect' && p.tippe('d1', '6,8') === 'defect', p.stand());
  await p.speichern();
  check('Speichern fragt nach dem Ablegekriterium', p.dialog() === cfgText.redAskTitle && server.length === 0, p.dialog());
  await p.druecke('Trotzdem speichern');
  if (p.dialog()) await p.druecke('Ja, gesperrt');
  check('„Trotzdem speichern“ trägt den roten Mangel ein', maengel().length === 1 && maengel()[0].row.severity === 'red' && geprueft()?.checklist?.chainWear === 'defect', server);
}

console.log('[5] Anderes Teil');
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  await p.oeffne('kette2');
  check('anderes Teil: Punkt steht auf OK, kein Messwert von vorher', p.stand() === 'ok' && p.feld('d1') === '' && p.feld('nominal') === '13', [p.stand(), p.feld('d1'), p.feld('nominal')]);
  check('anderes Teil: selbst auf „Mangel“ gestellt, gute Messwerte ändern nichts', p.waehle('defect') === 'defect' && p.tippe('d1', '13') === 'defect', p.stand());
}

console.log('[6] Angefangene Prüfung: Seite neu geladen, dann „Fortsetzen“');
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  await p.weg();
  const q = await pruefung('kette', { behalten: true });
  await q.druecke('Fortsetzen');
  check('mitten im Tippen neu geladen: „7“ und „Mangel“ sind wieder da', q.feld('d1') === '7' && q.stand() === 'defect', [q.feld('d1'), q.stand()]);
  check('… weitergetippt auf „7,6“: Punkt wieder OK', q.tippe('d1', '7,6') === 'ok', q.stand());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  p.waehle('defect');
  await p.weg();
  const q = await pruefung('kette', { behalten: true });
  await q.druecke('Fortsetzen');
  check('Kunde hatte „Mangel“ selbst bestätigt: bleibt auch nach dem Fortsetzen', q.tippe('d1', '7,6') === 'defect', q.stand());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  await p.weg();
  delete entwuerfe.get('kette').rechnerPunkt;
  const q = await pruefung('kette', { behalten: true });
  await q.druecke('Fortsetzen');
  check('Entwurf aus der Fassung davor (ohne Merker): bleibt vorsichtshalber „Mangel“', q.tippe('d1', '7,6') === 'defect', q.stand());
}
{
  const p = await pruefung('kette');
  p.tippe('d1', '7');
  await p.weg();
  const q = await pruefung('kette', { behalten: true });
  await q.druecke('Verwerfen und neu beginnen');
  check('„Verwerfen und neu beginnen“: alles frisch, der Rechner arbeitet wie am Anfang', q.stand() === 'ok' && q.feld('d1') === '' && q.tippe('d1', '7') === 'defect' && q.tippe('d1', '7,6') === 'ok', q.stand());
}
ende();
