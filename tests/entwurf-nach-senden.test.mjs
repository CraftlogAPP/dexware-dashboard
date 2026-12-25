// Angefangene Erfassung „Vor Ort“: Schließt der Browser die Seite beim Senden (am Handy normal), lag der fertige Eintrag in der
// Warteschlange und sein Entwurf noch daneben, beide mit derselben Kennung. „Fortsetzen“ gab dem nächsten Einsatz diese Kennung, der
// Server sagte „gibt es schon“, die Seite „gespeichert“, und der zweite Einsatz fehlte.
// Echt laufen Speicher und Senden von WinterDex (Einsatz, Fahrt), den acht Prüf-Apps, PrüfDex und KfzDex; nachgestellt sind der
// Gerätespeicher (IndexedDB, localStorage) und der Server.
//   Aufruf:  node tests/entwurf-nach-senden.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

// ---- Gerätespeicher: Schritte laufen in der Reihenfolge ihres Beginns, jeder ganz oder gar nicht --------------------------------
const GERAET = { dbs: new Map(), voll: false };
globalThis.IDBKeyRange = { bound: (von, bis) => ({ von, bis }) };
globalThis.indexedDB = {
  open(name) {
    const neu = !GERAET.dbs.has(name);
    if (neu) GERAET.dbs.set(name, new Map());
    let reihe = Promise.resolve();
    const db = {
      createObjectStore() {},
      close() {},
      transaction() {
        const schritte = [];
        const tx = {
          error: null,
          objectStore: () => {
            const stelle = (tun) => {
              const req = { result: undefined };
              schritte.push((m) => (req.result = tun(m)));
              return req;
            };
            const im = (r) => ([k]) => k >= r.von && k <= r.bis;
            return {
              put: (x) => {
                const kopie = structuredClone(x); // wirft wie der Browser sofort, wenn sich etwas nicht speichern lässt
                return stelle((m) => {
                  if (GERAET.voll) throw new Error('QuotaExceededError');
                  m.set(x.key, kopie);
                });
              },
              delete: (k) => stelle((m) => void m.delete(k)),
              get: (k) => stelle((m) => structuredClone(m.get(k))),
              getAll: (r) => stelle((m) => [...m].filter(im(r)).map(([, v]) => structuredClone(v))),
              getAllKeys: (r) => stelle((m) => [...m].filter(im(r)).map(([k]) => k)),
            };
          },
        };
        reihe = reihe.then(() => new Promise((weiter) => setTimeout(() => {
          const stand = new Map(GERAET.dbs.get(name));
          try {
            schritte.forEach((s) => s(stand));
            GERAET.dbs.set(name, stand);
            tx.oncomplete?.();
          } catch (e) {
            tx.error = e;
            tx.onabort?.();
          }
          weiter();
        }, 1)));
        return tx;
      },
    };
    const req = { result: db };
    setTimeout(() => {
      if (neu) req.onupgradeneeded?.();
      req.onsuccess?.();
    }, 0);
    return req;
  },
};
const ls = new Map();
globalThis.localStorage = {
  getItem: (k) => ls.get(k) ?? null,
  setItem: (k, v) => {
    if (GERAET.voll) throw new Error('QuotaExceededError');
    ls.set(k, String(v));
  },
  removeItem: (k) => void ls.delete(k),
};
const aufGeraet = () => [...GERAET.dbs.values()].flatMap((m) => [...m.keys()]);
const NIE = new Promise(() => {});
const pause = (ms = 25) => new Promise((r) => setTimeout(r, ms));

const store = await lade('src/winterdex/einsatz/store.ts');
const send = await lade('src/winterdex/einsatz/send.ts');
const runs = await lade('src/winterdex/aussendienst/runStore.ts');
const pStore = await lade('src/pruefen/store.ts');
const pSend = await lade('src/pruefen/send.ts');
const { LEITERDEX_VOR_ORT } = await lade('src/leiterdex/vorOrt.ts');
const { mangelIdFuer } = await lade('src/pruefen/rows.ts');
const pd = await lade('src/pruefdex/vorOrt/queue.ts');

const zeit = '2026-12-25T06:00:00.000Z';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Vier Erfassungen, gleicher Ablauf. `da`: Kennungen, die der Server schon hat */
const ARTEN = {
  'WinterDex Einsatz': {
    entwurf: (n) => store.saveDraft({ key: store.draftKey('u', 'p'), kind: 'draft', userId: 'u', propertyId: 'p', opId: id(n), openedAt: zeit, start: null, weather: null, form: {}, photos: ['data:image/jpeg;base64,AA=='], updatedAt: zeit }),
    offen: (be) => send.offenerEntwurf(be, 'u', 'p').then((d) => d?.opId ?? null),
    senden: (be, n) => send.submit(be, { key: store.pendingKey(id(n)), kind: 'pending', userId: 'u', propertyName: 'Rathaus', row: { id: id(n), org_id: 'o', property_id: 'p', started_at: zeit, notes: null }, photos: [] }, store.draftKey('u', 'p')),
    be: (haengt, da) => ({ insertOperation: () => (haengt ? NIE : Promise.resolve()), schonDa: async (t, x) => t === 'operation' && da.includes(x) }),
    schluessel: [() => store.draftKey('u', 'p'), (n) => store.pendingKey(id(n))],
  },
  'WinterDex Fahrt': {
    entwurf: (n) => runs.saveActiveRun({ userId: 'u', id: id(n), mode: 'run', routeId: null, routeName: null, plan: null, startedAt: zeit, stoppedAt: zeit, track: [], gaps: [], lengthM: 0, weather: null, form: null, photos: [] }),
    offen: (be) => runs.offeneAufzeichnung(be, 'u').then((d) => d?.id ?? null),
    senden: (be, n) => runs.submitRun(be, { userId: 'u', routeName: null, row: { id: id(n), org_id: 'o', started_at: zeit, track: [], notes: null }, photos: [] }),
    be: (haengt, da) => ({ insertRun: () => (haengt ? NIE : Promise.resolve()), schonDa: async (t, x) => t === 'route_run' && da.includes(x) }),
    schluessel: [() => 'run-active:u', (n) => `run-pending:${id(n)}`],
  },
  'Prüf-Apps': {
    entwurf: (n) => pStore.saveDraft({ key: pStore.draftKey('leiterdex', 'u', 'e'), kind: 'draft', app: 'leiterdex', userId: 'u', siteId: 's', unitId: 'e', inspectionId: id(n), openedAt: zeit, start: null, form: { checklist: { a: 'ok' } }, photos: [], defects: [], editing: null, updatedAt: zeit }),
    offen: (be) => pSend.offenerEntwurf(be, 'leiterdex', 'u', 'e').then((d) => d?.inspectionId ?? null),
    senden: (be, n) => pSend.submit(be, LEITERDEX_VOR_ORT, { key: pStore.pendingKey('leiterdex', id(n)), kind: 'pending', app: 'leiterdex', userId: 'u', siteName: 'S', unitName: 'L', inspection: { id: id(n), org_id: 'o', started_at: zeit }, photos: [], defects: [], sent: { inspection: false, defects: [] } }, pStore.draftKey('leiterdex', 'u', 'e')),
    be: (haengt, da) => ({ insertInspection: () => (haengt ? NIE : Promise.resolve({ signatureDropped: false })), schonDa: async (x) => da.includes(x) }),
    schluessel: [() => pStore.draftKey('leiterdex', 'u', 'e'), (n) => pStore.pendingKey('leiterdex', id(n))],
  },
  PrüfDex: {
    entwurf: (n) => pd.saveDraft({ userId: 'u', deviceId: 'g', inspectionId: id(n), openedAt: zeit, day: '2026-12-25', start: null, form: {}, photos: [], updatedAt: zeit }),
    offen: (be) => pd.offenerEntwurf(be, 'u', 'g').then((d) => d?.inspectionId ?? null),
    senden: (be, n) => pd.submit(be, { key: pd.pendingKey('u', id(n)), userId: 'u', deviceName: 'G', customerName: '', inspection: { id: id(n), org_id: 'o', device_id: 'g' }, photos: [], createdAt: zeit }),
    be: (haengt, da) => ({ insertInspection: () => (haengt ? NIE : Promise.resolve({ signatureDropped: false, gpsDropped: false })), schonDa: async (x) => da.includes(x) }),
    schluessel: [() => 'pruefdex:entwurf:u:g', (n) => pd.pendingKey('u', id(n))],
  },
};

let n = 0;
for (const [name, a] of Object.entries(ARTEN)) {
  console.log(`\n[${name}]`);
  const [entwurf, wartend] = a.schluessel;
  const leer = () => {
    GERAET.voll = false;
    for (const k of GERAET.dbs.keys()) GERAET.dbs.set(k, new Map());
  };

  leer();
  await a.entwurf(++n);
  check('Ausgangslage: der Entwurf liegt auf dem Gerät und wird angeboten', aufGeraet().includes(entwurf()) && (await a.offen(a.be(false, []))) === id(n), aufGeraet());
  void a.senden(a.be(true, []), n);
  await pause();
  check('Seite beim Senden geschlossen: eingereiht, der Entwurf ist weg', aufGeraet().includes(wartend(n)) && !aufGeraet().includes(entwurf()), aufGeraet());
  check('… beim nächsten Öffnen keine Frage „fortsetzen?“', (await a.offen(a.be(false, []))) === null);

  leer();
  void a.entwurf(++n); // der letzte Tastendruck wird noch gesichert, während schon gespeichert wird
  const r = await a.senden(a.be(false, []), n);
  await pause();
  check('Sicherung läuft noch, während gespeichert wird: am Ende bleibt nichts liegen', r.result === 'synced' && r.onDevice && aufGeraet().length === 0, [r.result, aufGeraet()]);

  // Entwürfe, die noch mit der alten Fassung liegen geblieben sind
  leer();
  void a.senden(a.be(true, []), ++n);
  await pause();
  await a.entwurf(n);
  check('alter Rest neben dem Wartenden: nicht angeboten und weggeräumt, das Wartende bleibt', (await a.offen(a.be(false, []))) === null && !aufGeraet().includes(entwurf()) && aufGeraet().includes(wartend(n)), aufGeraet());
  leer();
  await a.entwurf(++n);
  check('alter Rest, inzwischen am Server: nicht angeboten und weggeräumt', (await a.offen(a.be(false, [id(n)]))) === null && aufGeraet().length === 0, aufGeraet());
  await a.entwurf(++n);
  check('nicht zu erfahren, ob er am Server ist (kein Netz): lieber fragen, nichts löschen', (await a.offen(a.be(false, []))) === id(n) && aufGeraet().includes(entwurf()), aufGeraet());

  leer();
  await a.entwurf(++n);
  GERAET.voll = true;
  void a.senden(a.be(true, []), n);
  await pause();
  check('Gerätespeicher voll: der Entwurf bleibt als einzige Sicherung liegen', aufGeraet().includes(entwurf()) && !aufGeraet().includes(wartend(n)), aufGeraet());
  check('… wird in dieser Seite aber nicht ein zweites Mal angeboten', (await a.offen(a.be(false, []))) === null && aufGeraet().includes(entwurf()), aufGeraet());
}

console.log('\n[Prüf-Apps: Mängel gehören dazu]');
{
  for (const k of GERAET.dbs.keys()) GERAET.dbs.set(k, new Map());
  GERAET.voll = false;
  const { supabasePruefBackend } = await lade('src/pruefen/backend.ts');
  const pruefung = id(900);
  const mangel = { key: id(901), title: 'Sprosse', description: '', severity: 'high', blocked: false, photos: [], punkt: 'a' };
  const entwurf = { key: pStore.draftKey('leiterdex', 'u', 'm'), kind: 'draft', app: 'leiterdex', userId: 'u', siteId: 's', unitId: 'm', inspectionId: pruefung, openedAt: zeit, start: null, form: { checklist: { a: 'defect', b: 'defect', c: 'ok' } }, photos: [], defects: [mangel], editing: null, updatedAt: zeit };
  const T = LEITERDEX_VOR_ORT.tables ?? { inspection: 'inspection', defect: 'defect' };
  const mit = (maengel) => supabasePruefBackend(fakeClient({ [T.inspection]: [{ id: pruefung }], [T.defect]: maengel.map((x) => ({ id: x, inspection_id: pruefung })) }), LEITERDEX_VOR_ORT, 365);
  await pStore.saveDraft(entwurf);
  check('Prüfung gespeichert, ein Mangel fehlt noch: weiter anbieten, sonst ginge er verloren', (await pSend.offenerEntwurf(mit([mangel.key]), 'leiterdex', 'u', 'm'))?.inspectionId === pruefung);
  check('Prüfung und alle Mängel gespeichert, auch der von selbst eingetragene: weg', (await pSend.offenerEntwurf(mit([mangel.key, mangelIdFuer(pruefung, 'b')]), 'leiterdex', 'u', 'm')) === null && aufGeraet().length === 0, aufGeraet());
}

console.log('\n[KfzDex]');
{
  const Q = await lade('src/kfzdex/vorOrt/queue.ts');
  const proof = (k) => ({ key: id(k), kind: 'uvv', userId: 'u', label: 'W-1', row: { id: id(k), date: '2026-12-25', vehicle_id: 'f', result: 'mangelhaft' }, createdAt: zeit, sent: false });
  let weg = 0;
  void Q.submitProof({ insertProof: () => NIE, bumpDue: async () => {} }, proof(950), () => weg++);
  await pause();
  check('der Entwurf geht vor dem Senden, sobald der Nachweis eingereiht ist', weg === 1 && Q.listProofs('u').some((p) => p.key === id(950)));
  GERAET.voll = true;
  void Q.submitProof({ insertProof: () => NIE, bumpDue: async () => {} }, proof(951), () => weg++);
  await pause();
  check('Gerätespeicher voll: der Entwurf bleibt', weg === 1);
  GERAET.voll = false;
}

console.log('\n[Seiten]');
{
  const E = quelle('src/winterdex/pages/EinsatzErfassen.tsx');
  const F = quelle('src/winterdex/aussendienst/StreckeFahren.tsx');
  const P = quelle('src/pruefen/pages/Pruefen.tsx');
  const D = quelle('src/pruefdex/vorOrt/Pruefen.tsx');
  const K = quelle('src/kfzdex/vorOrt/Erfassen.tsx');
  check('alle fünf Seiten suchen vor der Frage „fortsetzen?“ nach dem fertigen Eintrag', /offenerEntwurf\(be, userId, propertyId\)/.test(E) && /offeneAufzeichnung\(be, userId\)/.test(F) && /offenerEntwurf\(be, app, userId, unitId\)/.test(P) && /offenerEntwurf\(be, userId, deviceId\)/.test(D) && /fertigenEntwurfWegraeumen\(be, userId, id\)/.test(K));
  check('Einsatz und Prüfung geben ihren Entwurf beim Einreihen mit', /photos \},\s*draftKey\(userId, propertyId\),/.test(E) && /\}, draftKey\(app, userId, unitId\)\);/.test(P) && /entwurfWeg,\s*\);/.test(K));
  check('KfzDex schreibt danach keinen Entwurf mehr', /if \(finishedRef\.current\) return;\s*writeDraft\(/.test(K));
  check('die Fahrten-Liste bietet eine schon gespeicherte Fahrt nicht mehr an', /offeneAufzeichnung\(be, userId\)/.test(quelle('src/winterdex/aussendienst/Strecken.tsx')));
}
ende();
