// Wechselzeit Web — Ausgaben (Familie Pro): Ausgleich-Saldo, Gruppen wie die App, entscheiden (bestätigen / ablehnen mit
// Grund / Ausgleich bestätigen) über RPC expense_decide, eigene offene löschen über expense_delete, neue Ausgabe ohne Beleg
// eintragen (Server prüft Familie Pro, family_is_pro). Ohne Pro: Bestand bleibt sichtbar, Neues ist gesperrt — wie die App.
// Familie Pro neu (02.12.2026): erlaubt der Server Gratis-Ausgaben je Kalendermonat (pro_grenzen, Wiener Zeit), gehen
// ohne Pro so viele wie die App (Zähler „noch 3 von 5“), danach gesperrt. Ohne Server-Nachtrag: genau wie vorher.
import { useRef, useState } from 'react';
import { Check, Plus, Receipt, Trash2, X, HandCoins } from 'lucide-react';
import { Modal } from '../../components/form';
import { useWz } from '../context';
import { Fehler, ParentDot, ProHinweis } from '../parts';
import { addExpense, decideExpense, deleteExpense, familyPro, kennungFuer, signedUrls, type Merker } from '../data';
import { balance } from '../lib/balance';
import { expenseActions, expenseGroups, gratisLage, nameOf, paidBy, proFeatures, proOffen, zaehlerText, type ExpenseAction } from '../lib/web';
import { ago, fmtMoney, parseMoney, waehrungKurz } from '../lib/format';
import { errorText } from '../lib/errors';
import { isSafeImgSrc } from '../../lib/imgSrc';
import type { Expense, Slot } from '../types';

const STATUS: Record<Expense['status'], string> = { open: 'Offen', confirmed: 'Bestätigt', declined: 'Abgelehnt', settled: 'Ausgeglichen' };
export function AusgabenPage() {
  const { db, userId, me, parents, alone, pro, kids, client, refresh, grenzen } = useWz();
  const list = db.expenses.filter((e) => !e.deleted_at);
  const bal = balance(db.expenses);
  const paid = paidBy(db.expenses);
  const [adding, setAdding] = useState(false);
  const [decline, setDecline] = useState<Expense | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const open = proOffen(pro);
  // Gratis-Ausgaben (nur mit Server-Nachtrag): bis zur Monatsgrenze eintragen, danach gesperrt
  const lage = gratisLage(pro, grenzen.ausgabenGratis, db.expenses);
  const gratis = !open && !!lage;
  const kannEintragen = open || (gratis && lage.rest > 0);
  const zaehler = zaehlerText(lage);

  if (!open && !gratis && !list.length) {
    return (
      <div className="wz-page wz-narrow">
        <header className="wz-head">
          <h1>Ausgaben</h1>
        </header>
        <ProHinweis text="Ausgaben mit Beleg und Ausgleich gehören zu Familie Pro.">
          <ul className="wz-checks">
            {proFeatures(grenzen.ausgabenGratis).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </ProHinweis>
      </div>
    );
  }

  async function act(e: Expense, a: Exclude<ExpenseAction, 'decline'>) {
    const q =
      a === 'confirm'
        ? `„${e.title}“ (${fmtMoney(e.amount_cents)}) bestätigen?`
        : a === 'settle'
          ? alone
            ? `„${e.title}“ als erledigt markieren? Die Ausgabe wandert zu „Erledigt“.`
            : `Ausgleich für „${e.title}“ erhalten? Damit bestätigst du, dass ${parents[e.paid_by_slot === 'a' ? 'b' : 'a'].name} den Anteil ausgeglichen hat.`
          : `Offene Ausgabe „${e.title}“ löschen? Im Verlauf bleibt vermerkt, dass sie gelöscht wurde.`;
    if (!window.confirm(q)) return;
    setBusy(e.id);
    setError(null);
    try {
      if (a === 'delete') await deleteExpense(client, e.id);
      else await decideExpense(client, e.id, a);
      refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  }

  const creditor = bal.net > 0 ? parents.a : bal.net < 0 ? parents.b : null;
  const total = paid.a + paid.b;
  const kidName = (id: string | null) => (id ? kids.find((k) => k.id === id)?.name : null);

  return (
    <div className="wz-page wz-narrow">
      <header className="wz-head">
        <div>
          <h1>Ausgaben</h1>
          <p className="muted">Der andere bestätigt jede Ausgabe — oben steht dann der Ausgleich. Keine Zahlungsabwicklung.</p>
        </div>
        {kannEintragen && (
          <button type="button" className="btn" onClick={() => setAdding(true)}>
            <Plus className="i" aria-hidden /> Ausgabe eintragen
          </button>
        )}
      </header>
      <Fehler text={error} onClose={() => setError(null)} />

      <div className="wz-exp-top">
        {!alone && (
          <section className={`wz-card wz-saldo${creditor ? ` wz-tint-${creditor.slot}` : ''}`} aria-label="Ausgleich">
            <div className="wz-label">Ausgleich</div>
            <div className="wz-display">{creditor ? fmtMoney(Math.abs(bal.net)) : 'Ausgeglichen'}</div>
            <p>{creditor ? `offen an ${creditor.name}${creditor.isMe ? ' (dich)' : ''}` : 'Bei bestätigten Ausgaben ist nichts offen.'}</p>
            {bal.pending ? <p className="small muted">Noch nicht bestätigt: {fmtMoney(bal.pending)}</p> : null}
          </section>
        )}
        {total > 0 && (
          <section className="wz-card wz-paid" aria-label="Bezahlt (ohne abgelehnte)">
            <div className="wz-label">Bezahlt (ohne abgelehnte)</div>
            <div className="wz-bar" aria-hidden>
              <span className="wz-bar-a" style={{ flex: paid.a }} />
              <span className="wz-bar-b" style={{ flex: paid.b }} />
            </div>
            <div className="wz-share-nums">
              <span>
                <ParentDot p={parents.a} size={18} /> {parents.a.name}: <b>{fmtMoney(paid.a)}</b>
              </span>
              <span>
                <ParentDot p={parents.b} size={18} /> {parents.b.name}: <b>{fmtMoney(paid.b)}</b>
              </span>
            </div>
          </section>
        )}
      </div>

      {gratis && zaehler ? (
        kannEintragen ? (
          <p className="wz-card small wz-gratis" role="status">
            {zaehler} Ohne Grenze mit Familie Pro — einer zahlt, beide haben es.
          </p>
        ) : (
          <ProHinweis text={`${zaehler} Bisherige Einträge bleiben sichtbar; bestätigen und ausgleichen geht immer.`} />
        )
      ) : !open ? (
        <ProHinweis text="Familie Pro ist nicht aktiv — bisherige Einträge bleiben sichtbar, neue Ausgaben gehören zu Familie Pro." />
      ) : null}

      {!list.length && kannEintragen && (
        <div className="wz-card wz-empty-card">
          <h2>Noch keine Ausgaben</h2>
          <p className="muted">
            {alone ? 'Halte Ausgaben fürs Kind fest, z. B. Schuhe oder Klassenfahrt.' : 'Trag eine Ausgabe ein — der andere Elternteil bestätigt sie, dann steht oben der Ausgleich.'}
          </p>
        </div>
      )}

      {expenseGroups(list, userId, alone).map(([title, items]) =>
        items.length ? (
          <section key={title}>
            <h2 className="wz-section">{title}</h2>
            <div className="wz-card wz-exp-list">
              {items.map((e) => {
                const acts = expenseActions(e, userId, me.slot, alone);
                return (
                  <div key={e.id} className="wz-exp">
                    <div className="wz-exp-main">
                      <b>{e.title}</b>
                      <div className="small muted">
                        {parents[e.paid_by_slot].name} hat bezahlt · Aufteilung {e.split_pct_a} / {100 - e.split_pct_a}
                        {kids.length > 1 && kidName(e.child_id) ? ` · ${kidName(e.child_id)}` : ''} · {ago(e.created_at)}
                        {!alone && e.status === 'open' && e.created_by !== userId ? ` · von ${nameOf(db, e.created_by)}` : ''}
                      </div>
                      {e.decline_reason ? <div className="small wz-quote">Abgelehnt: „{e.decline_reason}“</div> : null}
                      {e.receipt ? <Beleg path={e.receipt} /> : null}
                    </div>
                    <div className="wz-exp-side">
                      <b className="wz-money">{fmtMoney(e.amount_cents)}</b>
                      <span className={`wz-pill wz-pill-${e.status}`}>{STATUS[e.status]}</span>
                    </div>
                    {acts.length > 0 && (
                      <div className="wz-actions wz-exp-acts">
                        {acts.includes('confirm') && (
                          <button type="button" className="btn small" disabled={busy === e.id} onClick={() => void act(e, 'confirm')}>
                            <Check className="i" aria-hidden /> Bestätigen
                          </button>
                        )}
                        {acts.includes('decline') && (
                          <button type="button" className="btn ghost small" disabled={busy === e.id} onClick={() => setDecline(e)}>
                            <X className="i" aria-hidden /> Ablehnen
                          </button>
                        )}
                        {acts.includes('settle') && (
                          <button type="button" className="btn small" disabled={busy === e.id} onClick={() => void act(e, 'settle')}>
                            <HandCoins className="i" aria-hidden /> {alone ? 'Als erledigt markieren' : 'Ausgleich erhalten'}
                          </button>
                        )}
                        {acts.includes('delete') && (
                          <button type="button" className="btn ghost small" disabled={busy === e.id} onClick={() => void act(e, 'delete')}>
                            <Trash2 className="i" aria-hidden /> Löschen
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null,
      )}

      {adding && (
        <AddDialog
          gratisFrei={gratis && lage.rest > 0}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            refresh();
          }}
        />
      )}
      {decline && (
        <DeclineDialog
          e={decline}
          onClose={() => setDecline(null)}
          onDone={() => {
            setDecline(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function Beleg({ path }: { path: string }) {
  const { client } = useWz();
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState(false);
  async function open() {
    // Fenster sofort im Klick öffnen (sonst blockt der Browser es als Pop-up), Link danach setzen
    const win = window.open('', '_blank');
    setBusy(true);
    setFehler(false);
    try {
      const u = (await signedUrls(client, [path]))[path];
      if (win && isSafeImgSrc(u)) win.location.href = u;
      else win?.close();
    } catch {
      win?.close();
      setFehler(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="btn ghost small wz-beleg" disabled={busy} onClick={() => void open()}>
      <Receipt className="i" aria-hidden /> {fehler ? 'Beleg nicht geladen, noch einmal versuchen' : 'Beleg ansehen'}
    </button>
  );
}

function DeclineDialog({ e, onClose, onDone }: { e: Expense; onClose: () => void; onDone: () => void }) {
  const { client } = useWz();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (!reason.trim()) return setError('Bitte kurz einen Grund angeben.');
    setBusy(true);
    setError(null);
    try {
      await decideExpense(client, e.id, 'decline', reason);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <Modal title={`„${e.title}“ ablehnen`} onClose={onClose} dirty={reason.trim().length > 0}>
      <p className="muted small">Der Grund steht danach in der Ausgabe und im Verlauf — sachlich bleiben hilft beiden.</p>
      <label className="field">
        Grund (Pflicht)
        <textarea rows={3} maxLength={500} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="z. B. War so nicht abgesprochen." />
      </label>
      {error && <div className="error-box">{error}</div>}
      <div className="wz-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void go()}>
          {busy ? 'Wird gesendet …' : 'Ablehnen'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </Modal>
  );
}

function AddDialog({ gratisFrei, onClose, onDone }: { gratisFrei: boolean; onClose: () => void; onDone: () => void }) {
  const { db, me, parents, kids, client, refresh, refreshPro } = useWz();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidByS, setPaidBy] = useState<Slot>(me.slot);
  const [split, setSplit] = useState(String(db.family.split_pct_a ?? 50));
  const [child, setChild] = useState<string>(kids.length === 1 ? kids[0].id : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kennung: Merker = useRef<Merker['current']>(null);
  const cents = parseMoney(amount);
  const pct = Number(split);
  async function go() {
    if (!title.trim()) return setError('Bitte eintragen, wofür die Ausgabe war.');
    if (cents === null) return setError('Bitte einen gültigen Betrag eingeben, z. B. 49,90.');
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return setError('Die Aufteilung ist ein Anteil von 0 bis 100 %.');
    setBusy(true);
    setError(null);
    const neu = { childId: child || null, title, amountCents: cents, paidBy: paidByS, splitPctA: pct };
    const id = kennungFuer(kennung, neu);
    // Steht sie nach einem Versuch ohne Antwort schon in der Liste, ist nichts mehr zu speichern
    if (db.expenses.some((e) => e.id === id)) return onDone();
    try {
      // Server prüft Familie Pro anhand des zuletzt bestätigten Stands — vorher frisch bei RevenueCat nachfragen lassen.
      // Ist noch eine Gratis-Ausgabe frei, entscheidet der Server (Monatsgrenze, gleichzeitige Einträge des anderen).
      const pro = await familyPro(client);
      if (pro !== true && !gratisFrei) {
        refreshPro();
        throw new Error(pro === false ? 'pro required: expenses' : 'Familie Pro lässt sich gerade nicht prüfen. Bitte gleich noch einmal versuchen.');
      }
      await addExpense(client, db.family.id, neu, id);
      onDone();
    } catch (err) {
      setError(errorText(err));
      refresh(); // vielleicht kam sie an und nur die Antwort fehlt: dann steht sie jetzt in der Liste
      setBusy(false);
    }
  }
  const other: Slot = paidByS === 'a' ? 'b' : 'a';
  const share = cents ? Math.round((cents * (paidByS === 'a' ? 100 - pct : pct)) / 100) : 0;
  return (
    <Modal title="Ausgabe eintragen" onClose={onClose}>
      <label className="field">
        Wofür?
        <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Winterschuhe, Klassenfahrt" />
      </label>
      <div className="wz-form-row">
        <label className="field">
          Betrag in {waehrungKurz()}
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="49,90" />
        </label>
        <label className="field">
          Bezahlt von
          <select value={paidByS} onChange={(e) => setPaidBy(e.target.value as Slot)}>
            <option value="a">{parents.a.name}</option>
            <option value="b">{parents.b.name}</option>
          </select>
        </label>
      </div>
      <div className="wz-form-row">
        <label className="field">
          Anteil {parents.a.name} in %
          <input inputMode="numeric" value={split} onChange={(e) => setSplit(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} />
          <span className="field-hint muted">
            {parents.b.name}: {Number.isFinite(pct) ? Math.max(0, 100 - pct) : '–'} %
          </span>
        </label>
        {kids.length > 1 && (
          <label className="field">
            Kind
            <select value={child} onChange={(e) => setChild(e.target.value)}>
              <option value="">alle / ohne</option>
              {kids.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {cents ? (
        <p className="small">
          Anteil von {parents[other].name}: <b>{fmtMoney(share)}</b> — erst nach Bestätigung im Ausgleich.
        </p>
      ) : null}
      <p className="muted small">Belegfoto? Das hängst du in der App an — im Browser geht es ohne Beleg.</p>
      {error && <div className="error-box">{error}</div>}
      <div className="wz-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void go()}>
          {busy ? 'Wird gespeichert …' : 'Eintragen'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </Modal>
  );
}
