// LeiterDex: Prüffrist der regelmäßigen Prüfung (org.expert_interval_days) jetzt auch im Dashboard (Team → Betrieb →
// Bearbeiten, nur Inhaber) — wie die Einstellungen der App. Vorher nur in der App änderbar.
//   Aufruf:  node tests/leiterdex-prueffrist.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { appOrdner, deTexte } from './app-stand.mjs';

const P = await lade('src/lib/prueffrist.ts');
check('365 → „12 Monate“', P.prueffristText(365) === '12 Monate');
check('183 → „6 Monate“, 92 → „3 Monate“', P.prueffristText(183) === '6 Monate' && P.prueffristText(92) === '3 Monate');
check('eigene Frist → „N Tage“', P.prueffristText(200) === '200 Tage');
check('Eingabe 180 gültig', P.prueffristAusEingabe('180') === 180);
let f = null;
try { P.prueffristAusEingabe('0'); } catch (e) { f = e; }
check('0 Tage abgelehnt (Server erlaubt 1–3650)', !!f && /zwischen 1 und 3650/.test(f.message));
f = null;
try { P.prueffristAusEingabe('4000'); } catch (e) { f = e; }
check('4000 Tage abgelehnt', !!f);
const APP = `${appOrdner('LeiterDex')}/mobile/src/types.ts`;
if (existsSync(APP)) {
  const t = readFileSync(APP, 'utf8');
  // Seit 1.3.27 ist die App mehrsprachig: Die Bezeichnung kommt aus dem deutschen Text statt fest aus der Liste, mit geschütztem
  // Leerzeichen („12 Monate“ bricht nicht um). Das ist kein anderer Wortlaut.
  const de = deTexte(`${appOrdner('LeiterDex')}/mobile/src`);
  const app = [...t.matchAll(/\{ days: (\d+), (?:label: '([^']+)'|get label\(\) \{ return t\('([\w.-]+)', \{ count: (\d+) \}\); \}) \}/g)]
    .map((m) => `${m[1]}=${m[2] ?? de[`${m[3]}_${m[4] === '1' ? 'one' : 'other'}`]?.replace('{{count}}', m[4])}`)
    .join(',')
    .replace(/\u00a0/g, ' ');
  const web = P.PRUEFFRIST_VORGABEN.map((p) => `${p.days}=${p.label}`).join(',');
  check('Voreinstellungen wortgleich mit der App', app === web, `${app} ≠ ${web}`);
}
const tp = quelle('src/components/TeamPage.tsx');
check('Feld nur für LeiterDex und nur mit vorhandener Spalte', /const hatPrueffrist = app\.id === 'leiterdex' && !!orgCtx && 'expert_interval_days' in orgCtx\.org;/.test(tp));
check('Speichern schickt geprüfte Tage', tp.includes('expert_interval_days: prueffristAusEingabe(v.expert_interval_days)'));
check('Betrieb-Karte zeigt die aktuelle Frist', tp.includes('Prüffrist der regelmäßigen Prüfung: <b>{prueffristText(prueffrist)}</b>'));
check('Bearbeiten nur für Inhaber (Knopf unter isOwner)', /\{isOwner && \(\s*<button className="btn ghost small" onClick=\{\(\) => setEditingOrg\(\{ name: /.test(tp) && tp.split('setEditingOrg({').length === 2);
ende();
