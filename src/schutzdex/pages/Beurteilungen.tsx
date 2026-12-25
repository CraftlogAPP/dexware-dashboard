// Gefährdungsbeurteilung im Browser (07.12.2026): Liste, KI-Entwurf oder selbst ausfüllen, bearbeiten,
// Selbsterklärung + Druck/PDF — wie die Bildschirme Assessments* der SchutzDex-App. Daten: ../beurteilung.ts.
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { einmalAnlegen, neuerVersuch, versuchsFehler } from '../../lib/einmal';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { istGratisGrenze, proFuerAnzeige, proFuerGrenze } from '../../lib/proStand';
import {
  RISIKEN,
  aufsichtsstelle,
  createAssessment,
  declareAssessment,
  fetchAssessments,
  getAssessment,
  kiEntwurf,
  pruefeEntwurf,
  safeGefaehrdungen,
  selbsterklaerungHtml,
  setAssessmentStatus,
  updateAssessmentContent,
  type Assessment,
  type Entwurf,
  type Gefaehrdung,
  type Land,
} from '../beurteilung';
import { schutzProStand } from '../pro';

const STATUS_LABEL: Record<string, string> = { entwurf: 'Entwurf', aktiv: 'Aktiv', archiviert: 'Archiviert' };
const STATUS_TON: Record<string, string> = { entwurf: 'amber', aktiv: 'green', archiviert: '' };
const RISIKO_TON: Record<string, string> = { niedrig: 'green', mittel: 'amber', hoch: 'red' };

const PRO_TEXT =
  'Neue Gefährdungsbeurteilungen und die Selbsterklärung gehören zu SchutzDex Pro. Vorhandene Beurteilungen kannst du jederzeit ansehen.';

function useBase(): string {
  const { app } = useAppAuth();
  return `/app/${app.id}/gefaehrdungsbeurteilung`;
}

/** Pro für eine GRENZE: true/false; unklar → Hinweis „gleich nochmal“ (nie still erlauben). */
function useProFrage() {
  const { app, session } = useAppAuth();
  return async (): Promise<boolean> => proFuerGrenze(await schutzProStand(app, session ?? null));
}

function ProHinweis() {
  const { app } = useAppAuth();
  return (
    <div className="info-box">
      {PRO_TEXT} <Link to={`/app/${app.id}/abo`}>SchutzDex Pro im Browser ansehen →</Link>
    </div>
  );
}

// ───────────────────────── Liste ─────────────────────────

export function BeurteilungListe() {
  const { app, client, session } = useAppAuth();
  const base = useBase();
  const state = useAsync(() => fetchAssessments(client), [client]);
  const pro = useAsync(async () => proFuerAnzeige(await schutzProStand(app, session ?? null)), [app, session?.user.id]);

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Gefährdungsbeurteilung</h1>
        <div className="spacer" />
        <Link className="btn" to={`${base}/neu`}>
          ＋ Neue Gefährdungsbeurteilung
        </Link>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Die KI erstellt einen Entwurf für deinen Betrieb — Gefährdungen, Risiko und Schutzmaßnahmen. Du prüfst ihn vor Ort, passt
        ihn an und gibst die Selbsterklärung ab. Daraus entsteht das Dokument zum Drucken oder als PDF.
      </p>
      {pro.data === false && <ProHinweis />}

      <LoadGuard state={state}>
        {(liste) =>
          liste.length === 0 ? (
            <div className="card empty">
              Noch keine Gefährdungsbeurteilung. Starte oben mit „＋ Neue Gefährdungsbeurteilung“ — in wenigen Minuten steht der
              erste Entwurf.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Titel</th>
                    <th>Bereich</th>
                    <th>Gefährdungen</th>
                    <th className="st">Status</th>
                    <th>Selbsterklärung</th>
                    <th>Erstellt</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((a) => {
                    const g = safeGefaehrdungen(a.content);
                    const hoch = g.filter((x) => x.risiko === 'hoch').length;
                    return (
                      <tr key={a.id}>
                        <td className="wrap">
                          <Link to={`${base}/${a.id}`}>{a.titel}</Link>
                        </td>
                        <td className="muted">{a.taetigkeit ?? '—'}</td>
                        <td>
                          {g.length}
                          {hoch > 0 && <span className="badge red" style={{ marginLeft: 6 }}>{hoch} hoch</span>}
                        </td>
                        <td>
                          <span className={`badge ${STATUS_TON[a.status] ?? ''}`}>{STATUS_LABEL[a.status] ?? a.status}</span>
                        </td>
                        <td className="muted">{a.erklaert_am ? `${fmtDate(a.erklaert_am)} · ${a.erklaert_von ?? ''}` : '—'}</td>
                        <td className="muted">{fmtDate(a.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>
    </>
  );
}

// ───────────────────────── Editor ─────────────────────────

const leereGefaehrdung = (): Gefaehrdung => ({ bereich: '', gefaehrdung: '', risiko: 'mittel', massnahmen: [''] });

function GefaehrdungenEditor({ items, onChange }: { items: Gefaehrdung[]; onChange: (v: Gefaehrdung[]) => void }) {
  const set = (i: number, patch: Partial<Gefaehrdung>) => onChange(items.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  return (
    <>
      {items.map((g, i) => (
        <div className="card" key={i} style={{ marginBottom: 12 }}>
          <div className="section-head" style={{ marginBottom: 8 }}>
            <b>Gefährdung {i + 1}</b>
            <div className="spacer" />
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                if (window.confirm('Gefährdung samt Maßnahmen aus dieser Beurteilung entfernen?')) onChange(items.filter((_, j) => j !== i));
              }}
            >
              Gefährdung löschen
            </button>
          </div>
          <label className="field">
            Bereich / Tätigkeit
            <input value={g.bereich} maxLength={200} placeholder="z. B. Werkstatt, Lager" onChange={(e) => set(i, { bereich: e.target.value })} />
          </label>
          <label className="field">
            Gefährdung
            <textarea
              rows={2}
              value={g.gefaehrdung}
              maxLength={1000}
              placeholder="Was kann passieren?"
              onChange={(e) => set(i, { gefaehrdung: e.target.value })}
            />
          </label>
          <label className="field">
            Risiko
            <select value={g.risiko} onChange={(e) => set(i, { risiko: e.target.value as Gefaehrdung['risiko'] })}>
              {RISIKEN.map((r) => (
                <option key={r} value={r}>
                  {r[0].toUpperCase() + r.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <div className="muted small" style={{ margin: '4px 0' }}>Schutzmaßnahmen</div>
          {g.massnahmen.map((m, k) => (
            <div className="row" key={k} style={{ gap: 6, marginBottom: 6, flexWrap: 'nowrap' }}>
              <input
                style={{ flex: 1 }}
                value={m}
                maxLength={500}
                placeholder="Maßnahme"
                aria-label={`Maßnahme ${k + 1}`}
                onChange={(e) => set(i, { massnahmen: g.massnahmen.map((x, l) => (l === k ? e.target.value : x)) })}
              />
              <button
                type="button"
                className="btn ghost small"
                aria-label="Maßnahme entfernen"
                onClick={() => set(i, { massnahmen: g.massnahmen.filter((_, l) => l !== k) })}
              >
                ✕
              </button>
            </div>
          ))}
          <button type="button" className="btn ghost small" onClick={() => set(i, { massnahmen: [...g.massnahmen, ''] })}>
            ＋ Maßnahme
          </button>
        </div>
      ))}
      <button type="button" className="btn ghost" onClick={() => onChange([...items, leereGefaehrdung()])}>
        ＋ Gefährdung hinzufügen
      </button>
    </>
  );
}

/** Leere Maßnahmen-Zeilen weg, dann wie die App prüfen. */
function bereinigt(e: Entwurf): Entwurf {
  return pruefeEntwurf({ ...e, content: e.content.map((g) => ({ ...g, massnahmen: g.massnahmen.filter((m) => m.trim()) })) });
}

// ───────────────────────── Neu ─────────────────────────

export function BeurteilungNeu() {
  const { client, session } = useAppAuth();
  const { data } = useOrg();
  const base = useBase();
  const navigate = useNavigate();
  const proFrage = useProFrage();
  const org = data?.org;
  const orgBranche = (org as unknown as { branche?: string | null } | undefined)?.branche ?? '';
  const [branche, setBranche] = useState(orgBranche);
  const [taetigkeit, setTaetigkeit] = useState('');
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [quelle, setQuelle] = useState<'ki' | 'manuell'>('ki');
  const [busy, setBusy] = useState<'' | 'ki' | 'speichern'>('');
  const [fehler, setFehler] = useState('');
  const [keinPro, setKeinPro] = useState(false);
  const lock = useRef(false);
  // Je Entwurf eine feste Kennung: Geht beim Speichern nur die Antwort verloren, entsteht beim zweiten Tippen keine zweite
  const versuch = useRef(neuerVersuch());
  const [gespeichert, setGespeichert] = useState(false);
  useUnsavedGuard(!gespeichert && (!!entwurf || busy === 'ki'));

  async function proPruefen(): Promise<boolean> {
    try {
      if (await proFrage()) return true;
      setKeinPro(true);
      return false;
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      return false;
    }
  }

  async function onKi() {
    if (!org || lock.current) return;
    setFehler('');
    lock.current = true;
    setBusy('ki');
    try {
      if (!(await proPruefen())) return;
      const e = await kiEntwurf(session ?? null, {
        land: (org.land ?? 'DE') as Land,
        branche: branche.trim() || 'Allgemein',
        taetigkeit: taetigkeit.trim() || undefined,
      });
      versuch.current = neuerVersuch();
      setQuelle('ki');
      setEntwurf(e);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  function onSelbst() {
    setFehler('');
    versuch.current = neuerVersuch();
    setQuelle('manuell');
    setEntwurf({ titel: `Gefährdungsbeurteilung ${taetigkeit.trim() || branche.trim() || org?.name || ''}`.trim(), content: [leereGefaehrdung()] });
  }

  async function onSave() {
    if (!org || !entwurf || lock.current) return;
    setFehler('');
    let sauber: Entwurf;
    try {
      sauber = bereinigt(entwurf);
    } catch (e) {
      setFehler(`Bitte ergänzen: ${e instanceof Error ? e.message : e}. Jede Gefährdung braucht einen Text und mindestens eine Maßnahme.`);
      return;
    }
    lock.current = true;
    setBusy('speichern');
    try {
      if (!(await proPruefen())) return;
      const eingabe = {
        orgId: org.id,
        entwurf: sauber,
        land: (org.land ?? 'DE') as Land,
        branche: branche.trim() || null,
        taetigkeit: taetigkeit.trim() || null,
        generiertVon: quelle,
      };
      const v = versuch.current;
      await einmalAnlegen(client, 'assessment', v, eingabe, (id) => createAssessment(client, eingabe, id), (id) => updateAssessmentContent(client, id, sauber));
      setGespeichert(true);
      navigate(`${base}/${v.id}`, { replace: true });
    } catch (e) {
      if (istGratisGrenze(e)) setKeinPro(true);
      else setFehler(versuchsFehler(e, versuch.current, 'Speichern'));
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={base}>← Gefährdungsbeurteilung</Link>
      </p>
      <h1>Neue Gefährdungsbeurteilung</h1>
      {keinPro && <ProHinweis />}
      {fehler && <div className="error-box">{fehler}</div>}

      {!entwurf ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <p className="muted" style={{ marginTop: 0 }}>
            Die KI erstellt einen Entwurf für deinen Betrieb ({org?.land ? org.land : 'DE'}). Optional auf einen Bereich eingrenzen —
            für mehrere Bereiche (z. B. Werkstatt und Büro) je eine Beurteilung anlegen.
          </p>
          <label className="field">
            Branche
            <input value={branche} maxLength={200} placeholder="z. B. Gebäudereinigung, Kfz-Werkstatt, Gastronomie" onChange={(e) => setBranche(e.target.value)} />
          </label>
          <label className="field">
            Tätigkeit / Bereich (optional)
            <input value={taetigkeit} maxLength={200} placeholder="z. B. Werkstatt, Baustelle, Lager" onChange={(e) => setTaetigkeit(e.target.value)} />
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={onKi} disabled={!!busy}>
              {busy === 'ki' ? 'KI erstellt den Entwurf … (ca. 15–30 Sek.)' : 'Mit KI erstellen'}
            </button>
            <button className="btn ghost" onClick={onSelbst} disabled={!!busy}>
              Selbst ausfüllen
            </button>
          </div>
        </div>
      ) : (
        <div style={{ maxWidth: 760 }}>
          <label className="field">
            Titel
            <input value={entwurf.titel} maxLength={200} onChange={(e) => setEntwurf({ ...entwurf, titel: e.target.value })} />
          </label>
          <div className="info-box">
            {quelle === 'ki' ? 'Das ist ein KI-Entwurf. ' : ''}Passe ihn an deinen Betrieb an: Texte und Risiko ändern, Maßnahmen
            ergänzen, Unpassendes löschen, Fehlendes hinzufügen. Die Selbsterklärung gibst du nach dem Speichern ab.
          </div>
          <GefaehrdungenEditor items={entwurf.content} onChange={(content) => setEntwurf({ ...entwurf, content })} />
          <div className="row" style={{ gap: 8, marginTop: 16 }}>
            <button className="btn" onClick={onSave} disabled={!!busy}>
              {busy === 'speichern' ? 'Speichert …' : 'Speichern'}
            </button>
            <button
              className="btn ghost"
              disabled={!!busy}
              onClick={() => {
                if (window.confirm('Entwurf verwerfen? Die Eingaben gehen verloren.')) setEntwurf(null);
              }}
            >
              Verwerfen
            </button>
          </div>
          <p className="muted small">
            KI-Entwürfe sind eine Hilfestellung und ersetzen keine fachliche Prüfung, etwa durch eine Fachkraft für Arbeitssicherheit.
          </p>
        </div>
      )}
    </>
  );
}

// ───────────────────────── Detail ─────────────────────────

export function BeurteilungDetail() {
  const { id = '' } = useParams();
  const { client } = useAppAuth();
  const { data } = useOrg();
  const base = useBase();
  const proFrage = useProFrage();
  const state = useAsync(() => getAssessment(client, id), [client, id]);
  const [draft, setDraft] = useState<Entwurf | null>(null);
  const [name, setName] = useState('');
  const [geprueft, setGeprueft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const [keinPro, setKeinPro] = useState(false);
  const lock = useRef(false);
  useUnsavedGuard(!!draft);
  const orgName = data?.org.name ?? '';

  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFehler('');
    setHinweis('');
    try {
      await fn();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function mitPro(): Promise<boolean> {
    if (await proFrage()) return true;
    setKeinPro(true);
    return false;
  }

  // Das Druckfenster geht SOFORT im Klick auf (sonst blockt Safari es nach dem Warten auf die Pro-Auskunft).
  async function drucken(a: Assessment) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFehler('');
    setHinweis('');
    try {
      const offen = await openReportWindowAfter(async () => {
        if (!(await proFrage())) {
          setKeinPro(true);
          throw new Error('Drucken und PDF der Selbsterklärung gehören zu SchutzDex Pro.');
        }
        return selbsterklaerungHtml(a, orgName);
      });
      if (!offen) setFehler('Der Browser hat das Druckfenster blockiert. Bitte Pop-ups für dashboard.dexware.app erlauben und erneut versuchen.');
      else setHinweis(pdfSaveHint());
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <p className="muted small" style={{ marginBottom: 4 }}>
        <Link to={base}>← Gefährdungsbeurteilung</Link>
      </p>
      <LoadGuard state={state} empty={<div className="card empty">Diese Gefährdungsbeurteilung gibt es nicht (mehr).</div>}>
        {(gefunden) => {
          if (!gefunden) return null;
          const a = gefunden;
          const erklaert = !!a.erklaert_am;
          const g = safeGefaehrdungen(a.content);

          if (draft && !erklaert) {
            return (
              <div style={{ maxWidth: 760 }}>
                <h1>Gefährdungen bearbeiten</h1>
                {fehler && <div className="error-box">{fehler}</div>}
                <label className="field">
                  Titel
                  <input value={draft.titel} maxLength={200} onChange={(e) => setDraft({ ...draft, titel: e.target.value })} />
                </label>
                <GefaehrdungenEditor items={draft.content} onChange={(content) => setDraft({ ...draft, content })} />
                <div className="row" style={{ gap: 8, marginTop: 16 }}>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        let sauber: Entwurf;
                        try {
                          sauber = bereinigt(draft);
                        } catch (e) {
                          throw new Error(`Bitte ergänzen: ${e instanceof Error ? e.message : e}. Jede Gefährdung braucht einen Text und mindestens eine Maßnahme.`);
                        }
                        await updateAssessmentContent(client, a.id, sauber);
                        setDraft(null);
                        setGeprueft(false);
                        state.reload();
                      })
                    }
                  >
                    {busy ? 'Speichert …' : 'Änderungen speichern'}
                  </button>
                  <button
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Änderungen verwerfen?')) setDraft(null);
                    }}
                  >
                    Abbrechen
                  </button>
                </div>
              </div>
            );
          }

          return (
            <>
              <div className="section-head">
                <h1 style={{ margin: 0 }}>{a.titel}</h1>
                <div className="spacer" />
                <span className={`badge ${STATUS_TON[a.status] ?? ''}`}>{STATUS_LABEL[a.status] ?? a.status}</span>
              </div>
              <p className="muted" style={{ marginTop: 4 }}>
                {[a.branche, a.taetigkeit].filter(Boolean).join(' · ') || 'Betrieb allgemein'} · {g.length} Gefährdungen · erstellt{' '}
                {fmtDate(a.created_at)}
                {a.generiert_von === 'ki' ? ' · KI-Entwurf' : ''}
              </p>
              {keinPro && <ProHinweis />}
              {fehler && <div className="error-box">{fehler}</div>}
              {hinweis && <div className="info-box">{hinweis}</div>}

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Bereich</th>
                      <th>Gefährdung</th>
                      <th>Risiko</th>
                      <th>Schutzmaßnahmen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.map((x, i) => (
                      <tr key={i}>
                        <td className="muted">{i + 1}</td>
                        <td className="muted">{x.bereich || '—'}</td>
                        <td className="wrap">{x.gefaehrdung}</td>
                        <td>
                          <span className={`badge ${RISIKO_TON[x.risiko]}`}>{x.risiko}</span>
                        </td>
                        <td className="wrap">
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {x.massnahmen.map((m, k) => (
                              <li key={k}>{m}</li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {erklaert ? (
                <div className="card" style={{ marginTop: 16, maxWidth: 640 }}>
                  <b>✓ Selbsterklärung abgegeben</b>
                  <p className="muted" style={{ margin: '6px 0 12px' }}>
                    am {fmtDateTime(a.erklaert_am)} von {a.erklaert_von}. Die Beurteilung ist damit nicht mehr änderbar — für
                    Änderungen eine neue Beurteilung anlegen.
                  </p>
                  <div className="row" style={{ gap: 8 }}>
                    <button className="btn" disabled={busy} onClick={() => void drucken(a)}>
                      Drucken / als PDF speichern
                    </button>
                    {a.status !== 'archiviert' ? (
                      <button
                        className="btn ghost"
                        disabled={busy}
                        onClick={() =>
                          window.confirm('Beurteilung archivieren? Sie bleibt erhalten und lässt sich wieder aktiv setzen.') &&
                          run(async () => {
                            await setAssessmentStatus(client, a.id, 'archiviert');
                            state.reload();
                          })
                        }
                      >
                        Archivieren
                      </button>
                    ) : (
                      <button
                        className="btn ghost"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await setAssessmentStatus(client, a.id, 'aktiv');
                            state.reload();
                          })
                        }
                      >
                        Wieder aktiv setzen
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="row" style={{ gap: 8, margin: '12px 0' }}>
                    <button className="btn ghost" disabled={busy} onClick={() => setDraft({ titel: a.titel, content: g })}>
                      Gefährdungen bearbeiten
                    </button>
                  </div>
                  <div className="card" style={{ maxWidth: 640 }}>
                    <b>Selbsterklärung abgeben</b>
                    <p className="muted" style={{ margin: '6px 0 12px' }}>
                      {a.generiert_von === 'ki' ? 'Der KI-Vorschlag ist nur ein Entwurf. ' : ''}Prüfe die Gefährdungen in deinem
                      Betrieb und passe sie an. Mit der Selbsterklärung bestätigst du die Beurteilung — es entsteht ein Dokument für{' '}
                      {aufsichtsstelle(a.land)}. Danach ist sie nicht mehr änderbar.
                    </p>
                    <label className="checkbox-field">
                      <input type="checkbox" checked={geprueft} onChange={(e) => setGeprueft(e.target.checked)} /> Ich habe die
                      Gefährdungen vor Ort geprüft und angepasst.
                    </label>
                    <label className="field">
                      Verantwortliche Person (Vor- und Nachname)
                      <input value={name} maxLength={200} placeholder="Vor- und Nachname" onChange={(e) => setName(e.target.value)} />
                    </label>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          if (!geprueft) throw new Error('Bitte erst die Gefährdungen im Betrieb prüfen, bei Bedarf anpassen und das Häkchen setzen.');
                          if (!name.trim()) throw new Error('Bitte die verantwortliche Person angeben.');
                          if (!(await mitPro())) return;
                          await declareAssessment(client, a.id, name.trim());
                          state.reload();
                          setHinweis('Selbsterklärung gespeichert. Jetzt unten „Drucken / als PDF speichern“ wählen.');
                        })
                      }
                    >
                      Selbsterklärung abgeben &amp; drucken
                    </button>
                  </div>
                </>
              )}
              <p className="muted small" style={{ marginTop: 16 }}>
                KI-erstellte Entwürfe sind eine Hilfestellung und ersetzen keine fachliche Prüfung, etwa durch eine Fachkraft für
                Arbeitssicherheit.
              </p>
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
