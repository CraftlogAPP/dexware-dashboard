// Erster Start ohne Betrieb — wie das Onboarding der App (mobile/src/screens/OnboardingScreen.tsx):
// „Eigener Betrieb“ (RPC create_org_with_owner, optional Empfehlungs-Code) oder „Ich wurde eingeladen“ (RPC redeem_invite).
// Damit lässt sich WinterDex auch ganz ohne Android-Gerät einrichten (Übergang fürs iPhone, 19.11.2026).
// Danach EIN kurzer Schritt „Wetter-Guide & Mitteilungen“ (Vertrag v2, F; wie der Schritt im Onboarding der App): was
// „Heute Nacht“ zeigt, die Glocke oben rechts, Mitteilungen aufs Handy (eingestellt wird in der App, G8). Wer ihn gesehen
// hat, bekommt den Hinweis „Neu: Heute Nacht und Mitteilungen“ für Bestandsnutzer nicht (Merker neuHinweisMerken).
// Länder (17.12.2026): deutsche Oberfläche wie bisher DE/AT/CH; sonst alle Länder der App, Berichtssprache/Zeitzone wie die
// App, ohne Wetter-Dienste kein Schritt „Wetter-Guide & Mitteilungen“ (onboardingLaender.tsx).
// Wie der Erststart der App ab 1.1.8 (22.12.2026): Name aus dem Google-Konto vorgeschlagen, Knopf sagt „Betrieb anlegen“,
// Adresse und Empfehlungs-Code zugeklappt darunter. Jedes dritte neue Google-Konto kam am leeren Pflichtfeld nicht vorbei.
import { useRef, useState } from 'react';
import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { fetchOrgContext } from '../lib/orgApi';
import { dutyHinweis } from './types';
import { landAuswahlWeb, landAuswahlWeitereWeb, landNameWeb, landVorwahl, nachDemAnlegen } from './onboardingLaender';
import { OhneWetterSchritt } from './OhneWetterSchritt';
import { ErklaerListe } from './MitteilungsCenter';
import { neuHinweisMerken, PRO_HINWEIS } from './mitteilungenDaten';
import { faehigFuer } from './wetterFaehig';
import { namensVorschlag } from './namensVorschlag';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

type Land = 'DE' | 'AT' | 'CH';
const LANDS: Land[] = ['DE', 'AT', 'CH'];
const istLand = (l: string): l is Land => (LANDS as string[]).includes(l);

const DUTY_HINTS: Record<Land, string> = {
  get DE() { return $t('wd.Onboarding.deutschlandVerkehrssicherungspfl'); },
  get AT() { return $t('wd.Onboarding.oesterreich93StvoGehsteige'); },
  get CH() { return $t('wd.Onboarding.schweizWerkeigentuemerhaftungArt'); },
};

function netText(m: string): string | null {
  return /failed to fetch|load failed|networkerror|fetch failed|timeout/i.test(m)
    ? $t('wd.Onboarding.keineVerbindungZumServer')
    : null;
}

function referralErrorText(m: string): string {
  if (/could not find the function|does not exist|PGRST202/i.test(m)) return $t('wd.Onboarding.dasEmpfehlungsprogrammStartetIn');
  if (/invalid referral code/i.test(m)) return $t('wd.Onboarding.diesenEmpfehlungsCodeGibt');
  if (/own referral code/i.test(m)) return $t('wd.Onboarding.dasIstDeinEigener');
  if (/already referred/i.test(m)) return $t('wd.Onboarding.fuerDeinenBetriebWurde');
  if (/already paid/i.test(m)) return $t('wd.Onboarding.einEmpfehlungsCodeLaesst');
  if (/referral check unavailable/i.test(m)) return $t('wd.Onboarding.derCodeKonnteGerade');
  return netText(m) ?? m;
}

export function Onboarding() {
  const { client, session } = useAppAuth();
  const org = useOrg();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [vorschlag] = useState(() => namensVorschlag(session?.user.user_metadata));
  const [name, setName] = useState(vorschlag);
  const [vorwahl] = useState(() => landVorwahl(LANDS));
  const [land, setLand] = useState<string>(vorwahl ?? LANDS[0]);
  const [address, setAddress] = useState('');
  const [refCode, setRefCode] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Betrieb steht, nur der Empfehlungs-Code ging nicht: Hinweis zeigen, dann weiter
  const [refNote, setRefNote] = useState<string | null>(null);
  // angelegt bzw. beigetreten → Schritt „Wetter-Guide & Mitteilungen“, erst danach ins Dashboard (org.reload)
  const [fertig, setFertig] = useState<'inhaber' | 'team' | null>(null);
  const running = useRef(false);
  const uid = session?.user.id ?? null;
  // deutsche Oberfläche (19.12.2026): weitere Länder erst nach „Anderes Land …“ (z. B. Italien für Südtirol)
  const weitere = landAuswahlWeitereWeb();
  const [weitereOffen, setWeitereOffen] = useState(false);
  const zeigeWeitere = weitereOffen || weitere.includes(land);
  // andere Sprachen: steht das Land schon fest, nur dieses zeigen — gut 20 Länder schoben den Knopf aus dem Bild (wie die App)
  const nurVorwahl = weitere.length === 0 && !weitereOffen && !!vorwahl;
  const auswahl = nurVorwahl ? [vorwahl] : zeigeWeitere ? [...landAuswahlWeb(LANDS), ...weitere] : landAuswahlWeb(LANDS);
  const gewaehlt = auswahl.includes(land) ? land : auswahl[0];

  const geschafft = (wie: 'inhaber' | 'team') => {
    neuHinweisMerken(uid);
    setFertig(wie);
  };

  const create = async () => {
    if (running.current) return;
    if (!name.trim()) return setError($t('wd.Onboarding.bitteDenBetriebsnamenEingeben'));
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      // Doppeltipp bzw. „Antwort kam nicht an, aber angelegt“: vorher frisch fragen, ob es den Betrieb schon gibt —
      // sonst entstünde ein zweiter Betrieb (wie in der App).
      if (await fetchOrgContext(client)) return org.reload();
      const { data: neu, error: e } = await client.rpc('create_org_with_owner', { p_name: name.trim(), p_land: gewaehlt, p_address: address.trim() });
      if (e) throw new Error(e.message);
      await nachDemAnlegen(client, neu, gewaehlt);
      const entered = refCode.toUpperCase().replace(/\s+/g, '');
      if (entered) {
        const { error: re } = await client.rpc('redeem_referral', { p_code: entered });
        if (re) {
          setRefNote($t('wd.Onboarding.deinBetriebIstAngelegt', { referralErrorText: referralErrorText(re.message) }));
        }
      }
      geschafft('inhaber');
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(netText(m) ?? $t('wd.Onboarding.betriebKonnteNichtAngelegt', { m }));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const join = async () => {
    if (running.current) return;
    if (!code.trim()) return setError($t('wd.Onboarding.bitteDenEinladungscodeEingeben'));
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await client.rpc('redeem_invite', { p_code: code.trim() });
      // Erster Tipp kam am Server an, nur die Antwort ging verloren → man ist schon drin (wie ein Erfolg behandeln).
      if (e && !/already member of an org/i.test(e.message)) throw new Error(e.message);
      // Betrieb außerhalb DE/AT/CH (wetterFaehig.ts wie die App): kein Schritt „Wetter-Guide & Mitteilungen“ (er erklärt die
      // Glätte-Frühwarnung) — gleich weiter.
      // Land unbekannt (nicht ladbar): deutsche Oberfläche wie bisher, andere Sprachen ohne Wetter-Versprechen.
      const beigetreten = await fetchOrgContext(client).catch(() => null);
      if (!faehigFuer(beigetreten?.org.land ?? null).glaetteWeckung) {
        neuHinweisMerken(uid);
        return org.reload();
      }
      geschafft('team');
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(
        /invalid or expired/i.test(m)
          ? $t('wd.Onboarding.derCodeIstUngueltig')
          : /team full/i.test(m)
            ? $t('wd.Onboarding.dasTeamIstVoll')
            : /removed from team/i.test(m)
              ? $t('wd.Onboarding.duWurdestAusDiesem')
              : /team needs pro/i.test(m)
                ? $t('wd.Onboarding.dieserBetriebHatGerade')
                : (netText(m) ?? $t('wd.Onboarding.beitrittFehlgeschlagen', { m })),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // Neuer Betrieb ohne Glätte-Frühwarnung (wetterFaehig.ts wie die App): kein Schritt „Wetter-Guide & Mitteilungen“
  if (fertig === 'inhaber' && !faehigFuer(gewaehlt).glaetteWeckung) return <OhneWetterSchritt refNote={refNote} onWeiter={org.reload} />;
  if (fertig) return <WetterGuideSchritt inhaber={fertig === 'inhaber'} refNote={refNote} onWeiter={org.reload} />;

  return (
    <div className="page ez wd-erststart" style={{ margin: "0 auto", paddingTop: 24 }}>
      <h1>{$t('wd.Onboarding.willkommenBeiWinterdex')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.Onboarding.angemeldetAls')}{session?.user.email ?? $t('wd.Onboarding.deinKonto')}{$t('wd.Onboarding.nochEinSchrittBetrieb')}
      </p>
      <div className="ez-chips" role="group" aria-label={$t('wd.Onboarding.art')} style={{ margin: '16px 0' }}>
        <button type="button" className={`ez-chip${mode === 'create' ? ' on' : ''}`} aria-pressed={mode === 'create'} onClick={() => { setMode('create'); setError(null); }}>
          {$t('wd.Onboarding.eigenerBetrieb')}
        </button>
        <button type="button" className={`ez-chip${mode === 'join' ? ' on' : ''}`} aria-pressed={mode === 'join'} onClick={() => { setMode('join'); setError(null); }}>
          {$t('wd.Onboarding.ichWurdeEingeladen')}
        </button>
      </div>

      {mode === 'create' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <p className="muted small">{vorschlag ? $t('wd.Onboarding.nameVorschlag') : $t('wd.Onboarding.einmaligEinrichtenDeinTeam')}</p>
          <label className="field">
            {$t('wd.Onboarding.betriebsname')}
            <input
              value={name}
              maxLength={120}
              autoComplete="organization"
              placeholder={$t('wd.Onboarding.zBHausmeisterserviceMuster')}
              // unveränderter Vorschlag: das erste Tippen ersetzt ihn ganz
              onFocus={(e) => { if (vorschlag && name === vorschlag) e.target.select(); }}
              onChange={(e) => setName(e.target.value)}
            />
            <span className="field-hint">{$t('wd.Onboarding.nameHinweis')}</span>
          </label>
          <div className="field" style={{ marginBottom: 6 }}>{$t('wd.Onboarding.land')}</div>
          <div className="ez-chips" role="group" aria-label={$t('wd.Onboarding.land')}>
            {auswahl.map((l) => (
              <button key={l} type="button" className={`ez-chip${gewaehlt === l ? ' on' : ''}`} aria-pressed={gewaehlt === l} onClick={() => setLand(l)}>
                {landNameWeb(l)}
              </button>
            ))}
            {(nurVorwahl || (weitere.length > 0 && !zeigeWeitere)) && (
              <button type="button" className="ez-chip" onClick={() => setWeitereOffen(true)}>
                {$t('wd.Onboarding.anderesLand')}
              </button>
            )}
          </div>
          <p className="muted small">{istLand(gewaehlt) ? DUTY_HINTS[gewaehlt] : dutyHinweis(gewaehlt)}</p>
          {error && <div className="error-box">{error}</div>}
          <button className="btn ez-save" disabled={busy}>
            {busy ? $t('wd.Onboarding.wirdAngelegt') : $t('wd.Onboarding.betriebAnlegen')}
          </button>
          <details className="wd-weitere">
            <summary>{$t('wd.Onboarding.weitereAngaben')}</summary>
            <label className="field">
              {$t('wd.Onboarding.adresseOptional')}
              <input value={address} maxLength={200} autoComplete="street-address" placeholder={$t('wd.Onboarding.strasseNrPlzOrt')} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <label className="field">
              {$t('wd.Onboarding.empfehlungsCodeOptional')}
              <input value={refCode} maxLength={20} autoCapitalize="characters" autoComplete="off" placeholder="WD-EMPF-XXXXX" onChange={(e) => setRefCode(e.target.value)} />
            </label>
          </details>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <p className="muted small">
            {$t('wd.Onboarding.deinChefFindetDen')}
          </p>
          <label className="field">
            {$t('wd.Onboarding.einladungscode')}
            <input value={code} maxLength={40} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={$t('wd.Onboarding.codeVomChef')} onChange={(e) => setCode(e.target.value)} />
          </label>
          {error && <div className="error-box">{error}</div>}
          <button className="btn ez-save" disabled={busy}>
            {busy ? $t('wd.Onboarding.treteBei') : $t('wd.Onboarding.teamBeitreten')}
          </button>
        </form>
      )}
    </div>
  );
}

/**
 * Schritt „Wetter-Guide & Mitteilungen“ nach dem Anlegen bzw. Beitreten (rein, auch für die Vorschau). Kurz, ohne
 * Kauf-Druck: Inhaber lesen nur „Mitteilungen aufs Handy gibt es mit WinterDex Pro.“ Eingeschaltet wird in der App.
 * Den Schnee-Wecker nennt der Schritt nicht: ob er am Server freigegeben ist, steht hier noch nicht fest (nie etwas
 * versprechen, das man in der App nicht findet) — die App erklärt ihn in ihrem Onboarding samt Schalter.
 */
export function WetterGuideSchritt({ inhaber, refNote = null, onWeiter }: { inhaber: boolean; refNote?: string | null; onWeiter: () => void }) {
  return (
    <div className="page ez mt-schritt wd-erststart" style={{ margin: '0 auto', paddingTop: 24 }}>
      <h1>{$t('wd.Onboarding.wetterGuideMitteilungen')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {inhaber ? $t('wd.Onboarding.deinBetriebIstAngelegt2') : $t('wd.Onboarding.duBistDemTeam')}{$t('wd.Onboarding.nochKurzWoDu')}
      </p>
      {refNote && <div className="info-box">{$t('wd.Onboarding.empfehlungsCodeNichtEingetragen')}{refNote}</div>}
      <ErklaerListe />
      {inhaber && <p className="muted small">{PRO_HINWEIS}</p>}
      <button type="button" className="btn ez-big" onClick={onWeiter}>
        {$t('wd.Onboarding.weiterZumDashboard')}
      </button>
    </div>
  );
}
