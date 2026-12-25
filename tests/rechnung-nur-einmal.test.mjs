// Schwaches Netz beim Speichern: Der Server hat den Auftrag ausgeführt, nur die Antwort kommt nicht an. Der Kunde tippt noch einmal.
// Dann darf kein zweiter Entwurf, keine zweite Mahnstufe und keine zweite Rechnung entstehen, und die Seite darf nicht
// „nicht ausgestellt“ sagen. AngebotDex (geld/api.ts, geld/Beleg.tsx) und ObjektDex (rechnungDaten.ts, pages/Rechnung.tsx).
//   Aufruf:  node tests/rechnung-nur-einmal.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const A = await lade('src/installateurdex/geld/api.ts');
const O = await lade('src/objektdex/rechnungDaten.ts');
const R = await lade('src/objektdex/rechnung/einmal.ts');
const NETZ = { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } };
const fehlerVon = (f) => f().then((x) => ({ wert: x }), (e) => e);

// ---- AngebotDex: Server mit den Regeln aus supabase/rechnung.sql -----------------------------------------------------------
const entwurf = { kind: 'invoice', recipient: { name: 'Kunde', land: 'DE' }, serviceDate: '2026-12-20', vatMode: 'normal', lines: [{ kind: 'labor', text: 'Arbeitszeit', qty: 1, unit: 'h', unitPriceCents: 10000, vatRate: 19 }] };
const zeile = (mehr = {}) => ({ id: 'b', org_id: 'o', kind: 'invoice', status: 'draft', number: null, reminder_level: 0, net_cents: 10000, vat_cents: 1900, gross_cents: 11900, created_at: '2026-12-20T08:00:00Z', data: entwurf, ...mehr });
function server(invoice) {
  const t = { org: [{ id: 'o', name: 'Betrieb', land: 'DE' }], invoice };
  let nr = 0;
  const finde = (a) => t.invoice.find((x) => x.id === a.p_id);
  const rpc = {
    invoice_issue: (a) => {
      const v = finde(a);
      if (v.status !== 'draft') return { data: { error: 'not_draft', number: v.number }, error: null };
      Object.assign(v, { status: 'issued', number: `RE-${++nr}` });
      return { data: { number: v.number }, error: null };
    },
    invoice_set_status: (a) => {
      const v = finde(a);
      const erlaubt = { paid: ['issued'], issued: ['paid'], canceled: ['issued', 'paid'] }[a.p_status];
      if (!erlaubt.includes(v.status)) return { data: { error: 'transition', from: v.status, to: a.p_status }, error: null };
      Object.assign(v, { status: a.p_status, paid_at: a.p_status === 'paid' ? `${a.p_paid_at ?? '2026-12-25'}T11:00:00Z` : null });
      if (a.p_status !== 'canceled') return { data: { ok: true }, error: null };
      t.invoice.push(zeile({ id: `st-${++nr}`, kind: 'credit', status: 'issued', number: `ST-${nr}`, cancels_id: v.id }));
      return { data: { ok: true, credit_id: `st-${nr}`, credit_number: `ST-${nr}` }, error: null };
    },
    invoice_remind: (a) => ({ data: { ok: true, level: ++finde(a).reminder_level }, error: null }),
  };
  const sb = fakeClient(t, { rpc });
  /** was als Nächstes schiefgeht: 'verloren' = ausgeführt, Antwort weg · 'weg' = kommt gar nicht an */
  const stoerung = [];
  const naechste = (name) => (stoerung[0]?.name === name ? stoerung.shift().art : null);
  const klient = {
    rpc: async (name, a) => {
      const s = naechste(name);
      if (s === 'weg') return NETZ;
      const r = await sb.rpc(name, a);
      return s ? NETZ : r;
    },
    from: (tabelle) => {
      const b = sb.from(tabelle);
      let aktion = 'select';
      let gesperrt = false;
      const upsert = b.upsert;
      b.upsert = (o, op) => {
        aktion = 'upsert';
        gesperrt = t.invoice.some((x) => x.id === o.id && (x.status ?? 'draft') !== 'draft'); // RLS invoice_update: nur Entwürfe
        return upsert(o, op);
      };
      const dann = b.then;
      b.then = (res, rej) => {
        if (gesperrt) return res({ data: null, error: { message: 'new row violates row-level security policy (USING expression) for table "invoice"', code: '42501' } });
        const s = naechste(aktion);
        if (s === 'weg') return res(NETZ);
        return dann((r) => res(s ? NETZ : r), rej);
      };
      return b;
    },
  };
  return { t, geld: A.supabaseGeld(klient), stoerung, v: () => t.invoice.find((x) => x.id === 'b') };
}
const profil = A.vollesProfil('DE', 'Betrieb', null);

{
  const s = server([]);
  s.stoerung.push({ name: 'upsert', art: 'verloren' });
  const neu = { id: 'fest', orgId: 'o', kind: 'invoice', data: entwurf };
  const f = await fehlerVon(() => s.geld.saveDraft(neu));
  await s.geld.saveDraft(neu);
  check('Entwurf: zweiter Versuch mit derselben Kennung trifft denselben Entwurf', f instanceof Error && s.t.invoice.length === 1, s.t.invoice.length);
}
{
  const s = server([zeile()]);
  s.stoerung.push({ name: 'invoice_issue', art: 'verloren' });
  const r = await fehlerVon(() => s.geld.issue('b', profil));
  check('Ausstellen, Antwort verloren: Erfolg mit der echten Nummer', r.wert === 'RE-1', r.message ?? r);
}
{
  const s = server([zeile()]);
  s.stoerung.push({ name: 'invoice_issue', art: 'weg' });
  const r = await fehlerVon(() => s.geld.issue('b', profil));
  check('Ausstellen kam nicht an: Fehler nennt die Verbindung, Entwurf bleibt', /keine Verbindung/.test(r.message) && !(r instanceof A.AusgangOffen) && s.v().status === 'draft', r.message);
  check('… der nächste Versuch stellt aus', (await s.geld.issue('b', profil)) === 'RE-1');
}
{
  const s = server([zeile()]);
  const geld = s.geld;
  s.stoerung.push({ name: 'invoice_issue', art: 'verloren' }, { name: 'select', art: 'weg' });
  const r = await fehlerVon(() => geld.issue('b', profil));
  check('Ausstellen, auch Nachsehen geht nicht: „nicht ausgestellt“ wird nicht behauptet', r instanceof A.AusgangOffen && !/nicht ausgestellt|nicht möglich/.test(r.message), r.message);
  const zwei = await fehlerVon(() => geld.saveDraft({ id: 'b', orgId: 'o', kind: 'invoice', data: entwurf }));
  check('… danach erkennt schon das Speichern den ausgestellten Beleg', zwei instanceof A.SchonAusgestellt && zwei.beleg.number === 'RE-1' && /RE-1 ist schon ausgestellt/.test(zwei.message), zwei.message ?? zwei);
}
{
  const s = server([zeile({ status: 'issued', number: 'RE-7' })]);
  s.stoerung.push({ name: 'invoice_remind', art: 'verloren' });
  const r = await fehlerVon(() => s.geld.remind('b', 0));
  check('Mahnen, Antwort verloren: Stufe 1, einmal gezählt', r.wert?.level === 1 && !r.wert.schon && s.v().reminder_level === 1, r);
}
{
  const s = server([zeile({ status: 'issued', number: 'RE-7', reminder_level: 1 })]);
  const r = await s.geld.remind('b', 0); // die Seite zeigt noch Stufe 0
  check('Mahnen von einer veralteten Seite: nicht noch einmal gezählt', r.level === 1 && r.schon === true && s.v().reminder_level === 1, r);
  const zwei = await s.geld.remind('b', 1);
  check('Mahnen von der aktuellen Seite: nächste Stufe', zwei.level === 2 && !zwei.schon, zwei);
  s.stoerung.push({ name: 'select', art: 'weg' });
  const drei = await fehlerVon(() => s.geld.remind('b', 2));
  check('Mahnen ohne Netz: sagt „nicht vermerkt“ und zählt nicht', /Mahnstufe nicht vermerkt/.test(drei.message) && s.v().reminder_level === 2, drei.message);
}
{
  const s = server([zeile({ status: 'issued', number: 'RE-7' })]);
  s.stoerung.push({ name: 'invoice_set_status', art: 'verloren' });
  const r = await fehlerVon(() => s.geld.setStatus('b', 'canceled', 'Preis falsch'));
  check('Storno, Antwort verloren: Erfolg mit der Stornorechnung', r.wert?.creditNumber === 'ST-1' && s.t.invoice.length === 2, r);
  const zwei = await s.geld.setStatus('b', 'canceled', 'Preis falsch');
  check('Storno noch einmal: dieselbe Stornorechnung, keine zweite', zwei.schon === true && zwei.creditNumber === 'ST-1' && s.t.invoice.length === 2, zwei);
}
{
  const s = server([zeile({ status: 'issued', number: 'RE-7' })]);
  s.stoerung.push({ name: 'invoice_set_status', art: 'verloren' });
  const r = await fehlerVon(() => s.geld.setStatus('b', 'paid', undefined, '2026-12-22'));
  check('Bezahlt, Antwort verloren: Erfolg', r.wert && !r.wert.schon && s.v().status === 'paid', r);
  const zwei = await s.geld.setStatus('b', 'paid', undefined, '2026-12-24');
  check('Bezahlt noch einmal: nennt den gebuchten Tag, nicht den neuen', zwei.schon === true && zwei.paidAt.startsWith('2026-12-22'), zwei);
  const falsch = await fehlerVon(() => server([zeile({ status: 'canceled', number: 'RE-8' })]).geld.setStatus('b', 'paid'));
  check('Storniert → bezahlt bleibt verboten', /nicht möglich/.test(falsch.message), falsch);
}
const beleg = quelle('src/installateurdex/geld/Beleg.tsx');
check('Editor: feste Kennung für neue Belege, die Stufe der Seite geht mit', /const belegId = stored\?\.id \?\? neueId;/.test(beleg) && /id: belegId/.test(beleg) && /const \[neueId\] = useState\(/.test(beleg) && /geld\.remind\(stored\.id, stored\.reminderLevel \?\? 0\)/.test(beleg));
check('Editor: ausgestellter Beleg ersetzt den veralteten Entwurf', /e instanceof SchonAusgestellt\) \{\s*adopt\(e\.beleg\)/.test(beleg));

// ---- ObjektDex: Der Server kennt die Kennung (NACHTRAG-RECHNUNG-NUR-EINMAL-2026-12-25) und gibt beim zweiten Mal die vorhandene
//      Rechnung zurück. Hier läuft der echte Aufruf der Seite (rechnungSupabase + rechnung/einmal.ts) gegen einen nachgestellten.
//      Die offene Kennung liegt im Browser je Konto und Objekt.
const browser = new Map();
globalThis.localStorage = { getItem: (k) => browser.get(k) ?? null, setItem: (k, v) => void browser.set(k, String(v)), removeItem: (k) => void browser.delete(k) };
let kontoNr = 0;
const anfrage = (o = {}) => ({
  property_id: 'haus-1', leistung_von: '2026-12-01', leistung_bis: '2026-12-31', empfaenger: { name: 'Hausverwaltung ', anschrift: 'Platz 1', uid: '' },
  positionen: [{ text: 'Pauschale Dezember', detail: '', menge: 1, einheit: 'Monat', einzelpreis_cent: 12000, art: 'arbeit' }], einsatz_ids: [], bemerkung: '', ...o,
});
const datenAus = (p) => ({
  leistung_von: p.leistung_von, leistung_bis: p.leistung_bis, empfaenger: { ...p.empfaenger, name: p.empfaenger.name.trim(), privat: !!p.empfaenger.privat }, bemerkung: p.bemerkung.trim(),
  positionen: p.positionen.map((x, i) => ({ nr: i + 1, ...x })), anlage: p.einsatz_ids.map((id) => ({ id })), summen: { brutto_cent: p.positionen.reduce((n, x) => n + x.menge * x.einzelpreis_cent, 0) },
});
function odServer(konto = `konto-${++kontoNr}`) {
  const s = { konto, versucht: [], zeilen: [], gesendet: [], plan: { rechnung_erstellen: [], rechnung_liste: [], rechnung_laden: [] } };
  const tun = {
    rechnung_erstellen: ({ p }) => {
      s.gesendet.push(p.id);
      const alt = s.zeilen.find((z) => z.id === p.id);
      const aus = (z) => ({ id: z.id, nummer: z.nummer, daten: z.daten, pruefcode: 'x' });
      if (alt) return { ...aus(alt), schon: true, storniert: !!alt.storniert_durch };
      const z = { id: p.id, nummer: `2026-000${s.zeilen.length + 1}`, art: 'rechnung', storniert_durch: null, objekt: p.property_id, daten: datenAus(p), erstellt_am: new Date().toISOString() };
      s.zeilen.push(z);
      return aus(z);
    },
    rechnung_liste: ({ p_property }) => s.zeilen.filter((z) => z.objekt === p_property).map((z) => ({ ...z, leistung_von: z.daten.leistung_von, leistung_bis: z.daten.leistung_bis, brutto_cent: z.daten.summen.brutto_cent })),
    rechnung_laden: ({ p_rechnung }) => s.zeilen.find((z) => z.id === p_rechnung),
  };
  const client = {
    rpc: async (name, args) => {
      const was = s.plan[name].shift();
      if (name === 'rechnung_erstellen') s.versucht.push(args.p.id);
      if (was === 'weg') return NETZ;
      if (was === 'nein') return { data: null, error: { message: 'Schon abgerechnet', hint: 'rechnung_doppelt', code: 'P0001' } };
      const data = structuredClone(tun[name](args));
      return was === 'verloren' ? NETZ : { data, error: null };
    },
  };
  s.oeffnen = () => (s.api = O.rechnungSupabase(client, konto));
  s.oeffnen();
  return s;
}
let nr = 0;
const tippen = (s, p = anfrage()) => fehlerVon(() => R.einmalErstellen(s.api, p, datenAus(p), s.api.kennungen, () => `kennung-${++nr}`)).then((r) => r.wert ?? r);
{
  const s = odServer();
  const eins = await tippen(s);
  const zwei = await tippen(s);
  check('ObjektDex, ohne Störung: erstellt, eine gewollte zweite Rechnung bleibt möglich', eins.nummer === '2026-0001' && zwei.nummer === '2026-0002' && s.gesendet[0] !== s.gesendet[1], [eins, zwei]);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('verloren');
  const r = await tippen(s);
  check('ObjektDex, Antwort verloren: die gespeicherte Rechnung kommt zurück', r.nummer === '2026-0001' && s.zeilen.length === 1 && browser.size === 0, r);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('verloren');
  s.plan.rechnung_liste.push('weg');
  const eins = await tippen(s);
  check('ObjektDex, auch das Nachsehen scheitert: nichts behauptet', /lässt sich gerade nicht nachsehen/.test(eins.message) && s.zeilen.length === 1, eins.message);
  const anders = anfrage({ bemerkung: 'neu' });
  const zwei = await tippen(s, anders);
  check('ObjektDex, inzwischen geändert: nennt die gespeicherte Rechnung, legt nichts an', zwei.hint === 'rechnung_schon' && /schon als Rechnung 2026-0001 gespeichert/.test(zwei.message) && s.zeilen.length === 1, zwei.message);
  s.zeilen[0].storniert_durch = '2026-0009';
  const drei = await tippen(s, anders);
  check('ObjektDex, erste Fassung storniert: die geänderte entsteht als neue Rechnung', drei.nummer === '2026-0002' && drei.daten.bemerkung === 'neu' && s.zeilen.length === 2, drei);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('verloren', 'verloren', 'weg');
  s.plan.rechnung_liste.push('weg', 'weg', 'weg');
  for (let i = 0; i < 3; i++) await tippen(s);
  const r = await tippen(s);
  check('ObjektDex, viermal getippt bei schlechtem Netz: eine Rechnung', r.nummer === '2026-0001' && s.zeilen.length === 1 && new Set(s.gesendet).size === 1, s.gesendet);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('weg');
  const eins = await tippen(s);
  const zwei = await tippen(s);
  check('ObjektDex, erster Versuch kam nicht an: der zweite legt an', /Verbindung/.test(eins.message) && zwei.nummer === '2026-0001' && s.zeilen.length === 1, s.zeilen.length);
  s.plan.rechnung_erstellen.push('nein');
  const nein = await tippen(s);
  check('ObjektDex, Ablehnung vom Server: Hinweis bleibt', nein.hint === 'rechnung_doppelt' && s.zeilen.length === 1, nein);
  s.plan.rechnung_erstellen.push('verloren');
  s.plan.rechnung_liste.push('weg');
  await tippen(s);
  const anderes = await tippen(s, anfrage({ property_id: 'haus-2' }));
  check('ObjektDex, anderes Objekt: eigene Kennung, eigene Rechnung', anderes.nummer === '2026-0003', anderes);
}
{
  const s = odServer();
  browser.clear();
  s.plan.rechnung_erstellen.push('verloren');
  s.plan.rechnung_liste.push('weg');
  await tippen(s);
  check('ObjektDex, Ausgang offen: Die Kennung liegt je Konto und Objekt im Browser', browser.get(`objektdex.rechnungOffen.${s.konto}.haus-1`) === s.gesendet[0], [...browser]);
  s.oeffnen();
  const doch = await R.dochGespeichert(s.api.kennungen, 'haus-1', await s.api.liste('haus-1'));
  check('ObjektDex, Seite neu geöffnet: nennt die trotz Abbruch gespeicherte Rechnung, einmal', doch?.nummer === '2026-0001' && browser.size === 0 && (await R.dochGespeichert(s.api.kennungen, 'haus-1', await s.api.liste('haus-1'))) === null, doch);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('weg');
  s.plan.rechnung_liste.push('weg');
  await tippen(s);
  s.oeffnen();
  const nichts = await R.dochGespeichert(s.api.kennungen, 'haus-1', await s.api.liste('haus-1'));
  const r = await tippen(s);
  check('ObjektDex, nicht angekommen und neu geöffnet: nichts behauptet, dieselbe Kennung geht noch einmal hinaus', nichts === null && r.nummer === '2026-0001' && s.versucht.length === 2 && s.versucht[0] === s.versucht[1] && browser.size === 0, [nichts, r, s.versucht]);
}
{
  const s = odServer();
  s.plan.rechnung_erstellen.push('verloren');
  s.plan.rechnung_liste.push('weg');
  await tippen(s);
  const jaenner = anfrage({ leistung_von: '2027-01-01', leistung_bis: '2027-01-31' });
  const eins = await tippen(s, jaenner);
  check('ObjektDex, inzwischen anderer Zeitraum: nennt die gespeicherte Rechnung mit Zeitraum, legt nichts an', eins.hint === 'rechnung_schon' && /doch gespeichert: Rechnung 2026-0001, Leistungszeitraum 01\.12\.2026 – 31\.12\.2026\./.test(eins.message) && s.zeilen.length === 1 && browser.size === 0, eins.message);
  const zwei = await tippen(s, jaenner);
  check('… erst der nächste Tipp erstellt die neue', zwei.nummer === '2026-0002' && zwei.daten.leistung_von === '2027-01-01' && s.zeilen.length === 2, zwei);
}
{
  const zu = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('gesperrt'); }, removeItem() { throw new Error('gesperrt'); } };
  const s = odServer();
  s.plan.rechnung_erstellen.push('verloren');
  s.plan.rechnung_liste.push('weg');
  await tippen(s);
  const r = await tippen(s);
  globalThis.localStorage = zu;
  check('ObjektDex, Browser-Speicher gesperrt: solange die Seite offen ist, trotzdem nur eine Rechnung', r.nummer === '2026-0001' && s.zeilen.length === 1, r);
}
{
  const seite = quelle('src/objektdex/pages/Rechnung.tsx');
  check('ObjektDex-Seite erstellt nur über einmalErstellen, mit Vorschau und eigener Kennung', !/api\.erstellen\(/.test(seite) && /einmalErstellen\(api, anfrage, daten, api\.kennungen, \(\) => crypto\.randomUUID\(\)\)/.test(seite));
  check('… frischt beim Zurückkehren in den Tab nur die Liste auf (Getipptes bleibt)', /addEventListener\('visibilitychange', zurueckImTab\)/.test(seite) && /setG\(\(x\) => x && \{ \.\.\.x, liste \}\)/.test(seite));
  check('… klärt die offene Kennung nur beim Öffnen', /!alive \|\| vorbelegt\.current \? null : await dochGespeichert\(api\.kennungen, propertyId, liste\)/.test(seite) && seite.split('dochGespeichert(').length === 2);
  check('… und zeigt vor dem ersten Feld, wenn es für den Zeitraum schon eine Rechnung gibt', /rechnungenImZeitraum\(g\?\.liste \?\? \[\], von, bis\)/.test(seite) && seite.indexOf('{schonDa.length > 0 && (') > 0 && seite.indexOf('{schonDa.length > 0 && (') < seite.indexOf('<h2>Rechnung an</h2>'));
}

ende();
