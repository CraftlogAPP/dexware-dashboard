// Erster Start im Browser ohne Betrieb: je App GENAU der Server-Weg, den die Android-App beim ersten Start nimmt
// (Betrieb anlegen bzw. per Code beitreten) — samt Feldern und Wortlaut ihres Onboardings.
// Nur Daten und Server-Aufrufe, keine Oberfläche (die steht in components/WebOnboarding.tsx); die Datei importiert
// bewusst nur Typen, damit tests/web-onboarding.test.mjs sie direkt laden und gegen das echte Schema laufen lassen kann.
//
// Fundstellen in den App-Repos:
//   LeiterDex, FeuerDex, ToreDex, GurtDex, HebeDex, GerüstDex, RegalDex, SpielDex
//     mobile/src/screens/OnboardingScreen.tsx → mobile/src/data/supabaseRepository.ts
//     createOrg  = RPC create_org_with_owner(p_name, p_land, p_address)   (supabase/NACHTRAG-RUNDUMCHECK-2026-11-10.sql)
//     redeemInvite = RPC redeem_invite(p_code)                             (supabase/NACHTRAG-TEAMCODE-2026-11-14.sql)
//   PrüfDex   wie oben, aber create_org_with_owner(p_name, p_inspector_name, p_qualification, p_address) kennt kein Land:
//             Ein anderes Land als Deutschland kommt danach mit einem UPDATE an den Betrieb (wie createOrg der App)
//   KfzDex    src/screens/onboarding/CreateOrgScreen.tsx → src/lib/queries.ts
//     createOrg = RPC create_org_with_membership(p_name) · joinOrg = RPC join_org(p_invite_code)
//   SchutzDex src/screens/onboarding/CreateOrgScreen.tsx → src/lib/queries.ts
//     createOrg = direkter INSERT in org (owner_user_id, name, branche, land, mitarbeiter_anzahl) unter RLS;
//     die App kennt KEINEN Team-Beitritt (ein Konto = ein Betrieb) → hier auch keiner.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgContextData } from './orgApi';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export type OnbLand = 'DE' | 'AT' | 'CH';

export const ONB_LAND_LABELS: Record<OnbLand, string> = { get DE() { return $t('rahmen.lib.webOnboarding.deutschland'); }, get AT() { return $t('rahmen.lib.webOnboarding.oesterreich'); }, get CH() { return $t('rahmen.lib.webOnboarding.schweiz'); } };

export interface OnbField {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  /** Vorbelegung wie in der App */
  initial?: string;
  maxLength?: number;
  autoComplete?: string;
  /** Zifferntastatur */
  numeric?: boolean;
}

export interface OnbJoin {
  /** Erklärtext über dem Code-Feld */
  hint: string;
  label: string;
  placeholder: string;
  button: string;
  /** Mindestlänge des Codes (PrüfDex prüft 6 Zeichen vor dem Senden) */
  minLength?: number;
  run: (sb: SupabaseClient, code: string) => Promise<void>;
  /** Server-Meldung → verständlicher Text; null = Meldung unverändert zeigen */
  errorText: (message: string, appName: string) => string | null;
}

export interface OnbSpec {
  /** Beschriftung der beiden Wahl-Knöpfe [anlegen, beitreten] */
  modes: [string, string];
  /** Satz über dem Formular „Betrieb anlegen“ */
  intro: string;
  fields: OnbField[];
  /** Länderwahl (fehlt = die App fragt kein Land ab) */
  lands?: OnbLand[];
  landLabel?: string;
  landHint?: string;
  createButton: string;
  /** Antwort false: Der Betrieb steht, nur das Land ließ sich nicht speichern (kein Fehler, sonst legt ihn jemand zweimal an) */
  create: (sb: SupabaseClient, values: Record<string, string>, land: OnbLand) => Promise<boolean | void>;
  /** Nur wo „Betrieb anlegen“ am Server kein Land kennt (PrüfDex): Land am fertigen Betrieb speichern; true = steht dort */
  saveLand?: (sb: SupabaseClient, orgId: string, land: OnbLand) => Promise<boolean>;
  /** fehlt = die App hat keinen Team-Beitritt */
  join?: OnbJoin;
}

/**
 * „Betrieb anlegen“ im Formular. `da` ist, was die Betriebs-Abfrage gerade gefunden hat: Gibt es den Betrieb schon (die
 * Antwort des ersten Versuchs ging verloren), entsteht kein zweiter, nur ein noch leeres Land wird nachgetragen.
 * Antwort false: Der Betrieb steht, das Land fehlt noch.
 */
export async function betriebAnlegen(spec: OnbSpec, sb: SupabaseClient, da: OrgContextData | null, values: Record<string, string>, land: OnbLand): Promise<boolean> {
  if (!da) return (await spec.create(sb, values, land)) !== false;
  if (!spec.saveLand || da.org.land || da.role !== 'owner') return true;
  return spec.saveLand(sb, da.org.id, land);
}

async function rpcAntwort(sb: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

async function rpc(sb: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<void> {
  await rpcAntwort(sb, fn, args);
}

const text = (v: Record<string, string>, key: string) => (v[key] ?? '').trim();

// ---------------------------------------------------------------- Prüf-Apps mit gleichem Mandanten-Modell
const redeemInvite = async (sb: SupabaseClient, code: string): Promise<void> => {
  const { error } = await sb.rpc('redeem_invite', { p_code: code.trim().toUpperCase() });
  // Erster Tipp kam am Server an, nur die Antwort ging verloren → man ist schon drin (die App wertet das als Erfolg).
  if (error && !/already member of an org/i.test(error.message)) throw new Error(error.message);
};

const inviteErrorText =
  (who: string, where: string, askFor: string) =>
  (m: string, appName: string): string | null =>
    /invalid or expired|not found/i.test(m)
      ? $t('rahmen.lib.webOnboarding.derCodeIstUngueltig', { askFor })
      : /team full/i.test(m)
        ? $t('rahmen.lib.webOnboarding.dasTeamIstVoll', { who, appName, where })
        : /removed from team/i.test(m)
          ? $t('rahmen.lib.webOnboarding.duWurdestAusDiesem', { who })
          : null;

interface StandardInput {
  /** Kürzel der Team-Codes, z. B. LD */
  prefix: string;
  /** „Prüfungen“, „Inspektionen“, „Kontrollen“ */
  docs: string;
  namePlaceholder: string;
  landHint: string;
  lands?: OnbLand[];
}

function standard(i: StandardInput): OnbSpec {
  return {
    modes: [$t('rahmen.lib.webOnboarding.eigenerBetrieb'), $t('rahmen.lib.webOnboarding.ichWurdeEingeladen')],
    intro: $t('rahmen.lib.webOnboarding.einmaligEinrichtenDeinTeam', { docs: i.docs }),
    fields: [
      { key: 'name', label: $t('rahmen.lib.webOnboarding.betriebsname'), placeholder: i.namePlaceholder, required: true, maxLength: 120, autoComplete: 'organization' },
      { key: 'address', label: $t('rahmen.lib.webOnboarding.adresseOptional'), placeholder: $t('rahmen.lib.webOnboarding.strasseNrPlzOrt'), maxLength: 200, autoComplete: 'street-address' },
    ],
    lands: i.lands ?? ['DE', 'AT', 'CH'],
    landLabel: $t('rahmen.lib.webOnboarding.inWelchemLandArbeitest'),
    landHint: i.landHint,
    createButton: $t('rahmen.lib.webOnboarding.loslegen'),
    create: (sb, v, land) => rpc(sb, 'create_org_with_owner', { p_name: text(v, 'name'), p_land: land, p_address: text(v, 'address') }),
    join: {
      hint: $t('rahmen.lib.webOnboarding.deinChefSchicktDir', { prefix: i.prefix, docs: i.docs }),
      label: $t('rahmen.lib.webOnboarding.einladungscode'),
      placeholder: `${i.prefix}-XXXX-XXXX`,
      button: $t('rahmen.lib.webOnboarding.beitreten'),
      run: redeemInvite,
      errorText: inviteErrorText($t('rahmen.lib.webOnboarding.deinenChef'), $t('rahmen.lib.webOnboarding.unterTeam'), $t('rahmen.lib.webOnboarding.bitteLassDirEinen')),
    },
  };
}

/** Leer heißt bei PrüfDex Deutschland, deshalb geht nur ein anderes Land an den Server (wie die App). */
async function pruefdexLand(sb: SupabaseClient, orgId: string, land: OnbLand): Promise<boolean> {
  if (land === 'DE') return true;
  const { data, error } = await sb.from('org').update({ land }).eq('id', orgId).select('id');
  return !error && (data ?? []).length > 0;
}

// Qualifikation nicht vorausgefüllt: Sie steht im Protokoll, der Prüfer trägt sie selbst ein (wie App 1.3.25)
const PRUEFDEX: OnbSpec = {
  modes: [$t('rahmen.lib.webOnboarding.eigenerBetrieb'), $t('rahmen.lib.webOnboarding.ichHabeEinenTeam')],
  get intro() { return $t('rahmen.lib.webOnboarding.legeEinmaligDeinenPruefbetrieb'); },
  fields: [
    { key: 'name', get label() { return $t('rahmen.lib.webOnboarding.betriebsname'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.zBElektroMueller'); }, required: true, maxLength: 120, autoComplete: 'organization' },
    { key: 'inspector', get label() { return $t('rahmen.lib.webOnboarding.prueferName'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.vorUndNachname'); }, maxLength: 120, autoComplete: 'name' },
    { key: 'qualification', get label() { return $t('rahmen.lib.webOnboarding.qualifikation'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.elektrofachkraftNachDguvV3'); }, maxLength: 160 },
    { key: 'address', get label() { return $t('rahmen.lib.webOnboarding.adresse'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.strassePlzOrt'); }, maxLength: 200, autoComplete: 'street-address' },
  ],
  // Das Land bestimmt, welche Vorschrift auf Prüfliste und Protokoll steht (pruefdex/berichtLand.ts)
  lands: ['DE', 'AT', 'CH'],
  get landLabel() { return $t('rahmen.lib.webOnboarding.inWelchemLandArbeitest'); },
  get createButton() { return $t('rahmen.lib.webOnboarding.betriebAnlegenLoslegen'); },
  create: async (sb, v, land) => {
    const orgId = await rpcAntwort(sb, 'create_org_with_owner', {
      p_name: text(v, 'name'),
      p_inspector_name: text(v, 'inspector'),
      p_qualification: text(v, 'qualification'),
      p_address: text(v, 'address'),
    });
    return pruefdexLand(sb, String(orgId), land);
  },
  saveLand: pruefdexLand,
  join: {
    get hint() { return $t('rahmen.lib.webOnboarding.deinBetriebNutztPruefdex'); },
    label: 'Team-Code *',
    placeholder: 'PD-XXXX-XXXX',
    get button() { return $t('rahmen.lib.webOnboarding.teamBeitreten'); },
    minLength: 6,
    run: redeemInvite,
    errorText: inviteErrorText($t('rahmen.lib.webOnboarding.denInhaber'), $t('rahmen.lib.webOnboarding.unterMehrTeam'), $t('rahmen.lib.webOnboarding.bitteBeimInhaberEinen')),
  },
};

// ---------------------------------------------------------------- KfzDex (org_member, Einladungscode am Betrieb)
const KFZDEX: OnbSpec = {
  modes: [$t('rahmen.lib.webOnboarding.neuAnlegen'), $t('rahmen.lib.webOnboarding.mitCodeBeitreten')],
  get intro() { return $t('rahmen.lib.webOnboarding.legeDeinenBetriebAn'); },
  fields: [{ key: 'name', get label() { return $t('rahmen.lib.webOnboarding.nameDesBetriebs'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.zBMusterInstallationen'); }, required: true, maxLength: 120, autoComplete: 'organization' }],
  get createButton() { return $t('rahmen.lib.webOnboarding.betriebAnlegen'); },
  create: (sb, v) => rpc(sb, 'create_org_with_membership', { p_name: text(v, 'name') }),
  join: {
    get hint() { return $t('rahmen.lib.webOnboarding.denCodeFindetDer'); },
    get label() { return $t('rahmen.lib.webOnboarding.einladungscode'); },
    placeholder: 'z. B. K7F3-X2M9-PQ4R',
    get button() { return $t('rahmen.lib.webOnboarding.beitreten'); },
    // Der Server räumt den Code selbst auf (Großschreibung, Bindestriche) und meldet „Ungültiger Einladungscode.“ /
    // „Zu viele Fehlversuche …“ schon auf Deutsch.
    run: (sb, code) => rpc(sb, 'join_org', { p_invite_code: code.trim() }),
    errorText: (m, appName) =>
      /team full/i.test(m)
        ? $t('rahmen.lib.webOnboarding.dasTeamIstVoll2', { appName })
        : /removed from team/i.test(m)
          ? $t('rahmen.lib.webOnboarding.duWurdestAusDiesem2')
          : null,
  },
};

// ---------------------------------------------------------------- SchutzDex (ein Konto = ein Betrieb, kein Team)
/** „1.000“ / „1 000“ sind Tausender-Schreibweisen; alles andere Unklare bleibt leer (wie in der App). */
export function parseStaffCount(raw: string): number | null {
  const digits = raw.trim().replace(/[.\s'’]/g, '');
  return /^\d{1,7}$/.test(digits) ? parseInt(digits, 10) : null;
}

const SCHUTZDEX: OnbSpec = {
  modes: [$t('rahmen.lib.webOnboarding.betriebAnlegen'), ''],
  get intro() { return $t('rahmen.lib.webOnboarding.einmaligDanachKannstDu'); },
  fields: [
    { key: 'name', get label() { return $t('rahmen.lib.webOnboarding.betriebsname'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.zBMustermannGmbh'); }, required: true, maxLength: 120, autoComplete: 'organization' },
    { key: 'branche', get label() { return $t('rahmen.lib.webOnboarding.brancheOptional'); }, get placeholder() { return $t('rahmen.lib.webOnboarding.zBSanitaerHeizung'); }, maxLength: 120 },
    { key: 'count', get label() { return $t('rahmen.lib.webOnboarding.anzahlMitarbeiterOptional'); }, placeholder: 'z. B. 8', maxLength: 9, numeric: true },
  ],
  lands: ['DE', 'AT', 'CH'],
  get landLabel() { return $t('rahmen.lib.webOnboarding.land'); },
  get createButton() { return $t('rahmen.lib.webOnboarding.betriebAnlegen'); },
  create: async (sb, v, land) => {
    const { data: auth } = await sb.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) throw new Error($t('rahmen.lib.webOnboarding.nichtEingeloggt'));
    const { error } = await sb.from('org').insert({
      owner_user_id: uid,
      name: text(v, 'name'),
      branche: text(v, 'branche') || null,
      land,
      mitarbeiter_anzahl: parseStaffCount(v.count ?? ''),
    });
    // Betrieb gibt es schon (eindeutiger Index je Konto, z. B. Antwort des ersten Anlegens kam nicht an): kein Fehler.
    if (error && error.code !== '23505') throw new Error(error.message);
  },
};

/** App-ID → Onboarding. Nur Apps, die hier stehen, bieten „Betrieb anlegen“ im Browser an. */
export const WEB_ONBOARDING: Record<string, OnbSpec> = {
  leiterdex: standard({
    prefix: 'LD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBGebaeudeserviceMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieDinEn131'); },
  }),
  feuerdex: standard({
    prefix: 'FD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBGebaeudeserviceMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieWahlSteuertRechtsgrundlage'); },
  }),
  toredex: standard({
    prefix: 'TD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBGebaeudeserviceMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieWahlSteuertDie'); },
  }),
  gurtdex: standard({
    prefix: 'GD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBDachdeckereiMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieWahlSteuertDie2'); },
  }),
  hebedex: standard({
    prefix: 'HD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBMetallbauMueller'); },
    lands: ['DE', 'AT'], // CH bietet die App nicht an (erst nach eigener Rechtsprüfung)
    get landHint() { return $t('rahmen.lib.webOnboarding.dieWahlSteuertFristen'); },
  }),
  geruestdex: standard({
    prefix: 'GD',
    get docs() { return $t('rahmen.lib.webOnboarding.pruefungen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBGeruestbauMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieTrbs21211'); },
  }),
  regaldex: standard({
    prefix: 'RD',
    get docs() { return $t('rahmen.lib.webOnboarding.inspektionen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBLogistikMueller'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieDinEn15635'); },
  }),
  spieldex: standard({
    prefix: 'SD',
    get docs() { return $t('rahmen.lib.webOnboarding.kontrollen'); },
    get namePlaceholder() { return $t('rahmen.lib.webOnboarding.zBHausmeisterserviceHuber'); },
    get landHint() { return $t('rahmen.lib.webOnboarding.dieDinEn1176'); },
  }),
  pruefdex: PRUEFDEX,
  kfzdex: KFZDEX,
  schutzdex: SCHUTZDEX,
};
