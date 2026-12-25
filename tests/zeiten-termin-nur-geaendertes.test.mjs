// AngebotDex „Zeit korrigieren“ und „Termin verschieben“, Laufzettel „Kunde“: Speichern schickt nur, was hier geändert wurde (25.12.2026).
// Fund: Stempelte der Mitarbeiter aus, während der Dialog offen war, schrieb das Büro mit einem anderen Kunden auch „kein Ende“ zurück.
// Verschieben schickte Status und Notiz mit: Ein gerade erledigter Termin war wieder offen. Und wer im Laufzettel einen Auftrag
// speicherte, schrieb nebenbei den ganzen Kunden mit altem Telefon und alter Notiz zurück, nur um den Kartenpunkt zu merken.
//   [1] Zeit korrigieren   [2] Termin verschieben und ändern   [3] Laufzettel-Kunde   [4] Oberfläche
//
//   Aufruf:  node tests/zeiten-termin-nur-geaendertes.test.mjs           (Speicher-Nachbau, kein Server)
//            node tests/zeiten-termin-nur-geaendertes.test.mjs --alt     Gegenprobe: speichert wie vor dem 25.12.2026 → muss rot sein
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
console.error = () => {}; // die Datenschicht schreibt die Originalmeldung in die Konsole
const P = await lade('src/installateurdex/planung/data.ts');
const ZB = await lade('src/installateurdex/planung/zeitbuch.ts');
const V = await lade('src/installateurdex/planung/verschieben.ts');
const D = await lade('src/pinndex/data.ts');
const L = await lade('src/pinndex/logic.ts');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wirft = (p) => p.then(() => null, (e) => e);
const schreibt = (sb, t) => sb.calls.filter((c) => c.tabelle === t && c.aktion === 'update').map((c) => c.nutzlast);

console.log('[1] Zeit korrigieren');
{
  const zeit = { id: 'z1', org_id: 'o', user_id: 'max', user_name: 'Max', kind: 'work', started_at: '2026-12-22T06:00:17.000Z', ended_at: null, site_id: 's1', note: 'Heizung', edited_by: null, edited_at: null, created_at: '2026-12-22T06:00:20Z' };
  const server = (anders = {}) => fakeClient({ time_entry: [{ ...zeit, ...anders }] });
  const am = (sb) => sb.tabellen.time_entry[0];
  /** wie Zeiten.tsx: Der Dialog kennt Minuten, `neu` sind die geänderten Felder */
  const minute = (iso) => iso && new Date(Math.floor(Date.parse(iso) / 60000) * 60000).toISOString();
  const korrigiere = (sb, offen, neu, vorher = []) => {
    const s = ZB.zeitStand(offen);
    const jetzt = { ...s, started_at: minute(s.started_at), ended_at: minute(s.ended_at), ...neu };
    const pl = P.supabasePlanung(sb);
    if (ALT) return pl.updateTimeEntry(offen.id, () => ({ kind: jetzt.kind, started_at: jetzt.started_at, ended_at: jetzt.ended_at, site_id: jetzt.site_id, note: ZB.buildNote(jetzt) }));
    return pl.updateTimeEntry(offen.id, (frisch) => ZB.geaenderteZeit([s, ...vorher], jetzt, frisch));
  };
  const aus = { ended_at: '2026-12-22T15:02:40.000Z', note: '[Pause 30 min] Heizung, Pumpe getauscht' };
  let sb = server(aus);
  await korrigiere(sb, zeit, { site_id: 's2' });
  check('laufende Zeit, Mitarbeiter stempelt aus, hier nur der Kunde: das Ende bleibt', am(sb).ended_at === aus.ended_at, am(sb));
  check('… seine Pause und Tätigkeit bleiben', am(sb).note === aus.note, am(sb).note);
  check('… der Beginn behält seine Sekunden', am(sb).started_at === zeit.started_at, am(sb).started_at);
  check('… der neue Kunde steht da', am(sb).site_id === 's2');
  sb = server(aus);
  await korrigiere(sb, zeit, { text: 'Heizung Wartung' });
  check('hier nur die Tätigkeit: Ende und Pause bleiben', am(sb).ended_at === aus.ended_at && am(sb).note === '[Pause 30 min] Heizung Wartung', am(sb));
  sb = server(aus);
  await korrigiere(sb, zeit, { site_id: null, place: 'werkstatt' });
  check('Kunde → Werkstatt: Ort in der Notiz, Pause und Tätigkeit des anderen bleiben', am(sb).site_id === null && ZB.parseNote(am(sb).note).place === 'werkstatt' && ZB.parseNote(am(sb).note).pauseMin === 30 && /Pumpe/.test(am(sb).note), am(sb));
  sb = server();
  await korrigiere(sb, zeit, { ended_at: '2026-12-22T15:00:00.000Z', pauseMin: 45 });
  check('Ende und Pause hier eingetragen: gehen hinaus', am(sb).ended_at === '2026-12-22T15:00:00.000Z' && am(sb).note === '[Pause 45 min] Heizung', am(sb));
  sb = server({ site_id: 's9' });
  await korrigiere(sb, zeit, { started_at: '2026-12-22T05:30:00.000Z' });
  check('hier nur der Beginn: der Kunde des anderen bleibt', am(sb).started_at === '2026-12-22T05:30:00.000Z' && am(sb).site_id === 's9', am(sb));
  if (!ALT) {
    sb = server(aus);
    await korrigiere(sb, zeit, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'time_entry').length === 0);
    sb = server();
    const erst = { ...ZB.zeitStand(zeit), site_id: 's2' };
    am(sb).site_id = 's2'; // kam an, nur die Antwort nicht
    await korrigiere(sb, zeit, {}, [erst]);
    check('Antwort war ausgeblieben, Kunde zurückgestellt → geht hinaus', am(sb).site_id === 's1');
    check('Eintrag gelöscht → Meldung', /nicht gespeichert/.test((await wirft(korrigiere(fakeClient({ time_entry: [] }), zeit, { site_id: 's2' })))?.message ?? ''));
  }
}

console.log('[2] Termin');
{
  const termin = { id: 't1', org_id: 'o', site_id: 's1', asset_id: 'a1', request_id: null, assigned_to: 'max', assigned_name: 'Max', title: 'Wartung', note: null, starts_at: '2026-12-28T07:00:00+00:00', ends_at: '2026-12-28T08:00:00+00:00', status: 'planned', created_by: 'chef', created_at: '', updated_at: '' };
  const team = [{ userId: 'max', name: 'Max' }, { userId: 'lisa', name: 'Lisa' }];
  const server = (anders = {}) => fakeClient({ appointment: [{ ...termin, ...anders }] });
  const am = (sb) => sb.tabellen.appointment[0];
  const sende = (sb, offen, neu, vorher = []) =>
    P.supabasePlanung(sb).updateAppointment('t1', ALT ? V.apptInputOf(neu) : V.geaenderterTermin([V.apptInputOf(offen), ...vorher], V.apptInputOf(neu)));
  let sb = server({ status: 'done', note: 'Filter getauscht' });
  await sende(sb, termin, V.movedAppt(termin, { day: '2026-12-29', assigned_to: 'max' }, team));
  check('verschoben, der Monteur hat gerade erledigt: bleibt erledigt, seine Notiz auch', am(sb).status === 'done' && am(sb).note === 'Filter getauscht', am(sb));
  check('… Beginn und Ende sind neu', new Date(am(sb).starts_at).getDate() === 29 && Date.parse(am(sb).ends_at) - Date.parse(am(sb).starts_at) === 3600_000);
  sb = server({ assigned_to: 'lisa', assigned_name: 'Lisa' });
  await sende(sb, termin, V.movedAppt(termin, { day: '2026-12-29', assigned_to: 'max' }, team));
  check('verschoben, inzwischen anderer Monteur: Er bleibt zugeteilt', am(sb).assigned_to === 'lisa' && am(sb).assigned_name === 'Lisa', am(sb));
  sb = server({ status: 'done', starts_at: '2026-12-28T09:00:00+00:00', ends_at: '2026-12-28T10:00:00+00:00' });
  await sende(sb, termin, V.movedAppt(termin, { day: '2026-12-28', assigned_to: 'lisa' }, team));
  check('nur anderer Monteur: Uhrzeit und Status des anderen bleiben, der Name geht mit', am(sb).starts_at === '2026-12-28T09:00:00+00:00' && am(sb).status === 'done' && am(sb).assigned_name === 'Lisa', am(sb));
  sb = server({ status: 'done', starts_at: '2026-12-28T09:00:00+00:00', ends_at: '2026-12-28T10:00:00+00:00' });
  await sende(sb, termin, { ...termin, note: 'Tor offen', starts_at: new Date(termin.starts_at).toISOString(), ends_at: new Date(termin.ends_at).toISOString() });
  check('Dialog, nur die Notiz: Uhrzeit und Status bleiben', am(sb).note === 'Tor offen' && am(sb).status === 'done' && am(sb).starts_at === '2026-12-28T09:00:00+00:00', am(sb));
  sb = server({ asset_id: 'a9' });
  await sende(sb, termin, { ...termin, site_id: 's2', asset_id: null });
  check('anderes Objekt: Die Anlage des alten Objekts bleibt nicht stehen', am(sb).site_id === 's2' && am(sb).asset_id === null, am(sb));
  if (!ALT) {
    sb = server();
    await sende(sb, termin, { ...termin, note: '  ', title: 'Wartung ' });
    check('nichts geändert → nichts gesendet', schreibt(sb, 'appointment').length === 0);
    await sende(sb, termin, termin, [{ ...V.apptInputOf(termin), status: 'done' }]);
    check('Antwort war ausgeblieben, Status zurückgestellt → geht hinaus', gleich(schreibt(sb, 'appointment'), [{ status: 'planned' }]), schreibt(sb, 'appointment'));
  }
}

console.log('[3] Laufzettel-Kunde');
{
  const kunde = { id: 'k1', org_id: 'o', name: 'Familie Maier', phone: '0316 1', address: 'Hauptplatz 1, Graz', note: null, lat: null, lng: null, deleted_at: null };
  const server = (anders = {}) => fakeClient({ customer: [{ ...kunde, ...anders }] });
  const am = (sb) => sb.tabellen.customer[0];
  const daten = (sb) => D.supabaseData(sb, 'o');
  const punkt = { lat: 47.07, lng: 15.44 };
  const alles = (k) => ({ name: k.name, phone: k.phone, address: k.address, note: k.note, lat: k.lat, lng: k.lng });
  // Auftrag gespeichert, die Suche fand den Kartenpunkt (JobSheet.tsx)
  const merken = (sb) => (ALT ? daten(sb).saveCustomer({ ...alles(kunde), ...punkt }, 'k1') : daten(sb).kundenPin('k1', kunde.address, punkt));
  let sb = server({ phone: '0664 99', note: 'Schlüssel beim Hausmeister' });
  await merken(sb);
  check('Kartenpunkt gemerkt: Telefon und Notiz des anderen bleiben', am(sb).phone === '0664 99' && am(sb).note === 'Schlüssel beim Hausmeister' && am(sb).lat === 47.07, am(sb));
  sb = server({ address: 'Ringstraße 9, Graz' });
  await merken(sb);
  check('Adresse inzwischen eine andere: Der alte Kartenpunkt kommt nicht dazu', am(sb).address === 'Ringstraße 9, Graz' && am(sb).lat === null, am(sb));
  // Kunde bearbeiten (Customers.tsx)
  const mitPunkt = { ...kunde, ...punkt };
  const aendere = (sb, offen, neu, vorher = []) => (ALT ? daten(sb).saveCustomer({ ...alles(offen), ...neu }, 'k1') : daten(sb).aendereKunde('k1', L.geaenderterKunde([offen, ...vorher], { ...alles(offen), ...neu })));
  sb = server({ ...punkt, phone: '0664 99', address: 'Ringstraße 9, Graz', lat: 47.09, lng: 15.4 });
  await aendere(sb, mitPunkt, { note: 'Hund' });
  check('nur die Notiz: Telefon und Adresse mit Kartenpunkt des anderen bleiben', am(sb).note === 'Hund' && am(sb).phone === '0664 99' && am(sb).address === 'Ringstraße 9, Graz' && am(sb).lat === 47.09, am(sb));
  sb = server(punkt);
  await aendere(sb, mitPunkt, { address: 'Irgendwo 3', lat: null, lng: null });
  check('neue Adresse, nicht gefunden: Der alte Kartenpunkt ist weg', am(sb).address === 'Irgendwo 3' && am(sb).lat === null, am(sb));
  if (!ALT) {
    sb = server(punkt);
    await aendere(sb, mitPunkt, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'customer').length === 0);
    await aendere(sb, mitPunkt, { phone: null });
    check('Telefon geleert → leer am Server', am(sb).phone === null);
    check('Kunde gelöscht oder kein Recht → Meldung', /konnte nicht gespeichert werden/.test((await wirft(aendere(fakeClient({ customer: [] }), mitPunkt, { phone: '1' })))?.message ?? ''));
  }
}

console.log('[4] Oberfläche');
{
  const pt = quelle('src/installateurdex/planung/Plantafel.tsx');
  check('Plantafel: Verschieben und Dialog über geaenderterTermin', /updateAppointment\(from\.id, geaenderterTermin\(\[apptInputOf\(from\)\], apptInputOf\(moved\)\)\)/.test(pt) && /updateAppointment\(draft\.id, neu\)/.test(pt) && /geaenderterTermin\(staende\.current, input\)/.test(pt));
  const zt = quelle('src/installateurdex/planung/Zeiten.tsx');
  check('Zeiten: Korrektur über geaenderteZeit', /updateTimeEntry\(edit\.entry\.id, \(frisch\) => geaenderteZeit\(staende, jetzt, frisch\)\)/.test(zt) && /useRef<ZeitStand\[\]>\(\[zeitStand\(e0\)\]\)/.test(zt));
  const js = quelle('src/pinndex/JobSheet.tsx');
  const ku = quelle('src/pinndex/pages/Customers.tsx');
  check('Laufzettel: Ein bestehender Kunde wird nirgends ganz zurückgeschrieben', !/saveCustomer\([^;]*(cust|prev)\??\.id/.test(js + ku) && /data\.kundenPin\(cust\.id, cust\.address!, pos\)/.test(js) && /data\.aendereKunde\(prev\.id, neu\)/.test(ku));
}
ende();
