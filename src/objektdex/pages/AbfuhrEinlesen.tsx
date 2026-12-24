// ObjektDex — „Abfuhrkalender übernehmen“, für ein Objekt oder mehrere auf einmal: Kalenderdatei (.ics) des Entsorgers wählen
// oder die Tage selbst auswählen, Tonnen ankreuzen, Objekte ankreuzen, fertig. Gleiche Regeln wie in der App
// (AbfuhrkalenderScreen). Die Datei bleibt im Browser; gespeichert werden nur die Tage.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../../components/form';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { useOd } from '../context';
import type { OdData } from '../data';
import { artVon, leseKalender, mitGebiet, rausstellenVon, rausstellTag, ueblicherAbstand, type KalenderErgebnis, type Rausstellart, type Tonnenart } from '../abfuhrkalender';
import { alteGruppen, andereTage, bleibtBei, ersterRausstellTag, gleicheAnObjekten, NUR_DAZU, planSpeichern, tageVerschieben, termineAnpassen, tonnenAn, tonnenTermine, type AbfallZeile } from '../abfuhrPlan';
import { betriebsLand } from '../betrieb.ts';
import { FeiertagFeld, gebietText, gelasseneLesen, gelasseneMerken, TermineAnpassen, vorbeiText } from '../FeiertagAuswahl';
import type { Gebiet } from '../feiertage';
import { feiertageMoeglich, frageKey, frageZeilen, gebietFuer, LEERE_WAHL, mitObjekten, mitVorgabe, offeneFragen, type FeiertagWahl, type Frage } from '../feiertagWahl';
import { gemerktesRausstellen, rausstellenMerken } from '../festeTermine';
import { ObjektWahl } from '../ObjektWahl';
import { TerminKalender, WannWahl, wannText } from '../TerminKalender';
import { addDays, dayOf, formatDay, isoDow, todayBerlin, WEEKDAY_SHORT, type Day } from '../turnus';
import type { OdProperty, OdService } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';

/** größer ist kein Abfuhrkalender (die größten echten haben unter 1 MB) */
const MAX_BYTES = 5 * 1024 * 1024;
const KEINE: ReadonlySet<Day> = new Set();
const mitTag = (d: Day) => `${WEEKDAY_SHORT[isoDow(d)]} ${formatDay(d)}`;

const tonnen = (): [Tonnenart, string][] => [
  ['rest', $t('od.pages.AbfuhrEinlesen.tonneRest')],
  ['bio', $t('od.pages.AbfuhrEinlesen.tonneBio')],
  ['papier', $t('od.pages.AbfuhrEinlesen.tonnePapier')],
  ['verpackung', $t('od.pages.AbfuhrEinlesen.tonneVerpackung')],
  ['glas', $t('od.pages.AbfuhrEinlesen.tonneGlas')],
];

interface Stand {
  services: OdService[];
  /** Leistungen, die heute schon erledigt sind */
  heuteGetan: Set<string>;
}
async function standLesen(data: OdData, heute: Day): Promise<Stand> {
  const [services, ops] = await Promise.all([data.listServices(), data.listOperations({ from: heute, to: heute })]);
  return { services, heuteGetan: new Set(ops.filter((o) => !o.canceled && dayOf(o.started_at) === heute).flatMap((o) => o.service_ids)) };
}

interface Rahmen {
  /** vom Objekt aus geöffnet: ist schon angekreuzt */
  propertyId?: string;
  /** aus der Übersicht geöffnet: weitere Objekte mit demselben Plan, auch schon angekreuzt */
  weitereIds?: readonly string[];
  onClose: () => void;
  onSaved: () => void;
}

function JaNein({ ja, nein, wert, onChange }: { ja: string; nein: string; wert: boolean | undefined; onChange: (v: boolean) => void }) {
  return (
    <div className="od-chips">
      {[true, false].map((v) => (
        <button key={String(v)} type="button" aria-pressed={wert === v} className={`od-chip ${wert === v ? 'on' : ''}`} onClick={() => onChange(v)}>
          {v ? ja : nein}
        </button>
      ))}
    </div>
  );
}

export function AbfuhrEinlesen(props: Rahmen) {
  const { data } = useOd();
  const state = useAsync(async () => {
    const [objekte, stand, feiertage] = await Promise.all([data.listProperties(), standLesen(data, todayBerlin()), data.feiertageLesen()]);
    return { objekte: objekte.filter((p) => p.active || p.id === props.propertyId), stand, feiertage };
  }, [data, props.propertyId]);
  if (state.data) return <Formular {...props} {...state.data} />;
  return (
    <Modal title={$t('od.pages.AbfuhrEinlesen.abfuhrkalenderEinlesen')} onClose={props.onClose}>
      <LoadGuard state={state}>{() => null}</LoadGuard>
    </Modal>
  );
}

function Formular({ propertyId, weitereIds = [], objekte, stand, feiertage, onClose, onSaved }: Rahmen & { objekte: OdProperty[]; stand: Stand; feiertage: FeiertagWahl | null }) {
  const { data } = useOd();
  const heute = todayBerlin();
  const [services, setServices] = useState(stand.services);
  const dateiRef = useRef<HTMLInputElement>(null);
  /** feste Kennung je Objekt und Abfall, falls beim ersten Versuch nur die Antwort verloren ging */
  const ids = useRef(new Map<string, string>());
  /** schon etwas zum Server geschickt: beim Schließen neu laden */
  const gesendet = useRef(false);

  const [offen, setOffen] = useState<'start' | 'plan' | 'fertig' | 'anpassen'>('start');
  const [erg, setErg] = useState<KalenderErgebnis | null>(null);
  const [zeilen, setZeilen] = useState<AbfallZeile[]>([]);
  /** Zeile mit aufgeklapptem Monatskalender */
  const [kalender, setKalender] = useState<string | null>(null);
  const [gemerkt] = useState(gemerktesRausstellen);
  // Feiertage: Die Vorgabe für alle Objekte steht auf der ersten Seite, beim Übernehmen lässt sie sich für die gewählten Objekte ändern
  const land = betriebsLand() ?? '';
  const [feier, setFeier] = useState(feiertage ?? LEERE_WAHL);
  // Wahl gerade nicht ladbar: keine Auswahl anbieten
  const feiertageDa = !!feiertage && feiertageMoeglich(land, feier);
  /** Beim Übernehmen andere Feiertage für die gewählten Objekte. null = nichts geändert */
  const [gebietNeu, setGebietNeu] = useState<Gebiet | null>(null);
  /** „So lassen“: Danach wird zu diesen Terminen nicht noch einmal gefragt */
  const [gelassen, setGelassen] = useState<ReadonlySet<string>>(() => gelasseneLesen(heute));
  /** „Termine anpassen?“ */
  const [fragen, setFragen] = useState<Frage[]>([]);
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  // Vorgewählt ist, was hier schon gilt: zuerst an diesem Objekt, sonst im ganzen Betrieb. Eine einzelne Tonne reicht dafür nicht,
  // ohne Montagsabfuhr sind „am Tag davor“ und „am letzten Arbeitstag davor“ derselbe Tag.
  const [wann, setWann] = useState<Rausstellart>(() => artVon(rausstellenVon(tonnenTermine(services, propertyId), heute, tonnenTermine(services), gemerkt, gebietFuer(feier, propertyId))));
  const [amVorabend, setAmVorabend] = useState<boolean | null>(false);
  const [wahl, setWahl] = useState<ReadonlySet<string>>(() => new Set(propertyId ? [propertyId, ...weitereIds.filter((id) => objekte.some((p) => p.id === id))] : objekte.length === 1 ? [objekte[0].id] : []));
  const tonnenDa = useMemo(() => tonnenAn(services, objekte.filter((p) => p.active).map((p) => p.id)), [services, objekte]);
  /** Was mit den gewählten Feiertagen noch offen ist: ohne die Termine, die so bleiben sollen */
  const offeneTermine = useMemo(() => offeneFragen(tonnenDa, feier, heute, stand.heuteGetan, gelassen).filter((f) => f.tage.length), [tonnenDa, feier, heute, stand.heuteGetan, gelassen]);
  /** Feiertage der gewählten Objekte, meist eine einzige Wahl */
  const gebieteHier = gebietNeu !== null ? [gebietNeu] : [...new Set((wahl.size ? [...wahl] : [propertyId]).map((id) => gebietFuer(feier, id)))];
  const regelHier = mitGebiet(wann, gebieteHier[0]);
  // Alte Leistung „Mülltonnen“ mit Wochentag: muss beantwortet werden — sonst wäre alles doppelt fällig, ohne dass es auffällt
  const alte = useMemo(() => alteGruppen(wahl, services, zeilen), [wahl, services, zeilen]);
  const [beenden, setBeenden] = useState<Record<string, boolean>>({});
  // Dieselbe Tonne läuft schon unter anderem Namen („Restmüll“, jetzt „Restabfalltonne“): ebenso
  const [dieselbe, setDieselbe] = useState<Record<string, boolean>>({});
  const gleiche = useMemo(() => gleicheAnObjekten([...wahl], services, zeilen, dieselbe), [wahl, services, zeilen, dieselbe]);
  // Vorhandene Termine rücken durch die gewählte Einstellung auf andere Tage: vorher sagen
  const anders = useMemo(
    () => {
      const plan = { objektIds: [...wahl], services, zeilen, wann, gebiet: gebietNeu, feier, heute, heuteGetan: stand.heuteGetan, antworten: dieselbe };
      const tonnen = andereTage(plan);
      return { tonnen, bleibt: tonnen.length ? bleibtBei(plan, gemerkt, feiertageDa) : null };
    },
    [wahl, services, zeilen, wann, gebietNeu, feier, feiertageDa, heute, stand.heuteGetan, dieselbe, gemerkt]
  );
  // Der neue Kalender gilt oft erst ab Jänner: Wer die alte Leistung heute beendet, hat bis dahin eine Lücke
  const erster = useMemo(() => ersterRausstellTag(zeilen, regelHier, heute), [zeilen, regelHier, heute]);
  const [busy, setBusy] = useState<{ n: number; m: number } | null>(null);
  const [fertig, setFertig] = useState<ReadonlySet<string>>(new Set());
  const [abbruch, setAbbruch] = useState<{ offen: string[]; grund: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // Wer etwas ändert oder eine Frage beantwortet, soll die alte Meldung nicht weiter sehen
  useEffect(() => setErr(null), [zeilen, amVorabend, wahl, beenden, dieselbe]);
  useUnsavedGuard(!!busy, $t('od.pages.Leistungen.dieLeistungenWerdenNoch'));

  const namen = (welche: Iterable<string>) => {
    const s = new Set(welche);
    return objekte.filter((p) => s.has(p.id)).map((p) => p.name).join(', ');
  };
  const an = zeilen.filter((z) => z.an);
  const aendern = (schluessel: string, patch: Partial<AbfallZeile>) => setZeilen((z) => z.map((x) => (x.schluessel === schluessel ? { ...x, ...patch } : x)));

  async function lesen(datei: File | undefined) {
    if (!datei) return;
    setErr(null);
    if (datei.size > MAX_BYTES) return setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
    try {
      const e = leseKalender(new Uint8Array(await datei.arrayBuffer()), heute);
      if (!e.termine) return setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
      if (e.nurHinweis) return setErr(`${$t('od.pages.AbfuhrEinlesen.nurNachricht')} ${e.nurHinweis}`);
      if (!e.gruppen.length) return setErr($t('od.pages.AbfuhrEinlesen.keineKuenftigen'));
      setAmVorabend(e.abendStunde === null ? false : null);
      setZeilen(e.gruppen.map((g) => ({ schluessel: g.name, art: g.art, tage: g.tage, von: g.von, bis: g.bis, an: g.vorschlag, name: g.name })));
      setErg(e);
      setKalender(null);
      // ein anderer Plan: Was mit dem vorigen gespeichert wurde, zählt hier nicht mit
      setAbbruch(null);
      setFertig(new Set());
      setOffen('plan');
    } catch {
      setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
    }
  }
  function vorabend(ja: boolean) {
    setZeilen((z) => tageVerschieben(z, (ja ? 1 : 0) - (amVorabend ? 1 : 0), heute));
    setAmVorabend(ja);
  }
  function dazunehmen(art: Tonnenart, name: string) {
    const schluessel = crypto.randomUUID();
    setZeilen((z) => [...z, { schluessel, art, name, tage: [], ...NUR_DAZU, an: true }]);
    setKalender(schluessel);
  }

  /** Vorgabe für alle Objekte. Gespeicherte Termine ändern sich dadurch nie von selbst, es wird gefragt. */
  async function vorgabeWaehlen(g: Gebiet) {
    setErr(null);
    setMeldung(null);
    setLaeuft(true);
    try {
      const w = await data.feiertageAendern((x) => mitVorgabe(x, g));
      setFeier(w);
      // Bewusst gewählt: Hier kommen auch Termine, die zuletzt so bleiben sollten. Von selbst wird danach nicht mehr gefragt.
      const l = offeneFragen(tonnenDa, w, heute, stand.heuteGetan);
      if (l.some((f) => f.tage.length)) {
        setFragen(l);
        setOffen('anpassen');
      } else if (l.length) setMeldung(frageZeilen(l, 'vorbei').map(vorbeiText).join(' '));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLaeuft(false);
    }
  }
  async function anpassen(ja: Frage[]) {
    setErr(null);
    setMeldung(null);
    setLaeuft(true);
    try {
      if (ja.length) {
        // Frisch laden: Hat im Team inzwischen jemand etwas geändert, wird nur angepasst, was noch so dasteht wie gezeigt
        const frisch = await data.listServices();
        gesendet.current = true;
        await termineAnpassen(frisch, ja, data);
        setServices(await data.listServices());
        setMeldung($t('od.pages.Feiertage.angepasst'));
      }
      // Alles, was nicht angepasst wurde, bleibt so und wird nicht noch einmal gefragt
      const rest = new Set(gelassen);
      for (const f of fragen) if (!ja.includes(f)) for (const x of f.tage) rest.add(frageKey(f.service, x));
      setGelassen(rest);
      gelasseneMerken(rest);
      setOffen('start');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setLaeuft(false);
    }
  }

  const schliessen = () => {
    if (busy || laeuft) return;
    if (gesendet.current) onSaved();
    onClose();
  };

  async function speichern() {
    setErr(null);
    if (!an.length) return setErr($t('od.pages.AbfuhrEinlesen.nichtsGewaehlt'));
    if (an.some((z) => !z.name.trim())) return setErr($t('od.pages.PropertyDetail.bitteEinenNamenEingeben'));
    const ohneTage = an.find((z) => !z.tage.length);
    if (ohneTage) {
      setKalender(ohneTage.schluessel);
      return setErr($t('od.pages.AbfuhrEinlesen.fehltTage', { name: ohneTage.name.trim() }));
    }
    if (amVorabend === null) return setErr($t('od.pages.AbfuhrEinlesen.abendAntwortFehlt'));
    if (!wahl.size) return setErr($t('od.pages.AbfuhrEinlesen.objekteFehlt'));
    const objektIds = objekte.filter((p) => wahl.has(p.id)).map((p) => p.id);
    setBusy({ n: 0, m: objektIds.length });
    try {
      // frisch lesen: Was ein früherer Versuch, ein anderer Tab oder die App inzwischen angelegt hat, wird ergänzt statt verdoppelt
      const tag = todayBerlin();
      const jetzt = await standLesen(data, tag);
      setServices(jetzt.services);
      const offeneFrage = gleicheAnObjekten(objektIds, jetzt.services, zeilen, dieselbe).fragen.find((f) => f.antwort === undefined);
      if (offeneFrage) return setErr($t('od.pages.AbfuhrEinlesen.gleicheFehlt', { neu: offeneFrage.neu, da: offeneFrage.da }));
      const fragen = alteGruppen(objektIds, jetzt.services, zeilen);
      const ohneAntwort = fragen.find((g) => beenden[g.key] === undefined);
      if (ohneAntwort) return setErr($t('od.pages.AbfuhrEinlesen.alteAntwortFehlt', { name: ohneAntwort.name }));
      const vorhanden = new Set(jetzt.services.map((s) => s.id));
      for (const [k, id] of ids.current) if (vorhanden.has(id)) ids.current.delete(k);
      // Die Feiertage zuerst ins Konto: Ohne sie hielte die App die neuen Tage später für von Hand verschoben
      let gewaehlt = feier;
      if (gebietNeu !== null && wann === 'arbeitstag') {
        gewaehlt = await data.feiertageAendern((x) => mitObjekten(x, objektIds, gebietNeu));
        setFeier(gewaehlt);
      }
      gesendet.current = true;
      const r = await planSpeichern({
        objektIds,
        zeilen,
        wann,
        gebiet: gebietNeu,
        feier: gewaehlt,
        services: jetzt.services,
        heute: tag,
        heuteGetan: jetzt.heuteGetan,
        beenden: new Set(fragen.filter((g) => beenden[g.key]).flatMap((g) => g.liste.map((s) => s.id))),
        neueId: (pid, k) => {
          const key = `${pid}|${k}`;
          const id = ids.current.get(key) ?? crypto.randomUUID();
          ids.current.set(key, id);
          return id;
        },
        antworten: dieselbe,
        data,
        fortschritt: (n) => setBusy({ n, m: objektIds.length }),
      });
      if (r.fertig.length) rausstellenMerken(wann);
      // Hängt eine Tonne an einem Kalender-Link, gilt „Wann rausstellen?“ von hier auch für ihre neuen Termine
      await data.rausstellenNachziehen(r.geaendert, wann);
      const alle = new Set([...fertig, ...r.fertig]);
      setFertig(alle);
      if (!r.offen.length) {
        if (alle.size > 1 || !propertyId) return setOffen('fertig');
        onSaved();
        return onClose();
      }
      // weiter geht es mit dem, was noch fehlt
      setWahl(new Set(r.offen));
      setAbbruch(r);
      const danach = await data.listServices().catch(() => null);
      if (danach) setServices(danach);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const freieTonnen = tonnen().filter(([art]) => !zeilen.some((z) => z.art === art));

  return (
    <Modal title={$t('od.pages.AbfuhrEinlesen.abfuhrkalenderEinlesen')} onClose={schliessen} dirty={offen === 'plan' && !busy}>
      <input
        ref={dateiRef}
        type="file"
        accept=".ics,.ical,.ifb,.icalendar,text/calendar"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void lesen(f);
        }}
      />
      {offen === 'start' && (
        <>
          <p style={{ marginTop: 0 }}>{$t('od.pages.AbfuhrEinlesen.woher')}</p>
          {err && <div className="error-box" role="alert">{err}</div>}
          <button type="button" className="btn" onClick={() => dateiRef.current?.click()}>
            {$t('od.pages.AbfuhrEinlesen.dateiAuswaehlen')}
          </button>
          <p className="muted small" style={{ marginTop: 18, marginBottom: 6 }}>
            {$t('od.pages.AbfuhrEinlesen.ohneDatei')}
          </p>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              setErr(null);
              setOffen('plan');
            }}
          >
            {$t('od.pages.AbfuhrEinlesen.tageSelbstAuswaehlen')}
          </button>
          {feiertageDa && tonnenDa.length > 0 && (
            <div className="od-feiertage od-feiertage-alle">
              <FeiertagFeld gebiete={[feier.g ?? '']} land={land} disabled={laeuft} onChange={(g) => void vorgabeWaehlen(g)} />
              <div className="od-hinweis">{$t('od.pages.Feiertage.vorgabe')}</div>
              {Object.keys(feier.o).map((g) => {
                const dort = namen(objekte.filter((p) => gebietFuer(feier, p.id) === g).map((p) => p.id));
                return dort && g !== feier.g ? (
                  <div key={g} className="od-hinweis">
                    {gebietText(g)}: {dort}
                  </div>
                ) : null;
              })}
              {meldung && (
                <div className="info-box od-andere-tage" role="status">
                  {meldung}
                </div>
              )}
              {offeneTermine.length > 0 && (
                <div className="info-box od-andere-tage">
                  <p>{$t('od.pages.Feiertage.offen', { n: offeneTermine.reduce((n, f) => n + f.tage.length, 0) })}</p>
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={laeuft}
                    onClick={() => {
                      setErr(null);
                      setMeldung(null);
                      setFragen(offeneTermine);
                      setOffen('anpassen');
                    }}
                  >
                    {$t('od.pages.Feiertage.ansehen')}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {offen === 'anpassen' && (
        <>
          <TermineAnpassen fragen={fragen} objekte={objekte} busy={laeuft} onFertig={(ja) => void anpassen(ja)} />
          {err && <div className="error-box" role="alert">{err}</div>}
        </>
      )}
      {offen === 'fertig' && (
        <div role="status">
          <h3 style={{ marginTop: 0 }}>{$t('od.pages.AbfuhrEinlesen.fertigTitel')}</h3>
          <p>{$t('od.pages.AbfuhrEinlesen.objekteFertig', { namen: namen(fertig) })}</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={schliessen}>
              {$t('rahmen.components.form.schliessen')}
            </button>
          </div>
        </div>
      )}
      {offen === 'plan' && (
        <>
          {erg && erg.nichtGelesen.length > 0 && (
            <div className="info-box">{$t('od.pages.AbfuhrEinlesen.nichtGelesen', { titel: [...new Set(erg.nichtGelesen)].slice(0, 8).join(', ') })}</div>
          )}
          {erg && erg.mehrfach.length > 0 && (
            <div className="info-box">
              {$t('od.pages.AbfuhrEinlesen.mehrfach', { namen: erg.gruppen.filter((g) => erg.mehrfach.includes(g.art) && g.vorschlag).map((g) => g.name).join(', ') })}
            </div>
          )}
          {erg && erg.abendStunde !== null && (
            <div className="field">
              {$t('od.pages.AbfuhrEinlesen.abendFrage', { zeit: `${erg.abendStunde}:00` })}
              <JaNein ja={$t('od.pages.AbfuhrEinlesen.abendJa')} nein={$t('od.pages.AbfuhrEinlesen.abendNein')} wert={amVorabend ?? undefined} onChange={vorabend} />
            </div>
          )}
          <div className="field od-abfuhr-titel">{$t('od.pages.AbfuhrEinlesen.wasRausstellen')}</div>
          <div className="od-abfuhr">
            {zeilen.map((z) => {
              const abstand = ueblicherAbstand(z.tage);
              const erste = z.tage[0];
              const raus = erste && rausstellTag(erste, regelHier);
              const auf = kalender === z.schluessel;
              return (
                <div key={z.schluessel} className={`od-abfuhr-zeile${z.an ? ' on' : ''}`}>
                  <input type="checkbox" checked={z.an} onChange={(e) => aendern(z.schluessel, { an: e.target.checked })} aria-label={z.name} />
                  <div>
                    <input value={z.name} maxLength={80} disabled={!z.an} onChange={(e) => aendern(z.schluessel, { name: e.target.value })} aria-label={$t('od.pages.PropertyDetail.leistung2')} />
                    <div className="muted small">
                      {erste
                        ? [
                            $t('od.pages.AbfuhrEinlesen.termine', { n: z.tage.length }),
                            ...(abstand ? [$t('od.pages.AbfuhrEinlesen.meistAlle', { n: abstand })] : []),
                          ].join(' · ')
                        : $t('od.pages.AbfuhrEinlesen.keineTage')}
                    </div>
                    {erste && (
                      <div className="muted small">
                        {[
                          $t('od.pages.AbfuhrEinlesen.naechste', { tag: mitTag(erste) }),
                          ...(raus < erste && raus >= heute ? [$t('od.pages.AbfuhrEinlesen.raus', { tag: mitTag(raus) })] : []),
                          ...(z.tage.length > 1 ? [$t('od.pages.AbfuhrEinlesen.letzte', { tag: mitTag(z.tage[z.tage.length - 1]) })] : []),
                        ].join(' · ')}
                      </div>
                    )}
                    {z.an && (
                      <button type="button" className="btn ghost small od-abfuhr-tage" aria-expanded={auf} onClick={() => setKalender(auf ? null : z.schluessel)}>
                        {$t('od.pages.AbfuhrEinlesen.tageAendern')}
                      </button>
                    )}
                  </div>
                  {z.an && auf && (
                    <div className="od-abfuhr-kalender">
                      <TerminKalender tage={z.tage} fest={KEINE} heute={heute} onChange={(tage) => aendern(z.schluessel, { tage })} />
                    </div>
                  )}
                </div>
              );
            })}
            <div className="od-chips" style={{ marginTop: 0 }}>
              {freieTonnen.map(([art, name]) => (
                <button key={art} type="button" className="od-chip" onClick={() => dazunehmen(art, name)}>
                  + {name}
                </button>
              ))}
              <button type="button" className="od-chip" onClick={() => dazunehmen('sonst', '')}>
                + {$t('od.pages.AbfuhrEinlesen.eigenerName')}
              </button>
            </div>
          </div>
          <WannWahl
            titel={$t('od.pages.AbfuhrEinlesen.wannRausstellen')}
            amTag={$t('od.pages.TerminKalender.amAbfuhrtag')}
            hinweis={$t(wann !== 'arbeitstag' || !feiertageDa ? 'od.pages.AbfuhrEinlesen.arbeitstage' : gebieteHier.some(Boolean) ? 'od.pages.Feiertage.hinweis' : 'od.pages.Feiertage.hinweisNur')}
            tonnen
            wert={wann}
            feiertage={
              feiertageDa && (
                <>
                  <FeiertagFeld gebiete={gebieteHier} land={land} disabled={!!busy} onChange={setGebietNeu} />
                  {gebietNeu !== null && gebietNeu !== feier.g && (
                    <div className="od-hinweis">{feier.g === null ? $t('od.pages.Feiertage.vorgabe') : $t('od.pages.Feiertage.nurGewaehlte', { gebiet: gebietText(feier.g) })}</div>
                  )}
                </>
              )
            }
            onChange={setWann}
          />
          {objekte.length > 1 && <ObjektWahl objekte={objekte} zuerst={propertyId} wahl={wahl} disabled={!!busy} onChange={setWahl} />}
          {gleiche.fragen.map((f) => (
            <div key={f.key} className="field">
              {f.objekte.length > 1 ? $t('od.pages.AbfuhrEinlesen.gleicheFrageMehrere', { da: f.da, neu: f.neu, n: f.objekte.length }) : $t('od.pages.AbfuhrEinlesen.gleicheFrage', { da: f.da, neu: f.neu })}
              {wahl.size > 1 && <div className="od-hinweis">{namen(f.objekte)}</div>}
              <JaNein ja={$t('od.pages.AbfuhrEinlesen.gleicheJa')} nein={$t('od.pages.AbfuhrEinlesen.alteNein')} wert={f.antwort} onChange={(v) => setDieselbe((x) => ({ ...x, [f.key]: v }))} />
            </div>
          ))}
          {gleiche.bekommen.length > 0 && <div className="small od-abfuhr-da">{$t('od.pages.AbfuhrEinlesen.laeuftSchon', { namen: gleiche.bekommen.join(', ') })}</div>}
          {anders.tonnen.length > 0 && (
            <div className="info-box od-andere-tage" role="status">
              {anders.tonnen.map((a) => (
                <p key={a.name}>{$t('od.pages.AbfuhrEinlesen.andereTage', { name: a.name, n: a.n, abfuhr: mitTag(a.abfuhr), bisher: mitTag(a.bisher), jetzt: mitTag(a.jetzt) })}</p>
              ))}
              {anders.bleibt && (
                <p>
                  {anders.bleibt.gebiet === gebietNeu
                    ? $t('od.pages.AbfuhrEinlesen.wieBisher', { regel: wannText(anders.bleibt.wann) })
                    : $t('od.pages.Feiertage.wieBisher', { gebiet: gebietText(anders.bleibt.gebiet ?? '') })}
                </p>
              )}
            </div>
          )}
          {alte.map((g) => (
            <div key={g.key} className="field">
              {g.liste.length > 1 ? $t('od.pages.AbfuhrEinlesen.alteFrageMehrere', { name: g.name, turnus: g.turnus, n: g.liste.length }) : $t('od.pages.AbfuhrEinlesen.alteFrage', { name: g.name, turnus: g.turnus })}
              {wahl.size > 1 && <div className="od-hinweis">{namen(g.liste.map((s) => s.property_id))}</div>}
              {!g.nachBedarf && erster && erster > addDays(heute, 7) && <div className="od-hinweis">{$t('od.pages.AbfuhrEinlesen.luecke', { tag: mitTag(erster) })}</div>}
              <JaNein ja={$t('od.pages.AbfuhrEinlesen.alteJa')} nein={$t('od.pages.AbfuhrEinlesen.alteNein')} wert={beenden[g.key]} onChange={(v) => setBeenden((b) => ({ ...b, [g.key]: v }))} />
            </div>
          ))}
          {err && <div className="error-box" role="alert">{err}</div>}
          {abbruch && !busy && (
            <div className="error-box" role="alert">
              {abbruch.grund && <div>{abbruch.grund}</div>}
              {$t('od.pages.AbfuhrEinlesen.teilweise', { n: fertig.size, m: fertig.size + abbruch.offen.length })}
              {fertig.size > 0 && <div>{$t('od.pages.AbfuhrEinlesen.objekteFertig', { namen: namen(fertig) })}</div>}
              <div>{$t('od.pages.AbfuhrEinlesen.objekteOffen', { namen: namen(abbruch.offen) })}</div>
            </div>
          )}
          {busy && busy.m > 1 && (
            <div className="wd-imp-progress" role="status">
              <div className="wd-imp-bar">
                <span style={{ width: `${Math.round((busy.n / busy.m) * 100)}%` }} />
              </div>
              <span className="small">
                {busy.n} / {busy.m}
              </span>
            </div>
          )}
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn ghost" disabled={!!busy} onClick={() => dateiRef.current?.click()}>
              {erg ? $t('od.pages.AbfuhrEinlesen.andereDatei') : $t('od.pages.AbfuhrEinlesen.dateiAuswaehlen')}
            </button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void speichern()}>
              {busy ? $t('od.pages.PropertyDetail.speichern2') : $t('od.pages.AbfuhrEinlesen.uebernehmen')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
