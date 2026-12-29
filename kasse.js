// Liste für die Kasse: nur Name, Geburtsdatum und Kontakt. Wird hier so verschlüsselt, dass nur der Studio-PC sie öffnen kann.
// Gegenstück am PC: Werkzeuge/kassen_uebergabe/kassenliste.ps1. Der Schlüssel unten ist der öffentliche Teil, damit lässt sich nur verschließen.
import { b64 } from './krypto.js';
const PC = { kty: 'RSA', n: '3jL_EH3juvhYflfqZH-zRlwn7ZwkOjyjJMstaAUQRVW9p_YsAfOoVkmkJAH6yePnKgKMTLwYcp4SVnquoiREkZZw1NUuE14WSxSlp0mGb1lLwAmpog6ohivlsLwqY2aSAt0HVpJhFLoSBEBbfyO8-1hLInWAG5g2iydbsrxi7G4j0aygHU2-qjdskmrqzObga6CMU-hp2_RNzPMvwuXIQ-ZhAYCyEgru-n27FfwxpM5ij_3Tr3qq6O2fk7icuPdCL8QFlNGkgTOoKpIaLwCikcmRNEN1WYl9japL3tbCoWApEnbx3KTwL7vOUx8kZe9gib5hSs7Af8wFNMejj3tqv5bi80KN_Uwhf_mxNcco9gAHM4NbosMvguYiDgir7oDYIn4EilKdEq74H35jnzKo5G6g3cPqcZXfHc0hK1jPdb4LNfvgNnvkKDIe4ROr1UDejttH1B2O9lURo76ODtD7Gd6c24TL_yD21190MsKrkmnamEacq4SF-ZZ48O3CtNq5', e: 'AQAB' };
const enc = new TextEncoder(), S = crypto.subtle;
export async function kassenliste(quelle, kunden) {
  const am = new Date().toISOString(), k = crypto.getRandomValues(new Uint8Array(64)), iv = crypto.getRandomValues(new Uint8Array(16));
  const pc = await S.importKey('jwk', PC, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const aes = await S.importKey('raw', k.slice(0, 32), 'AES-CBC', false, ['encrypt']), mac = await S.importKey('raw', k.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const ct = new Uint8Array(await S.encrypt({ name: 'AES-CBC', iv }, aes, enc.encode(JSON.stringify({ kunden }))));
  const kopf = enc.encode(`v1|${quelle}|${am}|`), alles = new Uint8Array(kopf.length + iv.length + ct.length); alles.set(kopf); alles.set(iv, kopf.length); alles.set(ct, kopf.length + iv.length);
  const text = JSON.stringify({ typ: 'sonnencenter-kassenliste', v: 1, quelle, am, key: b64(await S.encrypt({ name: 'RSA-OAEP' }, pc, k)), iv: b64(iv), ct: b64(ct), mac: b64(await S.sign('HMAC', mac, alles)) });
  return new File([text], `Kassenliste_${am.slice(0, 19).replace(/[:]/g, '').replace('T', '_')}_${quelle}.txt`, { type: 'text/plain' });
}
