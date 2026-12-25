// Schwaches Netz beim Anlegen: Der Server hat gespeichert, nur die Antwort kommt nicht an. Der Kunde tippt noch einmal auf „Speichern“.
// Dann darf nichts zweimal dastehen, der eigene Eintrag darf an der Gratis-Grenze nicht mitzählen, und eine Änderung zwischen den
// beiden Versuchen darf nicht still verloren gehen (src/lib/einmal.ts und alle Formulare, die etwas Neues anlegen).
//   Aufruf:  node tests/einmal-anlegen.test.mjs
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, fakeClient, lade, quelle, WURZEL } from './q-helfer.mjs';

const E = await lade('src/lib/einmal.ts');
const { fail } = await lade('src/lib/orgApi.ts');
const NETZ = { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
const DOPPELT = { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
const fehlerVon = (f) => f().then(() => null, (e) => e);

/** Server mit eindeutigen Kennungen. `stoerung`: je Schreibvorgang 'verloren' = ausgeführt, Antwort weg · 'weg' = kam nicht an · 'gut' */
function server(tabellen = {}) {
  const sb = fakeClient(tabellen);
  const von = sb.from;
  const s = { sb, tabellen, stoerung: [], leseFehler: 0, geschrieben: 0 };
  sb.from = (tabelle) => {
    const b = von(tabelle);
    b.or = () => b; // „nur vorziehen“ ist hier nicht Thema
    const dann = b.then;
    let art = 'select';
    let neu = null;
    for (const k of ['insert', 'update', 'upsert']) {
      const alt = b[k];
      b[k] = (x, o) => ((art = k), (neu = x), alt(x, o));
    }
    b.then = (res, rej) => {
      if (art === 'select') return s.leseFehler > 0 ? (s.leseFehler--, void res(NETZ)) : dann(res, rej);
      const was = s.stoerung.shift() ?? 'gut';
      if (was === 'weg') return void res(NETZ);
      if (art === 'insert' && (tabellen[tabelle] ?? []).some((z) => z.id === [].concat(neu)[0].id)) return void res(DOPPELT);
      s.geschrieben++;
      return dann(was === 'verloren' ? () => res(NETZ) : res, rej);
    };
    return b;
  };
  return s;
}
const anlegenIn = (s, inhalt) => async (id) => {
  const { error } = await s.sb.from('t').insert({ ...inhalt, id });
  if (error) fail('Nicht gespeichert', error);
};
const aendernIn = (s, inhalt) => async (id) => {
  const { error } = await s.sb.from('t').update(inhalt).eq('id', id);
  if (error) fail('Nicht gespeichert', error);
};

console.log('\n[1] Der Baustein');
{
  const s = server();
  s.stoerung = ['verloren'];
  const v = E.neuerVersuch();
  const f = await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  check('erste Antwort verloren: Fehler, der Eintrag steht aber schon da', !!f && s.tabellen.t.length === 1, f?.message);
  check('… und die Seite sagt, dass ein zweites Tippen nichts doppelt anlegt', /entsteht nichts doppelt/.test(E.versuchsFehler(f, v, 'Speichern')), E.versuchsFehler(f, v, 'Speichern'));
  const schon = await E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 }));
  check('zweites Tippen: gilt als gespeichert, es bleibt bei einem Eintrag', schon === true && s.tabellen.t.length === 1 && s.geschrieben === 1, s.tabellen.t);
}
{
  const s = server();
  s.stoerung = ['weg'];
  const v = E.neuerVersuch();
  await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  await E.einmalAnlegen(s.sb, 't', v, { a: 2 }, anlegenIn(s, { a: 2 }));
  check('kam der erste Versuch nicht an, legt der zweite mit den neuen Angaben an', s.tabellen.t.length === 1 && s.tabellen.t[0].a === 2, s.tabellen.t);
}
{
  const s = server();
  s.stoerung = ['verloren'];
  const v = E.neuerVersuch();
  await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  await E.einmalAnlegen(s.sb, 't', v, { a: 2 }, anlegenIn(s, { a: 2 }), aendernIn(s, { a: 2 }));
  check('dazwischen geändert: der vorhandene Eintrag bekommt die Änderung', s.tabellen.t.length === 1 && s.tabellen.t[0].a === 2, s.tabellen.t);
}
{
  const s = server();
  s.stoerung = ['verloren', 'weg'];
  const v = E.neuerVersuch();
  const los = (a) => E.einmalAnlegen(s.sb, 't', v, { a }, anlegenIn(s, { a }), aendernIn(s, { a }));
  await fehlerVon(() => los(1));
  check('… scheitert das Ändern, kommt ein Fehler', !!(await fehlerVon(() => los(2))));
  await los(2);
  check('… und der dritte Versuch ändert wirklich', s.tabellen.t.length === 1 && s.tabellen.t[0].a === 2, s.tabellen.t);
}
{
  const s = server();
  s.stoerung = ['verloren'];
  const v = E.neuerVersuch();
  await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  const f = await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 2 }, anlegenIn(s, { a: 2 })));
  check('unveränderlich (Prüfung, Einsatz) und dazwischen geändert: die Seite sagt es, statt „gespeichert“', /erster Versuch ist schon gespeichert/.test(f?.message ?? ''), f?.message);
  check('… am Server steht unverändert der erste Stand', s.tabellen.t.length === 1 && s.tabellen.t[0].a === 1, s.tabellen.t);
}
{
  const s = server();
  s.stoerung = ['verloren'];
  const v = E.neuerVersuch();
  await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  s.leseFehler = 1;
  const f = await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  check('lässt sich nicht nachsehen, wird nichts gesendet', /nicht nachsehen/.test(f?.message ?? '') && s.geschrieben === 1, f?.message);
}
{
  // Der erste Versuch ist noch unterwegs, während der zweite nachsieht („noch nicht da“), und kommt dann vor ihm an
  const s = server({ t: [] });
  const v = E.neuerVersuch();
  s.stoerung = ['weg'];
  await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, { a: 1 }, anlegenIn(s, { a: 1 })));
  const schon = await E.einmalAnlegen(s.sb, 't', v, { a: 1 }, async (id) => {
    s.tabellen.t.push({ id, a: 1 });
    await anlegenIn(s, { a: 1 })(id);
  });
  check('überholt der erste Versuch den zweiten, ist es trotzdem ein Eintrag und kein Fehler', schon === true && s.tabellen.t.length === 1, s.tabellen.t);
}
{
  const s = server();
  const v = E.neuerVersuch();
  const f = await fehlerVon(() => E.einmalAnlegen(s.sb, 't', v, {}, async () => fail('Nicht gespeichert', { message: 'permission denied', code: '42501' })));
  check('Ablehnung ohne Netzproblem: kein „vielleicht angekommen“', !/entsteht nichts doppelt/.test(E.versuchsFehler(f, v, 'Speichern')), E.versuchsFehler(f, v, 'Speichern'));
}

console.log('\n[2] Prüf-Apps: Standort, Lager, Spielplatz und Teile');
const APPS = {
  feuerdex: [['saveSite', 'site'], ['saveExtinguisher', 'extinguisher']],
  geruestdex: [['saveSite', 'site'], ['saveScaffold', 'scaffold']],
  gurtdex: [['saveSite', 'site'], ['saveItem', 'psa_item']],
  hebedex: [['saveSite', 'site'], ['saveItem', 'lifting_item']],
  leiterdex: [['saveSite', 'site'], ['saveLadder', 'ladder']],
  regaldex: [['saveWarehouse', 'warehouse'], ['saveRack', 'rack']],
  spieldex: [['savePlayground', 'playground'], ['saveEquipment', 'equipment']],
  toredex: [['saveSite', 'site'], ['saveGate', 'gate']],
};
for (const [app, stellen] of Object.entries(APPS)) {
  const API = await lade(`src/${app}/api.ts`);
  for (const [fn, tabelle] of stellen) {
    const s = server({ [tabelle]: [] });
    const v = E.neuerVersuch();
    let gefragt = 0;
    // Gratis-Grenze: eins ist frei
    const grenze = async () => {
      gefragt++;
      if (s.tabellen[tabelle].length >= 1) throw new Error('Grenze');
    };
    s.stoerung = ['verloren'];
    await fehlerVon(() => API[fn](s.sb, 'o1', { name: 'Halle 1' }, undefined, v, grenze));
    const f = await fehlerVon(() => API[fn](s.sb, 'o1', { name: 'Halle 2' }, undefined, v, grenze));
    const z = s.tabellen[tabelle];
    check(`${app} ${fn}: ein Eintrag mit der Änderung, die Grenze zählt den eigenen nicht mit`, !f && z.length === 1 && z[0].name === 'Halle 2' && z[0].org_id === 'o1' && gefragt === 1, f?.message ?? { z, gefragt });
    const g = await fehlerVon(() => API[fn](s.sb, 'o1', { name: 'Halle 3' }, undefined, E.neuerVersuch(), grenze));
    check(`${app} ${fn}: ein wirklich neuer trifft auf die Grenze`, g?.message === 'Grenze' && s.tabellen[tabelle].length === 1, g?.message);
  }
}

console.log('\n[3] Übrige Apps');
{
  const API = await lade('src/winterdex/api.ts');
  const s = server({ operation: [] });
  const v = E.neuerVersuch();
  const eingabe = { property_id: 'p', started_at: '2026-12-25T05:00:00Z', ended_at: null, action: 'cleared', grit_material: null, grit_amount: null, notes: null, performer_name: null };
  const los = (e) => E.einmalAnlegen(s.sb, 'operation', v, e, (id) => API.addOperation(s.sb, 'o', 'u', { ...e, id }));
  s.stoerung = ['verloren'];
  const f = await fehlerVon(() => los(eingabe));
  check('WinterDex Einsatz: Antwort verloren, die Seite sagt „vielleicht angekommen“', E.vielleichtAngekommen(f, v), f?.message);
  check('WinterDex Einsatz: zweites Tippen legt nichts doppelt an', (await los(eingabe)) === true && s.tabellen.operation.length === 1);
  const g = await fehlerVon(() => los({ ...eingabe, action: 'gritted' }));
  check('WinterDex Einsatz: danach geändert → die Seite sagt es', /erster Versuch/.test(g?.message ?? '') && s.tabellen.operation.length === 1 && s.tabellen.operation[0].action === 'cleared', g?.message);
}
{
  const API = await lade('src/kfzdex/api.ts');
  for (const [fn, tabelle, ziel, frist, rest] of [
    ['addUvvInspection', 'uvv_inspection', 'vehicle', 'last_uvv', { vehicle_id: 'x', inspector: 'A', result: 'bestanden', defects: null, checklist: {} }],
    ['addLicenseCheck', 'license_check', 'driver', 'last_check', { driver_id: 'x', checked_by: 'A' }],
  ]) {
    const s = server({ [tabelle]: [], [ziel]: [{ id: 'x', [frist]: null }] });
    const v = E.neuerVersuch();
    const input = { date: '2026-12-25', ...rest };
    s.stoerung = ['verloren'];
    await fehlerVon(() => API[fn](s.sb, 'o', input, v));
    const hinweis = await API[fn](s.sb, 'o', input, v);
    check(`KfzDex ${fn}: ein Nachweis, und die Frist wird nachgetragen`, hinweis === null && s.tabellen[tabelle].length === 1 && s.tabellen[ziel][0][frist] === '2026-12-25', s.tabellen);
    const f = await fehlerVon(() => API[fn](s.sb, 'o', { ...input, date: '2026-12-24' }, v));
    check(`KfzDex ${fn}: danach geändert → Hinweis statt zweitem Nachweis`, /erster Versuch/.test(f?.message ?? '') && s.tabellen[tabelle].length === 1, f?.message);

    // Antwort verloren und gleich geändert: Die Frist des gespeicherten Nachweises muss trotzdem weiterlaufen
    const s2 = server({ [tabelle]: [], [ziel]: [{ id: 'x', [frist]: null }] });
    const v2 = E.neuerVersuch();
    s2.stoerung = ['verloren'];
    await fehlerVon(() => API[fn](s2.sb, 'o', input, v2));
    s2.stoerung = ['weg'];
    const g1 = await fehlerVon(() => API[fn](s2.sb, 'o', { ...input, date: '2026-12-20' }, v2));
    check(`KfzDex ${fn}: … scheitert dabei die Frist, sagt die Seite das`, /wurde gespeichert, aber/.test(g1?.message ?? '') && s2.tabellen[ziel][0][frist] === null, g1?.message);
    const g2 = await fehlerVon(() => API[fn](s2.sb, 'o', { ...input, date: '2026-12-20' }, v2));
    check(`KfzDex ${fn}: … danach steht die Frist des gespeicherten Nachweises, nicht die der Änderung`, /erster Versuch/.test(g2?.message ?? '') && s2.tabellen[ziel][0][frist] === '2026-12-25' && s2.tabellen[tabelle].length === 1, [g2?.message, s2.tabellen]);
  }
}
{
  const { supabaseData } = await lade('src/objektdex/data.ts');
  const s = server({ service: [] });
  const d = supabaseData(s.sb, 'o');
  const v = E.neuerVersuch();
  const leistung = (name) => ({ property_id: 'p', name, cadence: 'weekly', weekdays: [1] });
  s.stoerung = ['verloren'];
  await fehlerVon(() => d.saveService(leistung('Rasen'), v));
  await d.saveService(leistung('Rasen mähen'), v);
  check('ObjektDex Leistung: eine Zeile mit der Änderung', s.tabellen.service.length === 1 && s.tabellen.service[0].name === 'Rasen mähen' && s.tabellen.service[0].property_id === 'p', s.tabellen.service);
}
{
  const { supabasePlanung } = await lade('src/installateurdex/planung/data.ts');
  const s = server({ appointment: [] });
  const v = E.neuerVersuch();
  const p = supabasePlanung(s.sb);
  s.stoerung = ['verloren'];
  await fehlerVon(() => p.createAppointment('o', { title: 'Wartung' }, v));
  await p.createAppointment('o', { title: 'Wartung Kessel' }, v);
  check('AngebotDex Termin: ein Termin mit der Änderung', s.tabellen.appointment.length === 1 && s.tabellen.appointment[0].title === 'Wartung Kessel', s.tabellen.appointment);
}
{
  const { supabaseData } = await lade('src/pinndex/data.ts');
  const s = server({ job: [], customer: [] });
  const d = supabaseData(s.sb, 'o');
  for (const [fn, tabelle, feld] of [['saveJob', 'job', 'title'], ['saveCustomer', 'customer', 'name']]) {
    const v = E.neuerVersuch();
    s.stoerung = ['verloren'];
    await fehlerVon(() => d[fn]({ [feld]: 'A' }, undefined, v));
    const gleich = await d[fn]({ [feld]: 'A' }, undefined, v);
    check(`Laufzettel ${fn}: zweites Tippen liefert den vorhandenen Eintrag`, s.tabellen[tabelle].length === 1 && gleich.id === v.id, gleich);
    const neu = await d[fn]({ [feld]: 'B' }, undefined, v);
    check(`Laufzettel ${fn}: … und übernimmt eine Änderung`, s.tabellen[tabelle].length === 1 && s.tabellen[tabelle][0][feld] === 'B' && neu.id === v.id, s.tabellen[tabelle]);
  }
}

{
  const { supabaseSdBackend } = await lade('src/schutzdex/vorOrt/backend.ts');
  const s = server({ member: [] });
  const be = supabaseSdBackend(s.sb, async () => false);
  const v = E.neuerVersuch();
  let gefragt = 0;
  const grenze = async () => {
    gefragt++;
    if (s.tabellen.member.length >= 1) throw new Error('Grenze');
  };
  s.stoerung = ['verloren'];
  await fehlerVon(() => be.addMember('o', { name: 'Ana', taetigkeit: null }, v, grenze));
  const f = await fehlerVon(() => be.addMember('o', { name: 'Ana', taetigkeit: 'Lager' }, v, grenze));
  check('SchutzDex „Vor Ort“: ein Mitarbeiter mit der Änderung, die Grenze zählt ihn nicht doppelt', !f && s.tabellen.member.length === 1 && s.tabellen.member[0].taetigkeit === 'Lager' && gefragt === 1, f?.message ?? s.tabellen.member);
}
{
  // PrüfDex: Das zweite Tippen darf kein Upsert sein, sonst zählt der Server das eigene Gerät an der Grenze mit
  const d = quelle('src/pruefdex/dialogs.tsx');
  check('PrüfDex Gerät: Grenze nur vor dem ersten Anlegen, danach wird geändert', /einmalAnlegen\(client, 'device', versuch, input, anlegen, \(id\) => saveDevice\(client, orgId, input, \{ id \}\)\)/.test(d) && /const anlegen = async \(id: string\) => \{[^}]*deviceGate\(client\)/.test(d));
}

console.log('\n[4] Jedes Formular, das etwas anlegt, benutzt die feste Kennung');
{
  const alle = readdirSync(path.join(WURZEL, 'src'), { recursive: true }).map((x) => `src/${String(x).replaceAll('\\', '/')}`).filter((x) => /\.tsx?$/.test(x) && !/demo/i.test(x));
  // Neue Kennung mitten im Speichern: genau so entstanden die doppelten Einträge
  const jeKlick = alle.filter((x) => /\.tsx$/.test(x) && /(?:const (?:id|rid) = |id: )crypto\.randomUUID\(\)/.test(quelle(x)));
  check('keine Seite würfelt die Kennung erst beim Tippen', jeKlick.length === 0, jeKlick);
  const form = quelle('src/components/form.tsx');
  check('der gemeinsame Dialog vergibt je Öffnen einen Versuch und reicht ihn weiter', /useState\(neuerVersuch\)/.test(form) && /onSave\(values, versuch\)/.test(form));
}
ende();
