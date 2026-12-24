// Abschnitt „Wetterverlauf“ im Einsatz- und Fahrt-Detail (Wetter-Guide P3, Bauplan 5.5): Kurzsatz nach G13 groß, Kernsatz,
// amtliche Warnungen wörtlich, Zeitleiste (SVG wie im PDF), Vermerke grau, Archivvermerk mit Prüfcode + „Prüfcode prüfen“,
// eingeklappt „Werte anzeigen“ mit Stundenwerten, Quellen und Fußzeile. Nie eine Bewertung; Text nur vom Server.
// Ohne Beleg der Stand-Text („wird ermittelt“, „mit WinterDex Pro“ …) — nie leer; „aus“ → nichts. Der Pro-Hinweis steht NUR
// hier (Detailseite), nie in PDF oder Excel (standTextBericht).
// Nachfragen bei „wird ermittelt“: wetterNachladen.ts.
import { VerifyProof } from '../components/VerifyProof';
import { uhrzeit } from './heuteNachtDaten';
import {
  amtlicheSaetze,
  archivVermerk,
  belegFusszeile,
  belegVermerk,
  quellenTexte,
  standText,
  zeitleisteSvg,
  type Bezug,
  type WetterInfo,
} from './wetterBeleg';
import { masseZahl, usNiederschlag, usTemp } from '../lib/masse';
import { $t, $tj, usMasse } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const ART_TEXT: Record<string, string> = {
  get trocken() { return $t('wd.heuteNachtDaten.trocken'); },
  get regen() { return $t('wd.WetterZeitleiste.regen'); },
  get schnee() { return $t('wd.WetterZeitleiste.schnee'); },
  get schneeregen() { return $t('wd.WetterZeitleiste.schneeregen'); },
  get eisregen() { return $t('wd.WetterZeitleiste.gefrierenderRegen'); },
  get gefrierend() { return $t('wd.WetterZeitleiste.gefrierenderRegen'); },
};
const zahl = (n: number | null | undefined, e = '') => (typeof n === 'number' && Number.isFinite(n) ? `${masseZahl(n, 1).replace('-', '−')}${e}` : '—');

export function WetterVerlauf({
  info,
  bezug,
  tz,
  canceled = false,
  fehler = false,
  pruefen = true,
}: {
  info: WetterInfo | null | undefined;
  bezug: Bezug;
  tz: string;
  canceled?: boolean;
  /** Laden gestört (Netz) */
  fehler?: boolean;
  /** Knopf „Prüfcode prüfen“ (braucht die Anmeldung; Vorschau ohne) */
  pruefen?: boolean;
}) {
  if (fehler && !info) {
    return (
      <>
        <div className="section-head">
          <h2>{$t('wd.WetterZeitleiste.wetterverlauf')}</h2>
        </div>
        <div className="card wv">
          <p className="muted" style={{ margin: 0 }}>
            {$t('wd.WetterZeitleiste.wetterverlaufGeradeNichtAbrufbar')}
          </p>
        </div>
      </>
    );
  }
  if (!info || info.stand === 'aus') return null;
  const b = info.stand === 'da' ? info.beleg : null;
  const stand = b ? null : standText(info.stand, bezug);
  if (!b && !stand) return null;
  return (
    <>
      <div className="section-head">
        <h2>{$t('wd.WetterZeitleiste.wetterverlauf')}</h2>
      </div>
      <div className="card wv">
        {!b ? (
          <p className="muted" style={{ margin: 0 }} role="status">
            {stand}
          </p>
        ) : (
          <>
            <p className={`wv-kurz${canceled ? ' wv-storno' : ''}`}>{b.kurz}</p>
            <p className={canceled ? 'wv-storno' : ''}>{b.satz}</p>
            {amtlicheSaetze(b).map((a, i) => (
              <p key={i} className="small">
                {a}
              </p>
            ))}
            {/* eigenes, geprüftes SVG (Werte escaped, keine Fremd-Inhalte) — gleich wie im PDF */}
            <div className="wv-zeitleiste" dangerouslySetInnerHTML={{ __html: zeitleisteSvg(b, tz) }} />
            {belegVermerk(b) && <p className="small muted">{belegVermerk(b)}</p>}
            <p className="small muted">
              {$tj('wd.WetterZeitleiste.pruefcode', { archivVermerk: archivVermerk(b, tz, false) })}<span className="mono">{b.entry_hash.slice(0, 12)}</span>
            </p>
            {pruefen && <VerifyProof id={String(b.id)} hash={b.entry_hash} rpc="verify_wetter_beleg" />}
            <details className="wv-werte">
              <summary>{$t('wd.WetterZeitleiste.werteAnzeigen')}</summary>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('wd.WetterZeitleiste.stundeAb')}</th>
                      <th>{$t('wd.WetterZeitleiste.niederschlag')}</th>
                      <th>{$t('wd.WetterZeitleiste.art')}</th>
                      <th>{$t('wd.WetterZeitleiste.temperatur')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(b.fakten.stunden ?? []).map((s) => (
                      <tr key={s.von}>
                        <td>{uhrzeit(s.von * 1000, tz)}</td>
                        <td>{usMasse() && typeof s.mm === 'number' ? usNiederschlag(s.mm) : zahl(s.mm, ' mm')}</td>
                        <td>{s.art ? (ART_TEXT[s.art] ?? s.art) : '—'}</td>
                        <td>{usMasse() && typeof s.t === 'number' ? usTemp(s.t) : zahl(s.t, ' °C')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {quellenTexte([b]).map((q, i) => (
                <p key={i} className="small muted">
                  {q}
                </p>
              ))}
              <p className="small muted">{belegFusszeile(b)}</p>
            </details>
          </>
        )}
      </div>
    </>
  );
}
