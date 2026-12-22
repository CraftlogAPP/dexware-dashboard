// Gratis nach Ablauf von Pro — Banner, Auswahl-Dialog und Hinweis bei einer Ablehnung (Logik: gratisLage.ts).
// Ohne den Server-Nachtrag (RPC gratis_lage fehlt) zeigt nichts davon etwas an.
import { useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Clock, TriangleAlert } from 'lucide-react';
import { useAppAuth, useAppAuthOptional } from '../auth/AppAuthContext';
import { useOrgOptional } from '../components/OrgContext';
import { Modal } from '../components/form';
import { useAsync, useLiveRefresh } from '../components/ui';
import { fmtDateTime } from '../lib/format';
import { readableDbError } from '../lib/orgApi';
import { fetchOperationMeta, fetchProperties } from './api';
import { fetchRecentRuns, fetchRoutes } from './routes';
import {
  aufGratisAenderung,
  bannerInhalt,
  fetchGratisLage,
  gratisArtText,
  istObjektArt,
  meldeGratisAenderung,
  vorauswahl,
  type GratisArt,
} from './gratisLage';
import { nachTour, neuePlaetze, verschiebe } from './tour';
import type { Property } from './types';
import { $t, $tj, $gebiet } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

type Art = 'objekte' | 'strecken';

/**
 * Banner oben im WinterDex-Bereich (Dashboard und Außendienst): in der Nachfrist „noch bis …“, danach „wähle deine
 * 2 Objekte“. Nur für Betriebe, die laut Server SICHER kein Pro mehr haben und über einer Grenze liegen.
 */
export function GratisBanner({ aboUrl }: { aboUrl: string }) {
  // ohne Anmeldung/Betrieb (Beispieldaten im Dev-Server) gibt es keine Lage → kein Banner
  const client = useAppAuthOptional()?.client ?? null;
  const owner = useOrgOptional()?.data?.role === 'owner';
  const lage = useAsync(() => (client ? fetchGratisLage(client) : Promise.resolve(null)), [client]);
  useEffect(() => aufGratisAenderung(lage.refresh), [lage.refresh]);
  // selten nachfragen: über der Grenze fragt der Server bei jedem Aufruf ggf. RevenueCat
  useLiveRefresh([lage.refresh], 10 * 60 * 1000);
  const [dialog, setDialog] = useState<Art | null>(null);
  const inhalt = bannerInhalt(lage.data ?? null, fmtDateTime);
  if (!inhalt) return null;
  return (
    <>
      <div className={`wd-gratis ${inhalt.stufe}`} role="status">
        {inhalt.stufe === 'frist' ? <Clock className="i" aria-hidden /> : <TriangleAlert className="i" aria-hidden />}
        <div className="wd-gratis-body">
          <p>
            <b>{inhalt.titel}</b> {inhalt.text}
          </p>
          <div className="wd-gratis-actions">
            {owner ? (
              <>
                {inhalt.objekteWaehlen && (
                  <button type="button" className="btn small" onClick={() => setDialog('objekte')}>
                    {$t('wd.GratisHinweise.objekteWaehlen')}
                  </button>
                )}
                {inhalt.streckeWaehlen && (
                  <button type="button" className={`btn small${inhalt.objekteWaehlen ? ' ghost' : ''}`} onClick={() => setDialog('strecken')}>
                    {$t('wd.GratisHinweise.strassenTourWaehlen')}
                  </button>
                )}
                <Link className="btn small ghost" to={aboUrl}>
                  {$t('wd.GratisHinweise.proHolen')}
                </Link>
              </>
            ) : (
              <span className="small">{$t('wd.GratisHinweise.dieAuswahlTrifftDer')}</span>
            )}
          </div>
        </div>
      </div>
      {dialog && <GratisAuswahl art={dialog} onClose={() => setDialog(null)} onDone={() => setDialog(null)} />}
    </>
  );
}

/**
 * Hinweis an der Stelle, an der der Server einen Einsatz/eine Fahrt abgelehnt hat (statt des rohen Fehlers):
 * Inhaber wählen bzw. tauschen direkt hier oder holen Pro; Mitarbeiter bekommen den Hinweis auf den Inhaber.
 */
export function GratisFehler({
  art,
  zielId,
  aboUrl,
  zusatz,
  onGewaehlt,
}: {
  art: GratisArt;
  /** Objekt/Strecke, die abgelehnt wurde — im Dialog vorausgewählt (Tausch) */
  zielId?: string | null;
  aboUrl: string;
  /** z. B. „Der Einsatz bleibt auf diesem Gerät gesichert …“ */
  zusatz?: string;
  /** nach der Auswahl (z. B. Wartendes sofort erneut senden) */
  onGewaehlt?: () => void;
}) {
  // Auswahl nur mit Anmeldung (Server-Zugriff) und nur für den Inhaber (Server-Regel property_update/route_update)
  const angemeldet = useAppAuthOptional() !== null;
  const rolle = useOrgOptional()?.data?.role;
  const owner = angemeldet && rolle === 'owner';
  const [offen, setOffen] = useState(false);
  const objekte = istObjektArt(art);
  const tausch = art === 'objekt_stillgelegt' || art === 'strecke_stillgelegt';
  return (
    <div className="wd-gratis gesperrt" role="alert">
      <TriangleAlert className="i" aria-hidden />
      <div className="wd-gratis-body">
        <p>
          <b>{$t('wd.GratisHinweise.gratisPaket')}</b> {gratisArtText(art)}
        </p>
        {zusatz && <p className="small">{zusatz}</p>}
        <div className="wd-gratis-actions">
          {owner ? (
            <>
              <button type="button" className="btn small" onClick={() => setOffen(true)}>
                {tausch ? (objekte ? $t('wd.GratisHinweise.objektTauschen') : $t('wd.GratisHinweise.strassenTourTauschen')) : objekte ? $t('wd.GratisHinweise.objekteWaehlen') : $t('wd.GratisHinweise.strassenTourWaehlen')}
              </button>
              <Link className="btn small ghost" to={aboUrl}>
                {$t('wd.GratisHinweise.proHolen')}
              </Link>
            </>
          ) : (
            <span className="small">{$t('wd.GratisHinweise.dieAuswahlTrifftDer')}</span>
          )}
        </div>
      </div>
      {offen && (
        <GratisAuswahl
          art={objekte ? 'objekte' : 'strecken'}
          pflicht={zielId ?? null}
          onClose={() => setOffen(false)}
          onDone={() => {
            setOffen(false);
            onGewaehlt?.();
          }}
        />
      )}
    </div>
  );
}

interface Eintrag {
  id: string;
  name: string;
  sub: string | null;
  active: boolean;
  tour_pos?: number | null;
}

interface AuswahlDaten {
  eintraege: Eintrag[];
  zuletzt: Map<string, string>;
}

async function ladeAuswahl(client: SupabaseClient, art: Art, pflicht: string | null): Promise<AuswahlDaten> {
  const zuletzt = new Map<string, string>();
  const merke = (id: string | null, at: string) => {
    if (id && (!zuletzt.has(id) || Date.parse(at) > Date.parse(zuletzt.get(id) ?? ''))) zuletzt.set(id, at);
  };
  if (art === 'objekte') {
    const [props, meta] = await Promise.all([fetchProperties(client), fetchOperationMeta(client)]);
    for (const o of meta) if (!o.canceled) merke(o.property_id, o.started_at);
    const eintraege = props
      .filter((p) => p.active || p.id === pflicht)
      .sort(nachTour)
      .map((p) => ({ id: p.id, name: p.name, sub: p.address, active: p.active, tour_pos: p.tour_pos }));
    return { eintraege, zuletzt };
  }
  const routes = await fetchRoutes(client);
  const gezeigt = routes.filter((r) => r.active || r.id === pflicht).sort((a, b) => a.name.localeCompare(b.name, $gebiet('de')));
  const runs = gezeigt.length ? await fetchRecentRuns(client, gezeigt.map((r) => r.id)) : [];
  for (const r of runs) if (!r.canceled) merke(r.route_id, r.started_at);
  return { eintraege: gezeigt.map((r) => ({ id: r.id, name: r.name, sub: r.notes, active: r.active })), zuletzt };
}

const TEIL = 100; // ids je Anfrage (Adresslänge)

/**
 * Auswahl-Dialog: welche Objekte (2) bzw. welche Strecke (1) bleiben aktiv? Bestätigen legt die übrigen still — nichts
 * wird gelöscht. Mit `pflicht` (gerade abgelehntes, stillgelegtes Ziel) ist es ein Tausch: das Ziel wird danach aktiviert.
 */
export function GratisAuswahl({
  art,
  pflicht = null,
  onClose,
  onDone,
}: {
  art: Art;
  pflicht?: string | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { client } = useAppAuth();
  const limit = art === 'objekte' ? 2 : 1;
  const tabelle = art === 'objekte' ? 'property' : 'route';
  const daten = useAsync(() => ladeAuswahl(client, art, pflicht), [client, art, pflicht]);
  const [wahl, setWahl] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  const start = useMemo(
    () => (daten.data ? vorauswahl(daten.data.eintraege.map((e) => e.id), daten.data.zuletzt, limit, pflicht) : []),
    [daten.data, limit, pflicht],
  );
  const gewaehlt = wahl ?? start;

  const umschalten = (id: string) => {
    const jetzt = gewaehlt.includes(id) ? gewaehlt.filter((x) => x !== id) : [...gewaehlt, id];
    // bei Limit 1 ersetzt ein Klick die Auswahl; sonst höchstens `limit`
    setWahl(limit === 1 ? (gewaehlt.includes(id) ? [] : [id]) : jetzt.slice(-limit));
  };

  async function bestaetigen() {
    if (!daten.data || gewaehlt.length === 0) return;
    setBusy(true);
    setFehler(null);
    try {
      const stilllegen = daten.data.eintraege.filter((e) => e.active && !gewaehlt.includes(e.id)).map((e) => e.id);
      const aktivieren = daten.data.eintraege.filter((e) => !e.active && gewaehlt.includes(e.id)).map((e) => e.id);
      // ERST stilllegen, dann aktivieren — sonst lehnt der Server das Aktivieren über der Grenze ab
      for (let i = 0; i < stilllegen.length; i += TEIL) {
        const teil = stilllegen.slice(i, i + TEIL);
        const { data, error } = await client.from(tabelle).update({ active: false }).in('id', teil).select('id');
        if (error) throw new Error(readableDbError(error));
        if ((data ?? []).length !== teil.length) throw new Error($t('wd.GratisHinweise.stilllegenKannNurDer'));
      }
      for (const id of aktivieren) {
        const { data, error } = await client.from(tabelle).update({ active: true }).eq('id', id).select('id');
        if (error) throw new Error(readableDbError(error).replace(/^Gratis-Grenze:\s*/, ''));
        if ((data ?? []).length !== 1) throw new Error($t('wd.GratisHinweise.aktivierenKannNurDer'));
      }
      meldeGratisAenderung();
      onDone();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      meldeGratisAenderung(); // Teilschritte sind schon gespeichert → Listen auffrischen
    } finally {
      setBusy(false);
    }
  }

  const wort = art === 'objekte' ? { titel: $t('wd.GratisHinweise.deine2ObjekteWaehlen'), n: $t('wd.GratisHinweise.t2Objekte'), rest: $t('wd.GratisHinweise.uebrigenObjekte') } : { titel: $t('wd.GratisHinweise.deineStrassenTourWaehlen'), n: $t('wd.GratisHinweise.t1StrassenTour'), rest: $t('wd.GratisHinweise.uebrigenStrassenTouren') };
  return (
    <Modal title={wort.titel} onClose={onClose} dirty={false}>
      <p>
        {$tj('wd.GratisHinweise.imGratisPaketSind', { n: wort.n, rest: wort.rest })}<b>{$t('wd.GratisHinweise.stillgelegtNichtsWirdGeloescht')}</b>{$t('wd.GratisHinweise.sieUndAlleBisherigen')}
      </p>
      {daten.loading && !daten.data ? (
        <div className="empty">
          <span className="spinner" />
        </div>
      ) : daten.error ? (
        <div className="error-box">{daten.error}</div>
      ) : (
        <ul className="wd-wahl">
          {(daten.data?.eintraege ?? []).map((e) => {
            const an = gewaehlt.includes(e.id);
            const zuletzt = daten.data?.zuletzt.get(e.id);
            return (
              <li key={e.id}>
                <label className={an ? 'an' : ''}>
                  <input type={limit === 1 ? 'radio' : 'checkbox'} name="wd-wahl" checked={an} onChange={() => umschalten(e.id)} />
                  <span>
                    <b>{e.name}</b>
                    <span className="muted small">
                      {e.sub ? `${e.sub} · ` : ''}
                      {zuletzt ? $t('wd.GratisHinweise.zuletzt', { fmtDateTime: fmtDateTime(zuletzt) }) : $t('wd.GratisHinweise.nochNieDokumentiert')}
                      {!e.active ? $t('wd.GratisHinweise.stillgelegt') : ''}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {fehler && <div className="error-box">{fehler}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
          {$t('wd.GratisHinweise.abbrechen')}
        </button>
        <button type="button" className="btn" onClick={() => void bestaetigen()} disabled={busy || !daten.data || gewaehlt.length === 0}>
          {busy ? $t('wd.GratisHinweise.speichert') : gewaehlt.length < limit ? $t('wd.GratisHinweise.vonGewaehltBestaetigen', { length: gewaehlt.length, limit }) : $t('wd.GratisHinweise.auswahlBestaetigen')}
        </button>
      </div>
    </Modal>
  );
}

/**
 * „Reihenfolge ändern“ (Tour-Modus, teamweit): aktive Objekte mit ↑/↓ sortieren; speichert property.tour_pos.
 * Nur Inhaber (Server-Regel property_update) und nur, wenn die Datenbank die Spalte kennt (sonst gar nicht angeboten).
 */
export function TourReihenfolge({ objekte, onClose, onSaved }: { objekte: Property[]; onClose: () => void; onSaved: () => void }) {
  const { client } = useAppAuth();
  const [reihe, setReihe] = useState(() => objekte.filter((p) => p.active).sort(nachTour));
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [geaendert, setGeaendert] = useState(false);
  const schiebe = (i: number, r: -1 | 1) => {
    setReihe((l) => verschiebe(l, i, r));
    setGeaendert(true);
  };

  async function speichern() {
    setBusy(true);
    setFehler(null);
    try {
      const plaetze = neuePlaetze(reihe);
      // in kleinen Gruppen gleichzeitig (36 Objekte = 5 Runden statt 36 nacheinander)
      for (let i = 0; i < plaetze.length; i += 8) {
        const res = await Promise.all(
          plaetze.slice(i, i + 8).map((p) => client.from('property').update({ tour_pos: p.tour_pos }).eq('id', p.id).select('id')),
        );
        const err = res.find((r) => r.error)?.error;
        if (err) throw new Error(readableDbError(err));
        if (res.some((r) => (r.data ?? []).length !== 1)) throw new Error($t('wd.GratisHinweise.dieReihenfolgeAendernKann'));
      }
      onSaved();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={$t('wd.GratisHinweise.reihenfolgeDerObjektTour')} onClose={onClose} dirty={geaendert}>
      <p className="muted">
        {$t('wd.GratisHinweise.inDieserReihenfolgeErscheinen')}
      </p>
      <ol className="wd-tour">
        {reihe.map((p, i) => (
          <li key={p.id}>
            <span className="wd-tour-nr">{i + 1}</span>
            <span className="wd-tour-name">
              <b>{p.name}</b>
              <span className="muted small">{p.address}</span>
            </span>
            <button type="button" className="btn ghost small" onClick={() => schiebe(i, -1)} disabled={i === 0 || busy} aria-label={$t('wd.GratisHinweise.nachOben', { name: p.name })}>
              <ArrowUp className="i" aria-hidden />
            </button>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => schiebe(i, 1)}
              disabled={i === reihe.length - 1 || busy}
              aria-label={$t('wd.GratisHinweise.nachUnten', { name: p.name })}
            >
              <ArrowDown className="i" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      {fehler && <div className="error-box">{fehler}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
          {$t('wd.GratisHinweise.abbrechen')}
        </button>
        <button type="button" className="btn" onClick={() => void speichern()} disabled={busy || !geaendert}>
          {busy ? $t('wd.GratisHinweise.speichert') : $t('wd.GratisHinweise.reihenfolgeSpeichern')}
        </button>
      </div>
    </Modal>
  );
}
