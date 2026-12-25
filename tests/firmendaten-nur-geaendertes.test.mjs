// AngebotDex „Firmendaten“ und Laufzettel „Zeit korrigieren“: Speichern schickt nur, was hier geändert wurde (25.12.2026).
// Fund: Die Firmendaten laden einmal, Speichern schrieb alle Felder zurück. Ein alter Tab setzte so eine in der App geänderte IBAN,
// den Steuersatz oder „Kleinunternehmer“ zurück, und das stand dann auf jeder neuen Rechnung.
// In jedem Fall hier: Die Seite ist offen, jemand ändert in der App B, hier wird A gespeichert. Danach müssen beide dastehen.
//   [1] Firmendaten   [2] gelernte Preise aus einem Beleg   [3] Laufzettel: ein eingetragenes Ende bleibt Pflicht   [4] Oberfläche
//
//   Aufruf:  node tests/firmendaten-nur-geaendertes.test.mjs           (Speicher-Nachbau, kein Server)
//            node tests/firmendaten-nur-geaendertes.test.mjs --alt     Gegenprobe: speichert wie vor dem 25.12.2026 → muss rot sein
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
const G = await lade('src/installateurdex/geld/api.ts');
const F = await lade('src/installateurdex/geld/firmendatenAendern.ts');
const Z = await lade('src/pinndex/zeit/logic.ts');
const J = JSON.stringify;

const profil = {
  legalName: 'Huber Haustechnik', street: 'Hauptplatz 1', zip: '8010', city: 'Graz', land: 'AT', phone: '0316 1', email: 'a@example.org', uid: 'ATU12345678',
  iban: 'AT611904300234573201', bic: 'BKAUATWW', vatRate: 20, hourlyRateCents: 7800, travelFlatCents: 3500, paymentDays: 14, laborStepMinutes: 15, prefix: 'RE', quotePrefix: 'AN',
  materialPrices: { filter: 1200 }, trade: 'heizung', accounting: { beraterNr: '1001', mandantNr: '7', debitor: '200000', erloese: { 20: '4000' } },
};
const server = (anders = {}, org = {}, opts) => fakeClient({ org: [{ id: 'o', name: 'Huber', land: 'AT', invoice_profile: structuredClone({ ...profil, ...anders }), ...org }] }, opts);
const am = (sb) => sb.tabellen.org[0].invoice_profile;
const geschrieben = (sb) => sb.calls.filter((c) => c.tabelle === 'org' && c.aktion === 'update');

/** wie Firmendaten.tsx: laden, im Formular ändern, speichern (staende wie im Formular) */
const seite = async (land = 'AT', p0 = profil) => {
  const initial = await G.supabaseGeld(fakeClient({ org: [{ id: 'o', name: 'Huber', land, invoice_profile: structuredClone(p0) }] })).profile('o', land, 'Huber');
  let staende = [F.firmenFelder(initial)];
  let p = initial;
  let rate = F.centsToText(p.hourlyRateCents);
  let travel = F.centsToText(p.travelFlatCents);
  return {
    get p() { return p; },
    get rate() { return rate; },
    tippe: (neu, r = rate, t = travel) => ((p = { ...p, ...neu }), (rate = r), (travel = t)),
    speichern: async (sb) => {
      const geld = G.supabaseGeld(sb);
      const jetzt = F.firmenFelder(p, rate, travel);
      if (ALT) return void (p = await geld.saveProfile('o', land, 'Huber', { ...jetzt, land: p.land }));
      const alt = staende.slice();
      staende.push(jetzt);
      const next = await geld.saveProfile('o', land, 'Huber', (frisch) => F.geaenderteFirmendaten(alt, jetzt, frisch));
      staende = [F.firmenFelder(next)];
      p = next;
      rate = F.centsToText(next.hourlyRateCents);
      travel = F.centsToText(next.travelFlatCents);
    },
  };
};

console.log('[1] Firmendaten');
{
  const anders = { iban: 'AT021100000012345678', bic: 'BAWAATWW', kleinunternehmer: true, vatRate: 13, hourlyRateCents: 8900, street: 'Ringstraße 9', zip: '8020', paymentDays: 30, trade: 'elektro' };
  const sb = server(anders);
  const s = await seite();
  s.tippe({ phone: '0664 99' });
  await s.speichern(sb);
  const z = am(sb);
  check('nur das Telefon geändert: IBAN und BIC aus der App bleiben', z.iban === anders.iban && z.bic === anders.bic, z);
  check('… Kleinunternehmer und Steuersatz bleiben', z.kleinunternehmer === true && z.vatRate === 13, z);
  check('… Stundensatz, Anschrift und Zahlungsziel bleiben', z.hourlyRateCents === 8900 && z.street === 'Ringstraße 9' && z.zip === '8020' && z.paymentDays === 30, z);
  check('… das neue Telefon ist gespeichert, Preisliste und Gewerk sind noch da', z.phone === '0664 99' && z.materialPrices.filter === 1200 && z.trade === 'elektro', z);
  if (!ALT) {
    check('danach zeigt die Seite den Stand vom Server, auch den Stundensatz', s.p.iban === anders.iban && s.rate === '89,00', s.p);
    s.tippe({ email: 'b@example.org' });
    await s.speichern(sb);
    check('zweites Speichern schickt den alten Stundensatz nicht zurück', am(sb).hourlyRateCents === 8900 && am(sb).email === 'b@example.org');
  }
}
{
  const sb = server({ iban: 'AT021100000012345678', bic: 'BAWAATWW' });
  const s = await seite();
  s.tippe({ iban: 'AT48 3200 0000 1234 5864', bic: 'RLNWATWW' });
  await s.speichern(sb);
  check('neue Bank hier: IBAN und BIC gehen zusammen hinaus', am(sb).iban === 'AT483200000012345864' && am(sb).bic === 'RLNWATWW', am(sb));
  const nur = server({ bic: 'BAWAATWW', iban: 'AT021100000012345678' });
  const t = await seite();
  t.tippe({ iban: 'AT483200000012345864' });
  await t.speichern(nur);
  check('nur die IBAN getippt: die BIC von dieser Seite geht mit, keine fremde bleibt daneben', am(nur).bic === 'BKAUATWW', am(nur));
}
{
  const sb = server({ street: 'Ringstraße 9', zip: '8020', city: 'Linz' });
  const s = await seite();
  s.tippe({ street: 'Hauptplatz 1a' });
  await s.speichern(sb);
  check('Straße geändert: PLZ und Ort dazu', J([am(sb).street, am(sb).zip, am(sb).city]) === J(['Hauptplatz 1a', '8010', 'Graz']), am(sb));
  const k = server({ kleinunternehmer: true, vatRate: 13 });
  const t = await seite();
  t.tippe({ vatRate: 10 });
  await t.speichern(k);
  check('Steuersatz geändert: „Kleinunternehmer“ geht mit', am(k).vatRate === 10 && !am(k).kleinunternehmer, am(k));
}
{
  const sb = server({ iban: 'AT021100000012345678' });
  const s = await seite();
  s.tippe({ uid: ' ', phone: '', bic: 'BKAUATWW' }, '', undefined);
  await s.speichern(sb);
  const z = am(sb);
  check('bewusst geleert: UID, Telefon und Stundensatz sind am Server leer', !z.uid && !z.phone && z.hourlyRateCents === undefined, z);
  check('… die IBAN aus der App bleibt', z.iban === 'AT021100000012345678', z.iban);
}
{
  const buch = { beraterNr: '2002', mandantNr: '9', debitor: '200000', erloese: { 20: '4000' } };
  const sb = server({ accounting: buch });
  const s = await seite();
  s.tippe({ accounting: { ...profil.accounting, debitor: '210000' } });
  await s.speichern(sb);
  check('Kundenkonto geändert: Berater- und Mandantennummer aus der App bleiben', am(sb).accounting.debitor === '210000' && am(sb).accounting.beraterNr === '2002' && am(sb).accounting.mandantNr === '9', am(sb).accounting);
  const leer = server({ phone: '0664 5' });
  const t = await seite();
  t.tippe({ accounting: undefined });
  await t.speichern(leer);
  check('alle Konten geleert: leer am Server, das Telefon aus der App bleibt', !am(leer).accounting && am(leer).phone === '0664 5', am(leer));
}
{
  // In der App wurde der Betrieb auf Deutschland umgestellt, hier steht noch Österreich
  const sb = server({ land: 'DE', vatRate: 19 }, { land: 'DE' });
  const s = await seite();
  s.tippe({ phone: '0664 99' });
  await s.speichern(sb);
  check('Land inzwischen umgestellt: Land und Steuersatz bleiben deutsch', am(sb).land === 'DE' && am(sb).vatRate === 19, am(sb));
  if (!ALT) {
    const um = server({ land: 'DE', vatRate: 19 }, { land: 'DE' });
    const t = await seite();
    t.tippe({ vatRate: 13 });
    await t.speichern(um);
    check('… auch wenn hier noch ein österreichischer Satz gewählt wurde', am(um).land === 'DE' && am(um).vatRate === 19 && t.p.vatRate === 19, am(um));
  }
}
if (!ALT) {
  let sb = server();
  let s = await seite();
  await s.speichern(sb);
  check('nichts geändert → nichts gesendet', geschrieben(sb).length === 0);
  // Die Antwort bleibt aus, der Wert wird danach zurückgestellt
  sb = server();
  const wacklig = { ...sb, from: (t) => { const b = sb.from(t); const u = b.update; b.update = (z) => { const q = u(z); const dann = q.then; q.then = (res, rej) => dann(() => res({ data: null, error: { message: 'Failed to fetch' } }), rej); return q; }; return b; } };
  s = await seite();
  s.tippe({ iban: 'AT483200000012345864', bic: 'RLNWATWW' });
  let f = null;
  await s.speichern(wacklig).catch((e) => (f = e));
  check('Antwort bleibt aus: „keine Verbindung“, gespeichert wurde trotzdem', /keine Verbindung/.test(f?.message ?? '') && am(sb).bic === 'RLNWATWW', f?.message);
  s.tippe({ iban: profil.iban, bic: profil.bic });
  await s.speichern(sb);
  check('… Bank zurückgestellt: steht wieder da, statt „nichts geändert“', am(sb).iban === profil.iban && am(sb).bic === profil.bic, am(sb));
  sb = server({}, {}, { darfSchreiben: () => false });
  s = await seite();
  s.tippe({ phone: '1' });
  f = null;
  await s.speichern(sb).catch((e) => (f = e));
  check('kein Inhaber: „dafür fehlt dir die Berechtigung“ statt „Gespeichert.“', /fehlt dir die Berechtigung \(nur der Inhaber\)/.test(f?.message ?? ''), f?.message);
}

console.log('[2] Gelernte Preise');
{
  // wie Beleg.tsx (persist)
  const zeilen = [{ kind: 'material', text: 'Ventil', qty: 1, unit: 'Stk', unitPriceCents: 4500, vatRate: 20 }];
  const sb = server({ materialPrices: { filter: 1500, dichtung: 80 } });
  const geld = G.supabaseGeld(sb);
  const patch = (p) => { const m = G.learnPrices(p, zeilen); return m ? { materialPrices: m } : {}; };
  await geld.saveProfile('o', 'AT', 'Huber', ALT ? patch(profil) : patch);
  check('Preise, die die App inzwischen gelernt hat, bleiben', J(am(sb).materialPrices) === J({ filter: 1500, dichtung: 80, ventil: 4500 }), am(sb).materialPrices);
}

console.log('[3] Laufzettel: Zeit korrigieren');
{
  const iso = (h, m = 0) => new Date(2026, 11, 22, h, m, 17).toISOString();
  const zu = { beginn: iso(7), ende: iso(16) };
  const offen = { beginn: iso(7), ende: null };
  const w = (o) => ({ beginn: '07:00', ende: '', folgetag: false, ...o });
  const r = (x, alt) => Z.zeitenAusFormular(w(x), '2026-12-22', alt);
  check('Ende war eingetragen, Feld geleert → Hinweis, nichts zu senden', r({}, zu).fehler === 'Ein Ende, das schon eingetragen war, bleibt Pflicht.' && !('beginn' in r({}, zu)));
  check('… geändertes Ende geht', r({ ende: '16:30' }, zu).ende === new Date(2026, 11, 22, 16, 30).toISOString());
  check('… unverändert: gestempelte Zeiten mit Sekunden bleiben', J(r({ ende: '16:00' }, zu)) === J({ fehler: null, ...zu }));
  check('Zeit läuft noch: Beginn ändern geht ohne Ende', J(r({ beginn: '06:45' }, offen)) === J({ fehler: null, beginn: new Date(2026, 11, 22, 6, 45).toISOString(), ende: null }));
  check('Nachtragen ohne Ende geht wie bisher', r({}).fehler === null && r({}).ende === null);
  check('Ende vor Beginn und Folgetag wie bisher', /vor dem Beginn/.test(r({ ende: '05:00' }, offen).fehler) && r({ ende: '05:00', folgetag: true }, offen).ende === new Date(2026, 11, 23, 5, 0).toISOString());
}

console.log('[4] Oberfläche');
{
  const seiteTsx = quelle('src/installateurdex/geld/Firmendaten.tsx');
  check('Firmendaten speichern über geaenderteFirmendaten', /saveProfile\(org\.id, org\.land, org\.name, \(frisch\) => geaenderteFirmendaten\(alt, jetzt, frisch\)\)/.test(seiteTsx) && /staende\.current = \[firmenFelder\(next\)\]/.test(seiteTsx) && /setRate\(centsToText\(next\.hourlyRateCents\)\)/.test(seiteTsx));
  // Jedes Feld der Seite muss gespeichert werden können
  const felder = new Set([...seiteTsx.matchAll(/set\('(\w+)'/g)].map((m) => m[1]));
  const kennt = Object.keys(F.firmenFelder(profil));
  check('jedes Feld der Seite kommt beim Speichern vor', felder.size >= 15 && [...felder].every((k) => kennt.includes(k)), [...felder].filter((k) => !kennt.includes(k)));
  check('Beleg lernt in die Preisliste vom Server', /saveProfile\(org\.id, org\.land, org\.name, gelernt\)/.test(quelle('src/installateurdex/geld/Beleg.tsx')));
  const zeit = quelle('src/pinndex/pages/Arbeitszeit.tsx');
  check('Arbeitszeit: „leer = offen“ nur ohne eingetragenes Ende, danach neu laden', /\{start\.ende \? 'Ende' : 'Ende \(leer = offen\)'\}/.test(zeit) && /zeitenAusFormular\(w, basisTag, alt\)/.test(zeit) && /onSaved=\{\(\) => st\.refresh\(\)\}/.test(zeit));
}
ende();
