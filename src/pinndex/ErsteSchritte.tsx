// Laufzettel: Karte „Erste Schritte“ oben auf der Übersicht neuer Betriebe (Abendrunde 22.12.2026).
// Vorher sah ein neuer Chef nur ein leeres Tagesband („Heute hat noch niemand gestempelt …“) ohne Hinweis, was als
// Nächstes zu tun ist. Gleiche Regeln und gleiches Aussehen wie die gemeinsame Karte (components/ErsteSchritte.tsx,
// KfzDex/Prüf-Apps/WinterDex) — die hängt aber am Betriebs-Modell der Prüf-Apps; Laufzettel hat ein eigenes, darum
// hier ein schlanker Nachbau, der die reine Logik aus lib/ersteSchritte.ts unverändert mitbenutzt.
//   Aufträge  → Schritt „Ersten Auftrag anlegen“      Team (aktive Mitglieder > 1) → „Monteure ins Team holen“
//   gestempelt (irgendein Auftrag gestartet) → „App aufs Handy“ und „Erster Einsatz gestempelt“
// Nur für den Chef (Inhaber), verschwindet wenn alles erledigt ist oder per „Ausblenden“ (merkt sich dieser Browser).
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, ExternalLink, Plus, X } from 'lucide-react';
import { useAsync } from '../components/ui';
import { cardVisible, isNewOrg, playUrl, readHidden, startSteps, writeHidden, type StepKey } from '../lib/ersteSchritte';
import { qrSvg } from '../installateurdex/geld/qr';
import { usePinn } from './context';

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function narrowScreen(): boolean {
  try {
    return window.matchMedia('(max-width: 760px)').matches;
  } catch {
    return false;
  }
}

export function LaufzettelErsteSchritte({ onNewJob }: { onNewJob: () => void }) {
  const { app, data, members, role, org, base, version } = usePinn();
  const owner = role === 'owner';
  const [hiddenNow, setHidden] = useState(false);
  const hidden = hiddenNow || readHidden(localStore(), app.id, org.id);
  // Nur abfragen, wenn die Karte überhaupt in Frage kommt (Chef, nicht ausgeblendet). version: nach „+ Auftrag“ oder
  // dem ersten Stempeln eines Monteurs (Realtime) neu prüfen, damit die Haken sofort kommen.
  const stand = useAsync(async () => (owner && !hidden ? data.startStand() : null), [data, owner, hidden, version]);
  const qr = useMemo(() => (app.playId && !narrowScreen() ? qrSvg(playUrl(app.playId)) : ''), [app.playId]);

  // Stand noch unterwegs oder nicht lesbar: lieber nichts zeigen als eine Karte, die gleich wieder verschwindet
  if (!owner || hidden || !stand.data) return null;
  const team = members.filter((m) => m.active).length;
  const state = startSteps({ stock: stand.data.auftraege ? 1 : 0, first: stand.data.gestempelt, members: team, team: true });
  if (!cardVisible({ owner, hidden, state, newOrg: isNewOrg(org.created_at) })) return null;
  const next = state.steps.find((s) => !s.done)?.key;
  const done = (k: StepKey) => state.steps.find((s) => s.key === k)?.done ?? false;
  const btn = (k: StepKey) => (next === k ? 'btn small' : 'btn ghost small');

  function hide() {
    writeHidden(localStore(), app.id, org.id);
    setHidden(true);
  }

  return (
    <section className="card" aria-label="Erste Schritte" style={{ margin: '16px 0 20px', padding: '16px 18px' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0 }}>Erste Schritte</h2>
          <span className="small muted">
            {state.done} von {state.total} erledigt · so ist Laufzettel schnell startklar
          </span>
        </div>
        <button type="button" className="btn ghost small" onClick={hide} title="Karte ausblenden – kommt in diesem Browser nicht wieder">
          <X className="i" aria-hidden />
          Ausblenden
        </button>
      </div>
      <ol style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'grid', gap: 14 }}>
        <Step
          done={done('bestand')}
          title="Ersten Auftrag anlegen"
          doneText="Aufträge sind da"
          text="Kunde, Adresse, was zu tun ist – und wer hingeht. Ohne Monteur landet er unter „Nicht zugewiesen“ und lässt sich später auf der Pinnwand zuteilen."
        >
          <button type="button" className={btn('bestand')} onClick={onNewJob}>
            <Plus className="i" aria-hidden />
            Auftrag anlegen
          </button>
          <Link className="btn ghost small" to={`${base}/pinnwand`}>
            Zur Pinnwand
          </Link>
        </Step>
        <Step
          done={done('handy')}
          title="App aufs Handy"
          doneText="die App ist im Einsatz"
          text={`Die Monteure arbeiten mit der Laufzettel-App: Auftrag ansehen, Start, Pause, fertig – mit Fotos und Unterschrift.${qr ? ' QR-Code mit dem Handy scannen.' : ''}`}
          side={
            qr ? (
              <div
                aria-label={`QR-Code: ${app.name} bei Google Play`}
                role="img"
                style={{ width: 84, height: 84, padding: 6, background: '#fff', borderRadius: 8, flex: 'none' }}
                dangerouslySetInnerHTML={{ __html: qr }}
              />
            ) : undefined
          }
        >
          {app.playId ? (
            <a className={btn('handy')} href={playUrl(app.playId)} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="i" aria-hidden />
              Bei Google Play öffnen
            </a>
          ) : null}
        </Step>
        <Step
          done={done('team')}
          title="Monteure ins Team holen"
          doneText={`${team} im Team`}
          text="Jeder lädt die App und tritt mit eurem Team-Code bei. Danach kannst du ihm Aufträge zuteilen."
        >
          <Link className={btn('team')} to={`${base}/team`}>
            Zum Team-Code
          </Link>
        </Step>
        <Step
          done={done('erste')}
          title="Erster Einsatz gestempelt"
          doneText="die Übersicht zeigt jetzt live, wer wo ist"
          text="Sobald ein Monteur in der App auf „Start“ tippt, siehst du hier im Tagesband, wer gerade bei welchem Kunden ist."
        />
      </ol>
    </section>
  );
}

function Step({ done, title, doneText, text, side, children }: { done: boolean; title: string; doneText: string; text: string; side?: ReactNode; children?: ReactNode }) {
  return (
    <li style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      {done ? (
        <CheckCircle2 className="i" aria-label="erledigt" style={{ color: 'var(--green)', flex: 'none', marginTop: 2 }} />
      ) : (
        <Circle className="i muted" aria-label="offen" style={{ flex: 'none', marginTop: 2 }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>
          {title}
          {done && <span className="small muted" style={{ fontWeight: 400 }}> — {doneText}</span>}
        </div>
        {!done && (
          <>
            <div className="small muted" style={{ marginTop: 2 }}>
              {text}
            </div>
            {children && (
              <div className="row" style={{ marginTop: 8, gap: 8 }}>
                {children}
              </div>
            )}
          </>
        )}
      </div>
      {!done && side}
    </li>
  );
}
