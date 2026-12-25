// Eigene Prüfpunkte & Messwerte — Editor wie die App (mobile/src/screens/CustomChecksScreen.tsx), am großen Bildschirm:
// links Anlagentyp, Mitte bearbeiten, rechts die Vorschau, wie der Monteur die Liste sieht.
// Gespeichert in org.checklists (ganzes Team, auch im Protokoll-PDF). Nur Inhaber, Ändern nur mit Pro (wie die App).
// Logik + Mergen ohne Datenverlust: logic.ts · Datenweg: data.ts

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Check, ListChecks, Lock, Pencil, Plus, RotateCcw, Ruler, Smartphone, Trash2, X } from 'lucide-react';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { useInst } from '../context';
import { ITEM_KINDS, isProOrg, jobInfo, kindInfo, type InspectionType } from '../types';
import { saveErrorText } from './data';
import {
  ALL,
  CHECK_TYPES,
  MAX_CHECKS_BYTES,
  MAX_FIELD_LABEL,
  MAX_FIELDS,
  MAX_LABEL,
  MAX_OWN,
  MAX_UNIT,
  NICHTS_GETIPPT,
  SUGGEST_ALL,
  checklistFor,
  cleanChecks,
  cleanFieldPart,
  cleanLabel,
  countCustom,
  istGetippt,
  jsonBytes,
  measuresWithCustom,
  mergeChecks,
  messwertAus,
  messwertFehler,
  mitGetipptem,
  mitListe,
  punktFehler,
  sameChecks,
  type CheckCustom,
  type CustomChecks,
  type Getippt,
  type GetipptFehler,
  type GetipptFeld,
} from './logic';
import './pruefpunkte.css';

const lower = (s: string) => s.toLocaleLowerCase('de');
const kindName = (k: string) => (k === ALL ? 'Alle Anlagen' : kindInfo(k).label);
const kindEmoji = (k: string) => (k === ALL ? '🏠' : kindInfo(k).emoji);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Pruefpunkte() {
  const { ext, org } = useInst();
  const state = useAsync(() => ext.pruefpunkte.load(org.id), [ext, org.id]);
  return (
    <div className="pp">
      <h1>Prüfpunkte &amp; Messwerte</h1>
      <p className="muted pp-intro">
        Passe die Checklisten an deinen Betrieb an: eigene Prüfpunkte ergänzen — etwa von eurem Papier-Protokoll — und
        Standard-Punkte ausblenden, die ihr nicht braucht. Dazu eigene Messwerte. Gilt für dein ganzes Team und steht so im
        Protokoll-PDF.
      </p>
      <LoadGuard state={state}>{(raw) => <Editor key={JSON.stringify(raw)} initialRaw={raw} onReload={state.reload} />}</LoadGuard>
    </div>
  );
}

type Conflict = { fresh: unknown } | null;

/** Name und Kennung der Felder, für die Meldung neben „Speichern“ und den Sprung dorthin */
const FELD: Record<GetipptFeld, { name: string; id: string }> = {
  punkt: { name: 'Neuer Prüfpunkt', id: 'pp-punkt' },
  punktZeile: { name: 'Prüfpunkt umbenennen', id: 'pp-punkt-zeile' },
  messwert: { name: 'Neuer Messwert', id: 'pp-messwert' },
  messwertZeile: { name: 'Messwert bearbeiten', id: 'pp-messwert-zeile' },
};

function Editor({ initialRaw, onReload }: { initialRaw: unknown; onReload: () => void }) {
  const { ext, org, isOwner, base, demo } = useInst();
  const pro = isProOrg(org);
  const canEdit = isOwner && pro;

  // Stand in der Datenbank (bereinigt) und bearbeiteter Stand
  const [saved, setSaved] = useState<CustomChecks>(() => cleanChecks(initialRaw));
  const [checks, setChecks] = useState<CustomChecks>(saved);
  const [type, setType] = useState<InspectionType>('service');
  const [kind, setKind] = useState<string>(ALL);
  const [previewPick, setPreviewPick] = useState<string>('hp_air');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [conflict, setConflict] = useState<Conflict>(null);
  // Steht noch etwas in einem Feld, gehört es noch nicht zur Liste. Es liegt hier, damit „Speichern“ und ein Wechsel es mitnehmen.
  const [getippt, setGetippt] = useState<Getippt>(NICHTS_GETIPPT);
  const [hinweis, setHinweis] = useState<GetipptFehler | null>(null);

  // Schmale Ansicht: Anlagentypen stehen in einer waagerechten Leiste — den gewählten sichtbar halten
  const kindListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = kindListRef.current;
    const on = list?.querySelector<HTMLElement>('.pp-kind.on');
    if (!list || !on || list.scrollWidth <= list.clientWidth) return;
    const l = list.getBoundingClientRect();
    const r = on.getBoundingClientRect();
    if (r.left < l.left) list.scrollLeft -= l.left - r.left + 16;
    else if (r.right > l.right) list.scrollLeft += r.right - l.right + 16;
  }, [kind]);

  const cur: CheckCustom = checks[type]?.[kind] ?? {};
  const dirty = !sameChecks(checks, saved) || istGetippt(cur, getippt);
  useUnsavedGuard(canEdit && dirty, 'Deine eigenen Prüfpunkte sind noch nicht gespeichert. Seite trotzdem verlassen?');

  const allCfg: CheckCustom = checks[type]?.[ALL] ?? {};

  function update(fn: (c: Required<CheckCustom>) => CheckCustom) {
    if (!canEdit) return;
    setOk(false);
    setErr(null);
    setChecks((prev) => {
      const c = prev[type]?.[kind] ?? {};
      return mitListe(prev, type, kind, fn({ add: [...(c.add ?? [])], hide: [...(c.hide ?? [])], fields: [...(c.fields ?? [])] }));
    });
  }

  function tippen(teil: Partial<Getippt>) {
    setGetippt((g) => ({ ...g, ...teil }));
    setHinweis(null);
    setErr(null);
  }

  /** Nimmt mit in die Liste, was noch in einem Feld steht. Unvollständig: alles bleibt stehen, das Feld sagt, was fehlt. */
  function nimmGetipptes(): { stand: CustomChecks } | GetipptFehler {
    const r = mitGetipptem(cur, getippt);
    if ('fehler' in r) {
      setHinweis(r);
      document.getElementById(FELD[r.feld].id)?.focus();
      return r;
    }
    const stand = istGetippt(cur, getippt) ? mitListe(checks, type, kind, r.liste) : checks;
    setChecks(stand);
    setGetippt(NICHTS_GETIPPT);
    setHinweis(null);
    return { stand };
  }

  /** Andere Einsatzart, anderer Anlagentyp: Das Getippte gehört zur bisherigen Liste und darf dabei nicht verschwinden */
  function wechseln(tun: () => void) {
    if (canEdit && 'fehler' in nimmGetipptes()) return;
    tun();
  }

  async function save(force = false) {
    if (!canEdit || !dirty) return;
    setErr(null);
    setOk(false);
    const r = nimmGetipptes();
    if ('fehler' in r) {
      setErr(`Noch nicht gespeichert, im Feld „${FELD[r.feld].name}“ stimmt etwas nicht. ${r.fehler}`);
      return;
    }
    const { stand } = r;
    setBusy(true);
    try {
      // Frisch lesen: Unbekanntes aus neueren App-Versionen bleibt erhalten, und eine Änderung aus der App
      // in der Zwischenzeit wird nicht stillschweigend überschrieben.
      const fresh = await ext.pruefpunkte.load(org.id);
      if (!force && !sameChecks(cleanChecks(fresh), saved)) {
        setConflict({ fresh });
        return;
      }
      const value = mergeChecks(fresh, stand);
      if (jsonBytes(value) > MAX_CHECKS_BYTES) {
        setErr(
          'Zu viele Einträge — die Listen sind zu groß zum Speichern. Bitte Punkte kürzen oder Einträge, die mehrere Anlagentypen gleich haben, unter „Alle Anlagen“ zusammenfassen.',
        );
        return;
      }
      await ext.pruefpunkte.save(org.id, value);
      const now = cleanChecks(value);
      setSaved(now);
      setChecks((c) => (c === stand ? now : c)); // während des Speicherns weitergetippt: bleibt stehen und gilt als nicht gespeichert
      setConflict(null);
      setOk(true);
    } catch (e) {
      setErr(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setChecks(saved);
    setGetippt(NICHTS_GETIPPT);
    setHinweis(null);
    setErr(null);
    setOk(false);
  }

  const standard = kind === ALL ? [] : checklistFor(kind, type);
  const previewKind = kind === ALL ? previewPick : kind;
  const preview = checklistFor(previewKind, type, checks);
  const previewMeasures = measuresWithCustom(type, previewKind, checks);
  const kindCount = (k: string) => (checks[type]?.[k]?.add?.length ?? 0) + (checks[type]?.[k]?.hide?.length ?? 0) + (checks[type]?.[k]?.fields?.length ?? 0);
  const total = countCustom(checks);

  return (
    <>
      {!isOwner && <div className="info-box">Nur der Inhaber des Betriebs kann Prüfpunkte ändern — du siehst hier, was gilt.</div>}
      {isOwner && !pro && (
        <div className="info-box">
          <Lock className="pp-inline-i" aria-hidden /> Eigene Prüfpunkte ändern geht mit <b>Pro</b>. Bestehende Anpassungen
          bleiben erhalten und wirken weiter. <Link to={`${base}/abo`}>Zum Abo</Link>
        </div>
      )}

      <div className="pp-step">
        <span className="pp-step-n">1</span> Einsatzart
      </div>
      <div className="idx-tabs pp-types" role="tablist" aria-label="Einsatzart">
        {CHECK_TYPES.map((t) => {
          const c = countCustom(checks, t);
          const n = c.own + c.hidden + c.fields;
          return (
            <button key={t} type="button" role="tab" aria-selected={type === t} className={type === t ? 'on' : ''} onClick={() => t !== type && wechseln(() => setType(t))}>
              {jobInfo(t).emoji} {jobInfo(t).label}
              {n > 0 && <span className="n">· {n}</span>}
            </button>
          );
        })}
      </div>

      <div className="pp-grid">
        <nav className="pp-kinds" aria-label="Anlagentyp">
          <div className="pp-step pp-step-in">
            <span className="pp-step-n">2</span> Anlagentyp
          </div>
          <div className="pp-kind-list" ref={kindListRef}>
            {[ALL, ...ITEM_KINDS.map((k) => k.id)].map((k) => {
              const n = kindCount(k);
              return (
                <button
                  key={k}
                  type="button"
                  className={`pp-kind${kind === k ? ' on' : ''}${k === ALL ? ' all' : ''}`}
                  aria-current={kind === k ? 'true' : undefined}
                  title={kindName(k)}
                  onClick={() => k !== kind && wechseln(() => setKind(k))}
                >
                  <span className="pp-kind-emoji" aria-hidden>
                    {kindEmoji(k)}
                  </span>
                  <span className="pp-kind-label">{kindName(k)}</span>
                  {n > 0 && (
                    <span className="pp-kind-n" title={`${n} Anpassungen`}>
                      {n}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <section className="card pp-edit" aria-label="Prüfpunkte bearbeiten">
          <div className="pp-edit-head">
            <span className="pp-edit-emoji" aria-hidden>
              {kindEmoji(kind)}
            </span>
            <div>
              <h2>{kind === ALL ? 'Für jede Anlage' : kindName(kind)}</h2>
              <p className="muted small">
                {kind === ALL
                  ? `Diese Punkte und Messwerte stehen bei jeder ${jobInfo(type).label} am Ende — egal welcher Anlagentyp.`
                  : `${jobInfo(type).label}: Standard-Punkte ein- oder ausschalten, eigene Punkte ergänzen.`}
              </p>
            </div>
          </div>

          {kind !== ALL && (
            <Block
              icon={<ListChecks className="i" aria-hidden />}
              title="Standard-Punkte"
              meta={`${standard.length - standard.filter((c) => cur.hide?.includes(c.id)).length} von ${standard.length} aktiv`}
            >
              <ul className="pp-rows">
                {standard.map((c) => {
                  const hidden = !!cur.hide?.includes(c.id);
                  return (
                    <li key={c.id} className={`pp-row std${hidden ? ' off' : ''}`}>
                      <div className="pp-row-text">
                        <span className="pp-row-label">{c.label}</span>
                        <span className="pp-row-hint">{c.hint}</span>
                      </div>
                      <Switch
                        on={!hidden}
                        disabled={!canEdit}
                        label={`${c.label}: ${hidden ? 'ausgeblendet' : 'aktiv'}`}
                        onChange={() =>
                          update((x) => ({ ...x, hide: hidden ? x.hide.filter((h) => h !== c.id) : [...x.hide, c.id] }))
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </Block>
          )}

          <OwnChecks cur={cur} canEdit={canEdit} kind={kind} update={update} getippt={getippt} tippen={tippen} hinweis={hinweis} setHinweis={setHinweis} />

          {kind !== ALL && (allCfg.add?.length ?? 0) > 0 && (
            <div className="pp-inherit">
              <span>
                Dazu kommen am Ende {plural(allCfg.add!.length, 'Punkt', 'Punkte')} für alle Anlagen:{' '}
                <span className="muted">{allCfg.add!.join(' · ')}</span>
              </span>
              <button type="button" className="btn ghost small" onClick={() => wechseln(() => setKind(ALL))}>
                🏠 Alle Anlagen
              </button>
            </div>
          )}

          <OwnFields cur={cur} canEdit={canEdit} update={update} getippt={getippt} tippen={tippen} hinweis={hinweis} setHinweis={setHinweis} />
        </section>

        <aside className="pp-preview" aria-label="Vorschau für den Monteur">
          <div className="pp-step pp-step-in">
            <Smartphone className="pp-inline-i" aria-hidden /> So sieht es der Monteur
          </div>
          {kind === ALL && (
            <label className="pp-preview-pick">
              Vorschau für
              <select value={previewPick} onChange={(e) => setPreviewPick(e.target.value)}>
                {ITEM_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.emoji} {k.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="pp-phone">
            <div className="pp-phone-bar">
              <span>
                {jobInfo(type).emoji} {jobInfo(type).short}
              </span>
              <span className="muted">
                {kindInfo(previewKind).emoji} {kindInfo(previewKind).label}
              </span>
            </div>
            <div className="pp-phone-body">
              <div className="pp-phone-h">Checkliste</div>
              {preview.length === 0 && <p className="muted small">Keine Prüfpunkte — alle Standard-Punkte sind ausgeblendet.</p>}
              <ol className="pp-phone-list">
                {preview.map((c) => (
                  <li key={c.id} className={c.own ? 'own' : ''}>
                    <div className="pp-phone-item">
                      <span className="pp-phone-label">
                        {c.label}
                        {c.own && <span className="pp-tag">eigener</span>}
                      </span>
                      {c.hint && <span className="pp-phone-hint">{c.hint}</span>}
                    </div>
                    <span className="pp-phone-pills" aria-hidden>
                      <span>OK</span>
                      <span>Mangel</span>
                      <span>–</span>
                    </span>
                  </li>
                ))}
              </ol>
              {previewMeasures.length > 0 && (
                <>
                  <div className="pp-phone-h">Messwerte</div>
                  <div className="pp-phone-measures">
                    {previewMeasures.map((m) => (
                      <div key={m.id} className={`pp-phone-measure${m.own ? ' own' : ''}`}>
                        <span className="pp-phone-mlabel">
                          {m.label}
                          {m.own && <span className="pp-tag">eigener</span>}
                        </span>
                        <span className="pp-phone-input">
                          <span className="muted">{m.text ? 'Text' : '0,0'}</span>
                          {m.unit && <b>{m.unit}</b>}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="pp-phone-foot">
              {plural(preview.length, 'Prüfpunkt', 'Prüfpunkte')} · {plural(previewMeasures.length, 'Messwert', 'Messwerte')}
            </div>
          </div>
        </aside>
      </div>

      <p className="muted small pp-summary">
        {total.own || total.hidden || total.fields
          ? `Insgesamt: ${plural(total.own, 'eigener Punkt', 'eigene Punkte')}${total.hidden ? ` · ${total.hidden} ausgeblendet` : ''}${
              total.fields ? ` · ${plural(total.fields, 'eigener Messwert', 'eigene Messwerte')}` : ''
            }. Bereits gespeicherte Protokolle bleiben unverändert.`
          : 'Noch keine Anpassungen — es gelten die Standard-Checklisten.'}
      </p>

      {canEdit && (
        <div className="idx-save-bar pp-save">
          <button type="button" className="btn" disabled={busy || !dirty} onClick={() => void save()}>
            <Check className="i" aria-hidden />
            {busy ? 'Speichern …' : 'Prüfpunkte speichern'}
          </button>
          {dirty && !busy && (
            <button type="button" className="btn ghost" onClick={discard}>
              <RotateCcw className="i" aria-hidden /> Verwerfen
            </button>
          )}
          {dirty && !busy && !err && !conflict && <span className="pp-dirty">Ungespeicherte Änderungen</span>}
          {ok && !dirty && <span className="idx-ok">✓ Gespeichert{demo ? ' (Beispieldaten — nur bis zum Neuladen)' : ' — gilt ab sofort fürs ganze Team'}</span>}
          {err && (
            <span className="error-box" style={{ margin: 0 }}>
              {err}
            </span>
          )}
        </div>
      )}
      {conflict && (
        <div className="error-box pp-conflict" role="alert">
          <b>In der App wurden die Prüfpunkte inzwischen geändert.</b> Speichern würde diese Änderung mit deinem Stand
          überschreiben.
          <div className="pp-conflict-actions">
            <button type="button" className="btn ghost small" onClick={onReload}>
              Neu laden (deine Änderungen verwerfen)
            </button>
            <button type="button" className="btn small" onClick={() => void save(true)}>
              Trotzdem meinen Stand speichern
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Block({ icon, title, meta, children }: { icon: ReactNode; title: string; meta?: string; children: ReactNode }) {
  return (
    <div className="pp-block">
      <div className="pp-block-head">
        <h3>
          {icon} {title}
        </h3>
        {meta && <span className="pp-meta">{meta}</span>}
      </div>
      {children}
    </div>
  );
}

function Switch({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={on ? 'Aktiv — klicken zum Ausblenden' : 'Ausgeblendet — klicken zum Einblenden'} className={`pp-switch${on ? ' on' : ''}`} disabled={disabled} onClick={onChange}>
      <span className="pp-switch-knob" />
    </button>
  );
}

type Update = (fn: (c: Required<CheckCustom>) => CheckCustom) => void;

/** Die Felder liegen in der Seite (Editor), hier wird nur getippt und mit „Hinzufügen“ oder dem Haken übernommen. */
interface Felder {
  getippt: Getippt;
  tippen: (teil: Partial<Getippt>) => void;
  hinweis: GetipptFehler | null;
  setHinweis: (h: GetipptFehler | null) => void;
}

function OwnChecks({ cur, canEdit, kind, update, getippt, tippen, hinweis, setHinweis }: { cur: CheckCustom; canEdit: boolean; kind: string; update: Update } & Felder) {
  const list = cur.add ?? [];
  const text = getippt.punkt;
  const zeile = getippt.punktZeile;

  function add(raw: string) {
    const label = cleanLabel(raw);
    const fehler = punktFehler(list, label);
    if (fehler) return setHinweis({ feld: 'punkt', fehler });
    update((c) => ({ ...c, add: [...c.add, label] }));
    tippen(raw === text ? { punkt: '' } : {}); // ein angeklickter Vorschlag löscht das Getippte nicht (wie die App)
  }
  function rename() {
    if (!zeile) return;
    const label = cleanLabel(zeile.text);
    const fehler = punktFehler(list, label, zeile.zeile);
    if (fehler) return setHinweis({ feld: 'punktZeile', fehler });
    if (label !== list[zeile.zeile]) update((c) => ({ ...c, add: c.add.map((l, j) => (j === zeile.zeile ? label : l)) }));
    tippen({ punktZeile: null });
  }
  const move = (i: number, d: -1 | 1) =>
    update((c) => {
      const a = [...c.add];
      const j = i + d;
      if (j < 0 || j >= a.length) return c;
      [a[i], a[j]] = [a[j], a[i]];
      return { ...c, add: a };
    });
  const remove = (i: number) => update((c) => ({ ...c, add: c.add.filter((_, j) => j !== i) }));

  const suggestions = kind === ALL && canEdit ? SUGGEST_ALL.filter((s) => !list.some((l) => lower(l) === lower(s))) : [];

  return (
    <Block icon={<Plus className="i" aria-hidden />} title="Eigene Prüfpunkte" meta={`${list.length} / ${MAX_OWN}`}>
      {list.length === 0 && <p className="muted small pp-empty">Noch keine eigenen Punkte{kind === ALL ? ' für alle Anlagen' : ' für diesen Anlagentyp'}.</p>}
      <ul className="pp-rows">
        {list.map((label, i) =>
          zeile?.zeile === i ? (
            <li key={`e-${i}`} className="pp-row own editing">
              <InlineEdit
                id={FELD.punktZeile.id}
                value={zeile.text}
                max={MAX_LABEL}
                aria={FELD.punktZeile.name}
                onChange={(v) => tippen({ punktZeile: { zeile: i, text: v } })}
                onOk={rename}
                onAbbruch={() => tippen({ punktZeile: null })}
              />
            </li>
          ) : (
            <li key={label} className="pp-row own">
              <span className="pp-row-label">{label}</span>
              {canEdit && !zeile && (
                <span className="pp-actions">
                  <IconBtn label={`${label} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </IconBtn>
                  <IconBtn label={`${label} nach unten`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </IconBtn>
                  <IconBtn label={`${label} umbenennen`} onClick={() => tippen({ punktZeile: { zeile: i, text: label } })}>
                    <Pencil />
                  </IconBtn>
                  <IconBtn label={`${label} löschen`} danger onClick={() => remove(i)}>
                    <Trash2 />
                  </IconBtn>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
      {canEdit && (
        <>
          <form
            className="pp-add"
            onSubmit={(e) => {
              e.preventDefault();
              add(text);
            }}
          >
            <input
              id={FELD.punkt.id}
              value={text}
              maxLength={MAX_LABEL}
              onChange={(e) => tippen({ punkt: e.target.value })}
              placeholder={kind === ALL ? 'z. B. Arbeitsplatz sauber hinterlassen' : 'Eigener Prüfpunkt, z. B. CO-Melder geprüft'}
              aria-label="Neuer Prüfpunkt"
            />
            <button type="submit" className="btn" disabled={cleanLabel(text).length < 2 || list.length >= MAX_OWN}>
              <Plus className="i" aria-hidden /> Hinzufügen
            </button>
          </form>
          {suggestions.length > 0 && (
            <div className="pp-suggest">
              <span className="muted small">Vorschläge:</span>
              {suggestions.map((s) => (
                <button key={s} type="button" className="badge" onClick={() => add(s)}>
                  + {s}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <Hinweis h={hinweis} bei={['punkt', 'punktZeile']} />
    </Block>
  );
}

function OwnFields({ cur, canEdit, update, getippt, tippen, hinweis, setHinweis }: { cur: CheckCustom; canEdit: boolean; update: Update } & Felder) {
  const list = cur.fields ?? [];
  const { label, unit } = getippt.messwert;
  const zeile = getippt.messwertZeile;

  function add() {
    const neu = messwertAus(getippt.messwert);
    const fehler = messwertFehler(list, neu.label);
    if (fehler) return setHinweis({ feld: 'messwert', fehler });
    update((c) => ({ ...c, fields: [...c.fields, neu] }));
    tippen({ messwert: { label: '', unit: '' } });
  }
  function commitEdit() {
    if (!zeile) return;
    const neu = messwertAus(zeile);
    const fehler = messwertFehler(list, neu.label, zeile.zeile);
    if (fehler) return setHinweis({ feld: 'messwertZeile', fehler });
    update((c) => ({ ...c, fields: c.fields.map((f, j) => (j === zeile.zeile ? neu : f)) }));
    tippen({ messwertZeile: null });
  }
  const editKeys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
    } else if (e.key === 'Escape') tippen({ messwertZeile: null });
  };
  const move = (i: number, d: -1 | 1) =>
    update((c) => {
      const a = [...c.fields];
      const j = i + d;
      if (j < 0 || j >= a.length) return c;
      [a[i], a[j]] = [a[j], a[i]];
      return { ...c, fields: a };
    });

  return (
    <Block icon={<Ruler className="i" aria-hidden />} title="Eigene Messwerte" meta={`${list.length} / ${MAX_FIELDS}`}>
      <p className="muted small pp-block-hint">
        Zusätzliche Felder unter „Messwerte“, z. B. „Kesselwasser pH“ oder „Leitfähigkeit“ in µS/cm. <b>Mit Einheit</b> = Zahlenfeld,{' '}
        <b>ohne Einheit</b> = Textfeld.
      </p>
      <ul className="pp-rows">
        {list.map((f, i) =>
          zeile?.zeile === i ? (
            <li key={`e-${i}`} className="pp-row own editing">
              <div className="pp-field-edit">
                <input id={FELD.messwertZeile.id} autoFocus value={zeile.label} maxLength={MAX_FIELD_LABEL} onChange={(e) => tippen({ messwertZeile: { ...zeile, label: e.target.value } })} onKeyDown={editKeys} aria-label="Bezeichnung" />
                <input className="pp-unit" value={zeile.unit} maxLength={MAX_UNIT} onChange={(e) => tippen({ messwertZeile: { ...zeile, unit: e.target.value } })} onKeyDown={editKeys} placeholder="Einheit" aria-label="Einheit (leer = Textfeld)" />
                <IconBtn label="Übernehmen" onClick={commitEdit}>
                  <Check />
                </IconBtn>
                <IconBtn label="Abbrechen" onClick={() => tippen({ messwertZeile: null })}>
                  <X />
                </IconBtn>
              </div>
            </li>
          ) : (
            <li key={f.label} className="pp-row own">
              <span className="pp-row-label">{f.label}</span>
              <span className={`badge ${f.unit ? 'external' : ''}`}>{f.unit ? `Zahl · ${f.unit}` : 'Text'}</span>
              {canEdit && !zeile && (
                <span className="pp-actions">
                  <IconBtn label={`${f.label} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </IconBtn>
                  <IconBtn label={`${f.label} nach unten`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </IconBtn>
                  <IconBtn label={`${f.label} bearbeiten`} onClick={() => tippen({ messwertZeile: { zeile: i, label: f.label, unit: f.unit ?? '' } })}>
                    <Pencil />
                  </IconBtn>
                  <IconBtn label={`${f.label} löschen`} danger onClick={() => update((c) => ({ ...c, fields: c.fields.filter((_, j) => j !== i) }))}>
                    <Trash2 />
                  </IconBtn>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
      {canEdit && (
        <form
          className="pp-add"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            id={FELD.messwert.id}
            value={label}
            maxLength={MAX_FIELD_LABEL}
            onChange={(e) => tippen({ messwert: { label: e.target.value, unit } })}
            placeholder="Bezeichnung, z. B. Kesselwasser pH"
            aria-label="Bezeichnung des Messwerts"
          />
          <input
            className="pp-unit"
            value={unit}
            maxLength={MAX_UNIT}
            onChange={(e) => tippen({ messwert: { label, unit: e.target.value } })}
            placeholder="Einheit"
            aria-label="Einheit (leer = Textfeld)"
          />
          <button type="submit" className="btn" disabled={cleanFieldPart(label, MAX_FIELD_LABEL).length < 2 || list.length >= MAX_FIELDS}>
            <Plus className="i" aria-hidden /> Hinzufügen
          </button>
        </form>
      )}
      <Hinweis h={hinweis} bei={['messwert', 'messwertZeile']} />
    </Block>
  );
}

function Hinweis({ h, bei }: { h: GetipptFehler | null; bei: GetipptFeld[] }) {
  return h && bei.includes(h.feld) ? (
    <p className="pp-note" role="alert">
      {h.fehler}
    </p>
  ) : null;
}

function InlineEdit({ id, value, max, aria, onChange, onOk, onAbbruch }: { id: string; value: string; max: number; aria: string; onChange: (v: string) => void; onOk: () => void; onAbbruch: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <div className="pp-field-edit">
      <input
        ref={ref}
        id={id}
        value={value}
        maxLength={max}
        aria-label={aria}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onOk();
          } else if (e.key === 'Escape') onAbbruch();
        }}
      />
      <IconBtn label="Übernehmen" onClick={onOk}>
        <Check />
      </IconBtn>
      <IconBtn label="Abbrechen" onClick={onAbbruch}>
        <X />
      </IconBtn>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={`pp-icon${danger ? ' danger' : ''}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
