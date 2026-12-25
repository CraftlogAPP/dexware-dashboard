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
check('„Zurück“ im Fenster bricht ab, feste Kennung je Mangel', dialog.includes("if (!antwort) throw new Error('Noch nicht gespeichert.');") && dialog.includes('onClick={() => antwort(null)}') && dialog.includes('id: mangelIdFuer(a.versuch.id, m.id)'));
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
  try { await api[add](mitFehler('23505'), 'org1', 'u1', eingabe); } catch (e) { fehler = e; }
  check(`${a}: Mängel zur Prüfung, „gibt es schon“ (23505) gilt beim zweiten Versuch als gespeichert`, fehler === null, fehler?.message);
  const code = async (f) => f().then(() => null, (e) => e.code);
  check(`${a}: einzelner Mangel und Prüfung geben 23505 weiter, einmalAnlegen vergleicht dann den Inhalt`,
    (await code(() => api[add.slice(0, -1)](mitFehler('23505'), 'org1', 'u1', eingabe[0]))) === '23505' &&
    (await code(() => api.addInspection(mitFehler('23505'), 'org1', 'u1', { id: PRUEFUNG, checklist: {} }))) === '23505');
  fehler = null;
  try { await api[add](mitFehler('42501'), 'org1', 'u1', eingabe); } catch (e) { fehler = e; }
  check(`${a}: jede andere Ablehnung wird gemeldet`, fehler !== null);
}

console.log('\nAblauf über mehrere Versuche (Spielplatz)');
{
  const { bueroSpeichern, neuerStand } = await lade('src/pruefen/bueroSpeichern.ts');
  const { neuerVersuch } = await lade('src/lib/einmal.ts');
  const { DbFehler } = await lade('src/lib/orgApi.ts');
  const cfg = (await lade('src/spieldex/vorOrt.ts')).SPIELDEX_VOR_ORT;
  const PUNKTE = ['schaukel', 'rutsche', 'zaun'];
  /** Ein geöffnetes Formular. `stoerung` je Senden: 'gut' · 'weg' = kam nicht an · 'verloren' = angekommen, Antwort weg */
  const formular = () => {
    const sb = fakeClient({ inspection: [], defect: [] });
    const versuch = neuerVersuch();
    const v = neuerStand(versuch.id);
    const f = { sb, versuch, stoerung: [], gefragt: 0, vorPruefung: null };
    const senden = async (tabelle, zeilen) => {
      const was = f.stoerung.shift() ?? 'gut';
      if (was !== 'weg') {
        const da = sb.tabellen[tabelle];
        if (tabelle === 'inspection' && da.some((z) => z.id === zeilen[0].id)) throw new DbFehler('schon da', null, 'duplicate key', '23505');
        for (const z of zeilen) if (!da.some((x) => x.id === z.id)) da.push(z);
      }
      if (was !== 'gut') throw new DbFehler('Keine Verbindung', 'netz', 'Failed to fetch');
    };
    f.speichern = (maengel, notiz = '', { zurueck = false } = {}) => {
      const eingabe = { notiz, ...Object.fromEntries(PUNKTE.map((p) => [p, maengel.includes(p) ? 'defect' : 'ok'])) };
      return bueroSpeichern(sb, cfg, v, {
        versuch,
        eingabe,
        punkte: maengel.map((id) => ({ id, label: id })),
        pruefung: async (id) => {
          await f.vorPruefung?.(id);
          await senden('inspection', [{ id, notiz }]);
        },
        maengel: (inspection_id, liste) => senden('defect', liste.map((m) => ({ id: m.id, inspection_id, title: m.title, notiz }))),
      }, async () => {
        f.gefragt++;
        if (zurueck) throw new Error('Noch nicht gespeichert.');
        return maengel.map((id) => ({ id: mangelIdFuer(versuch.id, id), title: id, description: null, severity: cfg.defaultSeverity, blocked: false, einheit: null }));
      }).then(() => null, (e) => e.message);
    };
    f.titel = () => sb.tabellen.defect.map((m) => m.title).join();
    f.pruefungen = () => sb.tabellen.inspection.length;
    return f;
  };
  let f = formular();
  check('alles gut: Prüfung und Mängel da', (await f.speichern(['schaukel', 'zaun'])) === null && f.pruefungen() === 1 && f.titel() === 'schaukel,zaun', f.sb.tabellen);

  f = formular();
  check('„Zurück“ beim Einstufen: nichts gespeichert', /Noch nicht gespeichert/.test(await f.speichern(['schaukel'], '', { zurueck: true })) && f.pruefungen() === 0 && f.titel() === '');

  f = formular();
  f.stoerung = ['gut', 'weg'];
  check('Mängel scheitern am Netz: Die Seite sagt es', /ist gespeichert, der Mangel noch nicht/.test(await f.speichern(['schaukel'])) && f.pruefungen() === 1 && f.titel() === '');
  check('… noch einmal, nichts geändert: Mangel da, keine zweite Frage, Erfolg', (await f.speichern(['schaukel'])) === null && f.gefragt === 1 && f.pruefungen() === 1 && f.titel() === 'schaukel');

  f = formular();
  f.stoerung = ['gut', 'weg'];
  await f.speichern(['schaukel'], 'alt');
  const satz = await f.speichern(['schaukel', 'zaun'], 'neu');
  check('… dazwischen ein weiterer Punkt auf „Mangel“: der alte Mangel ist da, die Seite sagt, dass die Änderung fehlt', /erster Versuch ist schon gespeichert/.test(satz ?? '') && f.titel() === 'schaukel', [satz, f.titel()]);
  check('… der nachgeholte Mangel trägt die Angaben der gespeicherten Prüfung', f.sb.tabellen.defect[0].notiz === 'alt' && f.sb.tabellen.inspection[0].notiz === 'alt', f.sb.tabellen);
  check('… auch beim dritten Tippen kein stiller Erfolg und nichts doppelt', /erster Versuch/.test((await f.speichern(['schaukel', 'zaun'], 'neu')) ?? '') && f.titel() === 'schaukel');
  check('… Änderung zurückgenommen: gespeichert', (await f.speichern(['schaukel'], 'alt')) === null);

  f = formular();
  f.stoerung = ['gut', 'weg'];
  await f.speichern(['schaukel']);
  f.stoerung = ['weg'];
  check('Mängel scheitern zweimal: weiter „noch nicht“, auch wenn etwas geändert ist', /noch nicht\. Bitte/.test(await f.speichern(['schaukel', 'zaun'])) && f.titel() === '');
  check('… danach kommt der alte Mangel an, und der Satz zur Änderung', /erster Versuch/.test((await f.speichern(['schaukel', 'zaun'])) ?? '') && f.titel() === 'schaukel');

  f = formular();
  f.stoerung = ['verloren'];
  await f.speichern(['schaukel'], 'alt');
  check('Antwort zur Prüfung verloren, nichts geändert: eine Prüfung, Mangel da', (await f.speichern(['schaukel'], 'alt')) === null && f.pruefungen() === 1 && f.titel() === 'schaukel');

  f = formular();
  f.stoerung = ['verloren'];
  await f.speichern(['schaukel'], 'alt');
  check('… geändert: die Mängel des ersten Stands, dazu der Satz', /erster Versuch/.test((await f.speichern(['zaun'], 'neu')) ?? '') && f.pruefungen() === 1 && f.titel() === 'schaukel' && f.sb.tabellen.defect[0].notiz === 'alt', f.sb.tabellen);

  f = formular();
  f.stoerung = ['weg'];
  await f.speichern(['schaukel'], 'alt');
  f.vorPruefung = (id) => void f.sb.tabellen.inspection.push({ id, notiz: 'alt' }); // der erste kommt erst jetzt an
  check('der erste Versuch überholt den zweiten: ebenso der erste Stand mit seinen Mängeln', /erster Versuch/.test((await f.speichern(['zaun'], 'neu')) ?? '') && f.pruefungen() === 1 && f.titel() === 'schaukel', f.sb.tabellen);
}
ende();
