// AngebotDex, „Prüfpunkte & Messwerte“ (25.12.2026): Wer einen Punkt tippte und statt „Hinzufügen“ gleich „Speichern“ wählte, bekam
// „Gespeichert“, der Punkt war aber nicht dabei. Beim Wechsel von Einsatzart oder Anlagentyp verschwand er.
//   REGEL: Was für sich gültig ist, kommt mit in die Liste. Unvollständiges bleibt stehen, und das Feld sagt, was fehlt.
//   [1] Regel     [2] Seite fragt sie beim Speichern, beim Wechsel und beim Verlassen
//   Aufruf:  node tests/angebotdex-getippt.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const L = await lade('src/installateurdex/pruefpunkte/logic.ts');
const N = L.NICHTS_GETIPPT;
const g = (teil) => ({ ...N, ...teil });
const CUR = { add: ['CO-Melder geprüft', 'Filter getauscht'], hide: ['siphon'], fields: [{ label: 'Kesselwasser pH' }, { label: 'Leitfähigkeit', unit: 'µS/cm' }] };
const vorher = JSON.stringify(CUR);
const mit = (teil, cur = CUR) => L.mitGetipptem(cur, g(teil));

console.log('\n[1] Regel');
check('nichts getippt → Liste unverändert, nichts offen', JSON.stringify(mit({}).liste) === vorher && !L.istGetippt(CUR, N));
check('nur Leerzeichen → wie nichts getippt', JSON.stringify(mit({ punkt: '   ' }).liste) === vorher && !L.istGetippt(CUR, g({ punkt: '   ' })));
check('neuer Prüfpunkt → kommt gesäubert ans Ende', mit({ punkt: '  Abgas   gemessen ' }).liste.add.join('|') === 'CO-Melder geprüft|Filter getauscht|Abgas gemessen' && L.istGetippt(CUR, g({ punkt: 'A' })));
check('… Ausgeblendetes und Messwerte bleiben', mit({ punkt: 'Abgas gemessen' }).liste.hide[0] === 'siphon' && mit({ punkt: 'Abgas gemessen' }).liste.fields.length === 2);
check('ein Zeichen → Feld „neuer Prüfpunkt“ sagt, was fehlt', mit({ punkt: 'x' }).feld === 'punkt' && /mindestens 2 Zeichen/.test(mit({ punkt: 'x' }).fehler) && !('liste' in mit({ punkt: 'x' })));
check('steht schon da, auch in anderer Schreibung → bleibt stehen', /„filter GETAUSCHT“ steht bereits/.test(mit({ punkt: 'filter GETAUSCHT' }).fehler));
const voll = { add: Array.from({ length: L.MAX_OWN }, (_, i) => `Punkt ${i}`) };
check(`Liste voll → sagt es, statt den ${L.MAX_OWN + 1}. still wegzulassen`, mit({ punkt: 'Noch einer' }, voll).fehler === `Höchstens ${L.MAX_OWN} eigene Punkte je Anlagentyp.`);
check('… umbenennen geht trotzdem', mit({ punktZeile: { zeile: 3, text: 'Neu benannt' } }, voll).liste.add[3] === 'Neu benannt');

check('neuer Messwert mit Einheit → kommt dazu', JSON.stringify(mit({ messwert: { label: 'Vorlauf', unit: '°C' } }).liste.fields[2]) === '{"label":"Vorlauf","unit":"°C"}');
check('… ohne Einheit → Textfeld', JSON.stringify(mit({ messwert: { label: 'Vorlauf', unit: ' ' } }).liste.fields[2]) === '{"label":"Vorlauf"}');
check('nur die Einheit getippt → Bezeichnung fehlt', mit({ messwert: { label: '', unit: 'bar' } }).feld === 'messwert' && /^Bezeichnung/.test(mit({ messwert: { label: '', unit: 'bar' } }).fehler) && L.istGetippt(CUR, g({ messwert: { label: '', unit: 'bar' } })));
check('Bezeichnung gibt es schon → bleibt stehen', /steht bereits/.test(mit({ messwert: { label: 'leitfähigkeit', unit: '' } }).fehler));

check('Zeile zum Umbenennen offen, aber gleich → nichts offen', !L.istGetippt(CUR, g({ punktZeile: { zeile: 1, text: 'Filter getauscht' } })) && !L.istGetippt(CUR, g({ messwertZeile: { zeile: 0, label: 'Kesselwasser pH', unit: '' } })));
check('Zeile umbenannt → an derselben Stelle', mit({ punktZeile: { zeile: 0, text: 'CO-Melder getestet' } }).liste.add.join('|') === 'CO-Melder getestet|Filter getauscht' && L.istGetippt(CUR, g({ punktZeile: { zeile: 0, text: 'CO-Melder getestet' } })));
check('Zeile geleert → bleibt offen, der Punkt geht nicht verloren', mit({ punktZeile: { zeile: 0, text: ' ' } }).feld === 'punktZeile');
check('Einheit eines Messwerts geändert → übernommen', mit({ messwertZeile: { zeile: 1, label: 'Leitfähigkeit', unit: 'mS/cm' } }).liste.fields[1].unit === 'mS/cm' && L.istGetippt(CUR, g({ messwertZeile: { zeile: 1, label: 'Leitfähigkeit', unit: 'mS/cm' } })));
check('… Einheit gelöscht → Textfeld', !('unit' in mit({ messwertZeile: { zeile: 1, label: 'Leitfähigkeit', unit: '' } }).liste.fields[1]));
const alles = mit({ punkt: 'Neu', punktZeile: { zeile: 1, text: 'Filter neu' }, messwert: { label: 'Druck', unit: 'bar' }, messwertZeile: { zeile: 0, label: 'pH-Wert', unit: '' } });
check('alles auf einmal → alles dabei', alles.liste.add.join('|') === 'CO-Melder geprüft|Filter neu|Neu' && alles.liste.fields.map((f) => f.label).join('|') === 'pH-Wert|Leitfähigkeit|Druck');
check('gültiger Punkt und unvollständiger Messwert → nichts halb übernommen', mit({ punkt: 'Neu', messwert: { label: 'D', unit: 'bar' } }).feld === 'messwert');
check('der neue Punkt heißt wie eine gerade umbenannte Zeile → steht bereits da', /steht bereits/.test(mit({ punkt: 'Filter neu', punktZeile: { zeile: 1, text: 'Filter neu' } }).fehler));
check('die übergebene Liste bleibt unangetastet', JSON.stringify(CUR) === vorher);

const stand = { service: { gas: CUR }, commissioning: { '*': { add: ['Übergabe'] } } };
const neu = L.mitListe(stand, 'service', 'gas', mit({ punkt: 'Abgas gemessen' }).liste);
check('Stand: nur die eine Liste ändert sich', neu.service.gas.add.length === 3 && neu.commissioning === stand.commissioning && stand.service.gas.add.length === 2);
check('… was gespeichert wird, enthält den getippten Punkt', L.mergeChecks(stand, neu).service.gas.add.includes('Abgas gemessen'));
check('… leere Liste fällt weg', !('service' in L.mitListe(stand, 'service', 'gas', { add: [], hide: [], fields: [] })));

console.log('\n[2] Seite');
{
  const q = quelle('src/installateurdex/pruefpunkte/Pruefpunkte.tsx');
  const teil = (von, bis) => q.slice(q.indexOf(von), q.indexOf(bis, q.indexOf(von) + von.length));
  const speichern = teil('async function save(', 'function discard()');
  check('Speichern: nimmt das Getippte zuerst mit und schreibt genau diesen Stand', /const r = nimmGetipptes\(\);[\s\S]*mergeChecks\(fresh, stand\)/.test(speichern) && !/mergeChecks\(fresh, checks\)/.test(speichern));
  check('… Unvollständiges: kein Speichern, Meldung neben dem Knopf', /if \('fehler' in r\) \{\s*setErr\(`Noch nicht gespeichert[\s\S]*?return;\s*\}[\s\S]*ext\.pruefpunkte\.load/.test(speichern));
  check('Getipptes zählt als Änderung: Knopf aktiv, Rückfrage beim Verlassen', /const dirty = !sameChecks\(checks, saved\) \|\| istGetippt\(cur, getippt\);\s*useUnsavedGuard\(canEdit && dirty/.test(q) && q.includes('disabled={busy || !dirty}'));
  check('Wechsel von Einsatzart und Anlagentyp nimmt es mit', q.includes('t !== type && wechseln(() => setType(t))') && q.includes('k !== kind && wechseln(() => setKind(k))') && q.includes('wechseln(() => setKind(ALL))') && (q.match(/set(Type|Kind)\(/g) ?? []).length === 3);
  check('Verwerfen leert auch die Felder', /setChecks\(saved\);\s*setGetippt\(NICHTS_GETIPPT\);/.test(teil('function discard()', 'const standard')));
  const unten = q.slice(q.indexOf('function OwnChecks('));
  check('in den Unterbausteinen liegt nichts Getipptes mehr', !unten.includes('useState('));
}

ende();
