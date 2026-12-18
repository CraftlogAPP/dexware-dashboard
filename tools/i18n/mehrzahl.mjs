// Mehrzahl im Büro-Dashboard (16.12.2026): Die Zähl-Ternäre im Quelltext (n === 1 ? 'Objekt' : 'Objekte') bleiben; ihr
// Mehrzahl-Zweig bekommt den Zählwert '#' (lib.mjs mehrzahlMarkieren, Liste in umbau.json „mehrzahl“). Sprachen, deren
// Mehrzahl mehr kennt als eins/sonst, führen dazu Formen „<schlüssel>#<form>“ — welche, sagt noetigeFormen():
//   pl: few (2–4, 22–24 …) + many (0, 5–21 …) · cs: few (2–4) · ro: few (0, 2–19, 101–119) · fr: one (0) · alle übrigen: keine
// (Kategorien nach Intl.PluralRules wie die App; „other“ = der Schlüssel selbst; 1 steht immer im Eins-Zweig.)

/** Formen, die Sprache s für einen Mehrzahl-Zweig braucht: jede Kategorie außer „other“, die eine ganze Zahl ≠ 1 trifft */
export function noetigeFormen(s) {
  const r = new Intl.PluralRules(s);
  const formen = new Set();
  for (let n = 0; n <= 1000; n++) {
    if (n === 1) continue;
    const c = r.select(n);
    if (c !== 'other') formen.add(c);
  }
  return [...formen].sort();
}

/** Schlüssel einer Mehrzahl-Form „basis#form“ → [basis, form], sonst null */
export function formSchluessel(k) {
  const m = /^(.+)#(zero|one|two|few|many)$/.exec(k);
  return m ? [m[1], m[2]] : null;
}
