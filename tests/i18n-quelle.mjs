// Quelltext-Prüfungen nach dem Sprach-Umbau (16.12.2026): Viele Tests suchen deutschen Wortlaut direkt im Quelltext
// („…dann kannst du sie nicht wieder einschalten.“). Seit dem Umbau steht dort $t('schlüssel'). Diese Datei sorgt dafür,
// dass ein TEST, der eine umgebaute Datei liest, den deutschen Quelltext bekommt — den Rückbau aus tools/i18n/lib.mjs, der
// in tests/i18n-deutsch-unveraendert.test.mjs als gleich dem bisherigen Stand bewiesen ist.
// Nur Lesezugriffe aus Dateien unter tests/ werden umgeleitet; Node lädt Module weiter aus dem echten Code ($t läuft mit).
// Einbinden: als ERSTEN Import   import './i18n-quelle.mjs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deutschLaden, rueckbauen } from '../tools/i18n/lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
const orig = fs.readFileSync;
const manifest = JSON.parse(orig(path.join(W, 'tools/i18n/umbau.json'), 'utf8'));
const norm = (p) => path.resolve(String(p)).replace(/\\/g, '/').toLowerCase();
// ObjektDex-Bereich (21.12.2026, tools/i18n/umbau-od.json): seine umgebauten Dateien genauso — Beweis in
// tests/i18n-od-deutsch-unveraendert.test.mjs
const od = JSON.parse(orig(path.join(W, 'tools/i18n/umbau-od.json'), 'utf8'));
// TourDex-Bereich (24.12.2026, tools/i18n/umbau-td.json) — Beweis in tests/i18n-td-deutsch-unveraendert.test.mjs
const td = JSON.parse(orig(path.join(W, 'tools/i18n/umbau-td.json'), 'utf8'));
// CraftDex-Bereich (24.12.2026)
const cd = JSON.parse(orig(path.join(W, 'tools/i18n/umbau-cd.json'), 'utf8'));
// DokuDex-Bereich (24.12.2026)
const dk = JSON.parse(orig(path.join(W, 'tools/i18n/umbau-dk.json'), 'utf8'));
// KfzDex-Bereich (24.12.2026)
const kd = JSON.parse(orig(path.join(W, 'tools/i18n/umbau-kd.json'), 'utf8'));
const jsxZeichen = { ...(manifest.jsxZeichen ?? {}), ...(od.jsxZeichen ?? {}), ...(td.jsxZeichen ?? {}), ...(cd.jsxZeichen ?? {}), ...(dk.jsxZeichen ?? {}), ...(kd.jsxZeichen ?? {}) };
const umgebaut = new Map([...manifest.dateien, ...(manifest.vonHand ?? []), ...od.dateien, ...td.dateien, ...cd.dateien, ...dk.dateien, ...kd.dateien].map((f) => [norm(path.join(W, f)), f]));
const TESTS = norm(here) + '/';
let DE = null;
const deutsch = () => {
  if (!DE) {
    const ordner = path.join(W, 'src/i18n/de');
    DE = deutschLaden(fs.readdirSync(ordner).filter((f) => f.endsWith('.ts')).map((f) => path.join(ordner, f)));
  }
  return DE;
};
/** Wird aus einer Testdatei gelesen (nicht vom Modul-Lader oder aus tools/)? */
const ausTest = () => {
  const zeilen = String(new Error().stack).split('\n').slice(3, 6);
  return zeilen.some((z) => {
    const m = /\((.*):\d+:\d+\)$|at (.*):\d+:\d+$/.exec(z.trim());
    const datei = m && (m[1] ?? m[2]);
    if (!datei) return false;
    const p = norm(datei.startsWith('file:') ? fileURLToPath(datei) : datei);
    return p.startsWith(TESTS) && !p.endsWith('/i18n-quelle.mjs');
  });
};

fs.readFileSync = function readFileSync(p, ...rest) {
  const out = orig.call(this, p, ...rest);
  if (typeof p !== 'string' && !(p instanceof URL)) return out;
  const rel = umgebaut.get(norm(p instanceof URL ? fileURLToPath(p) : p));
  if (!rel || !ausTest()) return out;
  const text = typeof out === 'string' ? out : out.toString('utf8');
  const r = rueckbauen(text, rel, deutsch(), { jsxNatuerlich: true, jsxZeichen }).text;
  return typeof out === 'string' ? r : Buffer.from(r, 'utf8');
};
syncBuiltinESMExports();
