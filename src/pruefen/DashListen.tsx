// Dashboard der 8 Prüf-Apps (LeiterDex … SpielDex): gemeinsame Bausteine für Übersicht, Orts-Liste, Standort-Seite,
// Prüfungs- und Mängelliste. Vorher stand jede Tabelle achtmal fast gleich in src/<app>/pages; die Orts-Liste zeigte ein
// grünes „aktiv“, auch wenn dort etwas überfällig war. Fälligkeit immer aus lib/pruefExport.ts → dueOverview (dieselbe
// Rechnung wie Excel-Prüfbuch und „Vor Ort“), Zählen, Reihenfolge und Suche in ortsStand.ts (tests/pruef-listen.test.mjs).
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fmtDate, fmtDateTime } from '../lib/format';
import { dueStatusText, type DueListRow, type DueOverview } from '../lib/pruefExport';
import { countWord, defectsPathOf, inspectionsPathOf, isSiteMode, siteFkOf, sitesPathOf, wordsOf, type PruefConfig } from './config';
import { fmtDay, type DueState } from './due';
import { altePruefungText } from './ohneEintrag';
import { ergebnisTeile, mangelSchild, ortPasst, ortsReihenfolge, ortsStaende, sucheTrifft, type MangelStand, type OrtFilter, type OrtStand, type OrtZeile } from './ortsStand';
import './dashListen.css';

/** Ab so vielen Orten: Suche und Filter */
const SUCHE_AB = 5;

interface OffenerMangel {
  id: string;
  title: string;
  severity: string;
  created_at: string;
}
const spalte = (zeile: object, name: string) => (zeile as Record<string, unknown>)[name];
const ortVon = (cfg: PruefConfig, m: object) => String(spalte(m, siteFkOf(cfg)) ?? '');
/** höchste Einstufung der App (Rot bzw. SpielDex: Gefahr) */
const hoechste = (cfg: PruefConfig) => cfg.severities[cfg.severities.length - 1];

// ---------------------------------------------------------------------------- Übersicht

/** Kachel, die in ihre Liste führt */
export function Kachel({ zu, name, wert, ton, children }: { zu: string; name: string; wert: number; ton?: 'rot' | 'gelb'; children: ReactNode }) {
  return (
    <Link to={zu} className={`kpi pruef-kachel${ton ? ` ${ton}` : ''}`}>
      <div className="kpi-label">{name}</div>
      <div className="kpi-value">{wert}</div>
      <div className="kpi-sub">{children}</div>
    </Link>
  );
}

/**
 * Kacheln der Übersicht: was zu tun ist zuerst und rot, sobald es mehr als 0 ist; jede führt in ihre Liste.
 * Leerer Betrieb: keine Reihe aus Nullen — dort führen die „Ersten Schritte“ weiter.
 */
export function PruefKacheln<U>({
  cfg,
  due,
  faelligText,
  offen,
  schwerRat,
  geprueft,
  tage,
  orte,
  extra,
}: {
  cfg: PruefConfig;
  due: DueOverview<U>;
  /** Unterzeile „von 30 aktiven Löschern“ samt „+ 2 bald fällig“ */
  faelligText: ReactNode;
  offen: readonly OffenerMangel[];
  /** was bei der höchsten Einstufung zu tun ist, z. B. „aussondern“ */
  schwerRat: string;
  geprueft: number;
  /** Zeitraum der Prüfungs-Kachel in Tagen */
  tage: number;
  orte: readonly OrtZeile[];
  /** eigene Kachel der App hinter „fällig“ (HebeDex: gesperrt, GurtDex: ablegereif) */
  extra?: { name: string; wert: number; text: string };
}) {
  const W = wordsOf(cfg);
  if (orte.length === 0 && geprueft === 0 && offen.length === 0) return null;
  const top = hoechste(cfg);
  const schwer = offen.filter((m) => m.severity === top?.id).length;
  const aktiv = orte.filter((o) => o.active).length;
  const nichtErfasst = due.rows.filter((r) => r.ohneEintrag).length;
  return (
    <div className="kpi-grid">
      <Kachel zu={sitesPathOf(cfg)} name={`${W.insp.one} fällig`} wert={due.due} ton={due.due > 0 ? 'rot' : undefined}>
        {faelligText}
      </Kachel>
      {extra && (
        <Kachel zu={sitesPathOf(cfg)} name={extra.name} wert={extra.wert} ton={extra.wert > 0 ? 'rot' : undefined}>
          {extra.text}
        </Kachel>
      )}
      <Kachel zu={defectsPathOf(cfg)} name={`Offene ${W.defect.many}`} wert={offen.length} ton={schwer > 0 ? 'rot' : offen.length + nichtErfasst > 0 ? 'gelb' : undefined}>
        {schwer > 0
          ? `davon ${schwer}× ${top?.short} — ${schwerRat}!`
          : nichtErfasst > 0
            ? `dazu ${nichtErfasst} nicht erfasst — neu prüfen`
            : offen.length > 0
              ? `keiner mit Stufe ${top?.short}`
              : 'alles behoben'}
      </Kachel>
      <Kachel zu={inspectionsPathOf(cfg)} name={`${W.insp.many} ${tage} Tage`} wert={geprueft}>
        ohne Stornos
      </Kachel>
      <Kachel zu={sitesPathOf(cfg)} name={`Aktive ${cfg.labels.site.many}`} wert={aktiv}>
        {orte.length} insgesamt
      </Kachel>
    </div>
  );
}

/** Übersicht: offene Mängel der höchsten Einstufung namentlich — vorher stand dort nur ihre Anzahl. */
export function DringendeMaengel({
  cfg,
  offen,
  orte,
  einheiten,
}: {
  cfg: PruefConfig;
  offen: readonly OffenerMangel[];
  orte: readonly { id: string; name: string }[];
  /** Name der betroffenen Einheit; fehlt bei Apps, deren Übersicht den Bestand nicht lädt */
  einheiten?: ReadonlyMap<string, string>;
}) {
  const W = wordsOf(cfg);
  const top = hoechste(cfg);
  // am längsten offen zuerst
  const liste = offen.filter((m) => m.severity === top?.id).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (liste.length === 0) return null;
  const orteName = new Map(orte.map((o) => [o.id, o.name]));
  return (
    <>
      <div className="section-head">
        <h2>Dringende {W.defect.many}</h2>
        <Link to={defectsPathOf(cfg)} className="small">
          Alle offenen {W.defect.many} →
        </Link>
      </div>
      <div className="table-wrap pruef-liste">
        <table>
          <thead>
            <tr>
              <th>{W.defect.one}</th>
              <th>{cfg.labels.site.one}</th>
              {einheiten && <th>{cfg.labels.unit.one}</th>}
              <th>Gemeldet</th>
              <th className="st">Einstufung</th>
            </tr>
          </thead>
          <tbody>
            {liste.slice(0, 5).map((m) => (
              <tr key={m.id}>
                <td className="wrap">{m.title}</td>
                <td className="wrap">
                  <Link to={`${sitesPathOf(cfg)}/${ortVon(cfg, m)}`}>{orteName.get(ortVon(cfg, m)) ?? '—'}</Link>
                </td>
                {einheiten && <td className="wrap muted">{einheiten.get(String(spalte(m, cfg.cols.unitFk) ?? '')) ?? '—'}</td>}
                <td className="muted">{fmtDate(m.created_at)}</td>
                <td>
                  <span className="badge red">{top?.short}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------- Orts-Liste

/**
 * Stand eines Orts in Abzeichen: „1 gesperrt“, „3 fällig“, „Mangel offen“, „2 bald fällig“ — grün „in Ordnung“ nur, wenn nichts
 * davon zutrifft. Bei einer Sperre steht „Mangel offen“ nicht noch einmal da, außer er wurde nie erfasst.
 */
export function OrtAbzeichen({
  cfg,
  aktiv,
  stand,
  zeile,
  mangel,
  inaktiv = 'stillgelegt',
}: {
  cfg: PruefConfig;
  aktiv: boolean;
  stand: OrtStand;
  /** offener Mangel irgendwo am Ort (dueOverview → mangel.ort) */
  mangel?: MangelStand;
  /** Orts-Modus: die Zeile des Orts selbst (eine Prüfung gilt für den ganzen Ort) */
  zeile?: Pick<DueListRow<unknown>, 'state' | 'stand' | 'neueEinheiten'>;
  inaktiv?: string;
}) {
  if (!aktiv) return <span className="badge">{inaktiv}</span>;
  const zeichen: { text: string; ton: 'red' | 'amber' }[] = [];
  const offen = (gesperrt: boolean) => {
    if (mangel && (!gesperrt || mangel.alt)) zeichen.push({ text: mangelSchild(cfg, mangel.stufe), ton: 'amber' });
  };
  if (isSiteMode(cfg)) {
    const st = zeile?.state ?? 'ok';
    const frist = () => dueStatusText({ state: st as DueState, daysLeft: zeile?.stand.daysLeft ?? null }, wordsOf(cfg).insp.one);
    if (st === 'blocked') zeichen.push({ text: 'gesperrt', ton: 'red' });
    if (st === 'overdue' || st === 'never') zeichen.push({ text: frist(), ton: 'red' });
    offen(st === 'blocked');
    if (cfg.neuSeit && zeile && zeile.neueEinheiten > 0) zeichen.push({ text: cfg.neuSeit.ort, ton: 'amber' });
    if (st === 'soon') zeichen.push({ text: frist(), ton: 'amber' });
  } else {
    const faellig = stand.ueberfaellig + stand.nie;
    if (stand.gesperrt > 0) zeichen.push({ text: `${stand.gesperrt} gesperrt`, ton: 'red' });
    if (faellig > 0) zeichen.push({ text: `${faellig} fällig`, ton: 'red' });
    offen(stand.gesperrt > 0);
    if (stand.bald > 0) zeichen.push({ text: `${stand.bald} bald fällig`, ton: 'amber' });
    if (zeichen.length === 0 && stand.stufe === null) return <span className="badge">keine {cfg.labels.unit.many}</span>;
  }
  if (zeichen.length === 0) return <span className="badge green">in Ordnung</span>;
  return (
    <span className="pruef-stand">
      {zeichen.map((z) => (
        <span key={z.text} className={`badge ${z.ton}`}>
          {z.text}
        </span>
      ))}
    </span>
  );
}

/** Liste der Orte: Dringendes zuerst, mit Prüfstand je Ort; ab fünf Orten Suche und Filter. */
export function OrtsTabelle<O extends OrtZeile, U>({
  cfg,
  due,
  orte,
  offen,
  letzte,
  bestand,
  betreiber = 'Betreiber',
  inaktiv,
  bearbeiten,
}: {
  cfg: PruefConfig;
  due: DueOverview<U>;
  orte: readonly O[];
  offen: readonly OffenerMangel[];
  /** Zeitpunkt der jüngsten gültigen Prüfung am Ort */
  letzte: (ortId: string) => string | undefined;
  /** Spalte „Löscher“: Einheiten in Betrieb je Ort; fehlt bei Apps, deren Liste den Bestand nicht lädt */
  bestand?: { kopf: string; anzahl: (ortId: string) => number };
  betreiber?: string;
  /** Wort für nicht mehr aktive Orte wie in der App („stillgelegt“, GerüstDex „abgeschlossen“) */
  inaktiv: string;
  /** Knopf „Bearbeiten“ (Inhaber und Verwalter) */
  bearbeiten?: (ort: O) => void;
}) {
  const [suche, setSuche] = useState('');
  const [gewaehlt, setFilter] = useState<OrtFilter>('alle');
  const W = wordsOf(cfg);
  const S = cfg.labels.site;
  const top = hoechste(cfg);
  const stand = ortsStaende(due.rows);
  const zeile = isSiteMode(cfg) ? new Map(due.rows.map((r) => [r.id, r])) : null;
  const jeOrt = new Map<string, { zahl: number; schwer: boolean }>();
  for (const m of offen) {
    const id = ortVon(cfg, m);
    const x = jeOrt.get(id) ?? { zahl: 0, schwer: false };
    jeOrt.set(id, { zahl: x.zahl + 1, schwer: x.schwer || m.severity === top?.id });
  }
  const passt = (o: O, f: OrtFilter) => ortPasst(f, stand(o.id), jeOrt.get(o.id)?.zahl ?? (due.mangel.ort.get(o.id)?.alt ? 1 : 0));
  const filter = (
    [
      ['alle', `Alle ${S.many}`],
      ['gesperrt', 'Gesperrt'],
      ['faellig', 'Fällig'],
      ['bald', 'Bald fällig'],
      ['maengel', `Offene ${W.defect.many}`],
    ] as [OrtFilter, string][]
  )
    .map(([id, text]) => ({ id, text, zahl: orte.filter((o) => passt(o, id)).length }))
    .filter((f) => f.id === 'alle' || f.zahl > 0);
  // ein Filter, den es nicht mehr gibt (z. B. alles nachgeholt), gilt nicht weiter
  const aktiv = filter.some((f) => f.id === gewaehlt) ? gewaehlt : 'alle';
  const zeigen = orte
    .filter((o) => passt(o, aktiv) && sucheTrifft(suche, o.name, o.address, o.operator_name))
    .sort(ortsReihenfolge(stand));

  return (
    <>
      {orte.length >= SUCHE_AB && (
        <div className="pruef-suche">
          <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder={`${S.one} suchen`} aria-label={`${S.one} suchen`} />
          {filter.length > 1 && (
            <div className="pruef-filter">
              {filter.map((f) => (
                <button key={f.id} type="button" className={`pruef-chip${f.id === aktiv ? ' an' : ''}`} aria-pressed={f.id === aktiv} onClick={() => setFilter(f.id)}>
                  {f.text} <span>{f.zahl}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {zeigen.length === 0 ? (
        <div className="card empty">Keine Treffer{suche.trim() ? ` für „${suche.trim()}“` : ''}.</div>
      ) : (
        <div className="table-wrap pruef-orte">
          <table>
            <thead>
              <tr>
                <th>{S.one}</th>
                <th>{betreiber}</th>
                {bestand && <th>{bestand.kopf}</th>}
                <th>Letzte {W.insp.one}</th>
                <th>Offene {W.defect.many}</th>
                <th className="st">Prüfstand</th>
                {bearbeiten && <th></th>}
              </tr>
            </thead>
            <tbody>
              {zeigen.map((o) => {
                const wann = letzte(o.id);
                const m = jeOrt.get(o.id);
                return (
                  <tr key={o.id}>
                    <td className="wrap">
                      <Link to={o.id}>{o.name}</Link>
                      {o.address && <div className="pruef-unter">{o.address}</div>}
                    </td>
                    <td className="wrap muted eng">{o.operator_name || '—'}</td>
                    {bestand && <td>{bestand.anzahl(o.id)}</td>}
                    <td>{wann ? fmtDateTime(wann) : '—'}</td>
                    <td>
                      {m ? (
                        <span className={`badge ${m.schwer ? 'red' : 'amber'}`}>
                          {m.zahl}
                          {m.schwer ? ` · ${top?.short}` : ''}
                        </span>
                      ) : due.mangel.ort.get(o.id)?.alt ? (
                        <span className="badge amber">nicht erfasst</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <OrtAbzeichen cfg={cfg} aktiv={o.active} stand={stand(o.id)} zeile={zeile?.get(o.id)} mangel={due.mangel.ort.get(o.id)} inaktiv={inaktiv} />
                    </td>
                    {bearbeiten && (
                      <td>
                        <button className="btn ghost small" onClick={() => bearbeiten(o)}>
                          Bearbeiten
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------- Standort-Seite

/** Karte „Prüfstand“ oben auf der Standort-Seite; im Orts-Modus mit dem Tag der nächsten Prüfung. */
export function PruefstandKarte<U>({ cfg, due, ort, inaktiv }: { cfg: PruefConfig; due: DueOverview<U>; ort: { id: string; active: boolean }; inaktiv?: string }) {
  const zeile = isSiteMode(cfg) ? due.rows.find((r) => r.id === ort.id) : undefined;
  const fristen = zeile
    ? [
        { name: due.mainShort, info: zeile.stand.main },
        ...(zeile.stand.second ? [{ name: due.secondShort ?? '', info: zeile.stand.second }] : []),
      ]
    : [];
  return (
    <div className="card">
      <div className="kpi-label">Prüfstand</div>
      <OrtAbzeichen cfg={cfg} aktiv={ort.active} stand={ortsStaende(due.rows)(ort.id)} zeile={zeile} mangel={due.mangel.ort.get(ort.id)} inaktiv={inaktiv} />
      {zeile?.ohneEintrag && <div className="pruef-unter">{altePruefungText(cfg)}</div>}
      {cfg.neuSeit && zeile && zeile.neueEinheiten > 0 && <div className="pruef-unter">{cfg.neuSeit.satz(zeile.neueEinheiten)}</div>}
      {fristen.map((f) => (
        <div key={f.name} className="pruef-unter">
          {f.name}: {f.info.dueAt ? `fällig am ${fmtDay(f.info.dueAt)}` : 'noch nie — jetzt fällig'}
        </div>
      ))}
    </div>
  );
}

/** Karte „Offene Mängel“ der Standort-Seite: die Zahl, sonst „keine“ — oder „nicht erfasst“, wenn die letzte Prüfung einen nannte. */
export function OffeneAnzahl({ zahl, mangel }: { zahl: number; mangel?: MangelStand }) {
  return <div>{zahl > 0 ? zahl : mangel?.alt ? 'nicht erfasst' : 'keine'}</div>;
}

/** Karte „Gemeldete Mängel“ einer einzelnen Prüfung: „keine“ nur, wenn auch kein Punkt auf „Mangel“ steht. */
export function GemeldeteAnzahl({ zahl, pruefung }: { zahl: number; pruefung: { canceled: boolean; checklist: Record<string, unknown> } }) {
  const nichtErfasst = !pruefung.canceled && Object.values(pruefung.checklist ?? {}).includes('defect');
  return <div>{zahl > 0 ? zahl : nichtErfasst ? 'nicht erfasst' : 'keine'}</div>;
}

/** Zelle „Nächste Prüfung“ einer Einheit; ohne Zeile (ausgesondert, Standort stillgelegt) nur ein Strich. */
export function NaechstePruefung({ zeile, warnung }: { zeile?: Pick<DueListRow<unknown>, 'stand'>; warnung?: { text: string; rot: boolean } }) {
  if (!zeile) return <span className="muted">—</span>;
  const { state, dueAt, daysLeft } = zeile.stand.main;
  return (
    <>
      {state === 'never' || !dueAt ? (
        <span className="badge red">noch nie geprüft</span>
      ) : state === 'ok' ? (
        <span className="muted">{fmtDay(dueAt)}</span>
      ) : (
        <span className={`badge ${state === 'soon' ? 'amber' : 'red'}`}>
          {state === 'soon' ? `fällig am ${fmtDay(dueAt)}` : daysLeft === 0 ? 'heute fällig' : `überfällig seit ${fmtDay(dueAt)}`}
        </span>
      )}
      {warnung && (
        // ganzer Satz (GurtDex: „Ablegereif seit …“) — bricht um statt die Tabelle zu verbreitern
        <div className="pruef-unter" style={{ color: warnung.rot ? 'var(--red)' : undefined }}>
          {warnung.text}
        </div>
      )}
    </>
  );
}

/**
 * Status einer Einheit, das Dringendste wie in der App: ausgesondert · gesperrt (offener Sperr-Vermerk) · offener Mangel ·
 * neu seit der letzten Prüfung (GerüstDex) · grün „in Betrieb“. Neben einem offenen Mangel steht nichts Grünes.
 */
export function EinheitStatus({
  cfg,
  weg,
  wegText,
  wegGrund,
  gesperrt,
  mangel,
  neu,
  ortOffen,
  betriebText = 'in Betrieb',
}: {
  cfg: PruefConfig;
  weg: boolean;
  wegText: string;
  /** Grund als Hinweis am Abzeichen (HebeDex) */
  wegGrund?: string;
  gesperrt: boolean;
  /** offener Mangel ohne Sperre (dueOverview → mangel.einheit) */
  mangel?: MangelStand;
  /** erst nach der letzten Prüfung des Orts angelegt (dueOverview → neu.einheiten) */
  neu?: boolean;
  /** Orts-Modus: Am Ort wurde ein Mangel nie erfasst. Welche Einheit er betrifft, weiß niemand, also ist keine grün. */
  ortOffen?: boolean;
  betriebText?: string;
}) {
  if (weg)
    return (
      <span className="badge" title={wegGrund}>
        {wegText}
      </span>
    );
  const satz = mangel?.alt ? <div className="pruef-unter pruef-grund">{altePruefungText(cfg)}</div> : null;
  if (gesperrt)
    return (
      <>
        <span className="badge red">gesperrt</span>
        {satz}
      </>
    );
  if (mangel)
    return (
      <>
        <span className="badge amber">{mangelSchild(cfg, mangel.stufe)}</span>
        {satz}
      </>
    );
  if (neu && cfg.neuSeit) return <span className="badge amber">{cfg.neuSeit.einheit}</span>;
  return <span className={ortOffen ? 'badge' : 'badge green'}>{betriebText}</span>;
}

/**
 * Einheiten bzw. Orte, die neu zu prüfen sind, obwohl ihre Frist noch läuft: Mangel der letzten Prüfung nie erfasst, GerüstDex
 * auch neue Gerüste. Ohne solche erscheint nichts. Auf der Mängel-Seite `nurMangel` und `zurueck="../"` (Weg zur Standort-Seite).
 */
export function NeuZuPruefen<U>({ cfg, due, nurMangel, zurueck = '' }: { cfg: PruefConfig; due: DueOverview<U>; nurMangel?: boolean; zurueck?: string }) {
  const [alle, setAlle] = useState(false);
  const liste = nurMangel ? due.neuZuPruefen.filter((r) => r.ohneEintrag) : due.neuZuPruefen;
  if (liste.length === 0) return null;
  const zeigen = alle ? liste : liste.slice(0, 8);
  return (
    <>
      <div className="section-head">
        <h2>Neu zu prüfen</h2>
      </div>
      <div className="table-wrap pruef-liste pruef-neu">
        <table>
          <thead>
            <tr>
              <th>{due.nameHeader}</th>
              <th>{due.placeHeader}</th>
              <th className="st">Grund</th>
            </tr>
          </thead>
          <tbody>
            {zeigen.map((r) => (
              <tr key={r.id}>
                <td className="wrap">
                  <Link to={`${zurueck}${due.sitesPath}/${r.siteId}`}>{r.name}</Link>
                </td>
                <td className="wrap muted">{r.place ?? '—'}</td>
                <td className="wrap">
                  {r.ohneEintrag && (
                    <>
                      <span className="badge amber">{mangelSchild(cfg, 'offen')}</span>
                      <div className="pruef-unter">{altePruefungText(cfg)}</div>
                    </>
                  )}
                  {!nurMangel && cfg.neuSeit && r.neueEinheiten > 0 && (
                    <>
                      <span className="badge amber">{cfg.neuSeit.ort}</span>
                      <div className="pruef-unter">{cfg.neuSeit.satz(r.neueEinheiten)}</div>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {liste.length > zeigen.length && (
        <p className="small">
          <button type="button" className="btn ghost small" onClick={() => setAlle(true)}>
            Alle {liste.length} zeigen
          </button>
        </p>
      )}
    </>
  );
}

/** Zwei zusammengehörige Angaben in einer Spalte, die zweite klein darunter; leere fallen weg. */
export function Doppelt({ oben, unten }: { oben?: string | null; unten?: string | null }) {
  const werte = [oben, unten].filter((x): x is string => !!x && x !== '—');
  return (
    <>
      {werte[0] ?? '—'}
      {werte[1] && <div className="pruef-unter">{werte[1]}</div>}
    </>
  );
}

// ---------------------------------------------------------------------------- Prüfungen

/** Ergebnis einer Prüfung: grün „in Ordnung“ oder gelb „Mängel“ mit den Punkten darunter; Storniertes bleibt grau. */
export function Ergebnis({ text, storniert }: { text: string; storniert: boolean }) {
  const { mangel, punkte } = ergebnisTeile(text);
  if (storniert) return <span className="muted">{text}</span>;
  if (!mangel) {
    return (
      <span className="badge green" title={text}>
        in Ordnung
      </span>
    );
  }
  return (
    <>
      <span className="badge amber">Mängel</span>
      <div className="pruef-unter">{punkte}</div>
    </>
  );
}

/** „12 Mängel“ über einer Liste */
export function Anzahl({ n, wort }: { n: number; wort: { one: string; many: string } }) {
  return <p className="muted small">{countWord(n, wort)}</p>;
}
