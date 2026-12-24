// Startseite und Glocke: „Alles erledigt“ und „Nichts fällig“ nur über Apps, die wirklich geprüft wurden. Bis 24.12.2026 zählte
// jede angemeldete App mit, auch ohne Fristen-Prüfung (SchutzDex, TourDex …) und auch, wenn sie nicht geladen werden konnte.
// Dazu PrüfDex: nie geprüfte Geräte zählen als fällig, wie unter „Vor Ort“.   Aufruf:  node tests/startseite-entwarnung.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const { pruefeApp, entwarnung, lueckenSaetze, aufzaehlung } = await lade('src/duechecks/stand.ts');
const { pruefdexDue } = await lade('src/duechecks/pruefdex.ts');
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
steht('alle angemeldeten Apps geprüft → „Alles erledigt“ mit Namen', { geprueft: ['LeiterDex', 'PrüfDex'] }, true, 'Alles erledigt', ['Nichts fällig in LeiterDex und PrüfDex.']);
steht('eine App ohne Prüfung dabei → kein „Alles erledigt“, sie wird genannt', { geprueft: ['LeiterDex'], ohne: ['SchutzDex', 'TourDex'] }, true, 'Nichts fällig in LeiterDex', ['Nicht geprüft: SchutzDex und TourDex.']);
steht('keine App geprüft → kein Häkchen, keine Entwarnung', { ohne: ['SchutzDex'] }, false, 'Nicht geprüft: SchutzDex.', []);
steht('eine App nicht geladen → kein Häkchen', { geprueft: ['PrüfDex'], fehler: ['LeiterDex'] }, false, 'LeiterDex konnte nicht geladen werden', ['Bitte lade die Seite neu.', 'Nichts fällig in PrüfDex.']);
steht('nichts geladen → keine Entwarnung', { fehler: ['LeiterDex', 'PrüfDex'], ohne: ['TourDex'] }, false, 'LeiterDex und PrüfDex konnten nicht geladen werden', ['Bitte lade die Seite neu.', 'Nicht geprüft: TourDex.']);
for (let n = 0; n < 8; n++) {
  const e = entwarnung({ geprueft: n & 1 ? ['A'] : [], fehler: n & 2 ? ['B'] : [], ohne: n & 4 ? ['C'] : [] });
  check(`Häkchen nur mit geprüfter App und ohne Ausfall (${n})`, e.haken === (Boolean(n & 1) && !(n & 2)) && (e.titel === 'Alles erledigt') === (n === 1), e);
}
check('unter einer Liste mit Fälligkeiten: beide Lücken', J(lueckenSaetze({ fehler: ['LeiterDex'], ohne: ['TourDex'] })) === J(['LeiterDex konnte nicht geladen werden. Bitte lade die Seite neu.', 'Nicht geprüft: TourDex.']) && lueckenSaetze({ fehler: [], ohne: [] }).length === 0);
const cockpit = quelle('src/duechecks/DueCockpit.tsx');
check('Kasten bleibt weg, wenn keine angemeldete App eine Fristen-Prüfung hat', cockpit.includes('if (!signedInCount || mitFristen.length === 0) return null;'));
check('Kasten und Glocke nehmen beide dieselben Sätze', [cockpit, quelle('src/duechecks/DueBell.tsx')].every((t) => t.includes('entwarnung(liste)') && t.includes('lueckenSaetze(liste)') && !/Alles erledigt'|Nichts fällig\.'/.test(t)));

// ---- PrüfDex: nie geprüfte Geräte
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
  ],
};
/** Kleiner Nachbau der seitenweisen Abfrage */
const client = {
  from(t) {
    let von = 0;
    let bis = Infinity;
    const b = {
      select: () => b, order: () => b, limit: (n) => ((bis = von + n - 1), b), range: (x, y) => ((von = x), (bis = y), b),
      then: (ok, nein) => Promise.resolve({ data: tabellen[t].slice(von, bis + 1), error: null }).then(ok, nein),
    };
    return b;
  },
};
const pd = await pruefdexDue(client);
check('PrüfDex: überfällig, nie geprüft, bald fällig, in dieser Reihenfolge; geprüfte und ausgesonderte nicht', pd.count === 3 && J(pd.items.map((i) => i.id)) === J(['b', 'a', 'c']), pd);
check('PrüfDex: Text „noch nie geprüft“ mit Kunde, sonst mit Datum', pd.items[1]?.sublabel === 'Werkstatt Nord — noch nie geprüft' && /^Prüfung überfällig \(\d\d\.\d\d\.\d{4}\)$/.test(pd.items[0]?.sublabel), pd.items);
const uebersicht = quelle('src/pruefdex/pages/Overview.tsx');
check('PrüfDex-Übersicht: Kachel und Liste mit nie geprüften Geräten', uebersicht.includes('zu="geraete?faellig=none" name="Noch nie geprüft"') && uebersicht.includes('[...overdue, ...nie, ...soon]') && quelle('src/pruefdex/pages/Devices.tsx').includes("f === 'none'"));
ende();
