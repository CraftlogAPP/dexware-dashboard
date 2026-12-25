// Neue Unterweisung im Browser (07.12.2026, Web-Paket SchutzDex B2) — wie CreateBriefingScreen der App (vc47):
// KI-Entwurf (Tätigkeit + Themen) → Vorschau → optional „Bearbeiten“ → Speichern; oder „Selbst schreiben (ohne KI)“
// (generiert_von 'manuell', z. B. eigene Checkliste). Gratis 1 Unterweisung, mehr mit Pro — vor dem KI-Aufruf UND vor dem
// Speichern geprüft; der Server-Auslöser briefing_gratis_grenze lehnt ebenso ab.
import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { useUnsavedGuard } from '../../components/ui';
import { einmalAnlegen, ersterStandGespeichert, neuerVersuch, schonDa, versuchsFehler } from '../../lib/einmal';
import { istGratisGrenze } from '../../lib/proStand';
import type { Land } from '../beurteilung';
import { schutzProStand } from '../pro';
import { bereinigen, leererEntwurf, pruefen, type Entwurf } from '../unterweisungEditor';
import {
  UNTERWEISUNG_GRENZE_TEXT,
  kiUnterweisung,
  speichereUnterweisung,
  themenListe,
  unterweisungFrei,
} from '../unterweisungNeu';
import { UnterweisungAnsicht } from './UnterweisungAnsicht';
import { UnterweisungEditor } from './UnterweisungEditor';

export function UnterweisungNeu() {
  const { app, client, session } = useAppAuth();
  const { data } = useOrg();
  const navigate = useNavigate();
  const org = data?.org;
  const branche = ((org as unknown as { branche?: string | null } | undefined)?.branche ?? '').trim();
  const land = ((org as unknown as { land?: string | null } | undefined)?.land ?? 'DE') as Land;
  const liste = `/app/${app.id}/unterweisungen`;

  const [taetigkeit, setTaetigkeit] = useState('');
  // „Erstellen“ aus den Empfehlungen bringt das Thema mit (wie prefillThema der App)
  const [suche] = useSearchParams();
  const [themen, setThemen] = useState(() => (suche.get('thema') ?? '').slice(0, 500));
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [herkunft, setHerkunft] = useState<'ki' | 'manuell'>('ki');
  const [bearbeiten, setBearbeiten] = useState(false);
  const [busy, setBusy] = useState<'' | 'ki' | 'speichern'>('');
  const [fehler, setFehler] = useState('');
  const [keinPro, setKeinPro] = useState(false);
  const [gespeichert, setGespeichert] = useState(false);
  const lock = useRef(false);
  // Je Entwurf eine feste Kennung: Geht beim Speichern nur die Antwort verloren, entsteht beim zweiten Tippen keine zweite
  const versuch = useRef(neuerVersuch());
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
      const e = await kiUnterweisung(session ?? null, {
        land,
        branche: branche || 'Allgemein',
        taetigkeit: taetigkeit.trim() || undefined,
        themen: t.length ? t : undefined,
      });
      versuch.current = neuerVersuch();
      setHerkunft('ki');
      setBearbeiten(false);
      setEntwurf(e);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  async function onSelbst() {
    if (!org || lock.current) return;
    lock.current = true;
    setFehler('');
    try {
      // Grenze schon hier (wie die App) — sonst schreibt man umsonst und erfährt es erst beim Speichern
      if (!(await frei())) return;
      versuch.current = neuerVersuch();
      setHerkunft('manuell');
      setEntwurf(leererEntwurf());
      setBearbeiten(true);
    } finally {
      lock.current = false;
    }
  }

  async function onSave() {
    if (!org || !entwurf || lock.current) return;
    const f = pruefen(entwurf);
    if (f) {
      setFehler(`Noch nicht vollständig: ${f}`);
      return;
    }
    lock.current = true;
    setFehler('');
    setBusy('speichern');
    try {
      // Schon gespeichert (nur die Antwort ging verloren)? Dann zählt sie an der Gratis-Grenze nicht noch einmal
      if (!(await schonDa(client, 'briefing', versuch.current)) && !(await frei())) return;
      const eingabe = {
        orgId: org.id,
        entwurf: bereinigen(entwurf),
        land,
        branche: branche || null,
        taetigkeit: taetigkeit.trim() || null,
        thema: themen.trim() || null,
        generiertVon: herkunft,
      };
      await einmalAnlegen(client, 'briefing', versuch.current, eingabe, (id) => speichereUnterweisung(client, eingabe, id));
      setGespeichert(true);
      navigate(liste, { replace: true });
    } catch (e) {
      if (istGratisGrenze(e)) setKeinPro(true);
      else {
        const text = versuchsFehler(e, versuch.current, 'Speichern');
        setFehler(text === ersterStandGespeichert() ? `${text} Kopier dir vorher den geänderten Text.` : text);
      }
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  function verwerfen() {
    setEntwurf(null);
    setBearbeiten(false);
    setFehler('');
  }

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={liste}>← Unterweisungen</Link>
      </p>
      <h1>{herkunft === 'manuell' && entwurf ? 'Eigene Unterweisung schreiben' : 'Neue Unterweisung'}</h1>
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
            Kernpunkten und Verständnis-Fragen. Du prüfst und bearbeitest sie vor dem Speichern — oder du schreibst deine
            eigene Unterweisung bzw. Checkliste ganz ohne KI.
          </p>
          <label className="field">
            Tätigkeit / Rolle (optional)
            <input value={taetigkeit} maxLength={200} placeholder="z. B. Monteur, Lager, Büro" onChange={(e) => setTaetigkeit(e.target.value)} />
          </label>
          <label className="field">
            Themen (optional, mit Komma getrennt)
            <input value={themen} maxLength={500} placeholder="z. B. Leitern, PSA, Gefahrstoffe" onChange={(e) => setThemen(e.target.value)} />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={onKi} disabled={!!busy || !org}>
              {busy === 'ki' ? 'Die KI schreibt die Unterweisung (bis zu einer Minute) …' : 'Mit KI erstellen'}
            </button>
            <button className="btn ghost" onClick={onSelbst} disabled={!!busy || !org}>
              Selbst schreiben (ohne KI)
            </button>
          </div>
        </div>
      ) : bearbeiten ? (
        <>
          <UnterweisungEditor wert={entwurf} onChange={setEntwurf} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
            <button className="btn" onClick={onSave} disabled={!!busy}>
              {busy === 'speichern' ? 'Speichert …' : 'Unterweisung speichern'}
            </button>
            {herkunft === 'ki' && (
              <button className="btn ghost" onClick={() => setBearbeiten(false)} disabled={!!busy}>
                Fertig – Vorschau ansehen
              </button>
            )}
            <button className="btn ghost" onClick={verwerfen} disabled={!!busy}>
              Verwerfen
            </button>
          </div>
        </>
      ) : (
        <>
          <UnterweisungAnsicht entwurf={entwurf} />
          <p className="muted small">
            KI-Entwurf: Bitte vor dem Einsatz fachlich prüfen und an deinen Betrieb anpassen („Bearbeiten“). Durchgeführt und
            unterschrieben wird in der App oder im Browser unter „Vor Ort“.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={onSave} disabled={!!busy}>
              {busy === 'speichern' ? 'Speichert …' : 'Unterweisung speichern'}
            </button>
            <button className="btn ghost" onClick={() => setBearbeiten(true)} disabled={!!busy}>
              Bearbeiten
            </button>
            <button className="btn ghost" onClick={onKi} disabled={!!busy}>
              {busy === 'ki' ? 'Die KI schreibt …' : 'Neu erstellen'}
            </button>
            <button className="btn ghost" onClick={verwerfen} disabled={!!busy}>
              Verwerfen
            </button>
          </div>
        </>
      )}
    </>
  );
}
