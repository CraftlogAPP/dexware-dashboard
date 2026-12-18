// Seite „Alle Mitteilungen“ zum Mitteilungs-Center (MitteilungsCenter.tsx): Liste der letzten 30 Tage (Heute / Gestern /
// Älter). Ein Klick öffnet DIESELBE Box wie in der Glocke (Vertrag v2, A) — keine eigene Detailseite mehr. Gelesen-Stand
// nur in diesem Browser (mitteilungenDaten.ts).
import { useEffect, useState } from 'react';
import { useMitteilungen } from '../mitteilungenKontext';
import { EintragInhalt } from '../MitteilungsCenter';
import { EINSTELLEN_HINWEIS, GRUPPE_TEXT, gruppieren, istNeu, leerText, SEITE_TEXT } from '../mitteilungenDaten';
import { letzterStand, standText } from '../heuteNachtDaten';
import { quellenZeileFuer } from '../wetterGuide';
import { weitereQuellen } from '../wetterQuelle';
import { useOrgOptional } from '../../components/OrgContext';
import { faehigFuer, guideImAusland } from '../wetterFaehig';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

function Laedt() {
  return (
    <div className="empty">
      <span className="spinner" />
    </div>
  );
}

function NichtDa() {
  return <div className="info-box">{$t('wd.pages.Mitteilungen.mitteilungenSindHierNoch')}</div>;
}

export function MitteilungenSeite() {
  const st = useMitteilungen();
  // Land des Betriebs: in Deutschland nennt die Quellenzeile den Deutschen Wetterdienst zuerst (wetterGuide.ts)
  const org = useOrgOptional()?.data?.org;
  const land = org?.land ?? null;
  // außerhalb DE/AT/CH (wetterFaehig.ts, wie die App): ohne „Glätte-Frühwarnung … (Pro)“-Versprechen; die Quelle (dort
  // der DWD) steht, sobald Mitteilungen da sind
  const faehig = faehigFuer(land);
  const wetter = faehig.glaetteWeckung;
  // Stand VOR dem Öffnen der Seite — die neuen Einträge bleiben markiert, der Zähler an der Glocke geht auf 0
  const [vorher] = useState(() => st?.gesehen ?? null);
  const alsGesehen = st?.alsGesehen;
  useEffect(() => {
    if (st?.da) alsGesehen?.();
  }, [st?.da, alsGesehen]);

  if (!st) return null;
  if (st.laedt && !st.da) return <Laedt />;
  if (!st.da) return <NichtDa />;
  const karte = org && guideImAusland(land) ? letzterStand(org.id)?.d : null;
  const messung = karte?.ausland_nennungen_guide ?? [];
  const weitere = karte ? [...new Set([...weitereQuellen(karte.quellen, karte.ausland_nennungen), ...messung])] : [];
  const jetzt = st.abgerufen ?? Date.now();
  const gruppen = gruppieren(st.liste, jetzt, st.tz);
  return (
    <div className="mt-seite">
      <h1>{$t('wd.pages.Mitteilungen.mitteilungen')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {SEITE_TEXT}
      </p>
      {st.gestoert && st.abgerufen !== null && (
        <p className="hn-warn" role="status">
          {$tj('wd.pages.Mitteilungen.geradeNichtAbrufbarStand', { standText: standText(st.abgerufen, Date.now(), st.tz) })}
        </p>
      )}
      {gruppen.length === 0 ? (
        <div className="card muted">{leerText(wetter ? st.pro : null)}</div>
      ) : (
        gruppen.map((g) => (
          <section className="mt-gruppe" key={g.gruppe} aria-label={GRUPPE_TEXT[g.gruppe]}>
            <h2 className="mt-gruppe-kopf">{GRUPPE_TEXT[g.gruppe]}</h2>
            <div className="card mt-liste">
              {g.eintraege.map((m) => (
                <button key={m.id} type="button" className={`mt-eintrag${m.kritisch ? ' mt-kritisch' : ''}`} onClick={() => st.zeigen(m)}>
                  <EintragInhalt m={m} jetzt={jetzt} tz={st.tz} neu={istNeu(m, vorher, jetzt)} />
                </button>
              ))}
            </div>
          </section>
        ))
      )}
      <p className="muted small">{EINSTELLEN_HINWEIS}</p>
      {(wetter || (faehig.wetterGuide && st.liste.length > 0)) && <p className="muted small">{[quellenZeileFuer(land, messung.length > 0), weitere.join(' · ')].filter(Boolean).join(' ')}</p>}
    </div>
  );
}
