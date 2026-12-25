// Ladefehler, letzte leichte Funde (25.12.2026): Was sich nicht laden lässt, wird genannt und fehlt nicht still.
//   [1] SchutzDex: Der Nachweis wird vollständig gedruckt oder gar nicht
//   [2] Listen: Fehlen Namen, steht ein Hinweis mit „Erneut versuchen“ da
//   [3] PrüfDex: Prüfungen ausgesonderter Geräte stehen mit Namen in der Liste, neue Prüfungen nur für Geräte in Betrieb
//   [4] Prüf-Apps: Die Seite eines Orts lädt alle Mängel, nicht nur die jüngsten 300
//   Aufruf: node tests/ladefehler-rest.test.mjs
import './i18n-quelle.mjs';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const wirft = async (fn) => {
  try {
    await fn();
    return '';
  } catch (e) {
    return String(e.message);
  }
};

console.log('\n[1] SchutzDex: Nachweise drucken');
{
  const N = await lade('src/schutzdex/nachweisPdf.ts');
  const sb = fakeClient({ completion: [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }] });
  check('alle da → in der gewünschten Reihenfolge', (await N.ladeNachweise(sb, ['n3', 'n1'])).map((z) => z.id).join() === 'n3,n1');
  const drei = await wirft(() => N.ladeNachweise(sb, ['n1', 'weg', 'n2']));
  check('einer fehlt → nichts gedruckt, mit Zahl', drei.startsWith('Von 3 Nachweisen ließ sich einer nicht laden, deshalb wurde nichts gedruckt.'), drei);
  check('der einzige fehlt → Fehler statt leerer Seite', (await wirft(() => N.ladeNachweise(sb, ['weg']))).startsWith('Dieser Nachweis ließ sich nicht laden.'));
  check('nichts gewählt → nichts zu tun', (await N.ladeNachweise(sb, [])).length === 0);
  const seite = quelle('src/schutzdex/pages/Completions.tsx');
  check('Druck holt Namen und Titel nach, wenn sie fehlen (scheitert das, wird nicht gedruckt)', seite.includes('baseState.data ?? stammdaten(),') && seite.includes('mitarbeiter: nameMap(stamm.members), unterweisungen: briefingTitleMap(stamm.briefings)'));
}

console.log('\n[2] Hinweis über der Liste');
{
  const teil = quelle('src/components/LadeHinweis.tsx');
  check('nur bei einem Fehler ohne geladene Daten, mit „Erneut versuchen“', /if \(!state\.error \|\| state\.data\) return null;/.test(teil) && /onClick=\{state\.reload\}/.test(teil));
  for (const [datei, zustand] of [
    ['src/schutzdex/pages/Completions.tsx', 'baseState'],
    ['src/schutzdex/pages/Assignments.tsx', 'baseState'],
    ['src/pruefdex/pages/Devices.tsx', 'custState'],
    ['src/pruefdex/pages/Inspections.tsx', 'devState'],
  ])
    check(`${datei}`, quelle(datei).includes(`<LadeHinweis state={${zustand}} text="`));
  const lz = quelle('src/pinndex/pages/Overview.tsx');
  check('Laufzettel: Arbeitszeiten und Probleme werden genannt, wenn sie fehlen', /\(zeitFehlt = true\), null/.test(lz) && /\(problemeFehlen = true\), \[\]/.test(lz) && /state\.data\?\.zeitFehlt \|\| state\.data\?\.problemeFehlen/.test(lz));
}

console.log('\n[3] PrüfDex: ausgesonderte Geräte');
{
  const A = await lade('src/pruefdex/api.ts');
  const sb = fakeClient({ device: [{ id: 'g1', name: 'Bohrer', retired: false }, { id: 'g2', name: 'Alte Säge', retired: true }] });
  check('Abfrage liefert ausgesonderte nur auf Wunsch', (await A.fetchDevices(sb)).length === 1 && (await A.fetchDevices(sb, { includeRetired: true })).length === 2);
  const p = quelle('src/pruefdex/pages/Inspections.tsx');
  check('Liste der Prüfungen kennt auch ausgesonderte Geräte', p.includes('fetchDevices(client, { includeRetired: true }), [client])'));
  check('… eine neue Prüfung gibt es nur für Geräte in Betrieb', p.includes("filter((d) => !d.retired || (editing !== 'new' && d.id === editing.device_id))"));
  const u = quelle('src/pruefdex/pages/Overview.tsx');
  check('Übersicht: Namen von allen, gezählt werden nur Geräte in Betrieb', u.includes('devices: alle.filter((d) => !d.retired), namen: nameMap(alle)') && !u.includes('nameMap(devices)'));
}

console.log('\n[4] Mängel am Ort');
for (const [app, seite] of [
  ['feuerdex', 'SiteDetail'], ['gurtdex', 'SiteDetail'], ['hebedex', 'SiteDetail'], ['leiterdex', 'SiteDetail'],
  ['toredex', 'SiteDetail'], ['spieldex', 'PlaygroundDetail'], ['geruestdex', 'SiteDetail'], ['regaldex', 'WarehouseDetail'],
]) {
  const s = quelle(`src/${app}/pages/${seite}.tsx`);
  check(`${app}: ohne Grenze`, /fetch(Defects|Damages)\(client, \{ \w+: id \}\)/.test(s) && !/fetch(Defects|Damages)\([^)]*limit/.test(s));
}

ende();
