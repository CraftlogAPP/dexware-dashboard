// Startseite und Glocke: „Nichts fällig“ nur über Apps, die wirklich geprüft wurden, nie „Alles erledigt“ (gelesen werden nur Fristen). Bis 24.12.2026 zählte
// jede angemeldete App mit, auch ohne Fristen-Prüfung (SchutzDex, TourDex …) und auch, wenn sie nicht geladen werden konnte.
// Dazu PrüfDex: nie geprüfte Geräte zählen als fällig, wie unter „Vor Ort“, zuletzt nicht bestandene sofort. WinterDex zählt nur in der Saison.   Aufruf:  node tests/startseite-entwarnung.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const { pruefeApp, entwarnung, lueckenSaetze, aufzaehlung } = await lade('src/duechecks/stand.ts');
const { pruefdexDue } = await lade('src/duechecks/pruefdex.ts');
const { fristenPruefung, nameUngeprueft } = await lade('src/duechecks/adapters.ts');
const J = JSON.stringify;

// ---- eine App prüfen
const sitzung = (data, error = null) => ({ auth: { getSession: async () => ({ data: { session: data }, error }) } });
const lauf = async (client, adapter) => {
  const gemeldet = [];
  const r = await pruefeApp(client, adapter, (ja) => gemeldet.push(ja));
  return { ...r, gemeldet };
};
const zwei = { count: 2, items: [{ id: '1', label: 'a', route: '/' }, { id: '2', label: 'b', route: '/' }] };
const wirft = async () => {
  throw new Error('JWT expired');
};
const kommt = (name, r, stand, gemeldet, count = null) =>
  check(name, r.stand === stand && J(r.gemeldet) === J([gemeldet]) && (r.result?.count ?? null) === count, r);
kommt('angemeldet, Fristen gelesen → geprüft', await lauf(sitzung({}), async () => zwei), 'geprueft', true, 2);
kommt('angemeldet, App ohne Fristen-Prüfung → ohne', await lauf(sitzung({}), undefined), 'ohne', true);
kommt('angemeldet, Fristen lassen sich nicht laden → Fehler, weiter angemeldet', await lauf(sitzung({}), wirft), 'fehler', true);
kommt('nicht angemeldet → abgemeldet, keine Abfrage', await lauf(sitzung(null), wirft), 'abgemeldet', false);
kommt('Anmeldung abgelaufen → abgemeldet', await lauf(sitzung(null, { name: 'AuthApiError' }), wirft), 'abgemeldet', false);
kommt('kein Netz beim Erneuern der Anmeldung → Fehler statt still übersprungen', await lauf(sitzung(null, { name: 'AuthRetryableFetchError' }), async () => zwei), 'fehler', true);
kommt('kein Netz, App ohne Fristen-Prüfung → ohne', await lauf(sitzung(null, { name: 'AuthRetryableFetchError' }), undefined), 'ohne', true);
kommt('Anmeldung nicht lesbar → abgemeldet', await lauf({ auth: { getSession: wirft } }, wirft), 'abgemeldet', false);

// ---- was dasteht
check('Aufzählung', aufzaehlung([]) === '' && aufzaehlung(['A']) === 'A' && aufzaehlung(['A', 'B']) === 'A und B' && aufzaehlung(['A', 'B', 'C']) === 'A, B und C');
const steht = (name, liste, haken, titel, saetze) => {
  const e = entwarnung({ geprueft: [], fehler: [], ohne: [], ...liste });
  check(name, e.haken === haken && e.titel === titel && J(e.saetze) === J(saetze), e);
};
const nurFristen = (apps) => `Geprüft sind nur die Fristen in ${apps}. Offene Mängel stehen in der jeweiligen App.`;
steht('alle angemeldeten Apps geprüft → „Nichts fällig“, geprüfte Apps mit Namen', { geprueft: ['LeiterDex', 'PrüfDex'] }, true, 'Nichts fällig', [nurFristen('LeiterDex und PrüfDex')]);
steht('eine App ohne Prüfung dabei → sie wird genannt', { geprueft: ['LeiterDex'], ohne: ['SchutzDex', 'TourDex'] }, true, 'Nichts fällig', [nurFristen('LeiterDex'), 'Nicht geprüft: SchutzDex und TourDex.']);
steht('keine App geprüft → kein Häkchen, keine Entwarnung', { ohne: ['SchutzDex'] }, false, 'Nicht geprüft: SchutzDex.', []);
steht('eine App nicht geladen → kein Häkchen', { geprueft: ['PrüfDex'], fehler: ['LeiterDex'] }, false, 'LeiterDex konnte nicht geladen werden', ['Bitte lade die Seite neu.', 'Nichts fällig in PrüfDex.']);
steht('nichts geladen → keine Entwarnung', { fehler: ['LeiterDex', 'PrüfDex'], ohne: ['TourDex'] }, false, 'LeiterDex und PrüfDex konnten nicht geladen werden', ['Bitte lade die Seite neu.', 'Nicht geprüft: TourDex.']);
for (let n = 0; n < 8; n++) {
  const e = entwarnung({ geprueft: n & 1 ? ['A'] : [], fehler: n & 2 ? ['B'] : [], ohne: n & 4 ? ['C'] : [] });
  check(`Häkchen nur mit geprüfter App und ohne Ausfall (${n})`, e.haken === (Boolean(n & 1) && !(n & 2)) && (e.titel === 'Nichts fällig') === e.haken && !/Alles erledigt/.test(J(e)), e);
}
check('unter einer Liste mit Fälligkeiten: beide Lücken', J(lueckenSaetze({ fehler: ['LeiterDex'], ohne: ['TourDex'] })) === J(['LeiterDex konnte nicht geladen werden. Bitte lade die Seite neu.', 'Nicht geprüft: TourDex.']) && lueckenSaetze({ fehler: [], ohne: [] }).length === 0);
const cockpit = quelle('src/duechecks/DueCockpit.tsx');
check('Kasten bleibt weg, wenn keine angemeldete App eine Fristen-Prüfung hat', cockpit.includes('if (!signedInCount || mitFristen.length === 0) return null;'));
check('Kasten und Glocke nehmen beide dieselben Sätze', [cockpit, quelle('src/duechecks/DueBell.tsx')].every((t) => t.includes('entwarnung(liste)') && t.includes('lueckenSaetze(liste)') && !/Alles erledigt'|Nichts fällig\.'/.test(t)));

// ---- WinterDex wird nur von Oktober bis April gelesen
const am = (s) => new Date(s + 'T12:00:00');
check('WinterDex: 01.10. bis 30.04. geprüft, 01.05. bis 30.09. nicht', ['2026-10-01', '2026-12-24', '2027-04-30'].every((d) => fristenPruefung('winterdex', am(d))) && ['2027-05-01', '2027-07-15', '2027-09-30'].every((d) => !fristenPruefung('winterdex', am(d))));
check('andere Apps das ganze Jahr, SchutzDex nie', Boolean(fristenPruefung('leiterdex', am('2027-07-15'))) && !fristenPruefung('schutzdex', am('2026-12-24')));
kommt('WinterDex im Sommer → nicht geprüft', await lauf(sitzung({}), fristenPruefung('winterdex', am('2027-07-15'))), 'ohne', true);
check('… mit Grund: „Nicht geprüft: WinterDex (nur von Oktober bis April).“', lueckenSaetze({ fehler: [], ohne: [nameUngeprueft({ id: 'winterdex', name: 'WinterDex' })] })[0] === 'Nicht geprüft: WinterDex (nur von Oktober bis April).' && nameUngeprueft({ id: 'tourdex', name: 'TourDex' }) === 'TourDex');
const hook = quelle('src/duechecks/useDueChecks.ts');
check('Startseite fragt nur über fristenPruefung', !/ADAPTERS/.test(hook) && (hook.match(/fristenPruefung\(/g) ?? []).length === 2 && hook.includes('.map(nameUngeprueft)'));

// ---- PrüfDex: nie geprüfte und nicht bestandene Geräte
const tag = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const tabellen = {
  customer: [{ id: 'k', name: 'Werkstatt Nord' }],
  device: [
    { id: 'a', name: 'Bohrmaschine', next_due_date: null, customer_id: 'k', retired: false },
    { id: 'b', name: 'Kabeltrommel', next_due_date: tag(-5), customer_id: null, retired: false },
    { id: 'c', name: 'Lampe', next_due_date: tag(10), customer_id: null, retired: false },
    { id: 'd', name: 'Säge', next_due_date: tag(200), customer_id: null, retired: false },
    { id: 'e', name: 'Alt', next_due_date: null, customer_id: null, retired: true },
    { id: 'f', name: 'Heute durchgefallen', next_due_date: tag(0), customer_id: 'k', retired: false },
    { id: 'g', name: 'Repariert', next_due_date: tag(180), customer_id: null, retired: false },
    { id: 'h', name: 'Durchgefallen, Frist von Hand verschoben', next_due_date: tag(300), customer_id: null, retired: false },
    { id: 'i', name: 'Durchgefallen, storniert', next_due_date: tag(200), customer_id: null, retired: false },
    { id: 'j', name: 'Durchgefallen und ausgesondert', next_due_date: tag(-9), customer_id: null, retired: true },
  ],
  inspection: [
    { id: '1', device_id: 'f', inspected_at: tag(0), created_at: '2', result: 'failed', canceled: false },
    { id: '2', device_id: 'f', inspected_at: tag(-190), created_at: '1', result: 'passed', canceled: false },
    { id: '3', device_id: 'g', inspected_at: tag(-3), created_at: '1', result: 'failed', canceled: false },
    { id: '4', device_id: 'g', inspected_at: tag(-3), created_at: '2', result: 'passed', canceled: false },
    { id: '5', device_id: 'h', inspected_at: tag(-60), created_at: '1', result: 'failed', canceled: false },
    { id: '6', device_id: 'i', inspected_at: tag(-2), created_at: '2', result: 'failed', canceled: true },
    { id: '7', device_id: 'i', inspected_at: tag(-160), created_at: '1', result: 'passed', canceled: false },
    { id: '8', device_id: 'j', inspected_at: tag(-9), created_at: '1', result: 'failed', canceled: false },
    { id: '9', device_id: 'b', inspected_at: tag(-370), created_at: '1', result: 'passed', canceled: false },
  ],
};
/** Kleiner Nachbau der seitenweisen Abfrage */
const client = {
  from(t) {
    let von = 0;
    let bis = Infinity;
    const filter = [];
    const ordnung = [];
    const mit = (f) => (filter.push(f), b);
    const zeilen = () =>
      tabellen[t]
        .filter((z) => filter.every((f) => f(z)))
        .sort((x, y) => ordnung.map(([s, auf]) => (x[s] === y[s] ? 0 : (x[s] < y[s] ? -1 : 1) * (auf ? 1 : -1))).find((n) => n) ?? 0)
        .slice(von, bis + 1);
    const b = {
      select: () => b, order: (s, o) => (ordnung.push([s, o?.ascending !== false]), b),
      gte: (s, w) => mit((z) => z[s] >= w), lt: (s, w) => mit((z) => z[s] < w), eq: (s, w) => mit((z) => z[s] === w), in: (s, w) => mit((z) => w.includes(z[s])),
      limit: (n) => ((bis = von + n - 1), b), range: (x, y) => ((von = x), (bis = y), b),
      then: (ok, nein) => Promise.resolve({ data: zeilen(), error: null }).then(ok, nein),
    };
    return b;
  },
};
const pd = await pruefdexDue(client);
check('PrüfDex: nicht bestanden, überfällig, nie geprüft, bald fällig, in dieser Reihenfolge; geprüfte und ausgesonderte nicht', pd.count === 5 && J(pd.items.map((i) => i.id)) === J(['f', 'h', 'b', 'a', 'c']), pd);
check('PrüfDex: nicht bestanden zählt sofort, auch mit verschobener Frist; nach bestandener Nachprüfung am selben Tag und bei Storno nicht', pd.items[0]?.sublabel === 'Werkstatt Nord — nicht bestanden, Nachprüfung nötig' && !pd.items.some((i) => ['g', 'i', 'j'].includes(i.id)), pd.items);
check('PrüfDex: Text „noch nie geprüft“ mit Kunde, sonst mit Datum', pd.items[3]?.sublabel === 'Werkstatt Nord — noch nie geprüft' && /^Prüfung überfällig \(\d\d\.\d\d\.\d{4}\)$/.test(pd.items[2]?.sublabel), pd.items);
const uebersicht = quelle('src/pruefdex/pages/Overview.tsx');
check('PrüfDex-Übersicht: Kachel und Liste mit nicht bestandenen und nie geprüften Geräten', uebersicht.includes('zu="geraete?faellig=failed" name="Nicht bestanden"') && uebersicht.includes('zu="geraete?faellig=none" name="Noch nie geprüft"') && uebersicht.includes('[...failed, ...overdue, ...nie, ...soon]') && quelle('src/pruefdex/pages/Devices.tsx').includes("f === 'none'"));
ende();
