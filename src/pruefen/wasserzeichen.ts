// Wasserzeichen „Erstellt mit <App> Free“ im Prüfbericht — wie die PDFs der Apps (pdf/report.ts: watermark, gleiche
// Lage, Größe und Farbe je App). Vorher druckte das Dashboard für Gratis-Betriebe einen Bericht OHNE Wasserzeichen —
// am PC gab es also, was die App nur mit Pro liefert (Paywall-Lücke, Qualitätsrunde 01.12.2026).
// Inline-Stil, damit jeder Bericht es ohne Änderung seines Stilblocks bekommt. Pro (oder Pro unklar → letzter sicherer
// Stand, sonst Pro: lib/proStand.ts fetchOrgPro) = kein Wasserzeichen.

/** Farbe je App wie im App-PDF (.watermark color) */
export const WASSERZEICHEN_FARBE: Record<string, string> = {
  leiterdex: 'rgba(37, 99, 235, 0.10)',
  feuerdex: 'rgba(185, 28, 28, 0.10)',
  toredex: 'rgba(185, 28, 28, 0.10)',
  gurtdex: 'rgba(185, 28, 28, 0.10)',
  hebedex: 'rgba(185, 28, 28, 0.10)',
  spieldex: 'rgba(234, 90, 71, 0.10)',
  geruestdex: 'rgba(245, 158, 11, 0.12)',
  regaldex: 'rgba(245, 158, 11, 0.12)',
};

export function wasserzeichenHtml(appId: string, appName: string, pro: boolean): string {
  if (pro) return '';
  const farbe = WASSERZEICHEN_FARBE[appId] ?? 'rgba(100, 116, 139, 0.10)';
  return `<div class="watermark" style="position:fixed;top:45%;left:0;right:0;text-align:center;transform:rotate(-24deg);font-size:44px;font-weight:800;color:${farbe};pointer-events:none">Erstellt mit ${appName} Free</div>`;
}
