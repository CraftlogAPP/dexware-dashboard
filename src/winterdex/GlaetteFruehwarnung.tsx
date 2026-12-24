// Karte „Wetter-Guide“ (WinterDex, Team-Seite unter „Betrieb“; Bauplan P4-Teil, G8, 5.4). Früher nur „Glätte-Frühwarnung
// morgens um …“ — je BETRIEB eingestellt werden nur die Uhrzeit (org.glaette_morgen_zeit) und seit 10.12.2026 „Wecken bei“
// (org.weck_empfindlichkeit, weckEmpfindlichkeit.ts — wie in der App unter „Mitteilungen einstellen“). Mitteilungsarten
// gibt es nur JE GERÄT in der App (set_push_arten mit dem eigenen Push-Token) — der Browser hat keinen und Inhaber können
// Mitarbeitern keine Arten vorgeben; deshalb hier nur Anzeige: „Aktiv auf X von Y Handys“ (nur Inhaber/Verwalter, Server
// prüft die Rolle), die letzten Mitteilungen, Haftung + Quellen und die Vorlage „Mitarbeiter-Info“.
// Ohne NACHTRAG-WETTER-GUIDE und solange der Wetter-Guide für den Betrieb nicht freigegeben ist (guideFreigegeben) bleibt
// alles wie bisher (nur die Uhrzeit); ohne die Spalte org.glaette_morgen_zeit und ohne Wetter-Guide bleibt die Karte unsichtbar.
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Check, Copy } from 'lucide-react';
import { useAsync } from '../components/ui';
import { useOrgOptional } from '../components/OrgContext';
import { fmtDateTime } from '../lib/format';
import { roleLabel } from '../lib/orgApi';
import { GLAETTE_ERKLAERUNG, GLAETTE_STANDARD, glaetteZeitOptionen, hhmm, ladeGlaetteZeit, speichereGlaetteZeit } from './glaetteZeit';
import { ladeWeckStufe, speichereWeckStufe, WECK_GILT, WECK_HILFE, WECK_LEITUNG, WECK_NAME, WECK_STUFEN, WECK_TITEL, type WeckStufe } from './weckEmpfindlichkeit';
import { betriebsZone } from './nachweisZeit';
import { PRO_HOW } from './pro';
import {
  ART_NAME,
  ARTEN_HINWEIS,
  GERAET_WORT,
  GERAETE_HINWEIS,
  NACHTS_HINWEIS,
  nachtsWort,
  HAFTUNG,
  guideFreigegeben,
  ladeWetterGuide,
  mitarbeiterInfo,
  quellenFuer,
  STATUS_WORT,
  type Bewertung,
  type GuideStand,
} from './wetterGuide';
import { $t, $tj, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export function GlaetteFruehwarnung({ client, orgId, darf }: { client: SupabaseClient; orgId: string; darf: boolean }) {
  const state = useAsync(() => ladeGlaetteZeit(client, orgId), [client, orgId]);
  const guide = useAsync(() => ladeWetterGuide(client, orgId, darf), [client, orgId, darf]);
  // erst nach der Freischaltung für den Betrieb (Testbetrieb / live) — vorher bleibt die Karte wie bisher
  const frei = useAsync(() => guideFreigegeben(client, orgId), [client, orgId]);
  const org = useOrgOptional()?.data ?? null;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  // „Wecken bei“ (je Betrieb; ohne NACHTRAG-WECK-EMPFINDLICHKEIT null → unsichtbar)
  const weckState = useAsync(() => ladeWeckStufe(client, orgId), [client, orgId]);
  const [weckBusy, setWeckBusy] = useState(false);
  const [weckErr, setWeckErr] = useState<string | null>(null);
  const [weckOk, setWeckOk] = useState<WeckStufe | null>(null);
  const wert = state.data;
  const weck = weckState.data;
  const live = !!guide.data?.live && frei.data === true;
  // lädt noch, Spalte fehlt oder nicht lesbar — und (noch) kein Wetter-Guide: unsichtbar wie bisher
  if (wert == null && weck == null && !live) return null;

  async function aendern(m: number) {
    setErr(null);
    setOk(false);
    setBusy(true);
    try {
      await speichereGlaetteZeit(client, orgId, m);
      state.reload();
      setOk(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function weckAendern(s: WeckStufe) {
    setWeckErr(null);
    setWeckOk(null);
    setWeckBusy(true);
    try {
      setWeckOk(await speichereWeckStufe(client, orgId, s));
      weckState.refresh();
    } catch (e) {
      setWeckErr(e instanceof Error ? e.message : String(e));
    } finally {
      setWeckBusy(false);
    }
  }

  return (
    <div className="card wg" style={{ marginBottom: 18 }}>
      <div className="section-head" style={{ margin: 0 }}>
        <h2>{live ? $t('wd.GlaetteFruehwarnung.wetterGuide') : $t('wd.GlaetteFruehwarnung.glaetteFruehwarnung')}</h2>
      </div>
      {wert != null && <Uhrzeit wert={wert} darf={darf} busy={busy} aendern={aendern} />}
      {ok && !err && wert != null && (
        <p className="small" role="status" style={{ marginBottom: 0 }}>
          {$tj('wd.GlaetteFruehwarnung.gespeichertDieFruehwarnungKommt', { hhmm: hhmm(wert) })}
        </p>
      )}
      {err && <div className="error-box" style={{ marginTop: 8 }}>{err}</div>}
      {weck != null && <WeckWahl wert={weck} darf={darf} busy={weckBusy} aendern={weckAendern} />}
      {weckOk && !weckErr && (
        <p className="small" role="status" style={{ marginBottom: 0 }}>
          {$tj('wd.GlaetteFruehwarnung.gespeichert', { WECK_TITEL, w: WECK_NAME[weckOk] })}
        </p>
      )}
      {weckErr && <div className="error-box" style={{ marginTop: 8 }}>{weckErr}</div>}
      {live && guide.data && (
        <WetterGuideTeil
          g={guide.data}
          darf={darf}
          inhaber={org?.role === 'owner'}
          tz={betriebsZone(org?.org)}
          betrieb={org?.org.name ?? ''}
          anschrift={org?.org.address ?? null}
          land={org?.org.land ?? null}
        />
      )}
    </div>
  );
}

function Uhrzeit({ wert, darf, busy, aendern }: { wert: number; darf: boolean; busy: boolean; aendern: (m: number) => void }) {
  return (
    <>
      {darf ? (
        <label className="field" style={{ maxWidth: 320, marginBottom: 6 }}>
          {$t('wd.GlaetteFruehwarnung.glaetteFruehwarnungMorgensUm')}
          <select value={wert} disabled={busy} onChange={(e) => void aendern(Number(e.target.value))} aria-describedby="glaette-zeit-erklaerung">
            {glaetteZeitOptionen().map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p style={{ marginBottom: 6 }}>
          {$t('wd.GlaetteFruehwarnung.glaetteFruehwarnungMorgensUm2')}<b>{hhmm(wert)}{$t('wd.GlaetteFruehwarnung.uhr')}</b>
          {$tj('wd.GlaetteFruehwarnung.aendernKoennenInhaberOder', { w: wert === GLAETTE_STANDARD ? $t('wd.GlaetteFruehwarnung.standard') : '' })}
        </p>
      )}
      <p className="muted small" id="glaette-zeit-erklaerung" style={{ marginBottom: 0 }}>
        {GLAETTE_ERKLAERUNG}
      </p>
    </>
  );
}

/**
 * Einleitung über der Auswahl (nur Dashboard; die Texte der Stufen sind dieselben wie in der App). „Wecken bei“ ist EINE Wahl
 * je Betrieb: nur Inhaber/Verwalter, in der App am selben Ort wie die Uhrzeit (Einstellungen → Mitteilungen einstellen,
 * Abschnitt Glätte-Frühwarnung); Mitarbeiter sehen sie nur („Eingestellt von der Leitung“).
 */
const $WECK_FRAGE = () => $t('wd.GlaetteFruehwarnung.eineWahlFuerDen');
let WECK_FRAGE = $WECK_FRAGE();
$modulText(() => (WECK_FRAGE = $WECK_FRAGE()));

/** Sprung von der Übersicht („Zu ‚Wecken bei‘“ → team#wecken): die Karte steht unter der Personenliste, also hinrollen –
 *  ein zweites Mal, sobald die Liste darüber geladen ist. */
function hinrollen(el: HTMLElement | null) {
  if (!el || window.location.hash !== '#wecken') return;
  const rollen = () => el.scrollIntoView({ block: 'center' });
  rollen();
  window.setTimeout(rollen, 600);
}

/**
 * „Wecken bei“: Inhaber/Verwalter wählen (3 Knöpfe wie die Chips der App) und sehen unter JEDER Stufe gleich, was sie
 * bedeutet; Mitarbeiter sehen die Wahl nur, mit der Erklärung zur gewählten Stufe.
 */
export function WeckWahl({ wert, darf, busy, aendern }: { wert: WeckStufe; darf: boolean; busy: boolean; aendern: (s: WeckStufe) => void }) {
  if (!darf)
    return (
      <>
        <p className="wg-weck-zeile">
          {WECK_TITEL}: <b>{WECK_NAME[wert]}</b> — {WECK_LEITUNG}.
        </p>
        <p className="muted small" style={{ margin: '4px 0 0' }}>
          {WECK_HILFE[wert]} {WECK_GILT}
        </p>
      </>
    );
  return (
    <fieldset ref={hinrollen} className="wg-weck" disabled={busy} aria-describedby="wg-weck-hilfe">
      <legend>{WECK_TITEL}</legend>
      <p className="muted small wg-weck-frage">{WECK_FRAGE}</p>
      {WECK_STUFEN.map((s) => (
        <label key={s}>
          <input type="radio" name="wg-weck" value={s} checked={wert === s} onChange={() => void aendern(s)} />
          <span>
            <span className="wg-weck-name">{WECK_NAME[s]}</span>
            <span className="muted small wg-weck-text">{WECK_HILFE[s]}</span>
          </span>
        </label>
      ))}
      <p className="muted small" id="wg-weck-hilfe" style={{ margin: '6px 0 0' }}>
        {WECK_GILT}
      </p>
    </fieldset>
  );
}

const GERAET_KLASSE = { aktiv: 'badge green', bekommt_keine: 'badge', zustellung_fehlgeschlagen: 'badge red' } as const;

export function WetterGuideTeil({ g, darf, inhaber, tz, betrieb, anschrift, land = null }: { g: GuideStand; darf: boolean; inhaber: boolean; tz: string; betrieb: string; anschrift: string | null; land?: string | null }) {
  const ger = g.geraete;
  return (
    <>
      {/* Paywall: Mitteilungen nur mit Pro/Probe — der Server entscheidet beim Senden (wg_pro_stand) */}
      {darf && ger && !ger.pro && (
        <div className="info-box">{inhaber ? $t('wd.GlaetteFruehwarnung.mitteilungenAufsHandyGibt', { PRO_HOW }) : $t('wd.GlaetteFruehwarnung.mitteilungenAufsHandyGibt2')}</div>
      )}
      <p className="small muted wg-absatz">{ARTEN_HINWEIS}</p>

      {darf && ger && ger.gesamt > 0 && (
        <>
          <h3 className="wg-h3">
            {$tj('wd.GlaetteFruehwarnung.aktivAufVonHandys', { aktiv: ger.aktiv, gesamt: ger.gesamt })}
          </h3>
          <ul className="wg-liste">
            {ger.mitglieder.map((m, i) => (
              <li key={i}>
                <span className="wg-name">{m.name}</span>
                <span className="muted small">{roleLabel(m.rolle)}</span>
                <span className={GERAET_KLASSE[m.status]}>{GERAET_WORT[m.status]}</span>
                {m.status !== 'bekommt_keine' && nachtsWort(m.nachts) ? (
                  <span className={m.nachts ? 'badge' : 'badge amber'} title={m.nachts ? undefined : NACHTS_HINWEIS}>
                    {nachtsWort(m.nachts)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="small muted wg-absatz">{GERAETE_HINWEIS}</p>
          {ger.mitglieder.some((m) => m.status !== 'bekommt_keine' && m.nachts === false) && <p className="small muted wg-absatz">{NACHTS_HINWEIS}</p>}
        </>
      )}

      <h3 className="wg-h3">{$t('wd.GlaetteFruehwarnung.letzteMitteilungen')}</h3>
      {g.mitteilungen === null ? (
        <p className="small muted">{$t('wd.GlaetteFruehwarnung.mitteilungenGeradeNichtLadbar')}</p>
      ) : g.mitteilungen.length === 0 ? (
        <p className="small muted">{$t('wd.GlaetteFruehwarnung.nochKeineWetterGuide')}</p>
      ) : (
        <ul className="wg-mitteilungen">
          {g.mitteilungen.map((m) => (
            <li key={m.id}>
              <div className="small muted">
                {fmtDateTime(m.gesendet_at ?? m.erstellt_at, tz)}
                {m.titel ? '' : ` · ${ART_NAME[m.kart] ?? m.kart}`}
                {typeof m.geraete === 'number' ? $t('wd.GlaetteFruehwarnung.anHandys', { n: m.geraete, w: m.geraete === 1 ? $t('wd.GlaetteFruehwarnung.handy') : $t('wd.GlaetteFruehwarnung.handys', { '#': m.geraete }) }) : ''} · {STATUS_WORT[m.status] ?? m.status}
              </div>
              <div>
                {m.titel && <b>{m.titel}: </b>}
                {m.text}
              </div>
            </li>
          ))}
        </ul>
      )}

      <details className="wg-details">
        <summary>{$t('wd.GlaetteFruehwarnung.hinweisUndDatenquellen')}</summary>
        <p className="small">{HAFTUNG}</p>
        {/* Betriebe in Deutschland: Deutscher Wetterdienst zuerst (quellenFuer), alle anderen Länder wie bisher */}
        {quellenFuer(land).map((q) => (
          <p key={q} className="small muted">
            {q}
          </p>
        ))}
      </details>
      {darf && <MitarbeiterInfo betrieb={betrieb} anschrift={anschrift} />}
    </>
  );
}

/** Vorlage „Mitarbeiter-Info“ (5.4): Betrieb/Anschrift eingesetzt, Leistungsbewertung wählbar, kopieren zum Aushang/Mail */
function MitarbeiterInfo({ betrieb, anschrift }: { betrieb: string; anschrift: string | null }) {
  const [bew, setBew] = useState<Bewertung>('nicht');
  const [datum, setDatum] = useState('');
  const [kopiert, setKopiert] = useState(false);
  const text = mitarbeiterInfo(betrieb, anschrift, bew, datum);
  async function kopieren() {
    try {
      await navigator.clipboard.writeText(text);
      setKopiert(true);
    } catch {
      // Zwischenablage nicht verfügbar — der Text steht markierbar im Feld
    }
  }
  return (
    <details className="wg-details">
      <summary>{$t('wd.GlaetteFruehwarnung.vorlageMitarbeiterInfo')}</summary>
      <p className="small muted">
        {$t('wd.GlaetteFruehwarnung.zumAushangOderPer')}
      </p>
      <label className="field" style={{ maxWidth: 420 }}>
        {$t('wd.GlaetteFruehwarnung.leistungsbewertungEinzelnerPerso')}
        <select
          value={bew}
          onChange={(e) => {
            setBew(e.target.value as Bewertung);
            setKopiert(false);
          }}
        >
          <option value="nicht">{$t('wd.GlaetteFruehwarnung.erfolgtNicht')}</option>
          <option value="betriebsvereinbarung">{$t('wd.GlaetteFruehwarnung.nurNachBetriebsvereinbarung')}</option>
        </select>
      </label>
      {bew === 'betriebsvereinbarung' && (
        <label className="field" style={{ maxWidth: 260 }}>
          {$t('wd.GlaetteFruehwarnung.betriebsvereinbarungVom')}
          <input
            value={datum}
            placeholder="z. B. 01.12.2026"
            onChange={(e) => {
              setDatum(e.target.value);
              setKopiert(false);
            }}
          />
        </label>
      )}
      <textarea className="wg-vorlage" readOnly value={text} rows={7} aria-label={$t('wd.GlaetteFruehwarnung.textDerMitarbeiterInfo')} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn ghost small" onClick={() => void kopieren()}>
        {kopiert ? <Check className="i" aria-hidden /> : <Copy className="i" aria-hidden />} {kopiert ? $t('wd.GlaetteFruehwarnung.kopiert') : $t('wd.GlaetteFruehwarnung.textKopieren')}
      </button>
    </details>
  );
}
