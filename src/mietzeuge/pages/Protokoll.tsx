// Mietzeuge Web — ein Protokoll im Detail (nur ansehen): Prüfcode mit Server-Zeitstempel und Link zur Prüfseite,
// Kennzahlen, Beteiligte, Unterschriften, Räume mit Prüfpunkten/Zustand/Notiz/Fotos (Prüfsumme, „aus der Galerie“,
// rote Markierung), Zähler, Schlüssel, Anmerkungen — und das PDF wie in der App (Druckfenster).
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, FileDown, ShieldCheck } from 'lucide-react';
import { useMz } from '../context';
import { PhotoGrid, Pill, Signature, useSigned } from '../parts';
import { filePaths, itemsOf, pointLabel, progress, protocolRooms, readingsOf, sealState, signState, verifyUrl } from '../lib/akte';
import { protocolHtml } from '../pdf';
import { signedUrls } from '../data';
import { fmtDay, mitFrist, PDF_LADEN_ZU_LANGE } from '../lib/util';
import { METER_KINDS, OTHER_ROLES, PROTOCOL_KINDS, STATES, type Item } from '../types';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';

const STATE_TONE = { ok: 'green', defect: 'red', na: 'muted', open: 'muted' } as const;

export function ProtokollPage() {
  const { id } = useParams();
  const { akte, base, client } = useMz();
  const p = akte.protocols.find((x) => x.id === id && !x.deleted);
  const items = p ? itemsOf(akte, p.id) : [];
  const readings = p ? readingsOf(akte, p.id) : [];
  const urls = useSigned(filePaths([...items.map((i) => i.files), ...readings.map((r) => r.files)]));
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [onlyDefects, setOnlyDefects] = useState(false);
  // Rückmeldung beim PDF (02.12.2026, Regel 1 zur App): Knopf gesperrt + Kreis, kein Doppelklick
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfLaeuft = useRef(false);

  if (!p) {
    return (
      <div className="mz-page mz-narrow">
        <Link to={`${base}/protokolle`} className="mz-back">
          <ArrowLeft className="i" aria-hidden /> Protokolle
        </Link>
        <div className="mz-card mz-empty-card">
          <h2>Protokoll nicht gefunden</h2>
          <p className="muted">Vielleicht wurde es in der App entfernt.</p>
        </div>
      </div>
    );
  }
  const flat = akte.flats.find((f) => f.id === p.flat_id);
  const kind = PROTOCOL_KINDS[p.kind];
  const pr = progress(items);
  const s = sealState(p);
  const sign = signState(p);
  const rooms = protocolRooms(akte, p);
  const role = OTHER_ROLES[p.other_role ?? 'none'] ?? OTHER_ROLES.none;
  const keys = (p.keys ?? []).filter((k) => k.count > 0);
  const shownReadings = readings.filter((r) => r.value || r.files?.length);

  async function pdf() {
    if (pdfLaeuft.current) return;
    pdfLaeuft.current = true;
    setPdfBusy(true);
    setError(null);
    setHint(null);
    try {
      const ok = await openReportWindowAfter(async () => {
        // frische Links (1 Stunde gültig) für alle Fotos des Protokolls — höchstens 30 s, sonst klare Meldung
        const fresh = await mitFrist(signedUrls(client, filePaths([...items.map((i) => i.files), ...readings.map((r) => r.files)])), 30_000, PDF_LADEN_ZU_LANGE);
        return protocolHtml(akte, p!, fresh);
      });
      if (!ok) setError('Der Browser hat das Fenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
      else setHint(`PDF geöffnet. ${pdfSaveHint()}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      pdfLaeuft.current = false;
      setPdfBusy(false);
    }
  }

  return (
    <div className="mz-page mz-narrow">
      <Link to={`${base}/protokolle`} className="mz-back">
        <ArrowLeft className="i" aria-hidden /> Protokolle
      </Link>
      <header className="mz-head">
        <div>
          <div className="mz-label">{flat?.name ?? ''}</div>
          <h1>{kind?.label ?? 'Protokoll'}</h1>
          <p className="muted">
            {fmtDay(p.date)} · {(p.status !== 'draft' && p.snap?.address) || flat?.address || ''}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void pdf()} disabled={pdfBusy} aria-busy={pdfBusy}>
          {pdfBusy ? <span className="spinner" aria-hidden /> : <FileDown className="i" aria-hidden />} {pdfBusy ? 'PDF wird vorbereitet …' : 'PDF'}
        </button>
      </header>
      {error && <div className="error-box">{error}</div>}
      {hint && <div className="info-box">{hint}</div>}

      {s === 'code' ? (
        <section className="mz-seal" aria-label="Prüfcode">
          <ShieldCheck className="i mz-seal-i" aria-hidden />
          <div>
            <div className="mz-seal-code">
              Prüfcode <b className="mono">{p.seal_code}</b>
            </div>
            <div>Server-Zeitstempel: {p.sealed_at ? new Date(p.sealed_at).toLocaleString('de-DE') : '–'}</div>
            <div className="small">Auf der Prüfseite lässt sich prüfen, ob Original-Fotos und Prüfsumme zum Prüfcode passen.</div>
            {p.chain_hash && <code className="mz-code">Prüfsumme (SHA-256): {p.chain_hash}</code>}
            <a className="btn ghost small mz-verify" href={verifyUrl(p.seal_code!)} target="_blank" rel="noreferrer">
              <ExternalLink className="i" aria-hidden /> Auf der Prüfseite ansehen
            </a>
          </div>
        </section>
      ) : s === 'hash' ? (
        <section className="mz-noseal" aria-label="Prüfsumme">
          <b>Abgeschlossen — Prüfsumme ohne Server-Zeitstempel.</b>
          <div className="small">Einen Prüfcode mit Server-Zeitstempel holst du in der App (gehört zum Wohnungs-Paket).</div>
          {p.chain_hash && <code className="mz-code">Prüfsumme (SHA-256): {p.chain_hash}</code>}
        </section>
      ) : (
        <section className="mz-noseal" aria-label="Entwurf">
          <b>Entwurf</b> — noch nicht abgeschlossen. Fertig erfassen, unterschreiben und abschließen in der App.
        </section>
      )}

      <div className="kpi-grid mz-kpis">
        <div className="kpi">
          <div className="kpi-label">Prüfpunkte</div>
          <div className="kpi-value">
            {pr.done}/{pr.total}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Mängel</div>
          <div className="kpi-value">{pr.defects}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Fotos</div>
          <div className="kpi-value">{pr.photos}</div>
        </div>
      </div>

      <section className="mz-card" aria-label="Beteiligte und Unterschriften">
        <h2>Beteiligte &amp; Unterschriften</h2>
        <dl className="mz-dl">
          <dt>Mieter/in</dt>
          <dd>{p.tenant_name || '–'}</dd>
          <dt>{role}</dt>
          <dd>{p.other_name || '–'}</dd>
          {p.signed_at ? (
            <>
              <dt>Unterschrieben</dt>
              <dd>{new Date(p.signed_at).toLocaleString('de-DE')}</dd>
            </>
          ) : null}
        </dl>
        <p className="small">
          <Pill tone={sign.tenant && (sign.other || !sign.needsOther) ? 'green' : 'amber'}>{sign.text}</Pill>
        </p>
        <div className="mz-signs">
          <Signature d={p.sign_tenant_svg} label={`Mieter/in: ${p.tenant_name || ''}`} />
          {sign.needsOther && <Signature d={p.sign_other_svg} label={`${role}: ${p.other_name || ''}`} />}
        </div>
      </section>

      <div className="mz-rooms-head">
        <h2 className="mz-section">Räume</h2>
        <label className="mz-check">
          <input type="checkbox" checked={onlyDefects} onChange={(e) => setOnlyDefects(e.target.checked)} /> nur Mängel
        </label>
      </div>
      {rooms.map((r) => {
        const its = items.filter((i) => i.room_id === r.id && (!onlyDefects || i.state === 'defect'));
        if (!its.length) return null;
        const def = its.filter((i) => i.state === 'defect').length;
        return (
          <details key={r.id} className="mz-card mz-room" open={def > 0 || rooms.length <= 3 || onlyDefects}>
            <summary>
              <b>{r.name}</b>
              <span className="muted small">
                {its.length} Prüfpunkte{def ? ` · ${def === 1 ? '1 Mangel' : `${def} Mängel`}` : ''}
              </span>
            </summary>
            <div className="mz-items">
              {its.map((i) => (
                <ItemRow key={i.id} i={i} urls={urls} />
              ))}
            </div>
          </details>
        );
      })}

      {shownReadings.length > 0 && (
        <section className="mz-card" aria-label="Zählerstände">
          <h2>Zählerstände</h2>
          <div className="mz-items">
            {shownReadings.map((m) => {
              const mk = METER_KINDS[m.kind] ?? METER_KINDS.other;
              return (
                <div key={m.id} className="mz-item">
                  <div className="mz-item-head">
                    <b>{mk.label}</b>
                    <span className="mono">
                      {m.value ?? '–'} {mk.unit}
                    </span>
                  </div>
                  {m.number ? <div className="small muted">Zählernummer {m.number}</div> : null}
                  <PhotoGrid files={m.files} urls={urls} />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {keys.length > 0 && (
        <section className="mz-card" aria-label="Schlüssel">
          <h2>Schlüssel</h2>
          <ul className="mz-keys">
            {keys.map((k, n) => (
              <li key={n}>
                <span>{k.label}</span>
                <b>{Number(k.count) || 0}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.notes ? (
        <section className="mz-card" aria-label="Anmerkungen">
          <h2>Anmerkungen</h2>
          <p className="mz-notes">{p.notes}</p>
        </section>
      ) : null}
    </div>
  );
}

function ItemRow({ i, urls }: { i: Item; urls: Record<string, string> }) {
  const st = STATES[i.state] ?? STATES.open;
  return (
    <div className={`mz-item${i.state === 'defect' ? ' is-defect' : ''}`}>
      <div className="mz-item-head">
        <b>{pointLabel(i.point)}</b>
        <span className="mz-item-pills">
          <Pill tone={STATE_TONE[i.state] ?? 'muted'}>{st.label}</Pill>
          {i.preexisting ? <Pill tone="amber">schon beim Einzug</Pill> : null}
        </span>
      </div>
      {i.note ? <div className="mz-item-note">{i.note}</div> : null}
      <PhotoGrid files={i.files} urls={urls} />
    </div>
  );
}

