// AngebotDex-Portal: In der App fehlten nach dem Speichern eines neuen Preises die Vorgaben des Betriebs (bis 1.0.33). Entwürfe
// konnten so Positionen ohne USt-Satz und Kunden ohne Land enthalten. Das Portal machte daraus still 0 %: Wer den Entwurf öffnete
// und ausstellte, schrieb eine Rechnung ohne Umsatzsteuer. Gleiche Regel wie die App (lib/invoice.ts saetzeErgaenzen).
//   Aufruf:  node tests/angebotdex-entwurf-ohne-satz.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const A = await lade('src/installateurdex/geld/api.ts');
const I = await lade('src/installateurdex/geld/invoice.ts');
const J = JSON.stringify;

const pos = (mehr) => ({ kind: 'material', text: 'Rohr', qty: 1, unit: 'Stk', unitPriceCents: 10000, ...mehr });
/** ohne Satz · eingetragene 0 % · eingetragene 10 % · Satz null (so kommt NaN an) */
const LUECKE = [pos({}), pos({ vatRate: 0 }), pos({ vatRate: 10 }), pos({ vatRate: null })];
const beleg = (mehr = {}, data = {}) => ({
  id: 'b', org_id: 'o', kind: 'invoice', status: 'draft', number: null, net_cents: 40000, vat_cents: 0, gross_cents: 40000, created_at: '2026-12-20T08:00:00Z',
  data: { kind: 'invoice', recipient: { name: 'Kunde', private: true }, serviceDate: '2026-12-20', vatMode: 'normal', lines: LUECKE, ...data }, ...mehr,
});
let gesendet = [];
const rpc = { invoice_issue: (a) => (gesendet.push(a), { data: { number: 'RE-9' }, error: null }) };
const server = (zeile, profil = null) => A.supabaseGeld(fakeClient({ org: [{ id: 'o', name: 'Betrieb', invoice_profile: profil }], invoice: [zeile] }, { rpc }));
/** wie der Editor: Entwürfe ergänzt, alles andere wie gespeichert */
const oeffnen = async (zeile, land, profil) => {
  const geld = server(zeile, profil);
  const p = await geld.profile('o', land, 'Betrieb');
  const inv = await geld.invoice('b');
  return { geld, p, inv, draft: inv.status === 'draft' ? I.entwurfErgaenzen(inv.data, p) : inv.data };
};
const saetze = (d) => d.lines.map((l) => l.vatRate).join(' ');

for (const [land, satz, ust] of [['DE', 19, 4800], ['AT', 20, 5000]]) {
  const r = await oeffnen(beleg(), land);
  check(`${land}: fehlender Satz wird ${satz} %, eingetragene 0 % und 10 % bleiben`, saetze(r.draft) === `${satz} 0 10 ${satz}`, saetze(r.draft));
  check(`${land}: Kunde ohne Land bekommt das Land des Betriebs`, r.draft.recipient.land === land, r.draft.recipient);
  check(`${land}: Summe stimmt, nirgends NaN`, I.totals(r.draft).vatCents === ust && !/NaN|null/.test(J(I.totals(r.draft))), I.totals(r.draft));
}
const eigen = await oeffnen(beleg(), 'AT', { vatRate: 13, land: 'AT' });
check('eigener Satz in den Firmendaten geht vor', saetze(eigen.draft) === '13 0 10 13', saetze(eigen.draft));

const de = await oeffnen(beleg(), 'DE');
await de.geld.saveDraft({ id: 'b', orgId: 'o', kind: 'invoice', data: de.draft });
const wieder = await de.geld.invoice('b');
check('nach dem Speichern stehen Satz, Land und Summen in der Datenbank', saetze(wieder.data) === '19 0 10 19' && wieder.data.recipient.land === 'DE' && wieder.vatCents === 4800 && wieder.grossCents === 44800, wieder);

for (const vatMode of ['kleinunternehmer', 'reverseCharge']) {
  const r = await oeffnen(beleg({}, { vatMode }), 'DE');
  check(`${vatMode}: keine Umsatzsteuer, kein Hinweis auf fehlenden Satz`, I.totals(r.draft).vatCents === 0 && I.totals(r.draft).grossCents === 40000 && !I.validate(r.draft, r.p).some((x) => x.includes('USt-Satz')), I.totals(r.draft));
}

for (const status of ['issued', 'paid', 'canceled']) {
  const r = await oeffnen(beleg({ status, number: 'RE-1', profile: { legalName: 'Betrieb' } }), 'DE');
  check(`${status}: genau wie gespeichert, auch ohne Land`, saetze(r.draft) === '0 0 10 0' && r.draft.recipient.land === undefined && J(r.inv.profile) === J({ legalName: 'Betrieb' }) && I.totals(r.draft).vatCents === 1000, r.draft);
}

const voll = await oeffnen(beleg({}, { recipient: { name: 'Kunde', land: 'AT' }, lines: [pos({ vatRate: 0 }), pos({ vatRate: '20' })] }), 'DE');
check('vollständiger Entwurf bleibt, wie er ist', voll.draft === voll.inv.data && saetze(voll.draft) === '0 20' && voll.draft.recipient.land === 'AT', voll.draft);

// Liste: kennt die Firmendaten nicht, zeigt aber nie NaN und nie zu wenig
check('Liste ohne Firmendaten: Summe mit dem höchsten Satz auf dem Beleg', A.openCents(de.inv) === 43000, A.openCents(de.inv));
check('Liste: mit Land am Kunden der Normalsatz dieses Landes', A.openCents((await oeffnen(beleg({}, { recipient: { land: 'DE' } }), 'DE')).inv) === 44800);

// Prüfliste und letzte Sperre vor dem Ausstellen
const fehlt = I.validate(de.inv.data, de.p).filter((x) => /USt-Satz/.test(x));
check('ohne Satz nennt die Prüfliste die Position', J(fehlt) === J(['Position 1 („Rohr“): USt-Satz fehlt.', 'Position 4 („Rohr“): USt-Satz fehlt.']), fehlt);
check('Betrieb ohne Land: nicht ausstellen', I.validate(de.draft, { ...de.p, land: undefined }).includes('Land des Betriebs fehlt.') && !I.validate(de.draft, de.p).some((x) => /Land|USt-Satz/.test(x)));
const ausstellen = (zeile) => server(zeile).issue('b', de.p).catch((e) => e.message);
const halt = await ausstellen(beleg());
check('Ausstellen ohne Satz: nichts geht an den Server', /fehlt der USt-Satz/.test(halt) && gesendet.length === 0, halt);
const geht = await ausstellen(beleg({}, { lines: [pos({ vatRate: 0 }), pos({ vatRate: 19 })] }));
check('Ausstellen mit eingetragenen 0 % geht', geht === 'RE-9' && gesendet.length === 1 && gesendet[0].p_vat === 1900, [geht, gesendet]);

const p = A.vollesProfil('DE', 'Betrieb', { land: null, vatRate: null, paymentDays: null, iban: 'X', hourlyRateCents: 6500 });
check('Firmendaten mit leerem Land und Satz: Vorgaben gelten, der Rest bleibt', p.land === 'DE' && p.vatRate === 19 && p.paymentDays === 14 && p.iban === 'X' && p.hourlyRateCents === 6500, p);
check('Firmendaten: gespeichertes Land bestimmt den Satz, eingetragene 0 bleibt', A.vollesProfil('AT', 'B', { land: 'DE' }).vatRate === 19 && A.vollesProfil('AT', 'B', { vatRate: 0 }).vatRate === 0);

const an = await oeffnen(beleg({ kind: 'quote', status: 'issued', number: 'AN-1' }, { kind: 'quote' }), 'DE');
check('ausgestelltes Angebot bleibt, wie es ist', saetze(an.draft) === '0 0 10 0', saetze(an.draft));

const seite = quelle('src/installateurdex/geld/Beleg.tsx');
check('Editor ergänzt nur Entwürfe, beim Öffnen und nach dem Speichern', seite.includes("draft: inv.status === 'draft' ? entwurfErgaenzen(inv.data, profile) : inv.data,") && seite.includes("setDraft(next.status === 'draft' ? entwurfErgaenzen(next.data, profile) : next.data);") && seite.includes('entwurfErgaenzen(invoiceDraftFromQuote('));
ende();
