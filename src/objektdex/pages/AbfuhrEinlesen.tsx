// ObjektDex — „Abfuhrkalender einlesen“ am Objekt: Kalenderdatei (.ics) des Entsorgers wählen, Abfälle ankreuzen, fertig.
// Die Datei bleibt im Browser; gespeichert werden nur die Tage. Ohne Datei führt der Weg zum Antippen der Tage.
import { useMemo, useRef, useState } from 'react';
import { Modal } from '../../components/form';
import { useOd } from '../context';
import { leseKalender, rausstellTag, ueblicherAbstand, type KalenderErgebnis, type Rausstellen } from '../abfuhrkalender';
import { abfuhrAuftraege, alteTonnenLeistungen, ersterRausstellTag, laufende, type AbfallZeile } from '../abfuhrPlan';
import { listeVon, wannVon } from '../festeTermine';
import { alsTurnus } from '../heute';
import { WannWahl } from '../TerminKalender';
import { addDays, cadenceText, formatDay, isoDow, todayBerlin, WEEKDAY_SHORT, type Day } from '../turnus';
import type { OdService } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';

/** größer ist kein Abfuhrkalender (die größten echten haben unter 1 MB) */
const MAX_BYTES = 5 * 1024 * 1024;

export function AbfuhrEinlesen({
  propertyId,
  services: anfangs,
  heuteGetan,
  onClose,
  onSaved,
  onOhneDatei,
}: {
  propertyId: string;
  /** alle Leistungen dieses Objekts */
  services: OdService[];
  /** Leistungen, die heute schon erledigt sind */
  heuteGetan: ReadonlySet<string>;
  onClose: () => void;
  onSaved: () => void;
  onOhneDatei: () => void;
}) {
  const { data } = useOd();
  const heute = todayBerlin();
  const [services, setServices] = useState(anfangs);
  const dateiRef = useRef<HTMLInputElement>(null);
  const ids = useRef(new Map<string, string>());
  const fertig = useRef(new Set<string>());
  const teilweise = useRef(false);
  const [erg, setErg] = useState<KalenderErgebnis | null>(null);
  const [zeilen, setZeilen] = useState<AbfallZeile[]>([]);
  const [wann, setWann] = useState<Rausstellen>(() => {
    const plan = services.find((s) => s.active && s.cadence === 'dates');
    return (plan && wannVon(listeVon(plan), heute)) ?? 'vortag';
  });
  const [amVorabend, setAmVorabend] = useState<boolean | null>(null);
  // Alte Leistung „Mülltonnen“ mit Wochentag: muss beantwortet werden — sonst wäre alles doppelt fällig, ohne dass es auffällt
  const alte = useMemo(() => alteTonnenLeistungen(propertyId, services, zeilen), [propertyId, services, zeilen]);
  const [beenden, setBeenden] = useState<Record<string, boolean>>({});
  // Der neue Kalender gilt oft erst ab Jänner: Wer die alte Leistung heute beendet, hat bis dahin eine Lücke
  const erster = useMemo(() => ersterRausstellTag(zeilen, wann, amVorabend === true, heute), [zeilen, wann, amVorabend, heute]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function lesen(datei: File | undefined) {
    if (!datei) return;
    setErr(null);
    setErg(null);
    if (datei.size > MAX_BYTES) return setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
    try {
      const e = leseKalender(new Uint8Array(await datei.arrayBuffer()), heute);
      if (!e.termine) return setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
      if (!e.gruppen.length) return setErr($t('od.pages.AbfuhrEinlesen.keineKuenftigen'));
      setAmVorabend(e.abendStunde === null ? false : null);
      setZeilen(e.gruppen.map((g) => ({ schluessel: g.name, art: g.art, tage: g.tage, von: g.von, bis: g.bis, an: g.vorschlag, name: g.name })));
      setErg(e);
    } catch {
      setErr($t('od.pages.AbfuhrEinlesen.keineKalenderdatei'));
    }
  }
  const aendern = (schluessel: string, patch: Partial<AbfallZeile>) => setZeilen((z) => z.map((x) => (x.schluessel === schluessel ? { ...x, ...patch } : x)));
  const abfuhr = (d: Day) => (amVorabend ? addDays(d, 1) : d);
  const mitTag = (d: Day) => `${WEEKDAY_SHORT[isoDow(d)]} ${formatDay(d)}`;

  /** nach einem Abbruch mittendrin: schon Gespeichertes auf der Seite zeigen */
  const schliessen = () => {
    if (teilweise.current) onSaved();
    onClose();
  };

  async function speichern() {
    setErr(null);
    const an = zeilen.filter((z) => z.an);
    if (!an.length) return setErr($t('od.pages.AbfuhrEinlesen.nichtsGewaehlt'));
    if (an.some((z) => !z.name.trim())) return setErr($t('od.pages.PropertyDetail.bitteEinenNamenEingeben'));
    if (amVorabend === null) return setErr($t('od.pages.AbfuhrEinlesen.abendAntwortFehlt'));
    const offen = alte.find((s) => beenden[s.id] === undefined);
    if (offen) return setErr($t('od.pages.AbfuhrEinlesen.alteAntwortFehlt', { name: offen.name }));
    const auftraege = abfuhrAuftraege({
      zeilen,
      wann,
      amVorabend,
      services,
      propertyId,
      heute,
      heuteGetan,
      neueId: (k) => ids.current.get(k) ?? (ids.current.set(k, crypto.randomUUID()), ids.current.get(k)!),
    });
    setBusy(true);
    try {
      // einzeln: „gibt es schon“ zählt bei einer Zeile als angelegt, und nach einem Abbruch geht es genau dort weiter
      for (const a of auftraege) {
        const id = a.art === 'neu' ? a.zeile.id : a.eingabe.id;
        if (fertig.current.has(id)) continue;
        if (a.art === 'neu') await data.createServices([a.zeile]);
        else await data.saveService(a.eingabe);
        fertig.current.add(id);
      }
      for (const s of alte) if (beenden[s.id]) await data.setServiceActive(s.id, false);
      onSaved();
      onClose();
    } catch (e) {
      const grund = e instanceof Error ? e.message : String(e);
      setErr(fertig.current.size ? `${$t('od.pages.AbfuhrEinlesen.teilweise', { n: fertig.current.size, m: auftraege.length })} ${grund}` : grund);
      if (fertig.current.size) teilweise.current = true;
      // frisch lesen, was es jetzt gibt: Der nächste Versuch (auch mit einer anderen Datei) ergänzt es dann, statt es noch einmal anzulegen
      try {
        setServices((await data.listServices()).filter((s) => s.property_id === propertyId));
        ids.current.clear();
        fertig.current.clear();
      } catch {
        // ohne Verbindung geht es mit den gemerkten Kennungen weiter
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={$t('od.pages.AbfuhrEinlesen.abfuhrkalenderEinlesen')} onClose={schliessen} dirty={!!erg}>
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
      {!erg ? (
        <>
          <p style={{ marginTop: 0 }}>{$t('od.pages.AbfuhrEinlesen.woher')}</p>
          {err && <div className="error-box">{err}</div>}
          <button type="button" className="btn" onClick={() => dateiRef.current?.click()}>
            {$t('od.pages.AbfuhrEinlesen.dateiAuswaehlen')}
          </button>
          <p className="muted small" style={{ marginTop: 18, marginBottom: 6 }}>
            {$t('od.pages.AbfuhrEinlesen.ohneDatei')}
          </p>
          <button type="button" className="btn ghost small" onClick={onOhneDatei}>
            {$t('od.pages.AbfuhrEinlesen.tageSelbstAuswaehlen')}
          </button>
        </>
      ) : (
        <>
          {erg.nichtGelesen.length > 0 && (
            <div className="info-box">{$t('od.pages.AbfuhrEinlesen.nichtGelesen', { titel: [...new Set(erg.nichtGelesen)].slice(0, 8).join(', ') })}</div>
          )}
          {erg.mehrfach.length > 0 && (
            <div className="info-box">
              {$t('od.pages.AbfuhrEinlesen.mehrfach', { namen: erg.gruppen.filter((g) => erg.mehrfach.includes(g.art) && g.vorschlag).map((g) => g.name).join(', ') })}
            </div>
          )}
          {erg.abendStunde !== null && (
            <div className="field">
              {$t('od.pages.AbfuhrEinlesen.abendFrage', { zeit: `${erg.abendStunde}:00` })}
              <div className="od-chips">
                {[true, false].map((v) => (
                  <button key={String(v)} type="button" aria-pressed={amVorabend === v} className={`od-chip ${amVorabend === v ? 'on' : ''}`} onClick={() => setAmVorabend(v)}>
                    {v ? $t('od.pages.AbfuhrEinlesen.abendJa') : $t('od.pages.AbfuhrEinlesen.abendNein')}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="od-abfuhr">
            {zeilen.map((z) => {
              const da = laufende(z.name, propertyId, services);
              const abstand = ueblicherAbstand(z.tage);
              const erste = abfuhr(z.tage[0]);
              const raus = rausstellTag(erste, wann);
              return (
                <div key={z.schluessel} className={`od-abfuhr-zeile${z.an ? ' on' : ''}`}>
                  <input type="checkbox" checked={z.an} onChange={(e) => aendern(z.schluessel, { an: e.target.checked })} aria-label={z.name} />
                  <div>
                    <input value={z.name} maxLength={80} disabled={!z.an} onChange={(e) => aendern(z.schluessel, { name: e.target.value })} aria-label={$t('od.pages.PropertyDetail.leistung2')} />
                    <div className="muted small">
                      {[
                        $t('od.pages.AbfuhrEinlesen.termine', { n: z.tage.length }),
                        ...(abstand ? [$t('od.pages.AbfuhrEinlesen.meistAlle', { n: abstand })] : []),
                        ...(z.tage.length > 1 ? [$t('od.pages.AbfuhrEinlesen.letzte', { tag: mitTag(abfuhr(z.tage[z.tage.length - 1])) })] : []),
                      ].join(' · ')}
                    </div>
                    <div className="muted small">
                      {[
                        $t('od.pages.AbfuhrEinlesen.naechste', { tag: mitTag(erste) }),
                        ...(raus < erste && raus >= heute ? [$t('od.pages.AbfuhrEinlesen.raus', { tag: mitTag(raus) })] : []),
                      ].join(' · ')}
                    </div>
                    {z.an && da && <div className="small od-abfuhr-da">{$t('od.pages.AbfuhrEinlesen.laeuftSchon', { turnus: cadenceText(alsTurnus(da)) })}</div>}
                  </div>
                </div>
              );
            })}
          </div>
          <WannWahl titel={$t('od.pages.AbfuhrEinlesen.wannRausstellen')} amTag={$t('od.pages.TerminKalender.amAbfuhrtag')} hinweis={$t('od.pages.AbfuhrEinlesen.arbeitstage')} wert={wann} onChange={setWann} />
          {alte.map((s) => (
            <div key={s.id} className="field">
              {$t('od.pages.AbfuhrEinlesen.alteFrage', { name: s.name, turnus: cadenceText(alsTurnus(s)) })}
              {s.cadence !== 'on_demand' && erster && erster > addDays(heute, 7) && <div className="od-hinweis">{$t('od.pages.AbfuhrEinlesen.luecke', { tag: mitTag(erster) })}</div>}
              <div className="od-chips">
                {[true, false].map((v) => (
                  <button key={String(v)} type="button" aria-pressed={beenden[s.id] === v} className={`od-chip ${beenden[s.id] === v ? 'on' : ''}`} onClick={() => setBeenden((b) => ({ ...b, [s.id]: v }))}>
                    {v ? $t('od.pages.AbfuhrEinlesen.alteJa') : $t('od.pages.AbfuhrEinlesen.alteNein')}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {err && <div className="error-box">{err}</div>}
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => dateiRef.current?.click()}>
              {$t('od.pages.AbfuhrEinlesen.andereDatei')}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void speichern()}>
              {busy ? $t('od.pages.PropertyDetail.speichern2') : $t('od.pages.AbfuhrEinlesen.uebernehmen')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
