// Hinweise und Überschriften nach dem Land des Betriebs (src/pruefen/landTexte.ts, je App config.neutral):
//   [1] DE, AT, CH und ohne Land: dieselbe Konfiguration und dieselben Texte wie bisher
//   [2] andere Länder: keine deutsche Regel, kein festes Maß, kein fremder Abstand; Punkte, Arten und Stufen bleiben dieselben
//   [3] die Seiten im Dashboard nennen die deutsche Regel nur über ohneQuelle()
//   Apps mit neutralen Texten findet der Test selbst.   Aufruf:  node tests/land-texte.test.mjs
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const L = await lade('src/pruefen/landTexte.ts');
const HEIMAT = ['DE', 'AT', 'CH', 'de', '', null, undefined];
const FREMD = /\b(?:DIN|ASR|DGUV|BetrSichV|ArbSchG|TRBS|PSA-V|AStV|VUV|BauAV)\b|Suva|\b\d+ cm\b|jährlich|{{/;

console.log('Überschriften');
const UE = 'Checkliste (ASR A2.2 / DIN 14406-4)';
check('DE, AT, CH, ohne Land: unverändert', HEIMAT.every((l) => L.ohneQuelle(l, UE) === UE));
check('andere Länder: ohne die Vorschrift', ['FR', 'gb', 'LI'].every((l) => L.ohneQuelle(l, UE) === 'Checkliste'));
check('… mitten im Satz', L.ohneQuelle('FR', 'mit Rechtsgrundlage (BetrSichV / TRBS 2121-1), Checkliste') === 'mit Rechtsgrundlage, Checkliste');
check('Produktnormen und andere Klammern bleiben', L.ohneQuelle('FR', 'Auffanggurt (EN 361) (optional)') === 'Auffanggurt (EN 361) (optional)');

console.log('Rechnung mit einer kleinen Beispiel-App');
const beispiel = {
  kinds: [{ id: 'a', label: 'Prüfung (DIN 1)', short: 'Prüfung', hint: 'alle 2 Jahre (DIN 1)' }, { id: 'b', label: 'B', short: 'B', hint: 'bleibt' }],
  checklist: [{ id: 'x', label: 'X (ASR 1)', hint: '30 cm' }, { id: 'y', label: 'Y', hint: 'bleibt' }],
  severities: [{ id: 'red', label: 'Rot', hint: 'bleibt' }],
  labels: { checklist: UE, qualificationExample: 'DIN' },
  landRecht: { tabelle: { FR: { vorgabe: { a: { monate: 6, pflicht: true } } }, IE: { vorgabe: { a: { tage: 7, pflicht: true } } }, RO: { vorgabe: { a: { monate: 1, pflicht: true } } } } },
  neutral: { arten: { a: { hint: 'Abstand {{abstand}}, geplant {{takt}}.', tage: 730 } }, punkte: { x: { hint: 'neutral' } }, qualifikation: 'Fachkraft' },
};
check('DE, AT, CH, ohne Land: dieselbe Konfiguration', HEIMAT.every((land) => L.mitLand(beispiel, { land }) === beispiel) && L.mitLand(beispiel, null) === beispiel);
check('ohne neutrale Texte: überall dieselbe', [{ ...beispiel, neutral: undefined }].every((c) => L.mitLand(c, { land: 'FR' }) === c));
const hinweis = (land) => L.mitLand(beispiel, { land }).kinds[0].hint;
check('Abstand des Landes', hinweis('FR') === 'Abstand 6 Monate, geplant alle 6 Monate.' && hinweis('IE') === 'Abstand 7 Tage, geplant alle 7 Tage.' && hinweis('RO') === 'Abstand 1 Monat, geplant jeden Monat.');
check('sonst der Abstand der App', hinweis('LI') === 'Abstand 24 Monate, geplant alle 2 Jahre.', hinweis('LI'));
const fr = L.mitLand(beispiel, { land: 'FR' });
check('was keine neutrale Fassung hat, bleibt', fr.kinds[1].hint === 'bleibt' && fr.checklist[1].hint === 'bleibt' && fr.severities[0].hint === 'bleibt' && fr.checklist[0].label === 'X');
check('das Original bleibt unberührt', beispiel.kinds[0].label === 'Prüfung (DIN 1)' && beispiel.checklist[0].hint === '30 cm');
check('Excel-Listen: Prüfart und Ergebnis ohne die Vorschrift', (quelle('src/lib/pruefExport.ts').match(/ohneQuelle\((?:input\.)?org\.land, /g) ?? []).length === 4);
check('„Vor Ort“ nimmt die Texte des Landes', quelle('src/pruefen/Scope.tsx').includes('cfg: mitLand(cfg, orgRow),'));

for (const app of readdirSync(path.join(WURZEL, 'src'))) {
  const datei = ['vorOrt.ts', 'vorOrt.tsx'].map((d) => `src/${app}/${d}`).find((d) => existsSync(path.join(WURZEL, d)));
  if (!datei || !/^ {2}neutral[:,]/m.test(quelle(datei))) continue;
  console.log(app);
  const cfg = Object.values(await lade(datei)).find((x) => x?.neutral);
  check('DE, AT, CH, ohne Land: dieselbe Konfiguration', HEIMAT.every((land) => L.mitLand(cfg, { land }) === cfg));
  const n = cfg.neutral;
  const kennt = (texte, liste) => Object.keys(texte ?? {}).every((id) => liste.some((x) => x.id === id));
  check('neutrale Texte gehören zu echten Arten, Punkten und Stufen', kennt(n.arten, cfg.kinds) && kennt(n.punkte, cfg.checklist) && kennt(n.stufen, cfg.severities));
  for (const land of [...Object.keys(cfg.landRecht.tabelle).filter((l) => !HEIMAT.includes(l)), 'LI', 'US']) {
    const c = L.mitLand(cfg, { land });
    const texte = [...c.kinds, ...c.checklist, ...c.severities].flatMap((x) => [x.label, x.short, x.hint]).concat(c.labels.checklist, c.labels.qualificationExample).filter(Boolean);
    const falsch = texte.filter((t) => FREMD.test(t));
    check(`${land}: keine deutsche Regel, kein festes Maß`, falsch.length === 0, falsch);
    const ids = (l) => l.map((x) => x.id).join();
    check(`${land}: dieselben Arten, Punkte und Stufen`, ids(c.kinds) === ids(cfg.kinds) && ids(c.checklist) === ids(cfg.checklist) && ids(c.severities) === ids(cfg.severities));
  }
  for (const seite of readdirSync(path.join(WURZEL, `src/${app}/pages`))) {
    const offen = quelle(`src/${app}/pages/${seite}`).split('\n').filter((z) => /\((?:ASR|DIN|DGUV|BetrSichV|TRBS|DE: )/.test(z) && !z.includes('ohneQuelle(') && !/^\s*(?:\/\/|\*|\{\/\*)/.test(z));
    check(`${seite}: deutsche Regel nur über ohneQuelle()`, offen.length === 0, offen);
  }
}
ende();
