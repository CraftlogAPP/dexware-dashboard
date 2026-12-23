/**
 * Handy-Ansicht für ALLE Bereiche (22.12.2026), einmal eingehängt in AppArea:
 *  1. Tabellen: Passt eine Tabelle in .table-wrap nicht auf den Schirm, wird jede Zeile zur Karte — erste Spalte als Titel,
 *     Status rechts daneben, darunter jeder Wert mit seiner Spaltenüberschrift. Vorher waren die hinteren Spalten
 *     abgeschnitten und nur durch seitliches Wischen zu finden. Passt die Tabelle, bleibt sie eine Tabelle.
 *  2. Navigation: Der gewählte Punkt rückt in den sichtbaren Bereich (die Leiste ist am Handy länger als der Schirm).
 *
 * Die Seiten bleiben unverändert: Hier werden nur data-Merkmale an die fertigen Zellen geschrieben, das Aussehen steht in
 * index.css („Tabellen als Karten“). Klassen dafür: th.titel = diese Spalte ist der Titel (sonst die erste), th.st = Status;
 * am .table-wrap „karten-kurz“ = lange Listen ohne Überschriften in ein, zwei Zeilen, „keine-karten“ = so lassen.
 */
import { useEffect } from 'react';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

const SCHMAL = '(max-width: 640px)';
/** Ab hier läuft das Menü waagrecht (index.css .app-nav) — breiter als SCHMAL, z. B. Handy quer oder kleines Tablet */
const MENUE_WAAGRECHT = '(max-width: 760px)';
const LEER = new Set(['', '—', '–', '-']);
const AUSNAHME = '.keine-karten, .wd-imp-table';

const text = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
const setze = (e: Element, name: string, wert: string | null) => {
  if (wert === null) { if (e.hasAttribute(name)) e.removeAttribute(name); } else if (e.getAttribute(name) !== wert) e.setAttribute(name, wert);
};

/** Art einer Zelle: leer (ausblenden), knopf (volle Breite), wahl (Kästchen vor dem Titel) oder ein Wert */
export function zellenArt(z: Element): 'leer' | 'knopf' | 'wahl' | 'wert' {
  const t = text(z);
  if (z.querySelector('input[type="checkbox"], input[type="radio"]') && !t) return 'wahl';
  if (z.querySelector('button, .btn')) return 'knopf';
  return LEER.has(t) && !z.querySelector('img, svg, input, select') ? 'leer' : 'wert';
}

/** Nur ein Abzeichen („aktiv“, „offen“) und sonst nichts → gehört neben den Titel */
const nurAbzeichen = (z: Element) => {
  const b = z.querySelectorAll('.badge');
  return b.length === 1 && text(b[0]) === text(z) && text(z).length <= 16;
};

function beschriften(tabelle: HTMLTableElement) {
  const kopf = tabelle.tHead?.rows[tabelle.tHead.rows.length - 1];
  if (!kopf) return;
  const spalten: { name: string; st: boolean; titel: boolean }[] = [];
  for (const k of kopf.cells) for (let i = 0; i < k.colSpan; i++) spalten.push({ name: i ? '' : text(k), st: k.classList.contains('st'), titel: k.classList.contains('titel') });
  const festerStatus = spalten.findIndex((s) => s.st);
  const festerTitel = spalten.findIndex((s) => s.titel);
  for (const teil of [...tabelle.tBodies, ...(tabelle.tFoot ? [tabelle.tFoot] : [])]) {
    for (const zeile of teil.rows) {
      let i = 0, titel = false, status = false;
      for (const z of zeile.cells) {
        const art = zellenArt(z);
        const breit = z.colSpan > 1;
        let rolle: string = breit ? 'breit' : art;
        if (!breit && !titel && (festerTitel < 0 ? art === 'wert' || art === 'knopf' : i === festerTitel)) { rolle = 'titel'; titel = true; }
        else if (!breit && !status && art === 'wert' && (i === festerStatus || (festerStatus < 0 && nurAbzeichen(z)))) { rolle = 'status'; status = true; }
        setze(z, 'data-zelle', rolle);
        setze(z, 'data-spalte', rolle === 'wert' ? spalten[i]?.name || null : null);
        i += z.colSpan;
      }
    }
  }
}

/** Lange Listen: am Handy zuerst so viele Karten, der Rest auf Knopfdruck (CSS „data-gekuerzt“ zählt gleich) */
const ZUERST = 40;

/** Der Knopf hängt als letztes Element im .table-wrap — React fügt davor ein und fasst ihn nicht an. */
function kuerzen(huelle: HTMLElement, t: HTMLTableElement) {
  let knopf = huelle.querySelector<HTMLButtonElement>(':scope > .karten-mehr');
  const mehr = [...t.tBodies].reduce((n, b) => n + b.rows.length, 0) - ZUERST;
  // ein kleiner Rest (bis 5) steht gleich mit da; mehrere Körper (Gruppen) nicht kürzen
  if (mehr <= 5 || t.tBodies.length > 1 || t.hasAttribute('data-alle')) {
    knopf?.remove();
    setze(t, 'data-gekuerzt', null);
    return;
  }
  setze(t, 'data-gekuerzt', '');
  if (!knopf) {
    knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.className = 'btn ghost karten-mehr';
    knopf.addEventListener('click', () => {
      const jetzt = huelle.querySelector<HTMLTableElement>(':scope > table');
      if (jetzt) { setze(jetzt, 'data-alle', ''); kuerzen(huelle, jetzt); }
    });
    huelle.appendChild(knopf);
  }
  const wort = $t('rahmen.components.ui.weitereAnzeigen', { n: mehr });
  if (knopf.textContent !== wort) knopf.textContent = wort;
}

function tabellen(wurzel: HTMLElement, neuMessen: boolean) {
  for (const huelle of wurzel.querySelectorAll<HTMLElement>('.table-wrap')) {
    const t = huelle.querySelector<HTMLTableElement>(':scope > table');
    if (!t || huelle.matches(AUSNAHME) || !t.tHead) continue;
    // Seite bringt ihre eigenen Karten mit (z. B. ObjektDex „Objekte“, „Einsätze“) → nicht doppelt
    const zeile = t.tBodies[0]?.rows[0];
    if (!t.hasAttribute('data-karten') && zeile && getComputedStyle(zeile).display !== 'table-row') continue;
    if (neuMessen) t.removeAttribute('data-karten');
    if (!t.hasAttribute('data-karten') && huelle.scrollWidth <= huelle.clientWidth + 1) continue;
    beschriften(t);
    setze(t, 'data-karten', '');
    kuerzen(huelle, t);
  }
}

/**
 * Gewählten Menüpunkt in die Mitte der Leiste rücken — nur, wenn er sich geändert hat (sonst wischt man gegen die Leiste an)
 * oder die Leiste selbst: Punkte kommen erst mit der Rolle dazu (Team, Abo), dann stünde der gewählte wieder draußen. Hat
 * jemand seither von Hand gewischt, bleibt die Leiste stehen.
 */
type Zuletzt = { ziel: string | null; laenge: number; stand: number };
function navigation(wurzel: HTMLElement, zuletzt: Zuletzt) {
  const leiste = wurzel.querySelector<HTMLElement>('.app-nav');
  const an = leiste?.querySelector<HTMLElement>('a.active');
  if (!leiste || !an) return;
  const ziel = an.getAttribute('href');
  const laenge = leiste.scrollWidth;
  const gewischt = Math.abs(leiste.scrollLeft - zuletzt.stand) > 2;
  if (ziel === zuletzt.ziel && (laenge === zuletzt.laenge || gewischt)) return;
  zuletzt.ziel = ziel;
  zuletzt.laenge = laenge;
  const l = leiste.getBoundingClientRect(), a = an.getBoundingClientRect();
  leiste.scrollLeft += a.left - l.left - (l.width - a.width) / 2;
  zuletzt.stand = leiste.scrollLeft;
}

export function useHandyAnsicht(wurzelRef: { current: HTMLElement | null }) {
  useEffect(() => {
    const wurzel = wurzelRef.current;
    if (!wurzel || typeof matchMedia === 'undefined') return;
    const schmal = matchMedia(SCHMAL);
    const waagrecht = matchMedia(MENUE_WAAGRECHT);
    const zuletzt: Zuletzt = { ziel: null, laenge: 0, stand: 0 };
    let bild = 0, breite = window.innerWidth, neu = false;
    const lauf = () => {
      bild = 0;
      if (waagrecht.matches) navigation(wurzel, zuletzt);
      if (!schmal.matches) return;
      tabellen(wurzel, neu);
      neu = false;
    };
    const anstossen = () => { if (!bild) bild = requestAnimationFrame(lauf); };
    const gedreht = () => {
      if (window.innerWidth === breite) return; // Adressleiste ein/aus ändert nur die Höhe
      breite = window.innerWidth;
      neu = true;
      zuletzt.ziel = null;
      anstossen();
    };
    const wache = new MutationObserver(anstossen);
    wache.observe(wurzel, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', gedreht);
    anstossen();
    return () => {
      wache.disconnect();
      window.removeEventListener('resize', gedreht);
      cancelAnimationFrame(bild);
    };
  }, [wurzelRef]);
}
