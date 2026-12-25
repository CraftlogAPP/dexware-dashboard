// Rechnung / Angebot / Stornorechnung — wie App InvoiceScreen: Entwurf bearbeiten (Positionen, Kunde, Steuerart),
// Pflichtangaben-Check live (lib/invoice validate), Ausstellen NUR über den Server (RPC invoice_issue: lückenlose
// Nummer, Summen + Firmendaten eingefroren, nur Inhaber, nur mit Pro), danach unveränderlich: bezahlt / Zahlung
// zurücknehmen / Storno mit Grund (Server erzeugt die Stornorechnung), Mahnstufen, Druck/PDF, E-Rechnung (XML).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Copy, FileCode2, Mail, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { Modal } from '../../components/form';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { openReportWindow } from '../../lib/print';
import { useInst } from '../context';
import { isProOrg, mailHref } from '../types';
import { AusgangOffen, catalogPrices, learnPrices, SchonAusgestellt, type GeldData, type StoredArticle, type StoredInvoice, type StoredProfile } from './api';
import { EntwurfGeaendert, istBekannt, type EntwurfStand } from './entwurfStand';
import { DEFAULT_PRICING, saleCents, toInvoiceLine, type PricingRule } from './articles';
import {
  activeDeductions,
  advanceCandidates,
  deductionIssues,
  deductionProblem,
  preselectAdvances,
  calendarDaysBetween,
  deductionFromInvoice,
  deductionGross,
  entwurfErgaenzen,
  euro,
  lineNet,
  linesFromInspection,
  mengeFehlt,
  nullenErsetzen,
  ohneSatzHinweis,
  rechnungAusAngebot,
  REMINDER_LABELS,
  reminderText,
  satzDesBetriebs,
  satzFuerNeues,
  satzGueltig,
  totals,
  validate,
  type AdvanceSource,
  type InvoiceDeduction,
  type InvoiceDraft,
  type InvoiceKind,
  type InvoiceLine,
  type VatMode,
} from './invoice';
import { InvoiceBadge } from './parts';
import { ausstellenVorabGesperrt, GRATIS_ANGEBOTE_JE_MONAT } from '../modusRegel';
import { AngebotOnline } from './AngebotOnline';
import { buildInvoiceHtml, docTitle, downloadEbInterface, downloadEInvoice, type InvoiceDoc } from './print';
import { centsText, deDay, deTs, errText, localDay, qtyText, splitAddress, toCents, toQty } from './util';

/**
 * Belege für die Schlussrechnung: die neuesten (wie die Liste) plus jede gewählte Abschlagsrechnung, die dort nicht
 * vorkommt (Betriebe mit vielen Belegen) — gezielt per ID, damit eine echte, alte Abschlagsrechnung nicht als „nicht
 * gefunden“ gilt. Wie App InvoiceScreen listWithDeductionSources. Wirft ohne Verbindung.
 */
async function listWithDeductionSources(geld: GeldData, d?: InvoiceDraft): Promise<StoredInvoice[]> {
  const list = await geld.invoices();
  const missing = (d ? activeDeductions(d) : []).filter((x) => !!x.id && !list.some((y) => y.id === x.id)).map((x) => x.id!);
  const extra = (await Promise.all(missing.map((id) => geld.invoice(id)))).filter((x): x is StoredInvoice => !!x);
  return extra.length ? [...list, ...extra] : list;
}

interface Loaded {
  profile: StoredProfile;
  stored: StoredInvoice | null;
  draft: InvoiceDraft;
  siteId?: string;
  inspectionId?: string;
  /** Angebot, aus dem dieser Entwurf entstand: fehlte dort ein USt-Satz, sagt es die Seite oben und vor dem Ausstellen */
  angebot?: StoredInvoice | null;
}

export function Beleg() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { ext, org, data, base } = useInst();
  const geld = ext.geld;
  const kind: InvoiceKind = sp.get('art') === 'angebot' ? 'quote' : 'invoice';
  const siteParam = sp.get('objekt') ?? '';
  const fromQuote = sp.get('ausAngebot') ?? '';
  const inspParam = sp.get('einsatz') ?? '';

  const loaded = useAsync<Loaded>(async () => {
    const profile = await geld.profile(org.id, org.land, org.name);
    if (id) {
      const inv = await geld.invoice(id);
      if (!inv) throw new Error('Diesen Beleg gibt es nicht (mehr).');
      // nicht gefunden oder keine Verbindung: Der Entwurf öffnet trotzdem, issue() fragt noch einmal
      const angebot = inv.status === 'draft' ? await geld.angebotZu(org.id, inv.data).catch(() => null) : null;
      return { profile, stored: inv, angebot, draft: inv.status === 'draft' ? entwurfErgaenzen(inv.data, profile) : inv.data, siteId: inv.siteId, inspectionId: inv.inspectionId };
    }
    if (fromQuote) {
      // Angebot → Rechnung: gleiche Positionen und Empfänger, Leistungsdatum heute — wie App InvoiceScreen (fromQuoteId):
      // Angebots-Einleitung und Herkunft (KI/Zeitbuch) gehören nicht auf die Rechnung, dafür merkt sie sich die Angebotsnummer
      const q = await geld.invoice(fromQuote);
      if (q) {
        return {
          profile,
          stored: null,
          siteId: q.siteId,
          angebot: q,
          // Abschlag/Schlussrechnung/Zahlungen des Angebots nie mitnehmen (invoice.ts invoiceDraftFromQuote, wie App)
          draft: rechnungAusAngebot(q, profile, localDay()),
        };
      }
    }
    // Rechnung aus Einsatz (wie App InvoiceScreen mit inspectionId): Arbeitszeit im Takt, Anfahrt, Material mit
    // Preis aus der mitlernenden Preisliste, fehlende Preise aus dem Artikelkatalog; Leistungsdatum = Tag des Einsatzes
    const insp = inspParam ? await geld.inspection(inspParam) : null;
    if (inspParam && !insp) throw new Error('Diesen Einsatz gibt es nicht (mehr).');
    if (insp?.canceled) throw new Error('Dieser Einsatz ist storniert — dafür gibt es keine Rechnung.');
    const site = insp ? await data.site(insp.siteId) : siteParam ? await data.site(siteParam) : null;
    const lines = insp ? linesFromInspection(insp, profile, profile.materialPrices) : [];
    if (lines.some((l) => l.kind === 'material' && l.unitPriceCents <= 0)) {
      const found = await catalogPrices(geld, lines, profile.articlePricing ?? DEFAULT_PRICING);
      found.forEach((cents, i) => (lines[i] = { ...lines[i], unitPriceCents: cents }));
    }
    return {
      profile,
      stored: null,
      siteId: site?.id,
      inspectionId: insp?.id,
      draft: {
        kind: insp ? 'invoice' : kind,
        recipient: { name: site?.operator_name?.trim() || site?.name || '', ...splitAddress(site?.address ?? ''), land: org.land, email: site?.customer_email ?? undefined, private: true },
        serviceDate: localDay(insp?.startedAt ? new Date(insp.startedAt) : new Date()),
        lines,
        vatMode: profile.kleinunternehmer ? 'kleinunternehmer' : 'normal',
      },
    };
  }, [geld, id, fromQuote, siteParam, inspParam, kind, org.id]);

  return (
    <>
      {/* Beleg nicht gefunden o. Ä.: auch dann zurück zur Liste (der Editor hat seinen eigenen Link) */}
      {loaded.error && (
        <Link className="idx-back" to={`${base}/rechnungen`}>
          <ArrowLeft className="i" aria-hidden /> Alle Rechnungen &amp; Angebote
        </Link>
      )}
      <LoadGuard state={loaded}>{(l) => <Editor key={id ?? `neu-${kind}-${siteParam}-${fromQuote}-${inspParam}`} initial={l} />}</LoadGuard>
    </>
  );
}

type Notice = { tone: 'ok' | 'error'; text: ReactNode } | null;

function Editor({ initial }: { initial: Loaded }) {
  const { ext, org, data, base, app } = useInst();
  const geld = ext.geld;
  const navigate = useNavigate();
  const location = useLocation();
  const pro = isProOrg(org);
  const handoverState = location.state as { notice?: string; tone?: 'ok' | 'error' } | null;
  const handover = handoverState?.notice;
  const handoverTone = handoverState?.tone === 'error' ? 'error' : 'ok';
  const [profile, setProfile] = useState(initial.profile);
  const [stored, setStored] = useState(initial.stored);
  const [draft, setDraft] = useState(initial.draft);
  const [angebot, setAngebot] = useState(initial.angebot ?? null);
  const [siteId, setSiteId] = useState(initial.siteId);
  /** Kennung eines neuen Belegs, fest ab dem Öffnen: Kommt nur die Antwort nicht an, trifft der nächste Klick denselben Entwurf */
  const [neueId] = useState(() => crypto.randomUUID());
  /** zuletzt gezeigter Stand und ob der Beleg noch offen ist, für die Zeit, in der vor dem Ausstellen das Angebot gesucht wird */
  const aktuell = useRef({ draft, siteId });
  aktuell.current = { draft, siteId };
  /** Stände dieses Entwurfs, die man hier kennt: geladen oder von hier gesendet (entwurfStand.ts) */
  const bekannt = useRef<EntwurfStand[]>(initial.stored ? [initial.stored] : []);
  /** Stand vom Server, wenn ihn inzwischen jemand anderes geändert hat: Die Seite fragt, was gelten soll */
  const [anderer, setAnderer] = useState<StoredInvoice | null>(null);
  const offen = useRef(true);
  useEffect(() => {
    offen.current = true;
    return () => {
      offen.current = false;
    };
  }, []);
  const [keys, setKeys] = useState<number[]>(() => initial.draft.lines.map((_, i) => i));
  const nextKey = useRef(initial.draft.lines.length);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(handover ? { tone: handoverTone, text: handover } : null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cancelText, setCancelText] = useState<string | null>(null);
  /** Tag des Zahlungseingangs für „Als bezahlt markieren“ (Standard heute) */
  const [paidDay, setPaidDay] = useState(() => localDay());
  /** E-Rechnung: Format-Auswahl aufgeklappt, Format und Kennungen des Auftraggebers (wie App) */
  const [xmlOpen, setXmlOpen] = useState(false);
  const [xmlFormat, setXmlFormat] = useState<'cii' | 'ebi'>('cii');
  const [buyerRef, setBuyerRef] = useState('');
  const [orderRef, setOrderRef] = useState('');
  const [supplierId, setSupplierId] = useState('');

  const status = stored?.status ?? 'draft';
  const editable = status === 'draft';
  const quote = draft.kind === 'quote';
  const credit = draft.kind === 'credit';
  const t = totals(draft);
  const issues = editable ? validate(draft, profile) : [];
  const ustHinweis = editable ? ohneSatzHinweis(angebot, draft, profile) : undefined;
  const docProfile = (stored?.profile as StoredProfile | undefined) ?? profile;

  // Schlussrechnung (wie App InvoiceScreen): mit Objekt NUR Abschläge dieses Objekts, ohne Objekt nach Kundenname, noch
  // nirgends abgezogen. Nur bei Entwürfen geladen; gewählte Abzüge, die nicht unter den neuesten Belegen sind, gezielt
  // per ID dazu. Scheitert das Laden, kann keine Schlussrechnung ausgestellt werden (Blocker unten).
  const allInv = useAsync(async () => (editable ? listWithDeductionSources(geld, initial.draft) : null), [geld, editable]);
  const advances: AdvanceSource[] = allInv.data && draft.kind === 'invoice' ? advanceCandidates(allInv.data, { id: stored?.id, siteId, recipientName: draft.recipient.name }) : [];
  const chosen: InvoiceDeduction[] = draft.final ? (draft.deductions ?? []) : [];
  const sameDed = (x: InvoiceDeduction, a: { id?: string; number?: string }) => (!!a.id && x.id === a.id) || x.number === a.number;
  const isChosen = (a: AdvanceSource) => chosen.some((x) => sameDed(x, a));
  const chosenElsewhere = chosen.filter((x) => !advances.some((a) => sameDed(x, a)));
  const finalActive = activeDeductions(draft).length > 0;
  // Jeder gewählte Abzug wird gegen die echten Belege geprüft (wie App): nicht gefunden / storniert / anderswo abgezogen /
  // Beträge passen nicht = Blocker. Ohne geladene Belege keine Schlussrechnung; beim Ausstellen wird frisch geladen.
  const dedProblem = (x: InvoiceDeduction): string | null => (allInv.data ? deductionProblem(x, allInv.data, stored?.id) : null);
  if (editable && draft.kind === 'invoice' && finalActive) {
    if (!allInv.data) issues.push('Schlussrechnung: Die Abschlagsrechnungen konnten nicht geladen werden — ausstellen geht erst, wenn die Belege geladen sind.');
    else issues.push(...deductionIssues(draft, allInv.data, stored?.id));
  }

  // Nichts verlieren: ungespeicherte Änderungen beim Schließen/Neuladen UND bei Klicks auf Links im Portal ansprechen
  useUnsavedGuard(dirty);

  // Stornierte Rechnung ↔ Stornorechnung verlinken — gezielt per ID bzw. cancels_id (nicht nur unter den neuesten 500)
  const related = useAsync(async () => {
    if (!stored || !(stored.status === 'canceled' || stored.kind === 'credit')) return null;
    if (stored.kind === 'credit') return stored.cancelsId ? await geld.invoice(stored.cancelsId) : null;
    return geld.creditFor(stored.id);
  }, [geld, stored?.id, stored?.status]);

  // ---- Bearbeiten ----
  const setD = (patch: Partial<InvoiceDraft>) => {
    setDirty(true);
    setDraft((d) => ({ ...d, ...patch }));
  };
  /** Knopf im Hinweis: Neue Sätze können eine Rabatt-Zeile mehr oder weniger ergeben. Die Positionen behalten ihren Schlüssel, Rabatt-Zeilen bekommen neue */
  const setSaetze = (next: InvoiceDraft) => {
    setD(next);
    setKeys((k) => {
      const positionen = k.filter((_, j) => !draft.lines[j].totalDiscount);
      return next.lines.map((l) => (l.totalDiscount ? nextKey.current++ : positionen.shift()!));
    });
  };
  const setLine = (i: number, patch: Partial<InvoiceLine>) => {
    setDirty(true);
    setDraft((d) => ({ ...d, lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  };
  const appendLine = (line: InvoiceLine) => {
    setDirty(true);
    setDraft((d) => ({ ...d, lines: [...d.lines, { ...line, vatRate: d.vatMode === 'normal' ? line.vatRate : 0 }] }));
    setKeys((k) => [...k, nextKey.current++]);
  };
  const addLine = (kind: InvoiceLine['kind']) => {
    const rate = satzFuerNeues(draft, profile);
    // wie App addLine
    appendLine(
      kind === 'labor'
        ? { kind, text: 'Arbeitszeit', qty: 1, unit: 'h', unitPriceCents: profile.hourlyRateCents ?? 0, vatRate: rate }
        : kind === 'travel'
          ? { kind, text: 'Anfahrt', qty: 1, unit: 'pauschal', unitPriceCents: profile.travelFlatCents ?? 0, vatRate: rate }
          : kind === 'flat'
            ? { kind, text: '', qty: 1, unit: 'pauschal', unitPriceCents: 0, vatRate: rate }
            : { kind, text: '', qty: 1, unit: 'Stk', unitPriceCents: 0, vatRate: rate },
    );
  };
  const removeLine = (i: number) => {
    setDirty(true);
    setDraft((d) => ({ ...d, lines: d.lines.filter((_, j) => j !== i) }));
    setKeys((k) => k.filter((_, j) => j !== i));
  };
  /** Positionen mit einem anderen Satz als dem heutigen des Betriebs (z. B. Entwurf von früher): Der steht dann mit dabei */
  const andererSatz = draft.vatMode === 'normal' && draft.lines.some((l) => !l.totalDiscount && satzGueltig(l.vatRate) && l.vatRate !== profile.vatRate);
  const setVatMode = (m: VatMode) => setD({ vatMode: m, lines: draft.lines.map((l) => ({ ...l, vatRate: m === 'normal' ? profile.vatRate : 0 })) });
  const r = draft.recipient;
  const setR = (patch: Partial<InvoiceDraft['recipient']>) => setD({ recipient: { ...r, ...patch } });
  // Nur sicher passende Abschläge vorwählen (gleiches Objekt) — nie automatisch Abschläge eines anderen Objekts
  const makeFinal = () => setD({ final: true, partial: false, deductions: preselectAdvances(advances, { siteId }).map(deductionFromInvoice) });
  const noFinal = () => setD({ final: false, deductions: undefined });
  const toggleAdvance = (a: AdvanceSource) =>
    setD({ deductions: isChosen(a) ? chosen.filter((x) => !sameDed(x, a)) : [...chosen, deductionFromInvoice(a)] });
  const dropDeduction = (x: InvoiceDeduction) => setD({ deductions: chosen.filter((y) => y !== x) });

  function adopt(next: StoredInvoice | null) {
    if (!next) return;
    bekannt.current = [next];
    setAnderer(null);
    setStored(next);
    const d = next.status === 'draft' ? entwurfErgaenzen(next.data, profile) : next.data; // Rabatt je Satz: kann eine Zeile mehr haben
    setDraft(d);
    setSiteId(next.siteId);
    setKeys(d.lines.map((_, i) => i));
    nextKey.current = d.lines.length;
    setDirty(false);
  }

  /** Neu laden, nachdem der Server etwas geändert hat. Scheitert nur das Laden, bleibt es ein Erfolg: Der Satz kommt hinter die Meldung */
  async function neuLaden(id: string): Promise<string> {
    const fresh = await geld.invoice(id).catch(() => null);
    adopt(fresh);
    return fresh ? '' : ' Der Beleg ließ sich danach nicht neu laden. Bitte lade die Seite neu.';
  }

  /** Entwurf speichern + Preisliste lernt mit (wie App persist). Liefert die ID. */
  async function persist(): Promise<string> {
    const belegId = stored?.id ?? neueId;
    // Ein neuer Beleg, der noch nie hinausging, kann am Server nicht stehen
    if (bekannt.current.length) {
      const server = await geld.invoice(belegId);
      if (server?.status === 'draft' && !istBekannt(server, bekannt.current)) throw new EntwurfGeaendert(server);
    }
    bekannt.current.push({ kind: draft.kind, siteId, data: draft });
    const id = await geld.saveDraft({ id: belegId, orgId: org.id, kind: draft.kind, siteId, inspectionId: stored?.inspectionId ?? initial.inspectionId, data: draft });
    // Gelernt wird in die Preisliste, wie sie am Server steht: Die App kann inzwischen andere Artikel dazugelernt haben
    const gelernt = (p: StoredProfile): Partial<StoredProfile> => {
      const materialPrices = learnPrices(p, draft.lines);
      return materialPrices ? { materialPrices } : {};
    };
    if (learnPrices(profile, draft.lines)) {
      geld
        .saveProfile(org.id, org.land, org.name, gelernt)
        .then(setProfile)
        .catch(() => setProfile((p) => ({ ...p, ...gelernt(p) }))); // still wie in der App, hier gilt es weiter
    }
    return id;
  }

  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setNotice(null);
    setAnderer(null);
    try {
      await fn();
    } catch (e) {
      if (e instanceof EntwurfGeaendert) setAnderer(e.beleg);
      else if (e instanceof SchonAusgestellt) {
        adopt(e.beleg);
        setNotice(
          dirty
            ? { tone: 'error', text: `${e.message} Was du danach noch geändert hast, ist nicht dabei. Zum Korrigieren bitte stornieren und neu ausstellen.` }
            : { tone: 'ok', text: `${e.message} Hier steht jetzt der ausgestellte Stand.` },
        );
      } else setNotice({ tone: 'error', text: errText(e) });
    } finally {
      setBusy(null);
    }
  }

  const saveOnly = () =>
    run('save', async () => {
      const id = await persist();
      const fresh = await geld.invoice(id);
      adopt(fresh);
      setNotice({ tone: 'ok', text: 'Entwurf gespeichert.' });
      if (!stored) navigate(`${base}/rechnungen/${id}`, { replace: true, state: { notice: 'Entwurf gespeichert.' } });
    });

  /** „Trotzdem meinen Stand speichern“: Der andere Stand ist jetzt bekannt. Ändert sich noch einmal etwas, wird wieder gefragt. */
  const trotzdem = () => {
    if (anderer) bekannt.current.push(anderer);
    void saveOnly();
  };

  const issue = async () => {
    if (busy) return;
    if (issues.length) {
      setNotice({ tone: 'error', text: `Noch nicht vollständig: ${issues.join(' ')}` });
      return;
    }
    // Rechnungen brauchen Pro; Angebote entscheidet der Server (ohne Pro 2 je Kalendermonat) — wie die App
    if (ausstellenVorabGesperrt(draft.kind, pro)) {
      setNotice({ tone: 'error', text: <>Rechnungen ausstellen gibt es mit {app.name} Pro (wie in der App). Der Entwurf bleibt gespeichert. <Link to={`${base}/abo`}>Zum Abo</Link></> });
      return;
    }
    let ust = ustHinweis?.text;
    if (!angebot && (quote ? draft.replacesQuote : draft.fromQuote)) {
      setBusy('issue');
      const a = await geld.angebotZu(org.id, draft).catch(() => undefined);
      if (!offen.current) return;
      setBusy(null);
      if (a === undefined) {
        // Ohne das Angebot fehlte der Hinweis zur Umsatzsteuer, und ein ausgestellter Beleg lässt sich nicht mehr ändern
        setNotice({ tone: 'error', text: 'Das Angebot zu diesem Entwurf konnte nicht geladen werden. Es ist noch nichts ausgestellt. Bitte noch einmal versuchen.' });
        return;
      }
      setAngebot(a);
      if (aktuell.current.draft !== draft || aktuell.current.siteId !== siteId) {
        setNotice({ tone: 'error', text: 'Der Entwurf wurde gerade noch geändert. Bitte noch einmal ausstellen.' });
        return;
      }
      ust = ohneSatzHinweis(a, draft, profile)?.text;
    }
    const gratisHinweis = quote && !pro ? `\n\nOhne Pro sind ${GRATIS_ANGEBOTE_JE_MONAT} Angebote im Monat kostenlos (neue Versionen eines Angebots zählen nicht).` : '';
    if (!window.confirm(`${quote ? 'Angebot' : 'Rechnung'} ausstellen?\n\nDie Nummer wird vergeben. Danach lässt sich der Beleg nicht mehr ändern — nur stornieren.${ust ? `\n\n${ust}` : ''}${gratisHinweis}`)) return;
    void run('issue', async () => {
      // Schlussrechnung: Abzüge unmittelbar vor dem Ausstellen gegen FRISCH geladene Belege prüfen (wie App) — z. B. hat
      // eine zweite Schlussrechnung dieselbe Abschlagsrechnung schon abgezogen
      if (draft.kind === 'invoice' && finalActive) {
        let freshList: StoredInvoice[];
        try {
          freshList = await listWithDeductionSources(geld, draft);
        } catch {
          throw new Error('Die Abschlagsrechnungen müssen vor dem Ausstellen geprüft werden — das ging gerade nicht. Bitte noch einmal versuchen.');
        }
        const probs = deductionIssues(draft, freshList, stored?.id);
        if (probs.length) throw new Error(`Abschläge bitte prüfen: ${probs.join(' ')}`);
      }
      const wasNew = !stored;
      const id = await persist();
      // Gespeicherten Entwurf sofort übernehmen (wie saveOnly): scheitert das Ausstellen danach, speichert der nächste
      // Klick in DENSELBEN Entwurf statt einen zweiten anzulegen.
      adopt(await geld.invoice(id));
      let number: string;
      try {
        const fresh = await geld.profile(org.id, org.land, org.name); // Firmendaten frisch einfrieren
        number = await geld.issue(id, fresh);
        setProfile(fresh);
      } catch (e) {
        // Neuer Beleg: Adresse auf den gespeicherten Entwurf setzen (Neuladen zeigt ihn, nicht ein leeres Formular)
        if (wasNew) navigate(`${base}/rechnungen/${id}`, { replace: true, state: { notice: e instanceof AusgangOffen ? errText(e) : `Entwurf gespeichert, aber nicht ausgestellt: ${errText(e)}`, tone: 'error' } });
        throw e;
      }
      const text = `${quote ? 'Angebot' : 'Rechnung'} ${number} ausgestellt.${await neuLaden(id)}`;
      setNotice({ tone: 'ok', text });
      if (wasNew) navigate(`${base}/rechnungen/${id}`, { replace: true, state: { notice: text } });
    });
  };

  const changeStatus = (s: 'paid' | 'issued' | 'canceled', reason?: string) =>
    run(s, async () => {
      if (!stored) return;
      // Abschlagsrechnung, die eine ausgestellte Schlussrechnung abzieht: erst die Schlussrechnung stornieren (wie App)
      if (s === 'canceled' && stored.kind === 'invoice' && stored.number) {
        const finals = (await geld.invoices()).filter(
          (x) => x.id !== stored.id && x.kind === 'invoice' && (x.status === 'issued' || x.status === 'paid') &&
            activeDeductions(x.data).some((dd) => dd.id === stored.id || dd.number === stored.number),
        );
        if (finals.length) throw new Error(`Diese Abschlagsrechnung ist in ${finals.map((x) => x.number).join(', ')} abgezogen. Storniere zuerst die Schlussrechnung, dann diese Rechnung.`);
      }
      const res = await geld.setStatus(stored.id, s, reason, s === 'paid' ? paidDay : undefined);
      const dazu = await neuLaden(stored.id);
      setCancelText(null);
      if (res.creditId) {
        setNotice({
          tone: 'ok',
          text: (
            <>
              Storniert. Stornorechnung {res.creditNumber ?? ''} wurde erstellt — schick sie dem Kunden zusammen mit dem Hinweis auf die Gutschrift.{' '}
              <Link to={`${base}/rechnungen/${res.creditId}`}>Stornobeleg öffnen</Link>
              {dazu}
            </>
          ),
        });
      } else if (s === 'paid')
        setNotice({
          tone: 'ok',
          text: (res.schon
            ? `Die Rechnung war schon als bezahlt markiert${res.paidAt ? ` (Zahlung am ${deTs(res.paidAt)})` : ''}.`
            : res.paidDateIgnored
            ? 'Als bezahlt markiert — Datum = heute: Der Server kennt das Zahlungsdatum noch nicht (Datenbank-Update ausstehend).'
            : `Als bezahlt markiert (Zahlung am ${deDay(paidDay)}).`) + dazu,
        });
      else if (s === 'issued') setNotice({ tone: 'ok', text: `Zahlung zurückgenommen — die Rechnung ist wieder offen.${dazu}` });
      else setNotice({ tone: 'ok', text: `Storniert.${dazu}` });
    });

  const deleteDraft = () => {
    if (!stored || !window.confirm('Entwurf löschen? Der Entwurf wird entfernt.')) return;
    void run('delete', async () => {
      await geld.deleteDraft(stored.id);
      setDirty(false);
      navigate(`${base}/rechnungen?f=drafts`, { replace: true });
    });
  };

  const doc = (): InvoiceDoc => ({ draft, profile: docProfile, number: stored?.number, issuedAt: stored?.issuedAt, dueAt: stored?.dueAt, status });
  const print = () => {
    // Angebote tragen Logo und Firmenfarbe immer (AngebotDex: „Logo aufs Angebot“ ist gratis, App brand: true)
    const html = buildInvoiceHtml(doc(), { pro: pro || quote, brandColor: org.brand_color, logoUrl: org.logo_url });
    if (!openReportWindow(html)) setNotice({ tone: 'error', text: 'Der Browser hat das Druckfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.' });
  };
  const xml = () => {
    try {
      if (xmlFormat === 'ebi') downloadEbInterface(doc(), { orderReference: orderRef, supplierId });
      else downloadEInvoice(doc(), docProfile.land === 'DE' ? 'xrechnung' : 'en16931', buyerRef);
    } catch (e) {
      setNotice({ tone: 'error', text: errText(e) });
    }
  };

  // ---- Mahnung (wie App: Text fertig, Versand per Mail oder kopieren, Stufe am Server vermerken) ----
  const overdueDays = stored?.status === 'issued' && stored.kind === 'invoice' && stored.dueAt ? calendarDaysBetween(stored.dueAt, localDay()) : 0;
  const remLevel = stored?.reminderLevel ?? 0;
  const reminder = () =>
    stored?.number
      ? reminderText(remLevel, { number: stored.number, issuedAt: stored.issuedAt, dueAt: stored.dueAt, amountCents: t.dueCents, customer: r.name, firm: docProfile.legalName, iban: docProfile.iban })
      : null;
  const recordReminder = () =>
    run('remind', async () => {
      if (!stored) return;
      const { level, schon } = await geld.remind(stored.id, stored.reminderLevel ?? 0);
      const dazu = await neuLaden(stored.id);
      const stufe = REMINDER_LABELS[level - 1] ?? 'Mahnstufe';
      setNotice({ tone: 'ok', text: `${stufe} ${schon ? 'war schon vermerkt und wurde nicht noch einmal gezählt' : 'vermerkt'}.${dazu}` });
    });
  const sendMail = () => {
    const m = reminder();
    // mailHref lässt nur schlichte Adressen zu — eine Eingabe wie „a@b.at?cc=…“ brächte sonst weitere Empfänger in die Mail
    const href = m && r.email ? mailHref(r.email, m.subject, m.body) : null;
    if (!href) return;
    window.location.href = href;
    void recordReminder();
  };
  const copyReminder = async () => {
    const m = reminder();
    if (!m) return;
    try {
      await navigator.clipboard.writeText(`${m.subject}\n\n${m.body}`);
    } catch {
      setNotice({ tone: 'error', text: 'Kopieren hat nicht geklappt — der Browser erlaubt die Zwischenablage nicht.' });
      return;
    }
    void recordReminder();
  };

  const sites = useAsync(async () => (editable ? data.sites() : []), [data, editable]);
  const pickSite = (id: string) => {
    const s = sites.data?.find((x) => x.id === id);
    if (!s) {
      setSiteId(undefined);
      setDirty(true);
      return;
    }
    setSiteId(s.id);
    // wie App (Objekt → Empfänger): Name = Kunde, sonst Objektname; Anschrift aufgeteilt; E-Mail des Kunden
    const a = splitAddress(s.address ?? '');
    setD({ recipient: { ...r, name: s.operator_name?.trim() || s.name, street: a.street, zip: a.zip, city: a.city, email: s.customer_email ?? r.email } });
  };

  const titleText = credit
    ? `Stornorechnung ${stored?.number ?? ''}${draft.cancels ? ` zu ${draft.cancels}` : ''}`
    : stored?.number
      ? `${quote ? 'Angebot' : docTitle(draft)} ${stored.number}`
      : quote
        ? stored
          ? 'Angebot (Entwurf)'
          : 'Neues Angebot'
        : stored
          ? `${finalActive ? 'Schlussrechnung' : 'Rechnung'} (Entwurf)`
          : finalActive
            ? 'Neue Schlussrechnung'
            : 'Neue Rechnung';
  const missingPrices = draft.lines.filter((l) => l.unitPriceCents <= 0 && l.kind !== 'other').length;
  const sgn = (c: number) => euro(credit ? -c : c);
  const showsVat = draft.vatMode === 'normal';
  const rule = profile.articlePricing ?? DEFAULT_PRICING;

  return (
    <div className="idx-geld-beleg">
      <Link className="idx-back" to={`${base}/rechnungen`}>
        <ArrowLeft className="i" aria-hidden /> Alle Rechnungen &amp; Angebote
      </Link>
      <div className="idx-head">
        <h1>{titleText}</h1>
        <div className="row">
          {stored && <InvoiceBadge x={stored} />}
          {dirty && <span className="badge amber">nicht gespeichert</span>}
        </div>
      </div>

      {notice && <div className={notice.tone === 'ok' ? 'info-box' : 'error-box'}>{notice.text}</div>}
      {anderer && (
        <div className="error-box" role="alert">
          <b>Dieser Entwurf wurde inzwischen an anderer Stelle geändert, zum Beispiel in der App.</b> Dort stehen{' '}
          {anderer.data.lines.length === 1 ? '1 Position' : `${anderer.data.lines.length} Positionen`}, zusammen {euro(anderer.grossCents)}. Hier ist noch
          nichts gespeichert. Speichern würde die andere Änderung mit deinem Stand überschreiben.
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            <button type="button" className="btn ghost small" disabled={!!busy} onClick={() => adopt(anderer)}>
              Den anderen Stand laden (deine Änderungen verwerfen)
            </button>
            <button type="button" className="btn small" disabled={!!busy} onClick={trotzdem}>
              Trotzdem meinen Stand speichern
            </button>
          </div>
        </div>
      )}
      {/* Angebot ohne USt-Satz umgewandelt: bleibt stehen, bis ausgestellt ist, auch neben anderen Meldungen */}
      {ustHinweis && (
        <div className="info-box idx-geld-achtung">
          <b>⚠️ Achtung:</b> {ustHinweis.text}
          {/* alter Entwurf mit festen 0 %: Ob sie gewollt sind, entscheidet der Betrieb, eingesetzt wird nur auf Klick */}
          {ustHinweis.nullen.length > 0 && (
            <button type="button" className="btn ghost small" disabled={!!busy} onClick={() => setSaetze(nullenErsetzen(draft, ustHinweis.nullen, profile))}>
              {String(satzDesBetriebs(profile)).replace('.', ',')} % einsetzen
            </button>
          )}
        </div>
      )}

      {/* Solange gespeichert oder ausgestellt wird, nichts ändern lassen: Danach steht hier der gespeicherte Stand, Getipptes wäre still weg */}
      <fieldset disabled={!!busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <div className="idx-cols" style={{ marginTop: 14 }}>
        <div className="idx-stack">
          {editable && !stored && (
            <div className="idx-status-pick" role="radiogroup" aria-label="Art des Belegs">
              {(
                [
                  ['invoice', '🧾 Rechnung'],
                  ['quote', '📝 Angebot'],
                ] as [InvoiceKind, string][]
              ).map(([k, label]) => (
                <button key={k} type="button" role="radio" aria-checked={draft.kind === k} className={draft.kind === k ? 'on' : ''} onClick={() => setD({ kind: k })}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Schlussrechnung: Abschlagsrechnungen abziehen (§ 14 Abs. 5 UStG / § 11 Abs. 1 Z 4 UStG) — wie App */}
          {editable && draft.kind === 'invoice' && !draft.partial && !draft.final && advances.length > 0 && (
            <div className="card idx-geld-check ok">
              <b>
                📑 {advances.length === 1 ? '1 Abschlagsrechnung' : `${advances.length} Abschlagsrechnungen`} zu diesem Kunden
              </b>
              <p className="small muted" style={{ margin: '4px 0 10px' }}>
                Zusammen {euro(advances.reduce((s, a) => s + deductionGross(deductionFromInvoice(a)), 0))} brutto. Als Schlussrechnung stehen hier die ganze Leistung
                und darunter die Abzüge — mit Netto und Umsatzsteuer.
              </p>
              <button type="button" className="btn small" onClick={makeFinal}>
                Als Schlussrechnung
              </button>
            </div>
          )}
          {((editable && draft.final) || (!editable && finalActive)) && (
            <div className={`card idx-geld-check ${t.dueCents < 0 ? 'warn' : 'ok'}`}>
              <b>📑 Schlussrechnung{editable ? ' — diese Abschläge abziehen' : ''}</b>
              <div className="idx-geld-deds">
                {editable ? (
                  <>
                    {advances.map((a) => {
                      const on = isChosen(a);
                      return (
                        <label key={a.id} className="idx-geld-ded">
                          <input type="checkbox" checked={on} onChange={() => toggleAdvance(a)} />
                          <span>
                            {a.number} · {deDay(a.issuedAt)}
                            <span className="idx-sub">{a.status === 'paid' ? 'bezahlt' : 'noch offen — bleibt eigene Forderung'}</span>
                          </span>
                          <b>− {euro(deductionGross(deductionFromInvoice(a)))}</b>
                        </label>
                      );
                    })}
                    {chosenElsewhere.map((x) => (
                      <label key={`x-${x.number}`} className="idx-geld-ded">
                        <input type="checkbox" checked onChange={() => dropDeduction(x)} />
                        <span>
                          {x.number} · {deDay(x.issuedAt)}
                          <span className={`idx-sub ${dedProblem(x) ? 'idx-geld-bad' : ''}`}>{dedProblem(x) ?? (allInv.data ? 'nicht passend zu diesem Objekt/Kunden' : 'gerade nicht prüfbar')}</span>
                        </span>
                        <b>− {euro(deductionGross(x))}</b>
                      </label>
                    ))}
                    {advances.length === 0 && chosenElsewhere.length === 0 && (
                      <p className="small muted" style={{ margin: 0 }}>
                        Keine passende Abschlagsrechnung gefunden (gleiches Objekt; ohne Objekt: gleicher Kundenname).
                      </p>
                    )}
                  </>
                ) : (
                  activeDeductions(draft).map((x) => (
                    <div key={x.number} className="idx-geld-ded">
                      <span>
                        Abschlagsrechnung {x.number} · {deDay(x.issuedAt)}
                      </span>
                      <b>
                        {credit ? '+' : '−'} {euro(deductionGross(x))}
                      </b>
                    </div>
                  ))
                )}
              </div>
              <p className="small muted" style={{ margin: '8px 0 2px' }}>
                Leistung {euro(t.grossCents)} − Abschläge {euro(t.deductedGrossCents)}
                {t.manualPrepaidCents > 0 ? ` − weitere ${euro(t.manualPrepaidCents)}` : ''}
              </p>
              <b className={t.dueCents < 0 ? 'idx-geld-bad' : ''}>
                {t.dueCents < 0 ? `Überzahlung ${euro(-t.dueCents)} — so nicht ausstellbar` : `Restbetrag ${euro(t.dueCents)}`}
              </b>
              {editable && (
                <div style={{ marginTop: 8 }}>
                  <button type="button" className="btn ghost small" onClick={noFinal}>
                    Doch keine Schlussrechnung
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Positionen */}
          <div className="card">
            <div className="idx-geld-cardhead">
              <h3 className="idx-card-title">Positionen</h3>
              {missingPrices > 0 && editable && <span className="badge amber">{missingPrices === 1 ? '1 Preis fehlt' : `${missingPrices} Preise fehlen`}</span>}
            </div>
            {draft.lines.length === 0 && <p className="muted">Noch keine Positionen — unten hinzufügen.</p>}
            {editable ? (
              <div className="idx-geld-lines">
                {draft.lines.length > 0 && (
                  <div className="idx-geld-line idx-geld-linehead" aria-hidden>
                    <span className="pos">#</span>
                    <span className="text">Bezeichnung</span>
                    <span className="qty">Menge</span>
                    <span className="unit">Einheit</span>
                    <span className="price">Preis € netto</span>
                    <span className="sum">Betrag</span>
                    <span className="del" />
                  </div>
                )}
                {draft.lines.map((l, i) => (
                  <LineRow key={keys[i]} index={i} line={l} onChange={(p) => setLine(i, p)} onRemove={() => removeLine(i)} />
                ))}
                <div className="row" style={{ marginTop: 12 }}>
                  <button type="button" className="btn small" onClick={() => setPickerOpen(true)}>
                    <Search className="i" aria-hidden /> Material aus Artikeln
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => addLine('material')}>
                    <Plus className="i" aria-hidden /> Material frei
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => addLine('labor')}>
                    <Plus className="i" aria-hidden /> Arbeitszeit
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => addLine('travel')}>
                    <Plus className="i" aria-hidden /> Anfahrt
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => addLine('flat')}>
                    <Plus className="i" aria-hidden /> Pauschale
                  </button>
                </div>
              </div>
            ) : (
              draft.lines.length > 0 && (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Leistung / Material</th>
                        <th className="idx-num">Menge</th>
                        <th className="idx-num">Einzelpreis</th>
                        {showsVat && <th className="idx-num idx-hide-sm">USt</th>}
                        <th className="idx-num">Betrag</th>
                      </tr>
                    </thead>
                    <tbody>
                      {draft.lines.map((l, i) => (
                        <tr key={i}>
                          <td className="muted">{i + 1}</td>
                          <td className="wrap">{l.text}</td>
                          <td className="idx-num">
                            {l.qty.toLocaleString('de-DE', { maximumFractionDigits: 3 })} {l.unit}
                          </td>
                          <td className="idx-num">{sgn(l.unitPriceCents)}</td>
                          {showsVat && <td className="idx-num idx-hide-sm">{l.vatRate} %</td>}
                          <td className="idx-num">{sgn(lineNet(l))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>

          {/* Kunde */}
          <div className="card">
            <h3 className="idx-card-title">Kunde</h3>
            {editable ? (
              <div className="idx-geld-form">
                <label className="field idx-geld-wide">
                  Kunde übernehmen (optional)
                  <select value={siteId ?? ''} onChange={(e) => pickSite(e.target.value)} disabled={!sites.data}>
                    <option value="">— neuer Kunde —</option>
                    {(sites.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.operator_name ? `${s.operator_name} · ${s.name}` : s.name}
                        {s.active ? '' : ' (archiviert)'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field idx-geld-wide">
                  Name
                  <input value={r.name} onChange={(e) => setR({ name: e.target.value })} maxLength={200} />
                </label>
                <label className="field idx-geld-wide">
                  Straße, Nr.
                  <input value={r.street ?? ''} onChange={(e) => setR({ street: e.target.value })} />
                </label>
                <label className="field">
                  PLZ
                  <input value={r.zip ?? ''} inputMode="numeric" onChange={(e) => setR({ zip: e.target.value })} />
                </label>
                <label className="field">
                  Ort
                  <input value={r.city ?? ''} onChange={(e) => setR({ city: e.target.value })} />
                </label>
                <label className="idx-check idx-geld-wide">
                  <input type="checkbox" checked={!!r.private} onChange={(e) => setR({ private: e.target.checked })} />
                  Privatkunde
                </label>
                {!r.private && (
                  <label className="field">
                    UID des Kunden
                    <input value={r.uid ?? ''} onChange={(e) => setR({ uid: e.target.value.toUpperCase() })} />
                  </label>
                )}
                <label className="field">
                  E-Mail (für Versand und Erinnerungen)
                  <input type="email" value={r.email ?? ''} onChange={(e) => setR({ email: e.target.value.trim() || undefined })} />
                </label>
                {!quote && (
                  <label className="field">
                    Leistungsdatum
                    <input type="date" value={draft.serviceDate} onChange={(e) => e.target.value && setD({ serviceDate: e.target.value })} />
                  </label>
                )}
              </div>
            ) : (
              <dl className="idx-dl">
                <dt>Name</dt>
                <dd>{r.name || '—'}</dd>
                <dt>Anschrift</dt>
                <dd>{[r.street, [r.zip, r.city].filter(Boolean).join(' ')].filter((x) => x && x.trim()).join(', ') || '—'}</dd>
                <dt>Art</dt>
                <dd>
                  {r.private ? 'Privatkunde' : 'Firma'}
                  {r.uid ? ` · UID ${r.uid}` : ''}
                </dd>
                {r.email && (
                  <>
                    <dt>E-Mail</dt>
                    <dd>{r.email}</dd>
                  </>
                )}
                {!quote && (
                  <>
                    <dt>Leistung</dt>
                    <dd>{draft.serviceDateTo && draft.serviceDateTo !== draft.serviceDate ? `${deDay(draft.serviceDate)} – ${deDay(draft.serviceDateTo)}` : deDay(draft.serviceDate)}</dd>
                  </>
                )}
                {siteId && (
                  <>
                    <dt>Objekt</dt>
                    <dd>
                      <Link to={`${base}/kunden/${siteId}`}>Zum Objekt</Link>
                    </dd>
                  </>
                )}
              </dl>
            )}
          </div>

          {/* Weitere Optionen */}
          {editable ? (
            <div className="card">
              <h3 className="idx-card-title">Weitere Optionen</h3>
              {!quote && (
                <>
                  <div className="small muted" style={{ marginBottom: 6 }}>
                    Umsatzsteuer
                  </div>
                  <div className="idx-status-pick" role="radiogroup" aria-label="Umsatzsteuer">
                    {andererSatz && (
                      <button type="button" role="radio" aria-checked className="on">
                        {`Normal (${t.byRate.map((g) => String(g.rate).replace('.', ',')).join(' und ')} %)`}
                      </button>
                    )}
                    {(
                      [
                        ['normal', `Normal (${String(profile.vatRate).replace('.', ',')} %)`],
                        ['kleinunternehmer', 'Kleinunternehmer'],
                        ['reverseCharge', 'Reverse Charge (Bauleistung)'],
                      ] as [VatMode, string][]
                    ).map(([m, label]) => {
                      const an = draft.vatMode === m && !(m === 'normal' && andererSatz);
                      return (
                        <button key={m} type="button" role="radio" aria-checked={an} className={an ? 'on' : ''} onClick={() => setVatMode(m)}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="idx-geld-form" style={{ marginTop: 10 }}>
                    <label className="idx-check idx-geld-wide">
                      <input
                        type="checkbox"
                        checked={!!draft.partial}
                        onChange={(e) => setD(e.target.checked ? { partial: true, final: false, deductions: undefined } : { partial: false })}
                      />
                      Abschlagsrechnung
                    </label>
                    <MoneyField label={draft.final ? 'Sonst schon bezahlt brutto (€)' : 'Bereits bezahlte Abschläge brutto (€)'} cents={draft.prepaidCents ?? 0} onChange={(c) => setD({ prepaidCents: c })} />
                  </div>
                </>
              )}
              <label className="field">
                Text oben (über den Positionen)
                <textarea rows={2} value={draft.intro ?? ''} placeholder="z. B. Vielen Dank für Ihre Anfrage. Gerne bieten wir an:" onChange={(e) => setD({ intro: e.target.value })} />
              </label>
              <label className="field">
                Text unten (unter den Positionen)
                <textarea rows={3} value={draft.notes ?? ''} placeholder="z. B. Vielen Dank für Ihren Auftrag!" onChange={(e) => setD({ notes: e.target.value })} />
              </label>
            </div>
          ) : (
            (draft.notes || draft.intro) && (
              <div className="card">
                {draft.intro && (
                  <>
                    <h3 className="idx-card-title">Einleitung</h3>
                    <p style={{ margin: '0 0 10px', whiteSpace: 'pre-wrap' }}>{draft.intro}</p>
                  </>
                )}
                {draft.notes && (
                  <>
                    <h3 className="idx-card-title">Hinweis</h3>
                    <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{draft.notes}</p>
                  </>
                )}
              </div>
            )
          )}
        </div>

        {/* Rechte Spalte: Betrag, Prüfung, Aktionen */}
        <div className="idx-stack">
          <div className={`card idx-geld-total ${status}`}>
            <div className="small muted">{quote ? 'Angebotssumme' : credit ? 'Gutschrift gesamt' : t.prepaidCents > 0 ? 'zu zahlen' : 'Gesamtbetrag'}</div>
            <div className="idx-geld-total-value">{credit ? euro(-t.grossCents) : t.prepaidCents > 0 ? euro(t.dueCents) : euro(t.grossCents)}</div>
            <div className="small muted">
              {draft.vatMode === 'normal'
                ? `netto ${sgn(t.netCents)} · USt ${sgn(t.vatCents)}`
                : draft.vatMode === 'kleinunternehmer'
                  ? 'ohne USt (Kleinunternehmer)'
                  : 'netto · Reverse Charge'}
              {t.prepaidCents > 0 ? ` · Gesamt ${euro(t.grossCents)}, abzüglich Abschläge ${euro(t.prepaidCents)}` : ''}
            </div>
            {stored?.issuedAt && <div className="small muted">Belegdatum {deDay(stored.issuedAt)}</div>}
            {stored?.dueAt && status === 'issued' && !credit && (
              <div className="small muted">
                {quote ? 'gültig bis' : 'fällig am'} {deDay(stored.dueAt)}
              </div>
            )}
            {status === 'paid' && stored?.paidAt && <div className="small" style={{ color: '#86efac' }}>bezahlt am {deTs(stored.paidAt)}</div>}
            {status === 'canceled' && stored?.canceledReason && <div className="idx-storno">Storniert: {stored.canceledReason}</div>}
          </div>

          {quote && status === 'issued' && stored?.id && (
            <AngebotOnline
              geld={geld}
              invoiceId={stored.id}
              number={stored.number}
              customer={draft.recipient.name}
              customerEmail={draft.recipient.email}
              privateCustomer={!!draft.recipient.private}
              validUntil={stored.dueAt}
              firm={(stored.profile as StoredProfile | undefined)?.legalName || profile.legalName}
              toInvoiceHref={`${base}/rechnungen/neu?ausAngebot=${stored.id}`}
            />
          )}

          {editable && (
            <div className={`card idx-geld-check ${issues.length ? 'warn' : 'ok'}`}>
              {issues.length === 0 ? (
                <b className="idx-ok">
                  ✓ Bereit zum Ausstellen{quote ? '' : ` · Pflichtangaben ${profile.land === 'DE' ? '§ 14 UStG' : '§ 11 UStG'}`}
                </b>
              ) : (
                <>
                  <b>{issues.length === 1 ? 'Noch 1 Angabe' : `Noch ${issues.length} Angaben`}</b>
                  <ul className="idx-list">
                    {issues.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  {issues.some((x) => /Einstellungen|Firmen|UID-Nummer|Steuernummer|Kleinunternehmer-Regelung/.test(x)) && (
                    <Link to={`${base}/rechnungen/firmendaten`}>Firmendaten ergänzen →</Link>
                  )}
                </>
              )}
            </div>
          )}

          {overdueDays > 0 && (
            <div className="card idx-geld-check warn">
              <b>Überfällig seit {overdueDays === 1 ? '1 Tag' : `${overdueDays} Tagen`}</b>
              <p className="small muted" style={{ margin: '4px 0 10px' }}>
                {remLevel === 0
                  ? 'Noch keine Erinnerung verschickt.'
                  : `Zuletzt: ${REMINDER_LABELS[remLevel - 1]}${stored?.remindedAt ? ` am ${deTs(stored.remindedAt)}` : ''}.`}
              </p>
              {remLevel < 3 ? (
                <div className="row">
                  {r.email && mailHref(r.email) && (
                    <button type="button" className="btn small" onClick={sendMail} disabled={!!busy}>
                      <Mail className="i" aria-hidden /> {REMINDER_LABELS[remLevel]} per E-Mail
                    </button>
                  )}
                  <button type="button" className="btn ghost small" onClick={() => void copyReminder()} disabled={!!busy}>
                    <Copy className="i" aria-hidden /> Text kopieren
                  </button>
                </div>
              ) : (
                <p className="small" style={{ margin: 0 }}>
                  Alle Mahnstufen verschickt — jetzt am besten anrufen.
                </p>
              )}
              {remLevel < 3 && <p className="small muted" style={{ margin: '8px 0 0' }}>Die Mahnstufe wird beim Öffnen der E-Mail bzw. beim Kopieren vermerkt — wie in der App.</p>}
            </div>
          )}

          <div className="card idx-geld-actions">
            {editable ? (
              <>
                <button type="button" className="btn" onClick={issue} disabled={!!busy}>
                  {busy === 'issue' ? 'Einen Moment …' : quote ? 'Angebot ausstellen' : 'Rechnung ausstellen'}
                </button>
                {!pro && (
                  <p className="small muted" style={{ margin: 0 }}>
                    {quote ? <>Ohne Pro: {GRATIS_ANGEBOTE_JE_MONAT} Angebote im Monat kostenlos — <Link to={`${base}/abo`}>Abo</Link>.</> : <>Rechnungen ausstellen gibt es mit Pro — <Link to={`${base}/abo`}>Abo</Link>. Entwürfe gehen immer.</>}
                  </p>
                )}
                <button type="button" className="btn ghost" onClick={() => void saveOnly()} disabled={!!busy}>
                  {busy === 'save' ? 'Speichert …' : 'Als Entwurf speichern'}
                </button>
                <button type="button" className="btn ghost" onClick={print}>
                  <Printer className="i" aria-hidden /> Vorschau drucken
                </button>
                {stored && (
                  <button type="button" className="btn ghost idx-geld-danger" onClick={deleteDraft} disabled={!!busy}>
                    <Trash2 className="i" aria-hidden /> Entwurf löschen
                  </button>
                )}
              </>
            ) : (
              <>
                {status === 'issued' && !quote && !credit && (
                  <>
                    <label className="field" style={{ marginBottom: 0 }}>
                      Zahlung eingegangen am
                      <input
                        type="date"
                        value={paidDay}
                        min={stored?.issuedAt?.slice(0, 10)}
                        max={localDay()}
                        onChange={(e) => e.target.value && setPaidDay(e.target.value)}
                      />
                    </label>
                    <button type="button" className="btn" onClick={() => void changeStatus('paid')} disabled={!!busy}>
                      {busy === 'paid' ? 'Einen Moment …' : 'Als bezahlt markieren'}
                    </button>
                  </>
                )}
                <button type="button" className="btn ghost" onClick={print}>
                  <Printer className="i" aria-hidden /> Drucken / PDF
                </button>
                {!quote && status !== 'canceled' && !xmlOpen && (
                  <button type="button" className="btn ghost" onClick={() => setXmlOpen(true)}>
                    <FileCode2 className="i" aria-hidden /> E-Rechnung (XML)
                  </button>
                )}
                {!quote && status !== 'canceled' && xmlOpen && (
                  <div className="idx-geld-cancel">
                    <b>E-Rechnung — welches Format?</b>
                    <div className="idx-status-pick" role="radiogroup" aria-label="Format der E-Rechnung" style={{ margin: '8px 0' }}>
                      {(
                        [
                          ['cii', docProfile.land === 'DE' ? 'XRechnung (DE)' : 'EN 16931 (CII)'],
                          ['ebi', 'ebInterface (AT)'],
                        ] as ['cii' | 'ebi', string][]
                      ).map(([k, label]) => (
                        <button key={k} type="button" role="radio" aria-checked={xmlFormat === k} className={xmlFormat === k ? 'on' : ''} onClick={() => setXmlFormat(k)}>
                          {label}
                        </button>
                      ))}
                    </div>
                    {xmlFormat === 'cii' ? (
                      <>
                        <p className="small muted" style={{ margin: '0 0 8px' }}>
                          Für Firmenkunden und Buchhaltungsprogramme (XRechnung/ZUGFeRD-Daten).
                        </p>
                        {docProfile.land === 'DE' && (
                          <label className="field">
                            Leitweg-ID (nur bei Behörden)
                            <input value={buyerRef} maxLength={100} placeholder="z. B. 04011000-1234512345-35" onChange={(e) => setBuyerRef(e.target.value)} />
                          </label>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="small muted" style={{ margin: '0 0 8px' }}>
                          Für Bund, Länder und Gemeinden in Österreich (Upload auf e-rechnung.gv.at). Die Nummern bekommst du vom Auftraggeber.
                        </p>
                        <label className="field">
                          Auftragsreferenz / Bestellnummer
                          <input value={orderRef} maxLength={100} placeholder="beim Bund Pflicht" onChange={(e) => setOrderRef(e.target.value)} />
                        </label>
                        <label className="field">
                          Lieferantennummer (falls vergeben)
                          <input value={supplierId} maxLength={100} onChange={(e) => setSupplierId(e.target.value)} />
                        </label>
                      </>
                    )}
                    <div className="row">
                      <button type="button" className="btn" onClick={xml}>
                        <FileCode2 className="i" aria-hidden /> Herunterladen
                      </button>
                      <button type="button" className="btn ghost" onClick={() => setXmlOpen(false)}>
                        Schließen
                      </button>
                    </div>
                  </div>
                )}
                {quote && status === 'issued' && (
                  <Link className="btn ghost" to={`${base}/rechnungen/neu?ausAngebot=${stored?.id}`}>
                    → In Rechnung umwandeln
                  </Link>
                )}
                {status === 'paid' && (
                  <button type="button" className="btn ghost" onClick={() => void changeStatus('issued')} disabled={!!busy}>
                    Zahlung zurücknehmen
                  </button>
                )}
                {(status === 'issued' || status === 'paid') && !credit && (
                  <>
                    {cancelText === null ? (
                      <button type="button" className="btn ghost idx-geld-danger" onClick={() => setCancelText('')}>
                        Stornieren …
                      </button>
                    ) : (
                      <div className="idx-geld-cancel">
                        <label className="field">
                          Storno-Grund (Pflicht)
                          <input value={cancelText} maxLength={300} placeholder="z. B. falscher Empfänger" onChange={(e) => setCancelText(e.target.value)} autoFocus />
                        </label>
                        <p className="small muted" style={{ margin: '0 0 8px' }}>
                          {quote ? 'Das Angebot wird als storniert markiert.' : 'Der Server erstellt dazu eine Stornorechnung mit eigener Nummer (negative Beträge).'}
                        </p>
                        <div className="row">
                          <button type="button" className="btn idx-geld-danger-solid" onClick={() => void changeStatus('canceled', cancelText)} disabled={!!busy || cancelText.trim().length < 3}>
                            {busy === 'canceled' ? 'Einen Moment …' : 'Storno bestätigen'}
                          </button>
                          <button type="button" className="btn ghost" onClick={() => setCancelText(null)}>
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
                {related.data && (
                  <Link to={`${base}/rechnungen/${related.data.id}`}>
                    {credit ? `→ Ursprüngliche Rechnung ${related.data.number ?? ''}` : `→ Stornorechnung ${related.data.number ?? ''}`}
                  </Link>
                )}
              </>
            )}
          </div>
          {!pro && !editable && !quote && <p className="small muted">Ohne Pro druckt das Portal wie die App ohne Logo und Firmenfarbe.</p>}
          {editable && <p className="small muted">Hinweis: Die App prüft die gesetzlichen Pflichtangaben (AT § 11 UStG / DE § 14 UStG). Steuerliche Beratung ersetzt sie nicht.</p>}
        </div>
      </div>
      </fieldset>

      {pickerOpen && (
        <ArticlePicker
          rule={rule}
          onClose={() => setPickerOpen(false)}
          onPick={(a) => {
            appendLine(toInvoiceLine(a, rule, satzFuerNeues(draft, profile), 1));
            void geld.markUsed(a.id).catch(() => {});
          }}
        />
      )}
    </div>
  );
}

/** Eine Position im Entwurf: Zahlen als Text (Komma), umgerechnet wie in der App. */
function LineRow({ index, line, onChange, onRemove }: { index: number; line: InvoiceLine; onChange: (p: Partial<InvoiceLine>) => void; onRemove: () => void }) {
  const [qty, setQty] = useState(qtyText(line.qty));
  const [price, setPrice] = useState(centsText(line.unitPriceCents));
  const missing = line.unitPriceCents <= 0 && line.kind !== 'other';
  const icon = line.kind === 'labor' ? '🕐' : line.kind === 'travel' ? '🚐' : line.kind === 'material' ? '🔩' : '📌';
  return (
    <div className={`idx-geld-line ${missing ? 'missing' : ''} ${mengeFehlt(line) ? 'ohne-menge' : ''}`}>
      <span className="pos" title={`Position ${index + 1}`}>
        {icon}
      </span>
      <label className="text">
        <span className="l">Bezeichnung</span>
        <input
          value={line.text}
          placeholder={line.kind === 'material' ? 'Material, z. B. Kugelhahn 1"' : 'Bezeichnung'}
          onChange={(e) => onChange({ text: e.target.value })}
          aria-label={`Position ${index + 1}, Bezeichnung`}
        />
      </label>
      <label className="qty">
        <span className="l">Menge</span>
        <input
          value={qty}
          inputMode="decimal"
          placeholder="0"
          onChange={(e) => {
            setQty(e.target.value);
            onChange({ qty: toQty(e.target.value) });
          }}
          aria-label="Menge"
        />
      </label>
      <label className="unit">
        <span className="l">Einheit</span>
        <input value={line.unit} onChange={(e) => onChange({ unit: e.target.value })} aria-label="Einheit" maxLength={12} />
      </label>
      <label className="price">
        <span className="l">Preis €</span>
        <input
          value={price}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(e) => {
            setPrice(e.target.value);
            onChange({ unitPriceCents: toCents(e.target.value) });
          }}
          aria-label="Einzelpreis netto in Euro"
        />
      </label>
      <span className="sum">{euro(Math.round(line.qty * line.unitPriceCents))}</span>
      <span className="del">
        <button type="button" className="btn ghost small" onClick={onRemove} aria-label={`Position ${index + 1} entfernen`} title="Position entfernen">
          <X className="i" aria-hidden />
        </button>
      </span>
    </div>
  );
}

function MoneyField({ label, cents, onChange }: { label: string; cents: number; onChange: (c: number) => void }) {
  const [text, setText] = useState(centsText(cents));
  return (
    <label className="field">
      {label}
      <input
        value={text}
        inputMode="decimal"
        placeholder="0,00"
        onChange={(e) => {
          setText(e.target.value);
          onChange(toCents(e.target.value));
        }}
      />
    </label>
  );
}

/** Artikelsuche (Server, RPC article_search) — wie App ArticlePickerSheet: Verkaufspreis nach Preisregel, Menge 1. */
function ArticlePicker({ rule, onClose, onPick }: { rule: PricingRule; onClose: () => void; onPick: (a: StoredArticle) => void }) {
  const { ext } = useInst();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  useEffect(() => {
    const h = setTimeout(() => setDebounced(q), q ? 250 : 0);
    return () => clearTimeout(h);
  }, [q]);
  const res = useAsync(() => ext.geld.searchArticles(debounced, 40), [ext.geld, debounced]);
  const items = useMemo(() => res.data ?? [], [res.data]);
  return (
    <Modal title="Material aus Artikeln" onClose={onClose}>
      <label className="field">
        Suche (Name, Artikelnummer oder EAN)
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="z. B. Kugelhahn 1" autoFocus />
      </label>
      {res.error && <div className="error-box">{res.error}</div>}
      <div className="idx-geld-picklist">
        {res.loading && items.length === 0 ? (
          <div className="empty">
            <span className="spinner" />
          </div>
        ) : items.length === 0 ? (
          <p className="muted">{debounced ? 'Nichts gefunden.' : 'Noch keine Artikel — unter „Material & Preise“ eine Großhändler-Datei einlesen oder eigene Artikel anlegen.'}</p>
        ) : (
          items.map((a) => (
            <button
              key={a.id}
              type="button"
              className="idx-geld-pick"
              onClick={() => {
                onPick(a);
                setAdded((x) => [...x, a.id]);
              }}
            >
              <span className="n">
                {a.name}
                <span className="idx-sub">
                  {a.supplier || 'Eigener Artikel'}
                  {a.no ? ` · Nr. ${a.no}` : ''}
                  {added.includes(a.id) ? ' · ✓ hinzugefügt' : ''}
                </span>
              </span>
              <span className="p">
                {euro(saleCents(a, rule))}
                <span className="idx-sub">je {a.unit}</span>
              </span>
            </button>
          ))
        )}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <button type="button" className="btn" onClick={onClose}>
          Fertig
        </button>
      </div>
    </Modal>
  );
}
