// SchutzDex „Vor Ort“: ein unterschriebener Nachweis wird gespeichert, auch wenn die Datenbank neue Spalten noch nicht
// kennt. Zuerst fällt nur die Sprache weg, erst danach Thema, Inhaltsversion und unterweisende Person (wie in der App).
//   Aufruf:  node tests/schutzdex-nachweis-speichern.test.mjs
import { check, ende, lade } from './q-helfer.mjs';

const { supabaseSdBackend } = await lade('src/schutzdex/vorOrt/backend.ts');
const { buildCompletionRow, NEW_COMPLETION_FIELDS, SPRACH_FELDER } = await lade('src/schutzdex/vorOrt/rows.ts');
const zeile = buildCompletionRow({ id: 'n1', at: '2026-12-24T08:00:00.000Z', orgId: 'o', memberId: 'm', memberName: 'Max', briefingId: 'b', briefingVersion: 1, briefingTitel: 'Leitern', score: 100, passed: true, signature: 'x', trainer: 'Chefin' });

/** Datenbank, der diese Spalten fehlen; code = Meldung des Servers */
const speichere = async (fehlt, code = 'PGRST204') => {
  const versuche = [];
  const sb = { from: () => ({ insert: async (row) => (versuche.push(Object.keys(row)), { error: fehlt.some((k) => k in row) ? { code, message: 'column' } : null }) }) };
  return { ...(await supabaseSdBackend(sb, async () => true).insertCompletion(zeile)), versuche, zuletzt: versuche.at(-1) };
};

const alle = await speichere([]);
check('Datenbank kennt alles: ein Versuch, Sprache dabei, kein Hinweis', alle.versuche.length === 1 && alle.zuletzt.includes('sprache') && !alle.fieldsDropped, alle);
for (const code of ['PGRST204', '42703']) {
  const ohne = await speichere([...SPRACH_FELDER], code);
  check(`Sprachspalten fehlen (${code}): zweiter Versuch ohne sie, Thema und Unterweiser bleiben, kein Hinweis`, ohne.versuche.length === 2 && NEW_COMPLETION_FIELDS.every((k) => ohne.zuletzt.includes(k)) && !SPRACH_FELDER.some((k) => ohne.zuletzt.includes(k)) && !ohne.fieldsDropped, ohne);
}
const alt = await speichere([...SPRACH_FELDER, ...NEW_COMPLETION_FIELDS]);
check('sehr alte Datenbank: gespeichert ohne alle neuen Felder, mit Hinweis', alt.versuche.length === 3 && ![...SPRACH_FELDER, ...NEW_COMPLETION_FIELDS].some((k) => alt.zuletzt.includes(k)) && alt.fieldsDropped === true, alt);

const mitFehler = async (code) => {
  const sb = { from: () => ({ insert: async () => ({ error: { code, message: 'x' } }) }) };
  return supabaseSdBackend(sb, async () => true).insertCompletion(zeile).then(() => 'gespeichert', (e) => e.code);
};
check('gibt es schon (Wiederholung) = gespeichert, andere Ablehnungen werden gemeldet', (await mitFehler('23505')) === 'gespeichert' && (await mitFehler('42501')) === '42501');
ende();
