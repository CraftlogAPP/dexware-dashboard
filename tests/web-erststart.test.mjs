// WinterDex-Erststart im Browser (src/winterdex/Onboarding.tsx) – wie die App ab 1.1.8.   Aufruf: node tests/web-erststart.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const { namensVorschlag } = await lade('src/winterdex/namensVorschlag.ts');
check('Name aus dem Google-Konto', namensVorschlag({ full_name: ' Max  Huber ' }) === 'Max Huber' && namensVorschlag({ name: 'Hausmeisterservice Huber' }) === 'Hausmeisterservice Huber');
check('kein Vorschlag aus Adresse, Nummer, leeren Angaben', ['a@b.at', '0664 123456', '', 'X'].every((n) => namensVorschlag({ full_name: n }) === '') && namensVorschlag(undefined) === '');

const app = ['WinterDex', 'WinterDex-wt-s-feinschliff'].map((r) => path.join(process.env.WINTERDEX_REPO ?? path.join(WURZEL, '..', r), 'mobile/src/lib/namensVorschlag.ts')).find((p) => existsSync(p));
if (app) check('1:1-Kopie der App (ohne die Kopfzeile)', quelle('src/winterdex/namensVorschlag.ts').split('\n').slice(1).join('\n') === readFileSync(app, 'utf8').replace(/\r\n/g, '\n'), app);
else console.log('  (übersprungen: keine WinterDex-Arbeitskopie mit namensVorschlag.ts)');

const s = quelle('src/winterdex/Onboarding.tsx');
const formular = s.slice(s.indexOf("{mode === 'create' ? ("), s.indexOf('void join();'));
const stelle = (t) => formular.indexOf(t);
check('Name steht schon im Feld, erstes Tippen ersetzt ihn', /const \[name, setName\] = useState\(vorschlag\);/.test(s) && /if \(vorschlag && name === vorschlag\) e\.target\.select\(\);/.test(formular));
check('Reihenfolge: Name, Land, Knopf „Betrieb anlegen“, dann erst Adresse und Empfehlungs-Code', stelle('value={name}') > 0 && stelle('value={name}') < stelle('auswahl.map') && stelle('auswahl.map') < stelle('wd.Onboarding.betriebAnlegen') && stelle('wd.Onboarding.betriebAnlegen') < stelle('<details className="wd-weitere">') && stelle('<details className="wd-weitere">') < stelle('value={address}') && stelle('value={address}') < stelle('value={refCode}'));
check('andere Sprachen: nur das erkannte Land und „Anderes Land …“, sonst die ganze Liste', /const auswahl = nurVorwahl \? \[vorwahl\] :/.test(s) && /\{\(nurVorwahl \|\| \(weitere\.length > 0 && !zeigeWeitere\)\) && \(/.test(s));
check('ohne Namen weiter eine klare Meldung', /if \(!name\.trim\(\)\) return setError\(\$t\('wd\.Onboarding\.bitteDenBetriebsnamenEingeben'\)\);/.test(s));
ende();
