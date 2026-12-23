// LeiterDex: Die Fälligkeiten auf der Startseite rechnen mit der Frist des Betriebs (org.expert_interval_days) — wie die App und
// „Vor Ort“. Bis 23.12.2026 waren es dort fest 365 Tage. Auch das Zeitfenster der geladenen Prüfungen wächst mit.
//   Aufruf:  node tests/leiterdex-faelligkeit-frist.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const { leiterdexDue } = await lade('src/duechecks/leiterdex.ts');
const { leiterFristTage, LEITERDEX_VOR_ORT } = await lade('src/leiterdex/vorOrt.ts');
const vor = (tage) => new Date(Date.now() - tage * 86400000).toISOString();

/** Kleiner Nachbau der Abfragen MIT Sortierung, Grenze und Seiten (loadAll liest seitenweise bis zur leeren Seite) */
function client(tabellen, merker = {}) {
  return {
    from(tabelle) {
      const filter = [];
      const ordnung = [];
      let von = 0;
      let bis = Infinity;
      let eins = false;
      const b = {
        select: () => b,
        eq: (c, v) => (filter.push((z) => z[c] === v), b),
        in: (c, l) => (filter.push((z) => l.includes(z[c])), b),
        gte: (c, v) => ((merker.seit ??= v), filter.push((z) => z[c] >= v), b),
        lt: (c, v) => (filter.push((z) => z[c] < v), b),
        order: (c, o = {}) => (ordnung.push([c, o.ascending !== false]), b),
        limit: (n) => ((bis = von + n - 1), b),
        range: (a, e) => ((von = a), (bis = e), b),
        maybeSingle: () => ((eins = true), b),
        then(ok, nein) {
          try {
            const z = tabellen[tabelle].filter((x) => filter.every((f) => f(x)));
            z.sort((x, y) => { for (const [c, auf] of ordnung) if (x[c] !== y[c]) return (x[c] < y[c] ? -1 : 1) * (auf ? 1 : -1); return 0; });
            const teil = structuredClone(z.slice(von, bis + 1));
            ok({ data: eins ? teil[0] ?? null : teil, error: null });
          } catch (e) { nein(e); }
        },
      };
      return b;
    },
  };
}

/** Vier Leitern: regelmäßige Prüfung vor 100, 200, 400 und 800 Tagen, Sichtkontrolle gestern (nie fällig); eine ausgesondert */
const daten = (org) => ({
  org,
  site: [{ id: 's1', name: 'Halle', active: true }, { id: 's2', name: 'Alt', active: false }],
  ladder: [
    ...[100, 200, 400, 800].map((t) => ({ id: `l${t}`, site_id: 's1', name: `Leiter ${t}`, retired: false })),
    { id: 'weg', site_id: 's1', name: 'Ausgesondert', retired: true },
    { id: 'zu', site_id: 's2', name: 'Standort zu', retired: false },
  ],
  inspection: [100, 200, 400, 800].flatMap((t) => [
    { id: `e${t}`, ladder_id: `l${t}`, type: 'expert', started_at: vor(t), canceled: false },
    { id: `v${t}`, ladder_id: `l${t}`, type: 'visual', started_at: vor(1), canceled: false },
  ]),
});
const faellig = async (org) => (await leiterdexDue(client(daten(org)))).items.map((i) => i.id.replace(/:expert$/, '')).sort().join(',');

check('180 Tage: 200, 400 und 800 Tage alte Prüfungen sind fällig', (await faellig([{ expert_interval_days: 180 }])) === 'l200,l400,l800', await faellig([{ expert_interval_days: 180 }]));
check('365 Tage: 400 und 800', (await faellig([{ expert_interval_days: 365 }])) === 'l400,l800');
check('730 Tage: nur 800 (400 Tage alte Prüfung wird gefunden, nicht „noch nie geprüft“)', (await faellig([{ expert_interval_days: 730 }])) === 'l800');
for (const [was, org] of [
  ['0', [{ expert_interval_days: 0 }]],
  ['-5', [{ expert_interval_days: -5 }]],
  ['4000', [{ expert_interval_days: 4000 }]],
  ['12,5', [{ expert_interval_days: 12.5 }]],
  ['Text', [{ expert_interval_days: 'abc' }]],
  ['null', [{ expert_interval_days: null }]],
  ['Spalte fehlt', [{}]],
  ['kein Betrieb', []],
]) check(`ungültig (${was}) → Standard 365`, (await faellig(org)) === 'l400,l800', await faellig(org));

const nie = daten([{ expert_interval_days: 730 }]);
nie.inspection = nie.inspection.filter((i) => i.id !== 'e100');
const r = await leiterdexDue(client(nie));
check('ohne regelmäßige Prüfung steht „noch nie geprüft“ ganz oben', r.items[0].id === 'l100:expert' && /noch nie geprüft/.test(r.items[0].sublabel), r.items[0]);

// Das Fenster der geladenen Prüfungen: längste Frist + 31 Tage
for (const [frist, fenster] of [[180, 211], [365, 396], [730, 761]]) {
  const m = {};
  await leiterdexDue(client(daten([{ expert_interval_days: frist }]), m));
  const tage = Math.round((Date.now() - Date.parse(m.seit)) / 86400000);
  check(`Frist ${frist}: Prüfungen der letzten ${fenster} Tage werden geladen`, tage === fenster, tage);
}

// Eine Regel, nicht zwei
check('„Vor Ort“ nutzt dieselbe Funktion', LEITERDEX_VOR_ORT.dueIntervalDays === leiterFristTage);
const q = quelle('src/duechecks/leiterdex.ts');
check('Zeitfenster und Fälligkeit nehmen beide die Frist des Betriebs', /loadDueMeta\(sb, 'ladder_id', units\.map\(\(u\) => u\.id\), intervals\)/.test(q) && /buildIntervalDue\(\s*units,\s*meta,\s*intervals,/.test(q));
ende();
