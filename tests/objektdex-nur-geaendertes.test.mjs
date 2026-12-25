// ObjektDex „Objekt bearbeiten“ und „Leistung ändern“: Speichern schickt nur, was hier geändert wurde (25.12.2026).
// Fund: Die Seite lädt einmal. Wer in einem alten Tab nur die Notiz änderte, setzte Ansprechperson und Adresse des Objekts zurück,
// bei einer Leistung den Rhythmus und „gilt ab“.
//   [1] Objekt   [2] Leistung   [3] Abfuhrplan   [4] Oberfläche
//
//   Aufruf:  node tests/objektdex-nur-geaendertes.test.mjs           (Speicher-Nachbau, kein Server)
//            node tests/objektdex-nur-geaendertes.test.mjs --alt     Gegenprobe: schickt alles wie vor dem 25.12.2026 → muss rot sein
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
console.error = () => {};
const D = await lade('src/objektdex/data.ts');
const { termineAnpassen } = await lade('src/objektdex/abfuhrPlan.ts');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wirft = (p) => p.then(() => null, (e) => e);
const schreibt = (sb, t) => sb.calls.filter((c) => c.tabelle === t && c.aktion === 'update').map((c) => c.nutzlast);
const seit = (...s) => (ALT ? undefined : s);

console.log('[1] Objekt');
{
  const objekt = { id: 'p1', org_id: 'o', name: 'Lindenhof', address: 'Weg 1, Graz', customer_name: 'HV Nord', customer_contact: null, contact_person: 'Herr Alt', notes: null, lat: 47, lng: 15, active: true };
  const server = (anders = {}) => fakeClient({ property: [{ ...objekt, ...anders }] });
  const am = (sb) => sb.tabellen.property[0];
  const speichere = (sb, neu, vorher = []) => D.supabaseData(sb, 'o').saveProperty({ ...objekt, ...neu }, seit(objekt, ...vorher));
  let sb = server({ contact_person: 'Frau Neu', address: 'Ring 9, Graz', lat: 48 });
  await speichere(sb, { notes: 'Schlüssel im Kasten' });
  check('nur die Notiz: Ansprechperson, Adresse und Kartenpunkt des Kollegen bleiben', am(sb).notes === 'Schlüssel im Kasten' && am(sb).contact_person === 'Frau Neu' && am(sb).address === 'Ring 9, Graz' && am(sb).lat === 48, am(sb));
  sb = server({ contact_person: 'Frau Neu' });
  await speichere(sb, { address: 'Platz 3, Graz', kartenpunkt_leeren: true });
  check('neue Adresse: Der alte Kartenpunkt ist weg, die Ansprechperson bleibt', am(sb).address === 'Platz 3, Graz' && am(sb).lat === null && am(sb).contact_person === 'Frau Neu', am(sb));
  sb = server();
  await speichere(sb, { contact_person: null });
  check('Ansprechperson geleert → leer am Server', am(sb).contact_person === null);
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'property').length === 0);
    await speichere(sb, {}, [{ ...objekt, notes: 'x' }]);
    check('Antwort war ausgeblieben, Notiz zurückgestellt → geht hinaus', gleich(schreibt(sb, 'property'), [{ notes: null }]), schreibt(sb, 'property'));
    check('kein Recht oder gelöscht → Meldung', !!(await wirft(speichere(fakeClient({ property: [] }), { notes: 'x' }))));
  }
  sb = fakeClient({ property: [] });
  await D.supabaseData(sb, 'o').saveProperty({ ...objekt, id: undefined, neu_id: 'n1' }, seit());
  check('neues Objekt: alle Angaben gehen mit', am(sb)?.id === 'n1' && am(sb)?.contact_person === 'Herr Alt' && am(sb)?.address === 'Weg 1, Graz', am(sb));
}

console.log('[2] Leistung');
{
  // so liest die Seite sie (leistungLesen): Feste Termine heißen dort cadence „dates“
  const leistung = { id: 's1', org_id: 'o', property_id: 'p1', name: 'Rasen', cadence: 'weekly', weekdays: [3, 1], month_day: null, month_interval: null, start_on: '2026-04-01', notes: null, active: true, due_dates: null, due_until: null };
  const server = (anders = {}) => fakeClient({ service: [{ ...leistung, ...anders }] });
  const am = (sb) => sb.tabellen.service[0];
  /** wie der Dialog: Wochentage geordnet, Termine nur, wenn hier geändert */
  const eingabe = (alt, neu) => ({ id: 's1', property_id: 'p1', name: alt.name, cadence: alt.cadence, weekdays: [...alt.weekdays].sort(), month_day: alt.month_day, start_on: alt.start_on, notes: alt.notes, ...neu });
  const speichere = (sb, alt, neu, vorher = []) => D.supabaseData(sb, 'o').saveService(eingabe(alt, neu), undefined, seit(alt, ...vorher));
  let sb = server({ cadence: 'biweekly', weekdays: [5], start_on: '2026-05-01' });
  await speichere(sb, leistung, { notes: 'Kanten schneiden' });
  check('nur die Notiz: Rhythmus, Wochentage und „gilt ab“ des Kollegen bleiben', am(sb).notes === 'Kanten schneiden' && am(sb).cadence === 'biweekly' && gleich(am(sb).weekdays, [5]) && am(sb).start_on === '2026-05-01', am(sb));
  sb = server({ cadence: 'monthly', weekdays: [], month_day: 15, notes: 'vom Kollegen' });
  await speichere(sb, leistung, { weekdays: [2] });
  check('anderer Wochentag: Der Rhythmus geht als Ganzes mit, nichts Gemischtes', am(sb).cadence === 'weekly' && gleich(am(sb).weekdays, [2]) && am(sb).month_day === null, am(sb));
  check('… die Notiz des Kollegen bleibt', am(sb).notes === 'vom Kollegen');
  sb = server({ start_on: '2026-04-08', notes: 'vom Kollegen' });
  await speichere(sb, leistung, { cadence: 'biweekly' });
  check('auf „alle zwei Wochen“ gestellt: „gilt ab“ geht mit, gezählt wird ab dem Tag, den man hier sieht', am(sb).cadence === 'biweekly' && am(sb).start_on === '2026-04-01' && am(sb).notes === 'vom Kollegen', am(sb));
  sb = server({ cadence: 'biweekly', weekdays: [5], start_on: '2026-04-01' });
  await speichere(sb, leistung, { start_on: '2026-04-08' });
  check('nur „gilt ab“ geändert: Der ganze Rhythmus geht mit', am(sb).start_on === '2026-04-08' && am(sb).cadence === 'weekly' && gleich([...am(sb).weekdays].sort(), [1, 3]), am(sb));
  const tonne = { ...leistung, name: 'Biotonne', cadence: 'dates', weekdays: [], due_dates: ['2027-01-04'], due_until: ['2027-01-05'] };
  const amServer = { name: 'Biotonne', cadence: 'on_demand', weekdays: [], due_dates: ['2027-01-04', '2027-01-18'], due_until: ['2027-01-05', '2027-01-19'] };
  sb = server(amServer);
  await speichere(sb, tonne, { name: 'Bio' });
  check('Tonne umbenannt: Die Termine aus der App bleiben', am(sb).name === 'Bio' && am(sb).due_dates.length === 2, am(sb));
  sb = server(amServer);
  await speichere(sb, tonne, { cadence: 'weekly', weekdays: [1], due_dates: null, due_until: null });
  check('Tonne auf wöchentlich gestellt: Die festen Termine sind weg', am(sb).cadence === 'weekly' && am(sb).due_dates === null && am(sb).due_until === null, am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, leistung, {});
    check('nichts geändert (Wochentage nur anders geordnet) → nichts gesendet', schreibt(sb, 'service').length === 0, schreibt(sb, 'service'));
    await speichere(sb, leistung, {}, [eingabe(leistung, { cadence: 'on_demand', weekdays: [] })]);
    check('Antwort war ausgeblieben, Rhythmus zurückgestellt → geht hinaus', am(sb).cadence === 'weekly' && schreibt(sb, 'service').length === 1, schreibt(sb, 'service'));
    sb = server({ ...amServer, start_on: '2026-04-08' });
    await speichere(sb, tonne, { due_dates: ['2027-02-01'], due_until: ['2027-02-01'] });
    check('Termine hier geändert → gehen hinaus, sonst nichts', gleich(am(sb).due_dates, ['2027-02-01']) && am(sb).start_on === '2026-04-08' && !('name' in schreibt(sb, 'service')[0]) && !('notes' in schreibt(sb, 'service')[0]), schreibt(sb, 'service'));
    check('kein Recht oder gelöscht → Meldung', !!(await wirft(speichere(fakeClient({ service: [] }), leistung, { notes: 'x' }))));
  }
}

console.log('[3] Abfuhrplan');
{
  const plan = quelle('src/objektdex/abfuhrPlan.ts');
  check('neue Termine für vorhandene Leistungen: Name, Notiz und „gilt ab“ gehen nicht mit', /saveService\(mitTerminen\(bisher, alsSpalten\(neu\)\), undefined, \[bisher\]\)/.test(plan) && /saveService\(a\.eingabe, undefined, \[a\.bisher\]\)/.test(plan));
  check('termineAnpassen gibt es', typeof termineAnpassen === 'function');
}

console.log('[4] Oberfläche');
{
  const s = quelle('src/objektdex/pages/PropertyDetail.tsx');
  check('Objekt: gegen den Stand beim Öffnen', /useRef<PropertyInput\[\]>\(property \? \[property\] : \[\]\)/.test(s) && /data\.saveProperty\(eingabe, seit\)/.test(s));
  check('Leistung: gegen den Stand beim Öffnen', /useRef<ServiceInput\[\]>\(service \? \[service\] : \[\]\)/.test(s) && /data\.saveService\(eingabe, versuch, seit\)/.test(s));
}
ende();
