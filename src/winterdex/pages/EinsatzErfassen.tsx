// Einsatz dokumentieren im Browser — gleicher Ablauf wie in der App (mobile/src/screens/OperationScreen.tsx):
// GPS-Stempel (automatisch, Beginn + Ende), Wetter, Maßnahme, Streumittel, Beweisfotos, „Dokumentiert von“, Notiz.
// Einmal gespeichert, nie mehr änderbar (nur Storno mit Vermerk durch den Inhaber).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { tourAktiv, tourDokumentiert } from '../aussendienst/objektTourRechnung';
import { ZustandWahl } from '../aussendienst/ZustandWahl';
import { ArrowLeft, Camera, Check, CloudOff, MapPin, TriangleAlert, X } from 'lucide-react';
import { useUnsavedGuard } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDateTime, fmtTime } from '../../lib/format';
import { quelleFuer, weatherLabel } from '../labels';
import { ACTION_LABELS, AUSFUEHRUNG_HILFE, AUSFUEHRUNG_LABELS, AUSFUEHRUNGEN, leseAusfuehrung, type Property, type WeatherSnapshot } from '../types';
import {
  ACTIONS,
  GRIT_UNITS,
  UNIT_LABEL,
  cleanAmount,
  defaultUnitFor,
  finishAmount,
  formToRecord,
  initialForm,
  isToday,
  needsGrit,
} from '../einsatz/amount';
import type { OperationRow } from '../einsatz/backend';
import { useEinsatz, usePendingSync } from '../einsatz/context';
import { getPerformerName, loadEinsatzData, newId, setPerformerName } from '../einsatz/data';
import { GPS_GOOD_M, GPS_WEAK_M, useGpsStamp } from '../einsatz/gps';
import { fileToPhoto } from '../einsatz/photo';
import { offenerEntwurf, submit, type SubmitResult } from '../einsatz/send';
import { GratisFehler } from '../GratisHinweise';
import { gratisArt } from '../gratisLage';
import { nachTour } from '../tour';
import { startStreumittel, streumittelName, streumittelZurAuswahl } from '../streumittel';
import { useStreumittelAus } from '../einsatz/useStreumittel';
import { useAusfuehrungAbfragen } from '../einsatz/useAusfuehrungAbfragen';
import { ausfuehrungFragen } from '../erfassung';
import {
  deleteDraft,
  draftKey,
  pendingKey,
  saveDraft,
  type Draft,
  type FormValues,
  type GpsFix,
} from '../einsatz/store';
import { $t, $tj } from '../../i18n/index.ts';
import { laengeWert } from '../../lib/masse.ts';
import '../../i18n/de/wd-pages.ts';

export function EinsatzErfassen() {
  const { id } = useParams();
  // key: „Weiter dokumentieren“ am nächsten Objekt beginnt mit einem frischen Formular
  return id ? <Erfassen key={id} propertyId={id} /> : null;
}

type Phase = 'loading' | 'ask' | 'form' | 'done';
type Ask = null | 'gps' | 'name';

function Erfassen({ propertyId }: { propertyId: string }) {
  const { be, userId, orgId, base } = useEinsatz();

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [property, setProperty] = useState<Property | null>(null);
  const [found, setFound] = useState<Draft | null>(null);

  // Feste Einsatz-ID je Formular: scheitert das Senden nach dem Foto-Upload, nutzt der nächste
  // Versuch dieselben Foto-Pfade (keine verwaisten Fotos im Speicher).
  const opIdRef = useRef(newId());
  const openedAtRef = useRef(new Date().toISOString());
  const [restoredStart, setRestoredStart] = useState<GpsFix | null>(null);
  // Streumittel, die der Betrieb ausgeblendet hat (Team-Seite), stehen nicht zur Auswahl — Vorauswahl das erste aktive
  const streumittelAus = useStreumittelAus();
  const [form, setForm] = useState<FormValues>(() => initialForm(getPerformerName(userId), startStreumittel(streumittelAus)));
  const [photos, setPhotos] = useState<string[]>([]);
  // Ausführung Hand/Gerät/Fahrzeug (03.12.2026): nur wenn der Betrieb die Frage eingeschaltet hat (Team-Seite → Erfassung beim
  // Einsatz, Standard aus — alle anderen sehen das Formular wie bisher) UND die Datenbank die Spalte nicht sicher NICHT hat
  // (undefined = Abfrage läuft → noch nicht zeigen; null = unklar/offline → zeigen, Speichern hat einen Rückfall)
  const ausfAbfragen = useAusfuehrungAbfragen();
  const [ausfDa, setAusfDa] = useState<boolean | null | undefined>(be.ausfuehrungDa ? undefined : false);
  useEffect(() => {
    let alive = true;
    void be.ausfuehrungDa?.().then((v) => alive && setAusfDa(v));
    return () => {
      alive = false;
    };
  }, [be]);
  const ausfZeigen = ausfuehrungFragen(ausfAbfragen, ausfDa) && ausfDa !== undefined;
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const weatherRef = useRef<WeatherSnapshot | null>(null);
  const weatherPromiseRef = useRef<Promise<unknown> | null>(null);

  const [photoBusy, setPhotoBusy] = useState(0);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const confirmedGpsRef = useRef(false);
  const confirmedNameRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [result, setResult] = useState<{ result: SubmitResult; onDevice: boolean; hadGps: boolean } | null>(null);
  const performerRef = useRef<HTMLInputElement>(null);

  // --- Laden: Objekt + angefangener Einsatz ---------------------------------------------------
  const load = useCallback(() => {
    let alive = true;
    setLoadError(null);
    setPhase('loading');
    Promise.all([loadEinsatzData(be, userId, orgId), offenerEntwurf(be, userId, propertyId)]).then(
      ([data, draft]) => {
        if (!alive) return;
        const p = data.properties.find((x) => x.id === propertyId) ?? null;
        if (!p) {
          setLoadError($t('wd.pages.EinsatzErfassen.diesesObjektGibtEs'));
          return;
        }
        setProperty(p);
        if (draft) {
          setFound(draft);
          setPhase('ask');
        } else {
          openedAtRef.current = new Date().toISOString();
          setPhase('form');
        }
      },
      (e) => {
        if (alive) setLoadError(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      alive = false;
    };
  }, [be, userId, orgId, propertyId]);
  useEffect(() => load(), [load]);

  const resume = (d: Draft) => {
    opIdRef.current = d.opId;
    openedAtRef.current = d.openedAt;
    setRestoredStart(d.start);
    setForm(d.form);
    setPhotos(d.photos);
    setWeather(d.weather);
    weatherRef.current = d.weather;
    setFound(null);
    setPhase('form');
  };
  const startFresh = () => {
    void deleteDraft(userId, propertyId);
    opIdRef.current = newId();
    openedAtRef.current = new Date().toISOString();
    setFound(null);
    setPhase('form');
  };

  // --- GPS + Wetter ---------------------------------------------------------------------------
  const onFirstFix = useCallback(
    (fix: GpsFix) => {
      if (weatherRef.current) return;
      // Wetterlage zur Position archivieren (Beweiskraft) — blockiert nichts.
      weatherPromiseRef.current = be.weather(fix.lat, fix.lng).then(
        (r) => {
          if (r.weather) {
            weatherRef.current = r.weather;
            setWeather(r.weather);
          }
        },
        () => undefined,
      );
    },
    [be],
  );
  const { gps, lastFixRef, retry } = useGpsStamp(phase === 'form', restoredStart, onFirstFix);
  const gpsOk = gps.status === 'ok';
  const gpsAcc = gpsOk ? Math.round(gps.accuracy ?? 0) : null;
  const gpsWeak = !gpsOk || (gps.accuracy ?? 9999) > GPS_WEAK_M;

  // --- Entwurf auf dem Gerät sichern ----------------------------------------------------------
  const dirty = photos.length > 0 || form.notes.trim() !== '' || form.gritAmount !== '';
  // Kamera geöffnet: Entwurf auch ohne Eingaben sichern (Safari kann die Seite dabei neu laden)
  const [forceDraft, setForceDraft] = useState(false);
  const [draftOnDevice, setDraftOnDevice] = useState(true);
  const snapshot = useRef<Draft | null>(null);
  const startFix: GpsFix | null = gpsOk ? { lat: gps.lat, lng: gps.lng, accuracy: gps.accuracy, at: gps.at } : null;
  snapshot.current =
    phase === 'form'
      ? {
          key: draftKey(userId, propertyId),
          kind: 'draft',
          userId,
          propertyId,
          opId: opIdRef.current,
          openedAt: openedAtRef.current,
          start: startFix,
          weather,
          form,
          photos,
          updatedAt: new Date().toISOString(),
        }
      : null;
  const keepDraft = phase === 'form' && (dirty || forceDraft);
  const keepDraftRef = useRef(keepDraft);
  keepDraftRef.current = keepDraft;
  // Ab dem Senden wird kein Entwurf mehr geschrieben (sonst bliebe ein Entwurf eines schon gesendeten Einsatzes zurück)
  const finishedRef = useRef(false);
  const saveDraftNow = useCallback(() => {
    const d = snapshot.current;
    if (!d || finishedRef.current) return;
    void saveDraft(d).then(setDraftOnDevice);
  }, []);
  const startKey = startFix ? `${startFix.lat},${startFix.lng},${startFix.accuracy}` : '';
  useEffect(() => {
    if (!keepDraft) return;
    const t = setTimeout(saveDraftNow, 400);
    return () => clearTimeout(t);
  }, [keepDraft, form, photos, weather, startKey, saveDraftNow]);
  useEffect(() => {
    // Tab wird verlassen/geschlossen: letzten Stand sofort sichern (nicht erst nach 400 ms)
    const flush = () => {
      if (keepDraftRef.current) saveDraftNow();
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [saveDraftNow]);
  // Nur wegen der Kamera gesichert, aber nichts eingegeben → beim Verlassen wieder aufräumen
  const cleanupRef = useRef({ forceDraft, dirty, phase });
  cleanupRef.current = { forceDraft, dirty, phase };
  useEffect(
    () => () => {
      const c = cleanupRef.current;
      if (c.phase === 'form' && c.forceDraft && !c.dirty) void deleteDraft(userId, propertyId);
    },
    [userId, propertyId],
  );
  // Ohne Gerätespeicher (privates Surfen) wäre beim Verlassen alles weg → dann nachfragen.
  useUnsavedGuard(
    phase === 'form' && dirty && !draftOnDevice,
    $t('wd.pages.EinsatzErfassen.dieserEinsatzIstNoch'),
  );

  // --- Fotos ----------------------------------------------------------------------------------
  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = ''; // dasselbe Foto lässt sich danach erneut wählen
    if (!files.length) return;
    setPhotoError(null);
    setPhotoBusy((n) => n + files.length);
    for (const f of files) {
      try {
        const uri = await fileToPhoto(f);
        setPhotos((prev) => [...prev, uri]);
      } catch {
        setPhotoError($t('wd.pages.EinsatzErfassen.einFotoKonnteNicht'));
      } finally {
        setPhotoBusy((n) => n - 1);
      }
    }
  };

  // --- Speichern ------------------------------------------------------------------------------
  const set = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));
  const grit = needsGrit(form.action);

  const save = async () => {
    if (saving || !property) return;
    // Ungenaue oder fehlende Ortung: einmal nachfragen statt still einen schwachen Nachweis zu speichern.
    if (gpsWeak && !confirmedGpsRef.current) return setAsk('gps');
    // Ohne „Dokumentiert von“ ist der Nachweis schwach und nach dem Speichern nicht mehr änderbar.
    if (!form.performerName.trim() && !confirmedNameRef.current) return setAsk('name');
    setSaving(true);
    setSaveError(null);
    try {
      // Läuft die Wetter-Abfrage noch, kurz darauf warten (höchstens 4 s) — sonst fehlte das Wetter im Nachweis.
      if (!weatherRef.current && weatherPromiseRef.current) {
        await Promise.race([weatherPromiseRef.current, new Promise((r) => setTimeout(r, 4000))]);
      }
      const now = new Date().toISOString();
      // End-Stempel nur aus einer FRISCHEN Position (höchstens 2 Minuten alt): War das Handy während der Arbeit gesperrt,
      // stand sonst die Position vom Beginn als „Ende“ im Nachweis (20.11.2026). Ohne frische Position: kein End-Stempel.
      const letzte = lastFixRef.current;
      const end = letzte && Date.now() - Date.parse(letzte.at) <= 120000 ? letzte : null;
      const rec = formToRecord(form);
      const row: OperationRow = {
        id: opIdRef.current,
        org_id: orgId,
        property_id: propertyId,
        started_at: openedAtRef.current,
        ended_at: now,
        lat: gpsOk ? gps.lat : null,
        lng: gpsOk ? gps.lng : null,
        gps_accuracy_m: gpsOk ? (gps.accuracy ?? null) : null,
        gps_at: gpsOk ? gps.at : null,
        gps_mocked: null, // der Browser meldet kein Fake-GPS
        end_lat: end?.lat ?? null,
        end_lng: end?.lng ?? null,
        end_accuracy_m: end?.accuracy ?? null,
        end_gps_at: end?.at ?? null,
        end_mocked: null,
        ...rec,
        weather: weatherRef.current,
        performed_by: userId,
        created_at: now,
        ausfuehrung: ausfZeigen ? leseAusfuehrung(form.ausfuehrung) : null,
      };
      finishedRef.current = true;
      const res = await submit(
        be,
        { key: pendingKey(row.id), kind: 'pending', userId, propertyName: property.name, row, photos },
        draftKey(userId, propertyId),
      );
      setPerformerName(userId, form.performerName.trim());
      // Der Entwurf ging schon beim Einreihen (submit). Nahm das Gerät den Einsatz nicht an, bleibt er als letzte Sicherung, bis der Server ihn hat.
      if (res.result === 'synced' && !res.onDevice) await deleteDraft(userId, propertyId);
      if (res.result === 'synced') tourDokumentiert(userId, propertyId, row.started_at);
      setResult({ ...res, hadGps: gpsOk });
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch (e) {
      finishedRef.current = false;
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  // --- Anzeige --------------------------------------------------------------------------------
  const back = (
    <Link to={base} className="ez-back">
      <ArrowLeft className="i" aria-hidden />{$t('wd.pages.EinsatzErfassen.objekte')}
    </Link>
  );

  if (loadError) {
    return (
      <div className="ez">
        {back}
        <div className="error-box">{loadError}</div>
        <button type="button" className="btn ghost" onClick={load}>
          {$t('wd.pages.EinsatzErfassen.erneutVersuchen')}
        </button>
      </div>
    );
  }
  if (phase === 'loading' || !property) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }

  if (phase === 'done' && result) {
    return <Done propertyId={propertyId} propertyName={property.name} {...result} />;
  }

  if (phase === 'ask' && found) {
    return (
      <div className="ez">
        {back}
        <h1>{$t('wd.pages.EinsatzErfassen.angefangenerEinsatz')}</h1>
        <p className="muted" style={{ marginTop: -6 }}>
          {property.name} · {property.address}
        </p>
        <div className="card">
          <p style={{ marginTop: 0 }}>
            {$t('wd.pages.EinsatzErfassen.fuerDiesesObjektLiegt')}
            <br />
            <b>{$t('wd.pages.EinsatzErfassen.beginn')}{fmtDateTime(found.openedAt)}</b>
            {found.photos.length > 0 && ` · ${found.photos.length} ${found.photos.length === 1 ? $t('wd.pages.EinsatzErfassen.foto') : $t('wd.pages.EinsatzErfassen.fotos', { '#': found.photos.length })}`}
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => resume(found)}>
              {$t('wd.pages.EinsatzErfassen.fortsetzen')}
            </button>
            <button type="button" className="btn ghost ez-big" onClick={startFresh}>
              {$t('wd.pages.EinsatzErfassen.verwerfenUndNeuBeginnen')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const gpsTone = gps.status === 'denied' || gps.status === 'unsupported' ? 'red' : gpsWeak ? 'amber' : 'green';

  return (
    <div className="ez">
      {back}
      <h1>{$t('wd.pages.EinsatzErfassen.einsatzDokumentieren')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {property.name} · {property.address}
      </p>

      <div className="card ez-gps">
        <div className="ez-gps-head">
          <span className={`ez-dot ${gpsTone}${gps.status === 'loading' || gpsOk ? ' pulse' : ''}`} aria-hidden />
          <MapPin className="i" aria-hidden />
          <b>{$t('wd.pages.EinsatzErfassen.gpsStempel')}</b>
          <span className="muted small">{$t('wd.pages.EinsatzErfassen.beginn')}{fmtTime(openedAtRef.current)}</span>
        </div>
        {gps.status === 'loading' && <p className="muted">{$t('wd.pages.EinsatzErfassen.positionWirdErmittelt')}</p>}
        {gpsOk && (
          <>
            <p className={gpsWeak && !gps.refining ? 'ez-warn' : 'muted'}>
              {gps.refining
                ? gps.slow && (gps.accuracy ?? 9999) > 100
                  ? $t('wd.pages.EinsatzErfassen.keinSatellitenempfangMNur', { gpsAcc: laengeWert(gpsAcc) })
                  : $t('wd.pages.EinsatzErfassen.ortungWirdVerfeinertM', { gpsAcc: laengeWert(gpsAcc) })
                : (gps.accuracy ?? 9999) <= GPS_GOOD_M
                  ? $t('wd.pages.EinsatzErfassen.genauePositionErfasstM', { gpsAcc: laengeWert(gpsAcc) })
                  : gpsWeak
                    ? $t('wd.pages.EinsatzErfassen.positionUngenauMWird', { gpsAcc: laengeWert(gpsAcc) })
                    : $t('wd.pages.EinsatzErfassen.positionErfasstM', { gpsAcc: laengeWert(gpsAcc) })}
            </p>
            <p className="muted small">
              {$tj('wd.pages.EinsatzErfassen.endeWirdBeimSpeichern', { toFixed: gps.lat.toFixed(5), toFixed2: gps.lng.toFixed(5) })}
            </p>
            {gpsWeak && gps.slow && (gps.accuracy ?? 0) > 500 && (
              <p className="muted small">
                {$t('wd.pages.EinsatzErfassen.bleibtEsSoUngenau')}
              </p>
            )}
          </>
        )}
        {gps.status === 'denied' && (
          <>
            <p className="ez-warn">{$t('wd.pages.EinsatzErfassen.standortNichtErlaubtDer')}</p>
            <p className="muted small">
              {$t('wd.pages.EinsatzErfassen.soErlaubstDuIhn')}
            </p>
            <button type="button" className="btn ghost small" onClick={retry}>
              {$t('wd.pages.EinsatzErfassen.erneutVersuchen')}
            </button>
          </>
        )}
        {gps.status === 'error' && (
          <>
            <p className="ez-warn">{$t('wd.pages.EinsatzErfassen.positionNichtVerfuegbarDer')}</p>
            <button type="button" className="btn ghost small" onClick={retry}>
              {$t('wd.pages.EinsatzErfassen.erneutVersuchen')}
            </button>
          </>
        )}
        {gps.status === 'unsupported' && (
          <p className="ez-warn">{$t('wd.pages.EinsatzErfassen.dieserBrowserKannKeinen')}</p>
        )}
        {weather && weatherLabel(weather) !== '—' && (
          <p className="muted small">
            {$tj('wd.pages.EinsatzErfassen.wetterlageWirdArchiviert', { weatherLabel: weatherLabel(weather), quelleFuer: quelleFuer(weather, false) })}
          </p>
        )}
      </div>

      <h2 className="ez-section">{$t('wd.pages.EinsatzErfassen.massnahme')}</h2>
      <div className="ez-chips" role="group" aria-label={$t('wd.pages.EinsatzErfassen.massnahme')}>
        {ACTIONS.map((a) => (
          <button
            key={a}
            type="button"
            className={`ez-chip${form.action === a ? ' on' : ''}`}
            aria-pressed={form.action === a}
            onClick={() => set({ action: a })}
          >
            {ACTION_LABELS[a]}
          </button>
        ))}
      </div>

      {grit && (
        <>
          <h2 className="ez-section">{$t('wd.pages.EinsatzErfassen.streumittel')}</h2>
          <div className="ez-chips" role="group" aria-label={$t('wd.pages.EinsatzErfassen.streumittel')}>
            {streumittelZurAuswahl(streumittelAus, form.gritMaterial).map((m) => (
              <button
                key={m}
                type="button"
                className={`ez-chip${form.gritMaterial === m ? ' on' : ''}`}
                aria-pressed={form.gritMaterial === m}
                onClick={() => set({ gritMaterial: m, gritUnit: form.unitTouched ? form.gritUnit : defaultUnitFor(m) })}
              >
                {streumittelName(m)}
              </button>
            ))}
          </div>
          <div className="ez-amount">
            <label className="field">
              {$t('wd.pages.EinsatzErfassen.mengeOptional')}
              <input
                inputMode="decimal"
                autoComplete="off"
                maxLength={8}
                value={form.gritAmount}
                placeholder="z. B. 12,5"
                aria-label={$t('wd.pages.EinsatzErfassen.streumengeIn', { w: UNIT_LABEL[form.gritUnit] })}
                onChange={(e) => set({ gritAmount: cleanAmount(e.target.value) })}
                onBlur={() => set({ gritAmount: finishAmount(form.gritAmount) })}
              />
            </label>
            <div className="ez-chips ez-units" role="group" aria-label={$t('wd.pages.EinsatzErfassen.einheit')}>
              {GRIT_UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className={`ez-chip${form.gritUnit === u ? ' on' : ''}`}
                  aria-pressed={form.gritUnit === u}
                  onClick={() => set({ gritUnit: u, unitTouched: true })}
                >
                  {UNIT_LABEL[u]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {ausfZeigen && (
        <>
          <h2 className="ez-section">{$t('wd.pages.EinsatzErfassen.ausfuehrungOptional')}</h2>
          <div className="ez-chips" role="group" aria-label={$t('wd.pages.EinsatzErfassen.ausfuehrung')}>
            {AUSFUEHRUNGEN.map((a) => (
              <button
                key={a}
                type="button"
                className={`ez-chip${form.ausfuehrung === a ? ' on' : ''}`}
                aria-pressed={form.ausfuehrung === a}
                // nochmal antippen = keine Angabe
                onClick={() => set({ ausfuehrung: form.ausfuehrung === a ? null : a })}
              >
                {AUSFUEHRUNG_LABELS[a]}
              </button>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            {AUSFUEHRUNG_HILFE}
          </p>
        </>
      )}

      <h2 className="ez-section">{$t('wd.pages.EinsatzErfassen.beweisfotos')}</h2>
      <div className="ez-photos">
        {photos.map((uri, i) => (
          <div className="ez-photo" key={uri.slice(-32) + i}>
            <img src={uri} alt={$t('wd.pages.EinsatzErfassen.beweisfoto', { w: i + 1 })} />
            <button
              type="button"
              aria-label={$t('wd.pages.EinsatzErfassen.beweisfotoEntfernen', { w: i + 1 })}
              onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
            >
              <X className="i" aria-hidden />
            </button>
          </div>
        ))}
        {photoBusy > 0 && (
          <div className="ez-photo busy" aria-label={$t('wd.pages.EinsatzErfassen.fotoWirdVerarbeitet')}>
            <span className="spinner" />
          </div>
        )}
        <label className="ez-photo-add" onClick={() => { setForceDraft(true); saveDraftNow(); }}>
          <Camera className="i" aria-hidden />
          <span>{$t('wd.pages.EinsatzErfassen.foto')}</span>
          <input type="file" accept="image/*" multiple onChange={(e) => void onFiles(e)} aria-label={$t('wd.pages.EinsatzErfassen.beweisfotoHinzufuegen')} />
        </label>
      </div>
      {photoError && <div className="error-box">{photoError}</div>}

      <label className="field">
        {$t('wd.pages.EinsatzErfassen.dokumentiertVon')}
        <input
          ref={performerRef}
          value={form.performerName}
          maxLength={80}
          autoComplete="name"
          placeholder={$t('wd.pages.EinsatzErfassen.nameFuersProtokoll')}
          onChange={(e) => set({ performerName: e.target.value })}
        />
      </label>
      <label className="field">
        {$t('wd.pages.EinsatzErfassen.notizOptional')}
        <textarea
          rows={3}
          value={form.notes}
          maxLength={2000}
          placeholder={$t('wd.pages.EinsatzErfassen.zBStarkeVerwehung')}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </label>

      <ZustandWahl value={form.zustand} onChange={(z) => set({ zustand: z })} />

      {saveError && <div className="error-box">{$t('wd.pages.EinsatzErfassen.einsatzNichtGespeichert')}{saveError}</div>}
      <button type="button" className="btn ez-save" onClick={() => void save()} disabled={saving || photoBusy > 0}>
        <Check className="i" aria-hidden /> {saving ? $t('wd.pages.EinsatzErfassen.speichern') : $t('wd.pages.EinsatzErfassen.einsatzSpeichern')}
      </button>
      <p className="muted small">
        {$t('wd.pages.EinsatzErfassen.hinweisEinsaetzeSindNach')}
      </p>

      {ask === 'gps' && (
        <Modal
          title={gpsOk ? $t('wd.pages.EinsatzErfassen.ortungNochUngenau') : gps.status === 'loading' ? $t('wd.pages.EinsatzErfassen.nochKeinGpsStempel') : $t('wd.pages.EinsatzErfassen.keinGpsStempelMoeglich')}
          onClose={() => setAsk(null)}
          dirty={false}
        >
          <p>
            {gpsOk
              ? $t('wd.pages.EinsatzErfassen.diePositionIstErst', { gpsAcc: laengeWert(gpsAcc) })
              : gps.status === 'loading'
                ? $t('wd.pages.EinsatzErfassen.diePositionWirdNoch')
                : $t('wd.pages.EinsatzErfassen.derStandortIstNicht')}
          </p>
          <p className="muted">
            {$t('wd.pages.EinsatzErfassen.trotzdemSpeichernImNachweis')}{gpsOk ? $t('wd.pages.EinsatzErfassen.ortungUngenau') : $t('wd.pages.EinsatzErfassen.keinGps')}.
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => setAsk(null)}>
              {$t('wd.pages.EinsatzErfassen.warten')}
            </button>
            <button
              type="button"
              className="btn ghost ez-big"
              onClick={() => {
                confirmedGpsRef.current = true;
                setAsk(null);
                void save();
              }}
            >
              {$t('wd.pages.EinsatzErfassen.trotzdemSpeichern')}
            </button>
          </div>
        </Modal>
      )}
      {ask === 'name' && (
        <Modal title={$t('wd.pages.EinsatzErfassen.ohneNamenSpeichern')} onClose={() => setAsk(null)} dirty={false}>
          <p>
            {$t('wd.pages.EinsatzErfassen.imFeldDokumentiertVon')}
          </p>
          <div className="ez-actions">
            <button
              type="button"
              className="btn ez-big"
              onClick={() => {
                setAsk(null);
                // erst nach dem Schließen des Dialogs fokussieren (der gibt den Fokus sonst zurück an den Knopf)
                setTimeout(() => {
                  performerRef.current?.scrollIntoView({ block: 'center' });
                  performerRef.current?.focus();
                }, 60);
              }}
            >
              {$t('wd.pages.EinsatzErfassen.namenEintragen')}
            </button>
            <button
              type="button"
              className="btn ghost ez-big"
              onClick={() => {
                confirmedNameRef.current = true;
                setAsk(null);
                void save();
              }}
            >
              {$t('wd.pages.EinsatzErfassen.trotzdemSpeichern')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Nach dem Speichern: Bestätigung + das nächste heute noch offene Objekt (wie die Morgen-Runde der App). */
function Done({
  propertyId,
  propertyName,
  result,
  onDevice,
  hadGps,
}: {
  propertyId: string;
  propertyName: string;
  result: SubmitResult;
  onDevice: boolean;
  hadGps: boolean;
}) {
  const { be, userId, orgId, base } = useEinsatz();
  const { pending, loaded, sendNow } = usePendingSync();
  const [next, setNext] = useState<{ open: Property[]; known: boolean } | null>(null);
  const rejected = typeof result === 'object' ? result.rejected : null;
  // Gratis nach Ablauf von Pro: Auswahl/Tausch bzw. Pro statt des rohen Server-Texts
  const gratis = rejected ? gratisArt(rejected) : null;
  const queued = result !== 'synced';

  useEffect(() => {
    let alive = true;
    loadEinsatzData(be, userId, orgId).then(
      ({ properties, todayOps, offline }) => {
        if (!alive) return;
        // ohne Netz ist unbekannt, was heute schon erledigt wurde → kein Vorschlag
        if (offline) return setNext({ open: [], known: false });
        const done = new Set(todayOps.filter((o) => !o.canceled && isToday(o.started_at)).map((o) => o.property_id));
        done.add(propertyId);
        // nächstes offenes Objekt in Tour-Reihenfolge (teamweit, leere zuletzt, dann Name)
        const open = properties.filter((p) => p.active && !done.has(p.id)).sort(nachTour);
        setNext({ open, known: true });
      },
      () => {
        if (alive) setNext({ open: [], known: false });
      },
    );
    return () => {
      alive = false;
    };
  }, [be, userId, orgId, propertyId]);

  // Inzwischen doch gesendet (Netz kam zurück, solange diese Seite offen ist)?
  const stillWaiting = queued && (!loaded || pending.some((p) => p.row.property_id === propertyId));
  const sentLater = queued && !stillWaiting && !rejected;
  // Was noch auf die Übertragung wartet, ist heute ebenfalls erledigt
  const waitingIds = new Set(pending.filter((p) => isToday(p.row.started_at)).map((p) => p.row.property_id));
  const open = (next?.open ?? []).filter((p) => !waitingIds.has(p.id));

  return (
    <div className="ez ez-done">
      <div className={`ez-done-icon${queued && !sentLater ? ' wait' : ''}`} aria-hidden>
        {queued && !sentLater ? <CloudOff /> : <Check />}
      </div>
      <h1>{queued && !sentLater ? $t('wd.pages.EinsatzErfassen.aufDemGeraetGesichert') : $t('wd.pages.EinsatzErfassen.einsatzGesichert')}</h1>
      <p className="muted">{propertyName}</p>
      {gratis ? (
        <div style={{ textAlign: 'left' }}>
          <GratisFehler
            art={gratis}
            zielId={propertyId}
            aboUrl={`${base}/abo`}
            zusatz={$t('wd.pages.EinsatzErfassen.derEinsatzIstMit')}
            onGewaehlt={sendNow}
          />
        </div>
      ) : rejected ? (
        <div className="error-box" style={{ textAlign: 'left' }}>
          <TriangleAlert className="i" aria-hidden />{$tj('wd.pages.EinsatzErfassen.vomServerNichtAngenommen', { rejected })}
          <br />
          {$t('wd.pages.EinsatzErfassen.derEinsatzIstMit2')}
        </div>
      ) : queued && !sentLater ? (
        <div className="info-box" style={{ textAlign: 'left' }}>
          {onDevice ? (
            <>
              {$t('wd.pages.EinsatzErfassen.geradeKeineVerbindungDer')}
            </>
          ) : (
            <>
              {$t('wd.pages.EinsatzErfassen.geradeKeineVerbindungUnd')}
              <b>{$t('wd.pages.EinsatzErfassen.bitteDieseSeiteOffen')}</b>{$t('wd.pages.EinsatzErfassen.bisDerEinsatzUebertragen')}
            </>
          )}
        </div>
      ) : (
        <p>{hadGps ? $t('wd.pages.EinsatzErfassen.gpsZeitstempelDokumentiert') : $t('wd.pages.EinsatzErfassen.zeitstempelDokumentiert')}</p>
      )}

      {tourAktiv(userId) ? (
        <div className="ez-actions">
          <Link to={`${base}/objekt-tour`} className="btn ez-big">
            {$t('wd.pages.EinsatzErfassen.weiterZurObjektTour')}
          </Link>
        </div>
      ) : open.length > 0 ? (
        <div className="card ez-next">
          <span className="muted small">
            {$t('wd.pages.EinsatzErfassen.naechstesOffenesObjekt')}{open.length > 1 ? $t('wd.pages.EinsatzErfassen.heuteNochOffen', { length: open.length, '#': open.length }) : ''}
          </span>
          <b>{open[0].name}</b>
          <div className="ez-actions">
            <Link to={`${base}/objekt/${open[0].id}`} className="btn ez-big">
              {$t('wd.pages.EinsatzErfassen.weiterDokumentieren')}
            </Link>
            <Link to={base} className="btn ghost ez-big">
              {$t('wd.pages.EinsatzErfassen.fertig')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="ez-actions">
          <Link to={base} className="btn ez-big">
            {next?.known && !queued ? $t('wd.pages.EinsatzErfassen.fertigAlleObjekteErledigt') : $t('wd.pages.EinsatzErfassen.fertig')}
          </Link>
        </div>
      )}
    </div>
  );
}
