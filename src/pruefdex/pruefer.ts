// PrüfDex-Büro-Dialoge wie die App: Prüfer-Qualifikation (mobile/src/lib/qualification.ts) und automatische, eindeutige
// Geräte-ID (mobile/src/screens/DeviceFormScreen.tsx saveNow). Reine Logik, getestet in tests/pruefdex-dialoge.test.mjs.
export { inspectorWithQualification } from './vorOrt/rows.ts';

/** Gegenstück zu inspectorWithQualification: „Name (Qualifikation)“ wieder zerlegen (wortgleich mit der App). */
export function splitInspector(full?: string | null): { name: string; qualification: string } {
  const s = (full ?? '').trim();
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(s);
  return m ? { name: m[1].trim(), qualification: m[2].trim() } : { name: s, qualification: '' };
}

/** Geräte-ID wie die App: eingetragen (getrimmt) oder leer → „PD-“ + letzte 5 Zeichen der Geräte-id, groß. */
export function geraeteId(eingabe: unknown, id: string): string {
  const t = typeof eingabe === 'string' ? eingabe.trim() : '';
  return t || `PD-${id.slice(-5).toUpperCase()}`;
}

/** Meldung wie die App, wenn die ID schon ein anderes Gerät hat (sonst findet der Scanner das falsche Gerät). */
export function idVergebenText(qr: string, anderesGeraet: string): string {
  return `Geräte-ID schon vergeben: „${qr}“ gehört bereits zu „${anderesGeraet}“. Bitte eine andere ID wählen oder das Feld leer lassen.`;
}

/** ilike-Muster für die exakte ID (Groß/klein egal; % und _ maskiert — wie findDeviceByQR der App). */
export function exaktMuster(qr: string): string {
  return qr.replace(/[\\%_]/g, (c) => `\\${c}`);
}
