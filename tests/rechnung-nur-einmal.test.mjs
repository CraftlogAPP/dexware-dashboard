// Schwaches Netz beim Speichern: Der Server hat den Auftrag ausgeführt, nur die Antwort kommt nicht an. Der Kunde tippt noch einmal.
// Dann darf kein zweiter Entwurf, keine zweite Mahnstufe und keine zweite Rechnung entstehen, und die Seite darf nicht
// „nicht ausgestellt“ sagen. AngebotDex (geld/api.ts, geld/Beleg.tsx) und ObjektDex (rechnungDaten.ts, pages/Rechnung.tsx).
//   Aufruf:  node tests/rechnung-nur-einmal.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const A = await lade('src/installateurdex/geld/api.ts');
const O = await lade('src/objektdex/rechnungDaten.ts');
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
check('Editor: feste Kennung für neue Belege, die Stufe der Seite geht mit', /id: stored\?\.id \?\? neueId/.test(beleg) && /const \[neueId\] = useState\(/.test(beleg) && /geld\.remind\(stored\.id, stored\.reminderLevel \?\? 0\)/.test(beleg));
check('Editor: ausgestellter Beleg ersetzt den veralteten Entwurf', /e instanceof SchonAusgestellt\) \{\s*adopt\(e\.beleg\)/.test(beleg));

// ---- ObjektDex: Ohne Einsätze (Monatspauschale) hält am Server nichts eine zweite Rechnung auf ------------------------------
const pauschale = { property_id: 'p', leistung_von: '2026-12-01', leistung_bis: '2026-12-31', empfaenger: { name: 'Hausverwaltung' }, positionen: [{ text: 'Pauschale Dezember' }], einsatz_ids: [], bemerkung: '' };
function odServer() {
  const l = [];
  const plan = { erstellen: [], liste: [] };
  const netz = () => new O.RechnungFehler('Keine Verbindung zum Server.');
  return {
    l, plan,
    api: {
      erstellen: async (p) => {
        const s = plan.erstellen.shift();
        if (s === 'weg') throw netz();
        if (s === 'nein') throw new O.RechnungFehler('Schon abgerechnet', 'rechnung_doppelt', 'P0001');
        const r = { id: `r${l.length + 1}`, nummer: `2026-000${l.length + 1}`, art: 'rechnung', storniert_durch: null, leistung_von: p.leistung_von, leistung_bis: p.leistung_bis, brutto_cent: 11900, erstellt_am: new Date().toISOString() };
        l.push(r);
        if (s === 'verloren') throw netz();
        return r;
      },
      liste: async () => {
        if (plan.liste.shift() === 'weg') throw netz();
        return l;
      },
      laden: async (id) => l.find((r) => r.id === id),
    },
  };
}
{
  const s = odServer();
  const offen = { current: null };
  s.plan.erstellen.push('verloren');
  const r = await O.einmalErstellen(s.api, pauschale, 11900, offen);
  check('ObjektDex, Antwort verloren: die gespeicherte Rechnung kommt zurück', r.nummer === '2026-0001' && s.l.length === 1 && offen.current === null, r);
}
{
  const s = odServer();
  const offen = { current: null };
  s.plan.erstellen.push('verloren');
  s.plan.liste.push('weg', 'weg');
  const eins = await fehlerVon(() => O.einmalErstellen(s.api, pauschale, 11900, offen));
  const zwei = await fehlerVon(() => O.einmalErstellen(s.api, pauschale, 11900, offen));
  check('ObjektDex, Netz bleibt weg: nichts behauptet, nichts doppelt angelegt', [eins, zwei].every((e) => /lässt sich gerade nicht nachsehen/.test(e.message)) && s.l.length === 1, [eins.message, s.l.length]);
  const geaendert = await fehlerVon(() => O.einmalErstellen(s.api, { ...pauschale, bemerkung: 'neu' }, 11900, offen));
  check('ObjektDex, inzwischen geändert: nennt die gespeicherte Rechnung', /schon als Rechnung 2026-0001 gespeichert/.test(geaendert.message) && s.l.length === 1, geaendert.message);
  const drei = await O.einmalErstellen(s.api, pauschale, 11900, offen);
  check('ObjektDex, Netz wieder da: dieselbe Rechnung, keine zweite', drei.nummer === '2026-0001' && s.l.length === 1, s.l.length);
}
{
  const s = odServer();
  const offen = { current: null };
  s.plan.erstellen.push('weg');
  const eins = await fehlerVon(() => O.einmalErstellen(s.api, pauschale, 11900, offen));
  const zwei = await O.einmalErstellen(s.api, pauschale, 11900, offen);
  check('ObjektDex, erster Versuch kam nicht an: der zweite legt an', /Verbindung/.test(eins.message) && zwei.nummer === '2026-0001' && s.l.length === 1, s.l.length);
  const absichtlich = await O.einmalErstellen(s.api, pauschale, 11900, offen);
  check('ObjektDex, ohne Störung bleibt eine gewollte zweite Rechnung möglich', absichtlich.nummer === '2026-0002' && s.l.length === 2);
  s.plan.erstellen.push('nein');
  const nein = await fehlerVon(() => O.einmalErstellen(s.api, pauschale, 11900, offen));
  check('ObjektDex, Ablehnung vom Server: Hinweis bleibt, kein offener Versuch', nein.hint === 'rechnung_doppelt' && offen.current === null);
}
check('ObjektDex-Seite erstellt nur über einmalErstellen', !/api\.erstellen\(/.test(quelle('src/objektdex/pages/Rechnung.tsx')) && /einmalErstellen\(api, entwurf/.test(quelle('src/objektdex/pages/Rechnung.tsx')));

ende();
