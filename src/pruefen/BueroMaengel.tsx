// Prüfung im Büro nachtragen: Jeder Punkt auf „Mangel“ wird mit der Prüfung als offener Mangel gespeichert (24.12.2026). Vorher
// fragte ein Fenster „gleich melden?“; mit „nur speichern“ ging der Mangel verloren, und das Teil war überall „Geprüft“.
// Gespeichert wird erst, wenn alle Punkte eingestuft sind; „Zurück“ speichert nichts, die Eingaben bleiben stehen.
// Wiederholen ist unschädlich: feste Kennungen, und nach einem Teil-Erfolg kommen nur noch die Mängel dran.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './dashListen.css';
import { Modal } from '../components/form';
import { sperreBeimMelden } from './bueroMangel';
import { blockWords, canBlock, isSiteMode, severityOf, wordsOf, type PruefConfig } from './config';
import { newId } from './data';
import { mangelIdFuer } from './rows';

export interface BueroMangel {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  blocked: boolean;
  /** Orts-Modus: betroffene Einheit; null = Ort allgemein */
  einheit: string | null;
}
type Punkt = { id: string; label: string };
type Einheit = { value: string; label: string };
type Entwurf = Punkt & { severity: string; blocked: boolean; text: string; einheit: string };

interface Auftrag {
  /** Punkte auf „Mangel“ */
  punkte: Punkt[];
  /** Orts-Modus: Einheiten des Orts zur Auswahl */
  einheiten?: () => Promise<Einheit[]>;
  pruefung: (id: string) => Promise<void>;
  /** Muss alle oder keinen speichern */
  maengel: (inspectionId: string, liste: BueroMangel[]) => Promise<void>;
}

/** @param offen Formular „Prüfung erfassen“ ist offen — jedes Öffnen beginnt eine neue Prüfung. */
export function useBueroMaengel(cfg: PruefConfig, offen: boolean): { speichern: (a: Auftrag) => Promise<void>; dialog: ReactNode } {
  const W = wordsOf(cfg);
  const [frage, setFrage] = useState<{ punkte: Punkt[]; einheiten: Einheit[]; antwort: (m: Entwurf[] | null) => void } | null>(null);
  const versuch = useRef<{ id: string; offene: BueroMangel[] | null }>({ id: '', offene: null });
  useEffect(() => {
    if (offen) versuch.current = { id: newId(), offene: null };
  }, [offen]);

  const speichern = async (a: Auftrag) => {
    const v = versuch.current;
    if (!v.offene) {
      let liste: BueroMangel[] = [];
      if (a.punkte.length > 0) {
        const einheiten = a.einheiten ? await a.einheiten() : [];
        const antwort = await new Promise<Entwurf[] | null>((fertig) => setFrage({ punkte: a.punkte, einheiten, antwort: fertig }));
        setFrage(null);
        if (!antwort) throw new Error('Noch nicht gespeichert.');
        liste = antwort.map((m) => ({
          id: mangelIdFuer(v.id, m.id),
          title: m.label,
          description: m.text.trim() || null,
          severity: m.severity,
          blocked: m.blocked,
          einheit: m.einheit || null,
        }));
      }
      await a.pruefung(v.id);
      v.offene = liste;
    }
    if (v.offene.length === 0) return;
    try {
      await a.maengel(v.id, v.offene);
    } catch (e) {
      throw new Error(
        `Die ${W.insp.one} ist gespeichert, ${v.offene.length === 1 ? `der ${W.defect.one}` : `die ${W.defect.many}`} noch nicht. Bitte noch einmal speichern. (${e instanceof Error ? e.message : String(e)})`,
        { cause: e },
      );
    }
  };
  return { speichern, dialog: frage && <MaengelDialog cfg={cfg} punkte={frage.punkte} einheiten={frage.einheiten} antwort={frage.antwort} /> };
}

function MaengelDialog({ cfg, punkte, einheiten, antwort }: { cfg: PruefConfig; punkte: Punkt[]; einheiten: Einheit[]; antwort: (m: Entwurf[] | null) => void }) {
  const W = wordsOf(cfg);
  const D = W.defect;
  const [liste, setListe] = useState<Entwurf[]>(() => punkte.map((p) => ({ ...p, severity: cfg.defaultSeverity, blocked: false, text: '', einheit: '' })));
  const aendern = (id: string, neu: Partial<Entwurf>) => setListe((l) => l.map((m) => (m.id === id ? { ...m, ...neu } : m)));
  const hatEinheit = (m: Entwurf) => !isSiteMode(cfg) || m.einheit !== '';

  const fertig = (e: FormEvent) => {
    e.preventDefault();
    // Sperre wie beim Melden (bueroMangel.ts) — dieselbe Frage nur einmal, auch bei mehreren Mängeln
    const gefragt = new Map<string, boolean>();
    const frage = (text: string) => {
      if (!gefragt.has(text)) gefragt.set(text, window.confirm(text));
      return gefragt.get(text) === true;
    };
    antwort(liste.map((m) => ({ ...m, blocked: sperreBeimMelden(cfg, m.severity, m.blocked, hatEinheit(m), frage) })));
  };

  return (
    <Modal title={`${D.one} erfassen`} onClose={() => antwort(null)} dirty={false}>
      <form onSubmit={fertig} data-testid="buero-maengel">
        <p className="muted" style={{ marginTop: 0 }}>
          {punkte.length === 1 ? '1 Punkt steht' : `${punkte.length} Punkte stehen`} auf „{D.one}“ und {punkte.length === 1 ? 'wird' : 'werden'} mit der{' '}
          {W.insp.one} als offener {D.one} gespeichert.
        </p>
        {liste.map((m) => {
          const stufe = severityOf(cfg, m.severity);
          return (
            <fieldset key={m.id} className="buero-mangel">
              <legend>{m.label}</legend>
              {einheiten.length > 0 && (
                <label className="field">
                  {cfg.labels.affected ?? `Betroffene Einheit (${cfg.labels.unit.one})`}
                  <select value={m.einheit} onChange={(e) => aendern(m.id, { einheit: e.target.value })}>
                    <option value="">{cfg.labels.general ?? `${cfg.labels.site.one} allgemein`}</option>
                    {einheiten.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                {cfg.labels.severityTitle ?? 'Einstufung (Ampel)'}
                <select
                  value={m.severity}
                  onChange={(e) => {
                    const neu = severityOf(cfg, e.target.value);
                    aendern(m.id, { severity: neu.id, blocked: neu.autoBlock ? true : canBlock(neu) ? m.blocked : false });
                  }}
                >
                  {cfg.severities.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                {stufe.hint && <span className="muted small field-hint">{stufe.hint}</span>}
              </label>
              {canBlock(stufe) && (
                <label className="field checkbox-field">
                  <input type="checkbox" checked={m.blocked} onChange={(e) => aendern(m.id, { blocked: e.target.checked })} />{' '}
                  {blockWords(cfg, stufe, hatEinheit(m)).toggle}
                </label>
              )}
              <label className="field">
                Beschreibung (optional)
                <textarea rows={2} maxLength={2000} value={m.text} onChange={(e) => aendern(m.id, { text: e.target.value })} />
              </label>
            </fieldset>
          );
        })}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={() => antwort(null)}>
            Zurück
          </button>
          <button type="submit" className="btn">
            {W.insp.one} speichern
          </button>
        </div>
      </form>
    </Modal>
  );
}
