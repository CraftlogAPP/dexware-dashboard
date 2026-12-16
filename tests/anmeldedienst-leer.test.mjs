// Anmeldedienst antwortet nicht (04.12.2026, Regel 1 zum BaumDex-Portal): auth-js meldet bei 502/503/504 und Netzfehlern
// JSON.stringify(Response) = „{}“ bzw. eine leere Meldung — Registrierung, Anmeldung und Passwort vergessen zeigen dann einen
// deutschen Satz statt „{}“.  Aufruf: node tests/anmeldedienst-leer.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
let fail = 0;
const ok = (name, cond) => { console.log((cond ? '  ✔ ' : '  ✘ ') + name); if (!cond) fail++; };
const src = readFileSync(new URL('../src/auth/LoginScreen.tsx', import.meta.url), 'utf8');
const i = src.indexOf('function signupErrorText(raw: string): string {');
const koerper = src.slice(i, src.indexOf('\n}', i));
ok('signupErrorText prüft leer/„{}“ zuerst', /raw\.trim\(\) === '\{\}'/.test(koerper) && koerper.indexOf("'{}'") < koerper.indexOf('already'));
ok('Satz „Der Anmeldedienst antwortet gerade nicht“', koerper.includes('Der Anmeldedienst antwortet gerade nicht. Bitte in einer Minute erneut versuchen.'));
ok('Anmeldung und Passwort vergessen fallen auf signupErrorText zurück', /function loginErrorText[\s\S]*?return signupErrorText\(raw\);/.test(src) && /function resetErrorText[\s\S]*?return signupErrorText\(raw\);/.test(src));
console.log(fail ? `\n${fail} Fehler` : '\nalle grün');
process.exitCode = fail ? 1 : 0;
