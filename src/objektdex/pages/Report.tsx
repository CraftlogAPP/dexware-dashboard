// PDF-Nachweis je Objekt und Zeitraum (Monat oder frei) — Druckansicht im Browser („Als PDF speichern“).
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileDown, Receipt } from 'lucide-react';
import { LoadGuard, useAsync } from '../../components/ui';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useOd } from '../context';
import { buildReportHtml } from '../report';
import { addMonths, daysBetween, firstOfMonth, formatDay, lastOfMonth, parseGermanDay, todayBerlin } from '../turnus';
import { maengelImZeitraum, monatsZeitraum, startZeitraum } from '../nachweisRegeln';

/** Nächster Schritt nach dem Nachweis: „Als Rechnung abrechnen“ (nur Inhaber/Verwalter) — dezent, mit Pro-Hinweis. */
function RechnungEintrag({ base, propertyId, per, pro }: { base: string; propertyId: string; per: { from: string; to: string } | null; pro: boolean | null }) {
  const ziel = pro === false ? `${base}/abo` : propertyId && per ? `${base}/rechnung?objekt=${propertyId}&von=${per.from}&bis=${per.to}` : null;
  return (
    <div className="od-re-weiter">
      {ziel ? (
        <Link className="btn ghost" to={ziel}>
          <Receipt className="i" aria-hidden /> Als Rechnung abrechnen
        </Link>
      ) : (
        <button type="button" className="btn ghost" disabled>
          <Receipt className="i" aria-hidden /> Als Rechnung abrechnen
        </button>
      )}
      {pro === false && <span className="badge amber">Pro</span>}
      <span className="small muted">Nächster Schritt: Positionen aus diesem Zeitraum vorausgefüllt, Nachweis als Anlage.</span>
      <Link className="small" to={`${base}/rechnungen${propertyId ? `?objekt=${propertyId}` : ''}`}>
        Erstellte Rechnungen
      </Link>
    </div>
  );
}

export function Report() {
  const { data, orgName, role, base } = useOd();
  const [params] = useSearchParams();
  const today = todayBerlin();
  const prevFrom = addMonths(firstOfMonth(today), -1);
  const [propertyId, setPropertyId] = useState(params.get('objekt') ?? '');
  const [scope, setScope] = useState<'prev' | 'month' | 'free'>('prev');
  const [from, setFrom] = useState(formatDay(prevFrom));
  const [to, setTo] = useState(formatDay(lastOfMonth(prevFrom)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const propsState = useAsync(() => data.listProperties(), [data]);
  // Rechnung aus dem Nachweis (Pro): ohne Pro führt der Eintrag zur Abo-Seite (wie die App zur Kaufseite)
  const proState = useAsync(() => (isOwnerOrAdmin(role) ? data.proStatus().catch(() => null) : Promise.resolve(null)), [data, role]);
  // Start-Zeitraum wie in der App: Vormonat — außer der ist für dieses Objekt leer, der laufende Monat aber nicht (neues
  // Objekt: sonst begann der erste Nachweis mit „0 Einsätze“). Gilt nur, bis jemand den Zeitraum selbst wählt.
  const scopeGewaehlt = useRef(false);
  const pickScope = (s: 'prev' | 'month' | 'free') => {
    scopeGewaehlt.current = true;
    setScope(s);
  };
  useEffect(() => {
    if (!propertyId || scopeGewaehlt.current) return;
    let alive = true;
    data
      .listOperations({ from: monatsZeitraum('prev', today).from, to: today, propertyId })
      .then((ops) => {
        if (alive && !scopeGewaehlt.current) setScope(startZeitraum(ops, today));
      })
      .catch(() => {
        /* dann bleibt der Vormonat — beim Erstellen kommt ein Fehler ohnehin sichtbar */
      });
    return () => {
      alive = false;
    };
  }, [data, propertyId, today]);

  const period = (): { from: string; to: string; label: string } | null => {
    const mLabel = (d: string) => new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
    if (scope === 'prev') return { from: prevFrom, to: lastOfMonth(prevFrom), label: mLabel(prevFrom) };
    if (scope === 'month') return { from: firstOfMonth(today), to: today, label: `${mLabel(today)} (bis ${formatDay(today)})` };
    const f = parseGermanDay(from);
    const t = parseGermanDay(to);
    if (!f || !t || f > t || daysBetween(f, t) > 400) return null;
    return { from: f, to: t, label: `${formatDay(f)} – ${formatDay(t)}` };
  };

  async function onGenerate() {
    const per = period();
    const property = propsState.data?.find((p) => p.id === propertyId);
    if (!per) return setError('Zeitraum bitte als TT.MM.JJJJ (Von nicht nach Bis, höchstens 400 Tage).');
    if (!property) return setError('Bitte ein Objekt wählen.');
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const [ops, sollIst, services, defects, pro] = await Promise.all([
          data.listOperations({ from: per.from, to: per.to, propertyId }),
          data.sollIst(propertyId, per.from, per.to),
          data.listServices(),
          data.listDefects(),
          // ohne Pro trägt das PDF den Gratis-Hinweis wie in der App
          data.proStatus(),
        ]);
        // Mängel wie in der App (ReportScreen): offen und bis zum Ende des Zeitraums gemeldet, oder im Zeitraum gemeldet/erledigt
        const ds = maengelImZeitraum(
          defects.filter((d) => d.property_id === propertyId),
          per.from,
          per.to,
        );
        const [opPhotos, defectPhotos] = await Promise.all([
          data.photos('operation', ops.filter((o) => o.photo_count > 0 && !o.canceled).map((o) => o.id)),
          data.photos('defect', ds.filter((d) => d.photo_count > 0).map((d) => d.id)),
        ]);
        const html = buildReportHtml({ orgName, property, periodLabel: per.label, sollIst, services, ops, defects: ds, opPhotos, defectPhotos, pro });
        return html;
      });
      if (!opened) setError('Der Browser hat das Berichtsfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>PDF-Nachweis</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Leistungsnachweis je Objekt: Soll/Ist, alle Einsätze mit Person, Standort-Hinweis und Prüfcode, Fotos und Mängel. {pdfSaveHint()}
      </p>
      {isOwnerOrAdmin(role) && (
        <p className="small muted">
          Winter und Rest des Jahres in einem PDF für den Auftraggeber:{' '}
          <Link to={`${base}/jahresnachweis${propertyId ? `?objekt=${propertyId}` : ''}`}>Ganzjahres-Nachweis</Link> (mit dem Winterdienst aus
          WinterDex)
        </p>
      )}
      <LoadGuard state={propsState}>
        {(props) => (
          <div className="card" style={{ maxWidth: 620 }}>
            <label className="field">
              Objekt
              <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">— Objekt wählen —</option>
                {props.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              Zeitraum
              <div className="od-chips">
                <button type="button" className={`od-chip ${scope === 'prev' ? 'on' : ''}`} onClick={() => pickScope('prev')}>
                  Vormonat
                </button>
                <button type="button" className={`od-chip ${scope === 'month' ? 'on' : ''}`} onClick={() => pickScope('month')}>
                  Dieser Monat
                </button>
                <button type="button" className={`od-chip ${scope === 'free' ? 'on' : ''}`} onClick={() => pickScope('free')}>
                  Frei wählen
                </button>
              </div>
            </div>
            {scope === 'free' && (
              <div className="row">
                <label className="field" style={{ flex: 1 }}>
                  Von
                  <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="TT.MM.JJJJ" />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  Bis
                  <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="TT.MM.JJJJ" />
                </label>
              </div>
            )}
            <p className="muted small">Zeitraum: {period()?.label ?? '—'}</p>
            {error && <div className="error-box">{error}</div>}
            <button className="btn" disabled={busy || !propertyId} onClick={() => void onGenerate()}>
              {busy ? 'Lade Einsätze & Fotos …' : <><FileDown className="i" aria-hidden /> Nachweis erstellen</>}
            </button>
            {isOwnerOrAdmin(role) && (
              <RechnungEintrag base={base} propertyId={propertyId} per={period()} pro={proState.data ?? null} />
            )}
          </div>
        )}
      </LoadGuard>
    </>
  );
}
