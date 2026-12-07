// Neue Unterweisung im Browser mit KI (07.12.2026, Web-Paket SchutzDex B2) — wie CreateBriefingScreen der App:
// Tätigkeit + Themen → KI-Entwurf → Vorschau (Titel änderbar) → Speichern. Gratis 1 Unterweisung, mehr mit Pro (vor dem
// KI-Aufruf UND vor dem Speichern geprüft; der Server-Auslöser briefing_gratis_grenze lehnt ebenso ab).
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { useUnsavedGuard } from '../../components/ui';
import { istGratisGrenze } from '../../lib/proStand';
import type { Land } from '../beurteilung';
import { schutzProStand } from '../pro';
import {
  UNTERWEISUNG_GRENZE_TEXT,
  kiUnterweisung,
  speichereUnterweisung,
  themenListe,
  unterweisungFrei,
  type UnterweisungEntwurf,
} from '../unterweisungNeu';

export function UnterweisungNeu() {
  const { app, client, session } = useAppAuth();
  const { data } = useOrg();
  const navigate = useNavigate();
  const org = data?.org;
  const branche = ((org as unknown as { branche?: string | null } | undefined)?.branche ?? '').trim();
  const land = ((org as unknown as { land?: string | null } | undefined)?.land ?? 'DE') as Land;
  const liste = `/app/${app.id}/unterweisungen`;

  const [taetigkeit, setTaetigkeit] = useState('');
  const [themen, setThemen] = useState('');
  const [entwurf, setEntwurf] = useState<UnterweisungEntwurf | null>(null);
  const [busy, setBusy] = useState<'' | 'ki' | 'speichern'>('');
  const [fehler, setFehler] = useState('');
  const [keinPro, setKeinPro] = useState(false);
  const [gespeichert, setGespeichert] = useState(false);
  const lock = useRef(false);
  useUnsavedGuard(!gespeichert && (!!entwurf || busy === 'ki'));

  const proStand = () => schutzProStand(app, session ?? null);

  async function frei(): Promise<boolean> {
    try {
      if (await unterweisungFrei(client, proStand)) return true;
      setKeinPro(true);
      return false;
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  async function onKi() {
    if (!org || lock.current) return;
    lock.current = true;
    setFehler('');
    setBusy('ki');
    try {
      if (!(await frei())) return;
      const t = themenListe(themen);
      setEntwurf(
        await kiUnterweisung(session ?? null, {
          land,
          branche: branche || 'Allgemein',
          taetigkeit: taetigkeit.trim() || undefined,
          themen: t.length ? t : undefined,
        }),
      );
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  async function onSave() {
    if (!org || !entwurf || lock.current) return;
    if (!entwurf.titel.trim()) {
      setFehler('Bitte einen Titel eingeben.');
      return;
    }
    lock.current = true;
    setFehler('');
    setBusy('speichern');
    try {
      if (!(await frei())) return;
      await speichereUnterweisung(client, {
        orgId: org.id,
        entwurf: { ...entwurf, titel: entwurf.titel.trim() },
        land,
        branche: branche || null,
        taetigkeit: taetigkeit.trim() || null,
        thema: themen.trim() || null,
      });
      setGespeichert(true);
      navigate(liste, { replace: true });
    } catch (e) {
      if (istGratisGrenze(e)) setKeinPro(true);
      else setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={liste}>← Unterweisungen</Link>
      </p>
      <h1>Neue Unterweisung</h1>
      {keinPro && (
        <div className="info-box">
          {UNTERWEISUNG_GRENZE_TEXT} <Link to={`/app/${app.id}/abo`}>SchutzDex Pro im Browser ansehen →</Link>
        </div>
      )}
      {fehler && <div className="error-box">{fehler}</div>}

      {!entwurf ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <p className="muted" style={{ marginTop: 0 }}>
            Die KI schreibt eine Unterweisung für deinen Betrieb ({branche || 'Branche nicht angegeben'}, {land}) mit
            Kernpunkten und Verständnis-Fragen. Du prüfst sie vor dem Speichern.
          </p>
          <label className="field">
            Tätigkeit / Rolle (optional)
            <input value={taetigkeit} maxLength={200} placeholder="z. B. Monteur, Lager, Büro" onChange={(e) => setTaetigkeit(e.target.value)} />
          </label>
          <label className="field">
            Themen (optional, mit Komma getrennt)
            <input value={themen} maxLength={500} placeholder="z. B. Leitern, PSA, Gefahrstoffe" onChange={(e) => setThemen(e.target.value)} />
          </label>
          <button className="btn" onClick={onKi} disabled={!!busy || !org}>
            {busy === 'ki' ? 'Die KI schreibt die Unterweisung (bis zu einer Minute) …' : 'Mit KI erstellen'}
          </button>
        </div>
      ) : (
        <>
          <div className="card">
            <label className="field">
              Titel
              <input value={entwurf.titel} maxLength={200} onChange={(e) => setEntwurf({ ...entwurf, titel: e.target.value })} />
            </label>
            {entwurf.content.map((s, i) => (
              <section key={i} style={{ marginTop: 16 }}>
                {s.titel && <h3 style={{ margin: '0 0 6px' }}>{s.titel}</h3>}
                {s.text && <p style={{ margin: '0 0 6px', whiteSpace: 'pre-wrap' }}>{s.text}</p>}
                {s.kernpunkte.length > 0 && (
                  <ul style={{ margin: '0 0 0 18px' }}>
                    {s.kernpunkte.map((k, j) => (
                      <li key={j}>{k}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {entwurf.questions.length > 0 && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Verständnis-Check ({entwurf.questions.length} {entwurf.questions.length === 1 ? 'Frage' : 'Fragen'})</h2>
              <ol style={{ margin: '0 0 0 18px' }}>
                {entwurf.questions.map((q, i) => (
                  <li key={i} style={{ marginBottom: 10 }}>
                    {q.frage}
                    <ul style={{ margin: '4px 0 0 18px' }}>
                      {q.optionen.map((o, j) => (
                        <li key={j} className={j === q.loesung_index ? '' : 'muted'}>
                          {o}
                          {j === q.loesung_index && <span className="badge green" style={{ marginLeft: 6 }}>richtig</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <p className="muted small">
            KI-Entwurf: Bitte vor dem Einsatz fachlich prüfen und an deinen Betrieb anpassen. Nach dem Speichern bleibt der Inhalt
            fest — durchgeführt und unterschrieben wird in der App oder im Browser unter „Vor Ort“.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={onSave} disabled={!!busy}>
              {busy === 'speichern' ? 'Speichert …' : 'Unterweisung speichern'}
            </button>
            <button className="btn ghost" onClick={onKi} disabled={!!busy}>
              {busy === 'ki' ? 'Die KI schreibt …' : 'Neu erstellen'}
            </button>
            <button className="btn ghost" onClick={() => setEntwurf(null)} disabled={!!busy}>
              Verwerfen
            </button>
          </div>
        </>
      )}
    </>
  );
}
