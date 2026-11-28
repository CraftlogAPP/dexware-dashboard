// Test Ganzjahres-Paket WinterDex + ObjektDex im Dashboard (28.11.2026): suite-status-Felder paket/kombi (src/lib/abo.ts
// suiteStand), Tarifname/Text der Abo-Seite (src/lib/aboAnzeige.ts), Info-Block hinter dem Schalter (src/lib/ganzjahr.ts),
// Pro-Quelle der Grenzen (src/lib/aboProStand.ts) zählt das Paket mit.
//   Aufruf:  node tests/ganzjahres-paket.test.mjs     (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const speicher = new Map();
globalThis.localStorage = { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => speicher.set(k, String(v)), removeItem: (k) => speicher.delete(k) };
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const liesWeb = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

const R = await web('src/apps/registry.ts');
const ABO = await web('src/lib/abo.ts');
const ANZ = await web('src/lib/aboAnzeige.ts');
const GJ = await web('src/lib/ganzjahr.ts');

let ok = 0;
let bad = 0;
const check = (name, cond, detail) => {
  if (cond) ok++;
  else bad++;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
const ZUK = '2027-12-11T10:00:00.000Z';

console.log('\n[1] suiteStand(): paket / kombi');
const st = ABO.suiteStand;
let r = st({ active: true, expires_at: ZUK, suite: false, app_pro: false, bonus: false, bestand: false, paket: 'pro', kombi: false }, true);
check('Paket (aus der anderen App): Pro „paket“, keine Suite', r.aktiv === false && r.appPro === 'paket' && r.appProAblauf === ZUK, r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: true, bonus: false, bestand: false, paket: 'team', kombi: false }, true);
check('Paket aus DIESER App (app_pro auch true): „paket“ geht vor „sammelapp“', r.appPro === 'paket', r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: false, bonus: false, bestand: false, paket: null, kombi: true }, true);
check('Kombi zählt (ObjektDex): Pro „kombi“', r.aktiv === false && r.appPro === 'kombi', r);
r = st({ active: false, expires_at: null, suite: false, app_pro: false, bonus: false, bestand: false, paket: null, kombi: false }, true);
check('nichts aktiv → kein Pro', r.aktiv === false && r.appPro === null, r);
r = st({ active: true, expires_at: ZUK, suite: true, app_pro: false, bonus: false, bestand: true, paket: 'pro', kombi: false }, true);
check('Suite-Bestand + Paket: Suite zählt weiter (aktiv)', r.aktiv === true && r.appPro === 'paket', r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: true, bonus: false, bestand: false }, true);
check('Server ohne Paket-Felder (vor 0010): wie bisher „sammelapp“', r.appPro === 'sammelapp', r);

console.log('\n[2] Abo-Seite (aboAnzeige)');
const info = (x = {}) => ({ pro: null, suite: null, suiteBackendActive: false, suiteBackendExpires: null, suiteBackendUnknown: false, appProBackend: null, appProBackendExpires: null, suiteNichtHier: false, suiteAppParam: null, managementUrl: null, ...x });
const ohneOrg = { orgPro: false, bonusUntil: null };
const anz = (id, x) => ANZ.aboAnzeige(R.getApp(id), info(x), ohneOrg);
let a = anz('winterdex', { appProBackend: 'paket', appProBackendExpires: ZUK });
check('WinterDex, Paket aus ObjektDex: „Ganzjahres-Paket (WinterDex + ObjektDex)“, aktiv, Ablauf, verwalten in der Kauf-App',
  a.planName === 'Ganzjahres-Paket (WinterDex + ObjektDex)' && a.proActive && a.text.includes('11.12.2027') && a.text.includes('in der App, in der du es gekauft hast'), a);
a = anz('objektdex', { pro: { active: true, expiresDate: ZUK, willRenew: true, unsubscribed: false, periodType: 'normal', store: 'play_store', productId: 'objektdex_ganzjahr_yearly:jahr', sandbox: false } });
check('ObjektDex, Paket hier gekauft: „Ganzjahres-Paket …“, ohne Hinweis „in der anderen App“', a.planName.startsWith('Ganzjahres-Paket') && !a.text.includes('in der App, in der du es gekauft hast'), a);
a = anz('objektdex', { appProBackend: 'kombi', appProBackendExpires: ZUK });
check('ObjektDex, Kombi: „ObjektDex Pro (Kombi-Preis)“ + „solange dein WinterDex-Jahresabo läuft“', a.planName === 'ObjektDex Pro (Kombi-Preis)' && a.text.includes('solange dein WinterDex-Jahresabo läuft'), a);
a = anz('winterdex', { appProBackend: 'kombi', appProBackendExpires: ZUK });
check('WinterDex, Kombi (symmetrisch): „WinterDex Pro (Kombi-Preis)“ + „solange dein ObjektDex-Jahresabo läuft“', a.planName === 'WinterDex Pro (Kombi-Preis)' && a.text.includes('solange dein ObjektDex-Jahresabo läuft'), a);
a = anz('winterdex', { pro: { active: true, expiresDate: ZUK, willRenew: true, unsubscribed: false, periodType: 'normal', store: 'play_store', productId: 'winterdex_pro:jahr', sandbox: false } });
check('WinterDex-Einzelabo unverändert „WinterDex Pro“', a.planName === 'WinterDex Pro' && a.text === 'Dein Pro-Abo für WinterDex ist aktiv.', a);
a = anz('spieldex', { appProBackend: 'gutschein', appProBackendExpires: ZUK });
check('Dankeschön-Code unverändert', a.text.includes('Dankeschön-Code'), a);

console.log('\n[3] Info-Block (Schalter)');
const frei = { suiteActive: false, proActive: false, viaOrg: false };
check('Schalter GANZJAHR_PAKET_LIVE steht vor dem Launch auf false', GJ.GANZJAHR_PAKET_LIVE === false);
check('… und ohne Schalter kein Info-Block', GJ.paketInfoText('winterdex', frei) === null);
check('mit beiden Schaltern: Text für Free-Konten in WinterDex und ObjektDex', ['winterdex', 'objektdex'].every((id) => /Ganzjahres-Paket/.test(GJ.paketInfoText(id, frei, { live: true, objektdex: true }) ?? '')));
const tWd = GJ.paketInfoText('winterdex', frei, { live: true, objektdex: true });
const tOd = GJ.paketInfoText('objektdex', frei, { live: true, objektdex: true });
check('… nennt Kauf in der App, gleiche E-Mail und den Kombi-Preis DIESER App (WinterDex 39,99/59,99, ObjektDex 49,99/79,99)', /Google Play/.test(tWd) && /derselben E-Mail-Adresse/.test(tWd) && /39,99/.test(tWd) && /59,99/.test(tWd) && /49,99/.test(tOd) && /79,99/.test(tOd) && /27,99/.test(tWd) && /43,99/.test(tWd));
check('ObjektDex noch nicht öffentlich → kein Block', GJ.paketInfoText('winterdex', frei, { live: true, objektdex: false }) === null);
check('andere Apps → kein Block', GJ.paketInfoText('spieldex', frei, { live: true, objektdex: true }) === null);
check('schon Pro/Suite/Betrieb → kein Block', ['suiteActive', 'proActive', 'viaOrg'].every((k) => GJ.paketInfoText('winterdex', { ...frei, [k]: true }, { live: true, objektdex: true }) === null));
check('Preise im Info-Text = Alex-Entscheid 28.11. ~17:20–17:45', GJ.PAKET_PREISE.jahr === '119,99 €' && GJ.PAKET_PREISE.monat === '27,99 €' && GJ.PAKET_PREISE.teamJahr === '179,99 €' && GJ.PAKET_PREISE.teamMonat === '43,99 €' && GJ.PAKET_PREISE.kombiObjektdex === '49,99 €' && GJ.PAKET_PREISE.kombiWinterdex === '39,99 €');
check('Abo-Seite bindet paketInfoText ein, kein Kauf-Knopf für das Paket', /paketInfoText\(app\.id/.test(liesWeb('src/components/AboPage.tsx')) && !/ganzjahr/i.test(liesWeb('src/apps/webOffers.ts')));
check('Grenzen: aboProStand zählt Pro vom Suite-Server (appProBackend) — Paket/Kombi inklusive', /abo\.appProBackend\) return true/.test(liesWeb('src/lib/aboProStand.ts')));

console.log(`\n${bad ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad ? 1 : 0);
