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

// Land in der App umgestellt: Im Profil steht noch das alte (das Portal schreibt es beim Speichern mit hinein)
const alt = { legalName: 'Betrieb', land: 'AT', vatRate: 20, uid: 'X' };
const um = await oeffnen(beleg({}, { recipient: { name: 'Kunde', land: 'DE', private: true } }), 'DE', alt);
check('Landwechsel AT → DE: Land, 19 % und deutsche Rechtssätze', um.p.land === 'DE' && um.p.vatRate === 19 && saetze(um.draft) === '19 0 10 19' && /§ 14b Abs\. 1/.test(J(I.legalNotes(um.draft, um.p))) && /§ 19 Abs\. 1 UStG/.test(J(I.legalNotes({ ...um.draft, vatMode: 'kleinunternehmer' }, um.p))), [um.p, I.legalNotes(um.draft, um.p)]);
check('Landwechsel DE → AT: 20 % statt 19 % oder 7 %', [19, 7].every((v) => { const q = A.vollesProfil('AT', 'B', { land: 'DE', vatRate: v }); return q.land === 'AT' && q.vatRate === 20; }));
check('eigener Satz, den es im Land gibt, bleibt', A.vollesProfil('DE', 'B', { land: 'AT', vatRate: 7 }).vatRate === 7 && A.vollesProfil('AT', 'B', { vatRate: 13 }).vatRate === 13 && A.vollesProfil('AT', 'B', { vatRate: 10 }).vatRate === 10 && A.vollesProfil('CH', 'B', { vatRate: 8.1 }).vatRate === 8.1);
await um.geld.saveProfile('o', 'DE', 'Betrieb', { iban: 'DE1' });
const danach = await um.geld.profile('o', 'DE', 'Betrieb');
check('nächstes Speichern im Portal zieht das gespeicherte Land nach', danach.land === 'DE' && danach.vatRate === 19 && danach.iban === 'DE1' && danach.uid === 'X', danach);
const offen = A.supabaseGeld(fakeClient({ org: [{ id: 'o', name: 'Betrieb', land: 'DE', invoice_profile: alt }] }));
const frisch = await offen.profile('o', 'AT', 'Betrieb');
check('in der App umgestellt, während das Portal offen ist: das Land am Server zählt', frisch.land === 'DE' && frisch.vatRate === 19, frisch);
check('Prüffälle: DE mit 10 → 19, AT mit 7 → 20', A.vollesProfil('DE', 'B', { vatRate: 10 }).vatRate === 19 && A.vollesProfil('AT', 'B', { vatRate: 7 }).vatRate === 20);
const fest = await oeffnen(beleg({ status: 'issued', number: 'RE-1', profile: alt }), 'DE', alt);
check('ausgestellter Beleg behält sein gespeichertes Profil', J(fest.inv.profile) === J(alt), fest.inv.profile);
check('Firmendaten bieten nur Sätze des Landes an', J(I.steuersaetze('DE')) === '[19,7]' && J(I.steuersaetze('AT')) === '[20,13,10]' && quelle('src/installateurdex/geld/Firmendaten.tsx').includes('{steuersaetze(p.land).map('));

// Menge leer oder unlesbar: melden und nicht ausstellen, statt die Position still mit 0 € zu drucken (wie App mengeFehlt)
const { toQty } = await lade('src/installateurdex/geld/util.ts');
const mitMenge = (menge, x = {}) => I.validate({ ...de.draft, lines: [pos({ vatRate: 19, qty: toQty(menge), ...x })] }, de.p).filter((t) => /Menge/.test(t));
check('leere, unlesbare und 0 als Menge werden gemeldet', ['', 'x', '0', '0,0'].every((m) => J(mitMenge(m)) === J(['Position 1 („Rohr“): Menge fehlt.'])), mitMenge(''));
check('lesbare Mengen nicht: 1, 2,5, 0,25, 1.500', ['1', '2,5', '0,25', '1.500'].every((m) => !mitMenge(m).length) && toQty('1.500') === 1500);
check('reine Textzeile ohne Preis und Menge bleibt erlaubt, mit Preis nicht', !mitMenge('', { kind: 'other', unitPriceCents: 0 }).length && mitMenge('', { kind: 'other', unitPriceCents: 500 }).length === 1);
check('gilt auch für Angebote', I.validate({ ...de.draft, kind: 'quote', lines: [pos({ vatRate: 19, qty: 0 })] }, de.p).some((t) => /Menge fehlt/.test(t)));

const an = await oeffnen(beleg({ kind: 'quote', status: 'issued', number: 'AN-1' }, { kind: 'quote' }), 'DE');
check('ausgestelltes Angebot bleibt, wie es ist', saetze(an.draft) === '0 0 10 0', saetze(an.draft));

// … beim Umwandeln zur Rechnung zählt der Satz des Betriebs (vorher: Rechnung mit 0 % ohne Hinweis)
const ohneNbsp = (s) => (s ?? '').replace(/[\u00a0\u202f]/g, ' ');
const hinweis = (q, d, p) => ohneNbsp(I.ohneSatzHinweis(q, d, p)?.text);
const DE = 'Im Angebot AN-1 fehlte bei 2 Positionen der USt-Satz. Eingesetzt sind 19 %. Dadurch wurden aus 410,00 € im Angebot 448,00 €. Bitte vor dem Ausstellen prüfen.';
const re = I.rechnungAusAngebot(an.inv, an.p, '2026-12-24');
check('verschicktes Angebot ohne Satz → Rechnung mit 19 %, eingetragene 0 % und 10 % bleiben', saetze(re) === '19 0 10 19' && re.kind === 'invoice' && re.fromQuote === 'AN-1', saetze(re));
check('… mit Hinweis auf die andere Summe', hinweis(an.inv, re, an.p) === DE, hinweis(an.inv, re, an.p));
check('… kein Knopf nötig, es ist schon eingesetzt', J(I.ohneSatzHinweis(an.inv, re, an.p).nullen) === '[]');
check('… das Angebot selbst ändert sich dabei nicht', saetze(an.inv.data) === '0 0 10 0' && J(an.inv.ohneSatz) === '[0,3]');
const komplett = await oeffnen(beleg({ kind: 'quote', status: 'issued', number: 'AN-2' }, { kind: 'quote', lines: [pos({ vatRate: 0 }), pos({ vatRate: 20 })] }), 'AT');
const reVoll = I.rechnungAusAngebot(komplett.inv, komplett.p, '2026-12-24');
check('Angebot mit allen Sätzen: kein Hinweis, Sätze wie im Angebot', saetze(reVoll) === '0 20' && !I.ohneSatzHinweis(komplett.inv, reVoll, komplett.p) && !('ohneSatz' in komplett.inv));
for (const vatMode of ['kleinunternehmer', 'reverseCharge']) {
  const q = await oeffnen(beleg({ kind: 'quote', status: 'issued', number: 'AN-3' }, { kind: 'quote', vatMode }), 'AT');
  const r = I.rechnungAusAngebot(q.inv, q.p, '2026-12-24');
  check(`${vatMode}: kein Hinweis, keine Umsatzsteuer`, !I.ohneSatzHinweis(q.inv, r, q.p) && I.totals(r).vatCents === 0);
}
check('ohne Angebot kein Hinweis', I.ohneSatzHinweis(null, re, an.p) === undefined);

// Gespeicherter Entwurf: Das Angebot wird über seine Nummer gesucht, der Hinweis kommt jedes Mal wieder (gleiche Fälle wie App)
const suche = (d) => server(beleg({ kind: 'quote', status: 'issued', number: 'AN-1' }, { kind: 'quote' })).angebotZu('o', d);
check('Rechnung findet ihr Angebot über fromQuote', (await suche({ kind: 'invoice', fromQuote: 'AN-1', lines: [] }))?.id === 'b');
check('neue Version findet das alte Angebot über replacesQuote', (await suche({ kind: 'quote', replacesQuote: 'AN-1', lines: [] }))?.id === 'b');
check('andere Nummer oder keine: nichts', (await suche({ kind: 'invoice', fromQuote: 'AN-9', lines: [] })) === null && (await suche({ kind: 'invoice', lines: [] })) === null);
check('gleiche Nummer bei einem anderen Betrieb: nichts', (await server(beleg({ kind: 'quote', status: 'issued', number: 'AN-1', org_id: 'x' })).angebotZu('o', { kind: 'invoice', fromQuote: 'AN-1', lines: [] })) === null);
const abgelegt = await oeffnen(beleg({}, JSON.parse(J(re))), 'DE');
check('gespeicherte Rechnung geöffnet: derselbe Hinweis', hinweis(an.inv, abgelegt.draft, an.p) === DE);

// Entwurf von vor der Korrektur: fest mit 0 % gespeichert. Von selbst ändert sich nichts, nur der Knopf setzt ein
const altD = (await oeffnen(beleg({}, { fromQuote: 'AN-1', lines: LUECKE.map((l) => ({ ...l, vatRate: l.vatRate ?? 0 })) }), 'DE')).draft;
const altH = I.ohneSatzHinweis(an.inv, altD, an.p);
check('alter Entwurf: Hinweis nennt die 0 %, nichts geändert', saetze(altD) === '0 0 10 0' && altH.text === 'Im Angebot AN-1 fehlte bei 2 Positionen der USt-Satz. In dieser Rechnung stehen sie mit 0 %. Bitte vor dem Ausstellen prüfen.' && J(altH.nullen) === '[0,3]', altH);
const drin = I.nullenErsetzen(altD, altH.nullen, an.p);
check('Knopf: nur diese Positionen, die echte 0 % bleibt, danach beide Summen', saetze(drin) === '19 0 10 19' && hinweis(an.inv, drin, an.p) === DE, [saetze(drin), hinweis(an.inv, drin, an.p)]);

const zwei = { number: 'AN-1', data: { ...an.inv.data, lines: [pos({ text: 'A', vatRate: null }), pos({ text: 'B', vatRate: 0 }), pos({ text: 'A', vatRate: 0 }), pos({ text: 'C', vatRate: null })] } };
const mit = (...l) => I.ohneSatzHinweis(zwei, { ...an.inv.data, kind: 'invoice', lines: l.map(([text, vatRate, mehr]) => pos({ text, vatRate, ...mehr })) }, an.p);
for (const [name, zeilen, soll] of [
  ['gleicher Text, einmal mit echten 0 %: die richtige Zeile', [['A', 0], ['B', 0], ['A', 0], ['C', 0]], '[0,3]'],
  ['Zeile davor gelöscht, Preis und Menge geändert', [['B', 0], ['A', 0], ['C', 0, { unitPriceCents: 1, qty: 4 }]], '[2]'],
  ['neue Zeile mit gewollten 0 %, Lücken schon gefüllt: kein Knopf', [['A', 19], ['B', 0], ['A', 0], ['C', 19], ['Neu', 0]], '[]'],
  ['verschoben und umbenannt: beide gefunden, die echte 0 % bleibt', [['B', 0], ['A', 0], ['A', 0], ['Pumpe neu', 0]], '[1,3]'],
]) check(name, J(mit(...zeilen)?.nullen) === soll, mit(...zeilen));
check('alle Lücken gelöscht oder selbst auf 7 % gestellt: kein Hinweis', !mit(['B', 0], ['A', 0]) && !mit(['A', 7], ['B', 0], ['A', 0], ['C', 7]));
check('eine selbst geändert: zählt nicht mehr mit, dann ohne Summen', mit(['A', 7], ['B', 0], ['A', 0], ['C', 19])?.text === 'Im Angebot AN-1 fehlte bei 1 Position der USt-Satz. Eingesetzt sind 19 %. Bitte vor dem Ausstellen prüfen.');
check('neue Version eines Angebots: „vor dem Verschicken“', I.ohneSatzHinweis(an.inv, { ...altD, kind: 'quote', replacesQuote: 'AN-1' }, an.p).text === 'Im Angebot AN-1 fehlte bei 2 Positionen der USt-Satz. In diesem Angebot stehen sie mit 0 %. Bitte vor dem Verschicken prüfen.');

// Rabatt aufs Ganze: Die App legt ihn für Positionen ohne Satz mit 0 % ab. Er muss mit umziehen, sonst steht zu viel Umsatzsteuer da
const rabatt = (cent, mehr = {}) => ({ kind: 'other', text: 'Rabatt 10 % auf alle Positionen', qty: 1, unit: 'pauschal', unitPriceCents: -cent, vatRate: 0, totalDiscount: true, ...mehr });
const mitRabatt = async (lines, totalDiscount = { pct: 10 }) => {
  const q = await oeffnen(beleg({ kind: 'quote', status: 'issued', number: 'AN-4' }, { kind: 'quote', totalDiscount, lines }), 'DE');
  const r = I.rechnungAusAngebot(q.inv, q.p, '2026-12-24');
  return { draft: r, hinweis: hinweis(q.inv, r, q.p), t: I.totals(r), zeilen: r.lines.filter((l) => l.totalDiscount).map((l) => [l.vatRate, l.unitPriceCents, l.text]) };
};
const r1 = await mitRabatt([pos({}), rabatt(1000)]);
check('10 % Rabatt auf eine Position ohne Satz: 107,10 € statt 109,00 €', r1.t.grossCents === 10710 && J(r1.zeilen) === J([[19, -1000, 'Rabatt 10 % auf alle Positionen']]), [r1.t.byRate, r1.zeilen]);
check('… der Hinweis nennt dieselben Summen', r1.hinweis.includes('aus 90,00 € im Angebot 107,10 €'), r1.hinweis);
const r2 = await mitRabatt([pos({}), pos({ vatRate: 0 }), rabatt(2000)]);
check('mit eingetragenen 0 % daneben: je Satz eine Rabatt-Zeile, Betrag gleich', r2.t.grossCents === 10710 + 9000 && J(r2.zeilen.map((x) => x.slice(0, 2))) === J([[19, -1000], [0, -1000]]), r2.zeilen);
const r3 = await mitRabatt([pos({}), rabatt(2500)]);
check('Rabatt von Hand geändert: der geänderte Betrag zählt', r3.t.netCents === 7500 && r3.zeilen[0][0] === 19, r3.zeilen);
check('Rabatt gelöscht: er kommt nicht zurück', (await mitRabatt([pos({})])).zeilen.length === 0);
const r4 = await mitRabatt([pos({ vatRate: 19 }), rabatt(1000, { vatRate: 19 })]);
check('Angebot mit allen Sätzen: Rabatt bleibt, wie er ist', J(r4.draft.lines[1]) === J({ ...rabatt(1000, { vatRate: 19 }) }) && r4.t.grossCents === 10710, r4.draft.lines[1]);
const altR = { ...an.inv.data, kind: 'invoice', totalDiscount: { pct: 10 }, lines: [pos({ text: 'A', vatRate: 0 }), pos({ text: 'B', vatRate: 0 }), rabatt(2000)] };
const altK = I.nullenErsetzen(altR, [0], an.p);
check('Knopf nimmt den Rabatt mit: je Satz eine Zeile, Betrag gleich', J(altK.lines.map((l) => [l.vatRate, l.unitPriceCents])) === J([[19, 10000], [0, 10000], [19, -1000], [0, -1000]]) && I.totals(altK).grossCents === 19710, altK.lines);

const seite = quelle('src/installateurdex/geld/Beleg.tsx');
check('Hinweis lebt mit dem Entwurf, steht auch in der Rückfrage, Angebot wird vor dem Ausstellen noch einmal gesucht', seite.includes('const ustHinweis = editable ? ohneSatzHinweis(angebot, draft, profile) : undefined;') && seite.includes('let ust = ustHinweis?.text;') && seite.includes('const a = await geld.angebotZu(org.id, draft).catch(() => undefined);') && /window\.confirm\([\s\S]{0,900}\$\{ust \?/.test(seite));
check('während der Suche geändert: nicht den alten Stand ausstellen', /if \(!offen\.current\) return;[^]*?if \(aktuell\.current\.draft !== draft \|\| aktuell\.current\.siteId !== siteId\) \{\s*setNotice\([^;]*;\s*return;/.test(seite));
check('während Speichern und Ausstellen sind alle Felder gesperrt', /<fieldset disabled=\{!!busy\}[^>]*>\s*<div className="idx-cols"/.test(seite) && /<\/div>\s*<\/fieldset>\s*\{pickerOpen && \(/.test(seite));
check('Firmendaten und Einstellungen sperren beim Speichern, Prüfpunkte behalten Getipptes', quelle('src/installateurdex/geld/Firmendaten.tsx').includes('<fieldset disabled={saving}') && quelle('src/installateurdex/pages/Settings.tsx').includes('<fieldset disabled={!isOwner || busy}') && quelle('src/installateurdex/pruefpunkte/Pruefpunkte.tsx').includes('setChecks((c) => (c === checks ? now : c))'));
check('Knopf nur bei Positionen mit 0 %', /ustHinweis\.nullen\.length > 0 && \(\s*<button/.test(seite) && /idx-geld-achtung">\s*<b>⚠️ Achtung:<\/b> \{ustHinweis\.text\}/.test(seite));
check('Editor ergänzt nur Entwürfe, beim Öffnen und nach dem Speichern', seite.includes("draft: inv.status === 'draft' ? entwurfErgaenzen(inv.data, profile) : inv.data,") && seite.includes("const d = next.status === 'draft' ? entwurfErgaenzen(next.data, profile) : next.data;") && seite.includes('draft: rechnungAusAngebot(q, profile, localDay()),'));
ende();
