// Womit beginnt die Anmeldeseite (src/auth/startModus.ts)? — node --test tests/anmeldung-start.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startModus } from '../src/auth/startModus.ts';
import { anmeldeSprache } from '../src/auth/anmeldeSprache.ts';
import { SPRACHEN } from '../src/i18n/index.ts';

test('ohne Angabe wie bisher: Anmelden', () => {
  for (const s of ['', '?', '?demo', '?konto', '?konto=alt', '?konto=NEU', '?x=konto=neu']) assert.equal(startModus(s, false), 'login', s);
});
test('?konto=neu: gleich „Konto anlegen“, auch neben anderen Angaben', () => {
  for (const s of ['?konto=neu', '?utm_source=web&konto=neu', '?konto=neu&sprache=en']) assert.equal(startModus(s, false), 'signup', s);
});
test('zurück aus der Bestätigungs-Mail: Anmelden', () => assert.equal(startModus('?konto=neu', true), 'login'));
test('Umschalter „Schon ein Konto?“ bleibt im Formular', () => {
  const q = readFileSync(new URL('../src/auth/LoginScreen.tsx', import.meta.url), 'utf8');
  const anlegen = q.slice(q.indexOf("{mode === 'signup' && ("), q.indexOf("{mode === 'reset-request' && ("));
  assert.match(anlegen, /setMode\('login'\)/);
  assert.match(q, /startModus\(window\.location\.search, !!confirmReturn\)/);
});
test('neues Konto: Sprache der Seite geht mit, auf Deutsch bleibt die Anfrage wie sie war', () => {
  assert.deepEqual(anmeldeSprache('de'), {});
  // dieselben Werte wie in den Apps und in den Mail-Vorlagen
  assert.deepEqual(SPRACHEN.filter((s) => s !== 'de').map((s) => anmeldeSprache(s).data?.sprache).sort(), ['bg', 'cs', 'da', 'en', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv']);
  const q = readFileSync(new URL('../src/auth/LoginScreen.tsx', import.meta.url), 'utf8');
  assert.match(q, /auth\.signUp\(\{ email: email\.trim\(\), password, options: \{ emailRedirectTo: confirmUrl, \.\.\.anmeldeSprache\(sprache\(\)\) \} \}\)/);
  assert.equal((q.match(/anmeldeSprache\(/g) ?? []).length, 1); // nicht beim erneuten Senden und nicht bei Google
});
