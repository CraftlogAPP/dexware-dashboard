// Die übrigen Formulare: Speichern schickt nur, was hier geändert wurde (25.12.2026).
// Fund: Die Seiten laden einmal. Wer in einem alten Tab nur die Telefonnummer änderte, setzte Preise, Name, Land oder „aktiv“ zurück,
// die inzwischen jemand in der App oder auf einem anderen Rechner geändert hatte. Rechnungsentwürfe gehen als Ganzes hinaus, dort fragt die Seite.
//   [1] AngebotDex Einstellungen   [2] Bundesland und Nummern   [3] Helfer-Profil   [4] Eigene Artikel   [5] Rechnungsentwurf
//   [6] PrüfDex Kunde   [7] SchutzDex Mitarbeiter   [8] Betriebsdaten (alle Apps)   [9] Oberfläche
//
//   Aufruf:  node tests/rest-nur-geaendertes.test.mjs           (Speicher-Nachbau, kein Server)
//            node tests/rest-nur-geaendertes.test.mjs --alt     Gegenprobe: vergleicht mit nichts, schickt also alles → muss rot sein
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
console.error = () => {};
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wirft = (p) => p.then(() => null, (e) => e);
const schreibt = (sb, t) => sb.calls.filter((c) => c.tabelle === t && c.aktion === 'update').map((c) => c.nutzlast);
/** Gegenprobe: gegen einen leeren Stand verglichen gilt jeder Wert als geändert, wie vor dem 25.12.2026 */
const seit = (...s) => (ALT ? [Object.fromEntries(Object.keys(s[0]).map((k) => [k, typeof s[0][k] === 'object' && s[0][k] && !Array.isArray(s[0][k]) ? {} : Array.isArray(s[0][k]) ? [] : typeof s[0][k] === 'boolean' ? !s[0][k] : '~']))] : s);

const { supabaseData } = await lade('src/installateurdex/data.ts');
const { geaenderteEinstellungen, eintragen } = await lade('src/installateurdex/einstellungenAendern.ts');
const { geaendertSeit } = await lade('src/lib/nurGeaendert.ts');

console.log('[1] AngebotDex Einstellungen');
{
  const offen = { public_phone: '0316 1', public_email: null, website: 'https://alt.at', review_url: null, maintenance_prices: { heizung: 180, klima: 120 }, reminder_mail: false, reminder_days: 30 };
  const server = (anders = {}) => fakeClient({ org: [{ id: 'o', ...offen, ...anders }] });
  const am = (sb) => sb.tabellen.org[0];
  const speichere = (sb, neu, vorher = []) => supabaseData(sb).saveOrgSettings('o', geaenderteEinstellungen(seit(offen, ...vorher), { ...offen, ...neu }));
  let sb = server({ public_email: 'neu@firma.at', reminder_mail: true, maintenance_prices: { heizung: 195, klima: 120, pool: 90 } });
  await speichere(sb, { public_phone: '0316 2' });
  check('nur das Telefon: E-Mail, Erinnerungen und Preise aus der App bleiben', am(sb).public_phone === '0316 2' && am(sb).public_email === 'neu@firma.at' && am(sb).reminder_mail === true && gleich(am(sb).maintenance_prices, { heizung: 195, klima: 120, pool: 90 }), am(sb));
  sb = server({ maintenance_prices: { heizung: 195, klima: 120, pool: 90 } });
  await speichere(sb, { maintenance_prices: { heizung: 180, klima: 130 } });
  check('ein Preis geändert: Die Preise der anderen Anlagentypen bleiben', gleich(am(sb).maintenance_prices, { heizung: 195, klima: 130, pool: 90 }), am(sb).maintenance_prices);
  sb = server({ maintenance_prices: { heizung: 195, klima: 120 } });
  await speichere(sb, { maintenance_prices: { heizung: 180 } });
  check('ein Preis geleert: Nur dieser ist weg', gleich(am(sb).maintenance_prices, { heizung: 195 }), am(sb).maintenance_prices);
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet, auch nichts geladen', sb.calls.length === 0, sb.calls);
    await speichere(sb, {}, [{ ...offen, public_phone: 'x', maintenance_prices: { heizung: 1, klima: 120 } }]);
    check('Antwort war ausgeblieben, Werte zurückgestellt → gehen hinaus', gleich(schreibt(sb, 'org'), [{ public_phone: '0316 1', maintenance_prices: { heizung: 180, klima: 120 } }]), schreibt(sb, 'org'));
    check('kein Recht → Meldung', !!(await wirft(speichere(fakeClient({ org: [] }), { public_phone: 'x' }))));
  }
  check('eintragen: leerer Stand am Server', gleich(eintragen(null, { a: 1, b: null }), { a: 1 }));
}

console.log('[2] Bundesland und Nummern');
{
  const offen = { region: 'stmk', inspectionNo: 'A-1', fgasCert: '' };
  const legal = { inspectionNo: 'A-1', gisa: '123' };
  const server = (anders = {}) => fakeClient({ org: [{ id: 'o', region: 'stmk', legal, ...anders }] });
  const am = (sb) => sb.tabellen.org[0];
  const speichere = (sb, neu) => supabaseData(sb).saveRegion('o', geaendertSeit(seit(offen), { ...offen, ...neu }));
  let sb = server({ legal: { inspectionNo: 'B-2', gisa: '456' } });
  await speichere(sb, { region: 'ktn' });
  check('nur das Bundesland: Die Nummern aus der App bleiben', am(sb).region === 'ktn' && gleich(am(sb).legal, { inspectionNo: 'B-2', gisa: '456' }), am(sb));
  sb = server({ region: 'w', legal: { inspectionNo: 'A-1', gisa: '456' } });
  await speichere(sb, { fgasCert: 'F-9' });
  check('nur das Zertifikat: Bundesland und übrige Angaben bleiben', am(sb).region === 'w' && gleich(am(sb).legal, { inspectionNo: 'A-1', gisa: '456', fgasCert: 'F-9' }), am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', sb.calls.length === 0);
    sb = server();
    await speichere(sb, { region: null });
    check('Bundesland abgewählt → leer am Server', am(sb).region === null && gleich(am(sb).legal, legal));
    check('kein Recht → Meldung', !!(await wirft(speichere(fakeClient({ org: [] }), { region: 'ktn' }))));
  }
}

console.log('[3] Helfer-Profil');
{
  const A = await lade('src/installateurdex/auswertung/data.ts');
  const offen = { listed: true, zip: '8010', city: 'Graz', trades: ['heizung', 'klima'], blurb: 'Seit 1990', clearGeo: false };
  const zeile = { id: 'o', helper_listed: true, helper_zip: '8010', helper_city: 'Graz', helper_trades: ['klima', 'heizung'], helper_blurb: 'Seit 1990', helper_lat: 47, helper_lng: 15 };
  const server = (anders = {}) => fakeClient({ org: [{ ...zeile, ...anders }] });
  const am = (sb) => sb.tabellen.org[0];
  const erzeuge = A.supabaseAuswertung ?? Object.values(A).find((f) => typeof f === 'function' && /saveHelperListing/.test(String(f)));
  const speichere = (sb, neu) => erzeuge(sb).saveHelperListing('o', { ...offen, ...neu }, ALT ? [{ listed: false, zip: '~', city: '~', trades: [], blurb: '~', clearGeo: false }] : [offen]);
  let sb = server({ helper_listed: false, helper_zip: '9020', helper_city: 'Klagenfurt', helper_lat: 46 });
  await speichere(sb, { blurb: 'Seit 1985' });
  check('nur der Text: Anzeige aus, Ort und Ortsmitte aus der App bleiben', am(sb).helper_blurb === 'Seit 1985' && am(sb).helper_listed === false && am(sb).helper_zip === '9020' && am(sb).helper_lat === 46, am(sb));
  sb = server({ helper_blurb: 'vom Kollegen' });
  await speichere(sb, { zip: '8020', clearGeo: true });
  check('neue PLZ: PLZ und Ort gehen zusammen, die alte Ortsmitte ist weg', am(sb).helper_zip === '8020' && am(sb).helper_city === 'Graz' && am(sb).helper_lat === null && am(sb).helper_blurb === 'vom Kollegen', am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, { trades: ['klima', 'heizung'] });
    check('Gewerke nur anders geordnet → nichts gesendet', schreibt(sb, 'org').length === 0, schreibt(sb, 'org'));
  }
}

console.log('[4] Eigene Artikel');
const G = await lade('src/installateurdex/geld/api.ts');
{
  const offen = { no: undefined, name: 'Kleinmaterial', unit: 'Stk', priceCents: 500 };
  const zeile = { id: 'a', org_id: 'o', supplier: '', no: null, name: 'Kleinmaterial', unit: 'Stk', price_cents: 500, price_kind: 'sale', grp: 'Eigen', used_at: '2026-12-24' };
  const server = (anders = {}) => fakeClient({ article: [{ ...zeile, ...anders }] });
  const am = (sb) => sb.tabellen.article[0];
  const speichere = (sb, neu) => G.supabaseGeld(sb).updateArticle('a', { ...offen, ...neu }, ALT ? [{ no: '~', name: '~', unit: '~', priceCents: -1 }] : [offen]);
  let sb = server({ price_cents: 650, unit: 'Pausch' });
  await speichere(sb, { name: 'Kleinmaterial pauschal' });
  check('nur der Name: Preis und Einheit aus der App bleiben', am(sb).name === 'Kleinmaterial pauschal' && am(sb).price_cents === 650 && am(sb).unit === 'Pausch' && am(sb).grp === 'Eigen', am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'article').length === 0);
    check('gelöscht oder kein Recht → Meldung', /gelöscht/.test((await wirft(speichere(fakeClient({ article: [] }), { name: 'x' })))?.message ?? ''));
  }
}

console.log('[5] Rechnungsentwurf');
{
  const { istBekannt, EntwurfGeaendert } = await lade('src/installateurdex/geld/entwurfStand.ts');
  const pos = (text, cents) => ({ kind: 'labor', text, qty: 1, unit: 'h', unitPriceCents: cents, vatRate: 20 });
  const daten = (...lines) => ({ kind: 'invoice', recipient: { name: 'Kunde', land: 'AT' }, serviceDate: '2026-12-20', vatMode: 'normal', lines });
  const geladen = { kind: 'invoice', siteId: 's', data: daten(pos('Arbeit', 9000)) };
  const wieDatenbank = (x) => ({ ...x, data: { lines: x.data.lines.map((l) => Object.fromEntries(Object.entries(l).reverse())), vatMode: x.data.vatMode, serviceDate: x.data.serviceDate, recipient: { land: 'AT', name: 'Kunde', uid: '' }, kind: 'invoice' } });
  check('unverändert, nur anders geordnet → bekannt', istBekannt(wieDatenbank(geladen), [geladen]));
  const dazu = { ...geladen, data: daten(pos('Arbeit', 9000), pos('Anfahrt', 3000)) };
  check('Position in der App dazugekommen → nicht bekannt', !istBekannt(dazu, [geladen]));
  check('anderer Preis → nicht bekannt', !istBekannt({ ...geladen, data: daten(pos('Arbeit', 9500)) }, [geladen]));
  check('anderes Objekt → nicht bekannt', !istBekannt({ ...geladen, siteId: 't' }, [geladen]));
  check('von hier gesendet, Antwort blieb aus → bekannt', istBekannt(wieDatenbank(dazu), [geladen, dazu]));
  check('Position mit fehlendem USt-Satz bleibt vergleichbar', istBekannt({ ...geladen, data: daten({ ...pos('Arbeit', 9000), vatRate: undefined }) }, [{ ...geladen, data: daten({ ...pos('Arbeit', 9000), vatRate: null }) }]));
  const { satzFuerNeues } = await lade('src/installateurdex/geld/invoice.ts');
  const DE = { land: 'DE', vatRate: 19 };
  const fuer = (saetze, mehr = {}) => satzFuerNeues({ vatMode: 'normal', lines: saetze.map((vatRate) => ({ ...pos('x', 100), vatRate })), ...mehr }, DE);
  check('Beleg mit 20 %, Betrieb heute 19 %: Neues bekommt 20 %', fuer([20, 20]) === 20);
  check('zwei Sätze im Beleg, oder noch keiner: der des Betriebs', fuer([20, 10]) === 19 && fuer([]) === 19 && fuer([undefined]) === 19);
  check('gewollte 0 % zählen nicht mit', fuer([0, 20]) === 20 && fuer([0]) === 19);
  check('Kleinunternehmer und Reverse Charge: 0 %', fuer([20], { vatMode: 'kleinunternehmer' }) === 0 && fuer([20], { vatMode: 'reverseCharge' }) === 0);
  check('Rabatt-Zeile aufs Ganze zählt nicht', satzFuerNeues({ vatMode: 'normal', lines: [pos('x', 100), { ...pos('Rabatt', -5), vatRate: 10, totalDiscount: true }] }, DE) === 20);
  const seite = quelle('src/installateurdex/geld/Beleg.tsx');
  check('Neue Position und Artikel aus der Liste nehmen den Satz des Belegs', (seite.match(/satzFuerNeues\(draft, profile\)/g) ?? []).length === 2 && !/=== 'normal' \? profile\.vatRate : 0(, 1\)|;)/.test(seite));
  check('der andere Stand hängt an der Meldung', new EntwurfGeaendert({ id: 'x' }).beleg.id === 'x');
}

console.log('[6] PrüfDex Kunde');
{
  const P = await lade('src/pruefdex/api.ts');
  const offen = { id: 'k', org_id: 'o', name: 'Meier', address: 'Weg 1', contact: null };
  const server = (anders = {}) => fakeClient({ customer: [{ ...offen, ...anders }] });
  const am = (sb) => sb.tabellen.customer[0];
  const speichere = (sb, neu) => P.updateCustomer(sb, 'k', seit({ name: offen.name, address: offen.address, contact: '~' }).map((s) => (ALT ? s : offen)), { name: 'Meier', address: 'Weg 1', contact: null, ...neu });
  let sb = server({ address: 'Ring 9', contact: '0664 1' });
  await speichere(sb, { name: 'Meier GmbH' });
  check('nur der Name: Adresse aus der App bleibt', am(sb).name === 'Meier GmbH' && am(sb).address === 'Ring 9' && (ALT || am(sb).contact === '0664 1'), am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'customer').length === 0);
    check('gelöscht oder kein Recht → Meldung', !!(await wirft(speichere(fakeClient({ customer: [] }), { name: 'x' }))));
  }
  sb = fakeClient({ customer: [] });
  await P.saveCustomer(sb, 'o', { name: 'Neu', address: null, contact: null }, 'fest');
  await P.saveCustomer(sb, 'o', { name: 'Neu', address: null, contact: null }, 'fest');
  check('neuer Kunde zweimal gesendet → ein Kunde', sb.tabellen.customer.length === 1 && am(sb).id === 'fest', sb.tabellen.customer);
}

console.log('[7] SchutzDex Mitarbeiter');
{
  const S = await lade('src/schutzdex/api.ts');
  const offen = { name: 'Kim', taetigkeit: 'Lager', email: null, telefon: null, eintritt_am: '2026-01-01', aktiv: true };
  const server = (anders = {}) => fakeClient({ member: [{ id: 'm', org_id: 'o', ...offen, ...anders }] });
  const am = (sb) => sb.tabellen.member[0];
  const speichere = (sb, neu, vorher = []) => S.updateMember(sb, 'm', { ...offen, ...neu }, ALT ? undefined : [offen, ...vorher]);
  let sb = server({ aktiv: false, taetigkeit: 'Büro' });
  await speichere(sb, { telefon: '0664 2' });
  check('nur das Telefon: „nicht mehr aktiv“ und Tätigkeit aus der App bleiben', am(sb).telefon === '0664 2' && am(sb).aktiv === false && am(sb).taetigkeit === 'Büro', am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'member').length === 0);
    await speichere(sb, {}, [{ ...offen, aktiv: false }]);
    check('Antwort war ausgeblieben, „aktiv“ zurückgestellt → geht hinaus', gleich(schreibt(sb, 'member'), [{ aktiv: true }]), schreibt(sb, 'member'));
    check('kein Recht → Meldung', !!(await wirft(speichere(fakeClient({ member: [] }), { telefon: 'x' }))));
  }
  sb = server();
  await S.updateMember(sb, 'm', { ...offen, name: 'Kim K.' });
  check('ohne Stände (Anlegen zum zweiten Mal): alles geht mit', Object.keys(schreibt(sb, 'member')[0]).length === 6);
}

console.log('[8] Betriebsdaten');
{
  const { updateOrg } = await lade('src/lib/orgApi.ts');
  const offen = { name: 'Betrieb', land: 'AT', expert_interval_days: 365 };
  const server = (anders = {}) => fakeClient({ org: [{ id: 'o', ...offen, ...anders }] });
  const am = (sb) => sb.tabellen.org[0];
  const speichere = (sb, neu) => updateOrg(sb, 'o', geaendertSeit(seit(offen), { ...offen, ...neu }));
  let sb = server({ expert_interval_days: 180, land: 'DE' });
  await speichere(sb, { name: 'Betrieb Neu' });
  check('nur der Name: Land und Prüffrist aus der App bleiben', am(sb).name === 'Betrieb Neu' && am(sb).expert_interval_days === 180 && am(sb).land === 'DE', am(sb));
  if (!ALT) {
    sb = server();
    await speichere(sb, {});
    check('nichts geändert → nichts gesendet', schreibt(sb, 'org').length === 0);
    check('kein Recht → Meldung statt stillem „gespeichert“', !!(await wirft(speichere(fakeClient({ org: [] }), { name: 'x' }))));
  }
}

console.log('[9] Oberfläche');
{
  const hat = (datei, ...muster) => muster.every((m) => m.test(quelle(datei)));
  check('Einstellungen vergleichen mit dem gespeicherten Stand', hat('src/installateurdex/pages/Settings.tsx', /mitStaenden\(org\.id, eingabeVon\(baseline\), input,/, /mitStaenden\(org\.id, offen, neu,/));
  check('Helfer-Profil, Artikel, Kunde, Mitarbeiter und Betrieb ebenso', hat('src/installateurdex/auswertung/Profil.tsx', /mitStaenden\(org\.id, \{ \.\.\.saved, clearGeo: false \}/) && hat('src/installateurdex/geld/Material.tsx', /mitStaenden\(offen\.id, offen, neu,/, /offen: a,/) && hat('src/pruefdex/pages/Customers.tsx', /mitStaenden\(editing\.id, editing, input,/) && hat('src/schutzdex/pages/Members.tsx', /mitStaenden\(editing\.id, editing, input,/) && hat('src/components/TeamPage.tsx', /mitStaenden\(orgCtx\.org\.id, editingOrg, neu,/));
  const b = quelle('src/installateurdex/geld/Beleg.tsx');
  const speichern = b.slice(b.indexOf('async function persist()'), b.indexOf('async function run('));
  check('Entwurf: erst nachsehen, dann merken, dann senden', speichern.indexOf('istBekannt(') > 0 && speichern.indexOf('istBekannt(') < speichern.indexOf('bekannt.current.push(') && speichern.indexOf('bekannt.current.push(') < speichern.indexOf('geld.saveDraft('));
  check('Entwurf: Bei Unterschied fragt die Seite, mit zwei Knöpfen', /if \(e instanceof EntwurfGeaendert\) setAnderer\(e\.beleg\)/.test(b) && /onClick=\{\(\) => adopt\(anderer\)\}/.test(b) && /onClick=\{trotzdem\}/.test(b));
}
ende();
