// Startseite und Glocke nennen auch Teile, die trotz laufender Frist neu zu prüfen sind (24.12.2026): Bei der letzten Prüfung stand ein
// Punkt auf „Mangel“, erfasst wurde er nie. Die Übersicht der App nennt sie unter „Neu zu prüfen“ (pruefen/ohneEintrag.ts), die
// Startseite sagte trotzdem „Nichts fällig“.   Aufruf:  node tests/startseite-neu-zu-pruefen.test.mjs
import { check, ende, fakeClient, lade } from './q-helfer.mjs';

const { ADAPTERS } = await lade('src/duechecks/adapters.ts');
const J = JSON.stringify;
const tag = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const ROT = { a: 'ok', b: 'defect' };
const APPS = ['leiterdex', 'toredex', 'feuerdex', 'gurtdex', 'hebedex', 'geruestdex', 'regaldex', 'spieldex'];

for (const app of APPS) {
  const cfg = (await lade(`src/${app}/vorOrt.ts`))[`${app.toUpperCase()}_VOR_ORT`];
  const api = await lade(`src/${app}/api.ts`);
  const orte = cfg.mode === 'site';
  const siteFk = cfg.cols.siteFk ?? 'site_id';
  const teilFk = orte ? siteFk : cfg.cols.unitFk;
  const arten = cfg.kinds.map((k) => k.id);
  const schwach = arten.find((k) => k !== cfg.dueKind);
  /** t1 bis t3 in Betrieb, t4 ausgesondert bzw. Ort nicht aktiv; jede Prüfung: { id, teil, art, vor (Tage), liste, storno } */
  const server = (pruefungen, maengel = []) =>
    fakeClient({
      org: [{ id: 'o', land: 'DE' }],
      [cfg.tables.site]: orte ? ['t1', 't2', 't3', 't4'].map((id) => ({ id, name: `Ort ${id}`, active: id !== 't4' })) : [{ id: 's1', name: 'Halle 1', active: true }],
      ...(orte ? {} : { [cfg.tables.unit]: ['t1', 't2', 't3', 't4'].map((id) => ({ id, site_id: 's1', name: `Teil ${id}`, kind: 'sling', created_at: tag(900), retired: id === 't4' })) }),
      inspection: [...pruefungen].sort((a, b) => a.vor - b.vor).map((p) => ({
        id: p.id, [siteFk]: orte ? p.teil : 's1', [teilFk]: p.teil, type: p.art ?? cfg.dueKind, started_at: tag(p.vor), canceled: p.storno === true, checklist: p.liste ?? { a: 'ok' },
      })),
      [cfg.tables.defect]: maengel.map((m, i) => ({ id: `m${i}`, inspection_id: m.zu, status: m.behoben ? 'resolved' : 'open' })),
    });
  // alles frisch geprüft, damit keine Frist abgelaufen ist
  const frisch = ['t1', 't2', 't3'].flatMap((teil) => arten.map((art) => ({ id: `${teil}-${art}`, teil, art, vor: 0.4 })));
  const mit = (...eigene) => [...frisch.filter((f) => !eigene.some((e) => e.teil === f.teil)), ...eigene];
  const rot = (extra) => ({ id: 'p1', teil: 't1', vor: 0.5, liste: ROT, ...extra });
  const rest = arten.filter((a) => a !== cfg.dueKind).map((art) => ({ id: `t1-${art}`, teil: 't1', art, vor: 0.3 }));
  const faelle = [
    ['alles geprüft → nichts', '', mit()],
    ['Mangel nie erfasst → neu zu prüfen, leichtere Prüfungen danach heben es nicht auf', 't1', mit(rot(), ...rest)],
    ['Mangel erfasst → nur in der App', '', mit(rot(), ...rest), [{ zu: 'p1' }]],
    ['Mangel erfasst und behoben', '', mit(rot(), ...rest), [{ zu: 'p1', behoben: true }]],
    ['Prüfung storniert', '', mit(rot({ storno: true }), { id: 'p0', teil: 't1', vor: 0.6 }, ...rest)],
    ['neuere gründliche Prüfung hebt es auf', '', mit(rot(), { id: 'p2', teil: 't1', vor: 0.2 }, ...rest)],
    ['leichte Prüfung mit nie erfasstem Mangel, danach keine gründliche', 't1', mit({ id: 'g', teil: 't1', vor: 0.6 }, rot({ art: schwach }), ...rest.filter((r) => r.art !== schwach))],
    ['ausgesondert bzw. Ort nicht aktiv → nicht', '', mit(rot({ teil: 't4' }))],
  ];
  const falsch = [];
  for (const [name, soll, ...daten] of faelle) {
    const sb = server(...daten);
    const r = await ADAPTERS[app](sb);
    const neu = r.items.filter((i) => i.id.endsWith(':neu')).map((i) => i.id.split(':')[0]).join(' ');
    // dieselbe Antwort wie die Übersicht der App (dort ohne Blick auf ausgesonderte Teile)
    const uebersicht = [...new Set((await api.fetchInspectionMeta(server(...daten))).filter((m) => m.ohneEintrag).map((m) => m[teilFk]))].filter((t) => t !== 't4').join(' ');
    if (neu !== soll || uebersicht !== soll || r.count !== (soll ? 1 : 0) || r.items.length !== r.count) falsch.push([name, { neu, uebersicht, soll, r }]);
  }
  check(`${app}: ${faelle.length} Fälle, Startseite = Übersicht der App`, falsch.length === 0, falsch[0]);

  const eins = (await ADAPTERS[app](server(mit(rot(), ...rest)))).items[0];
  const wort = app === 'regaldex' ? 'Schaden' : app === 'geruestdex' ? cfg.labels.defect?.one ?? 'Mangel' : 'Mangel';
  check(`${app}: Text und Ziel`, eins?.sublabel === `${orte ? '' : 'Halle 1 — '}${wort} offen, neu zu prüfen` && eins.route === `/app/${app}`, eins);

  const alt = await ADAPTERS[app](server([rot({ vor: 2000 })]));
  check(`${app}: neu zu prüfende Teile stehen vor den Fristen, gezählt wird beides`, alt.items[0]?.id === 't1:neu' && alt.items.length > 1 && alt.count === alt.items.length, alt);

  if (app === 'geruestdex') {
    const S = { site: [{ id: 't1', name: 'Ort t1', active: true }, { id: 't4', name: 'Fertig', active: false }], org: [], damage: [] };
    const insp = [...rest.map((r) => ({ ...r, vor: 0 })), { id: 'fach', teil: 't1', vor: 5 }, { id: 'fach4', teil: 't4', vor: 5 }].map((p) => ({ id: p.id, site_id: p.teil, type: p.art ?? cfg.dueKind, started_at: tag(p.vor), canceled: false, checklist: { a: 'ok' } }));
    const lauf = async (scaffold) => (await ADAPTERS[app](fakeClient({ ...structuredClone(S), inspection: insp, scaffold }))).items.map((i) => `${i.id} ${i.sublabel}`).join(' | ');
    const g = (id, vor, extra) => ({ id, site_id: 't1', retired: false, created_at: tag(vor), ...extra });
    const daten = await Promise.all([[g('a', 40)], [g('a', 40), g('b', 1), g('c', 2)], [g('a', 40), g('b', 1, { retired: true })], [g('a', 5)], [g('b', 1, { site_id: 't4' })]].map(lauf));
    check('geruestdex: Gerüst nach der letzten Fachprüfung angelegt → „Neues Gerüst, noch zu prüfen“, einmal je Baustelle', J(daten) === J(['', 't1:neues-geruest Neues Gerüst, noch zu prüfen', '', '', '']), daten);
  }

  // Checklisten nur für die jüngste Prüfung je Teil und Art, Fehler beim Laden = keine Entwarnung
  const viele = server([...mit(), ...Array.from({ length: 40 }, (_, i) => ({ id: `alt${i}`, teil: 't2', art: schwach, vor: 1 + i, liste: ROT }))]);
  const echt = viele.from.bind(viele);
  const gefragt = [];
  const beobachtet = (kaputt) => ({
    ...viele,
    from(t) {
      const b = echt(t);
      const select = b.select;
      b.select = (cols, o) => {
        if (t !== 'inspection' || cols !== 'id, checklist') return select(cols, o);
        if (kaputt) return { in: async () => ({ data: null, error: { message: 'kein Netz' } }) };
        const inn = b.in;
        b.in = (c, l) => (gefragt.push(...l), inn(c, l));
        return select(cols, o);
      };
      return b;
    },
  });
  const ruhig = await ADAPTERS[app](beobachtet(false));
  const fehler = await ADAPTERS[app](beobachtet(true)).then(() => 'still', (e) => e.message);
  check(`${app}: Checklisten nur zur jüngsten Prüfung, Ladefehler wird gemeldet`, ruhig.count === 0 && gefragt.length === 3 * arten.length && !gefragt.some((id) => id.startsWith('alt')) && fehler === 'kein Netz', J({ gefragt, fehler, ruhig }));
}
ende();
