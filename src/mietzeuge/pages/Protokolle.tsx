// Mietzeuge Web — Protokolle der gewählten Wohnung (Einzug, Zwischenstand, Auszug) und Vergleich Einzug ↔ Auszug als PDF
// (Wohnungs-Paket, wie die App). Neue Protokolle entstehen in der App (Raum für Raum, Fotos mit Prüfsumme, Unterschriften).
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, ChevronRight } from 'lucide-react';
import { useMz } from '../context';
import { PaketHinweis, Pill } from '../parts';
import { compare, filePaths, isUnlocked, itemsOf, moveInOf, moveOutOf, progress, protocolsOf, sealState, signState } from '../lib/akte';
import { compareHtml } from '../pdf';
import { signedUrls } from '../data';
import { fmtDay, mitFrist, PDF_LADEN_ZU_LANGE } from '../lib/util';
import { PROTOCOL_KINDS } from '../types';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';

export function ProtokollePage() {
  const { flat, akte, base, client, app } = useMz();
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  // Rückmeldung beim PDF (02.12.2026, Regel 1 zur App): Knopf gesperrt + Kreis, kein Doppelklick
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfLaeuft = useRef(false);
  if (!flat) return <p className="muted">Noch keine Wohnung — leg sie in der {app.name}-App an.</p>;
  const protos = protocolsOf(akte, flat.id);
  const before = moveInOf(akte, flat.id);
  const after = moveOutOf(akte, flat.id);
  const unlocked = isUnlocked(flat);

  async function vergleich() {
    if (!before || !after || !unlocked) return;
    if (pdfLaeuft.current) return;
    pdfLaeuft.current = true;
    setPdfBusy(true);
    setError(null);
    setHint(null);
    try {
      const rows = compare(akte, before, after).filter((r) => r.before?.state === 'defect' || r.after?.state === 'defect');
      const ok = await openReportWindowAfter(async () => {
        const urls = await mitFrist(signedUrls(client, filePaths(rows.flatMap((r) => [r.before?.files, r.after?.files]))), 30_000, PDF_LADEN_ZU_LANGE);
        return compareHtml(akte, before, after, urls);
      });
      if (!ok) setError('Der Browser hat das Fenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
      else setHint(`Vergleich geöffnet. ${pdfSaveHint()}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      pdfLaeuft.current = false;
      setPdfBusy(false);
    }
  }

  return (
    <div className="mz-page mz-narrow">
      <header className="mz-head">
        <div>
          <h1>Protokolle</h1>
          <p className="muted">{flat.name} — Einzug, Zwischenstände und Auszug. Erstellt und unterschrieben wird in der App.</p>
        </div>
      </header>

      {protos.length ? (
        <div className="mz-list">
          {protos.map((p) => {
            const pr = progress(itemsOf(akte, p.id));
            const s = sealState(p);
            const sign = signState(p);
            return (
              <Link key={p.id} to={`${base}/protokolle/${p.id}`} className="mz-card mz-proto">
                <div className="mz-proto-main">
                  <div className="mz-proto-top">
                    <b>{PROTOCOL_KINDS[p.kind]?.label ?? 'Protokoll'}</b>
                    <span className="muted">{fmtDay(p.date)}</span>
                  </div>
                  <div className="mz-proto-meta small">
                    <span>
                      {pr.done}/{pr.total} Prüfpunkte
                    </span>
                    <span>{pr.defects === 1 ? '1 Mangel' : `${pr.defects} Mängel`}</span>
                    <span>{pr.photos === 1 ? '1 Foto' : `${pr.photos} Fotos`}</span>
                    <span>{sign.text}</span>
                  </div>
                  {s === 'code' && (
                    <div className="small mz-seal-line">
                      Prüfcode <b className="mono">{p.seal_code}</b>
                      {p.sealed_at ? ` · Server-Zeitstempel ${new Date(p.sealed_at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : ''}
                    </div>
                  )}
                </div>
                <div className="mz-proto-side">
                  {s === 'code' ? <Pill tone="seal">mit Prüfcode</Pill> : s === 'hash' ? <Pill tone="green">abgeschlossen</Pill> : <Pill tone="muted">Entwurf</Pill>}
                  <ChevronRight className="i" aria-hidden />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="mz-card mz-empty-card">
          <h2>Noch kein Protokoll</h2>
          <p className="muted">Das Einzugsprotokoll erstellst du in der App — Raum für Raum mit Fotos, am Ende unterschreiben beide.</p>
        </div>
      )}

      {before && after && (
        <section className="mz-card mz-compare" aria-label="Vergleich Einzug und Auszug">
          <h2>
            <ArrowLeftRight className="i" aria-hidden /> Vergleich Einzug ↔ Auszug
          </h2>
          <p className="muted small">
            Einzug {fmtDay(before.date)} gegen Auszug {fmtDay(after.date)}: welche Mängel schon beim Einzug da waren und welche neu sind.
          </p>
          {unlocked ? (
            <button type="button" className="btn" onClick={() => void vergleich()} disabled={pdfBusy} aria-busy={pdfBusy}>
              {pdfBusy ? <span className="spinner" aria-hidden /> : null} {pdfBusy ? 'Vergleich wird vorbereitet …' : 'Vergleich als PDF'}
            </button>
          ) : (
            <PaketHinweis text="Der Vergleichsbericht gehört zum Wohnungs-Paket." />
          )}
          {error && <div className="error-box">{error}</div>}
          {hint && <div className="info-box">{hint}</div>}
        </section>
      )}
    </div>
  );
}
