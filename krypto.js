// Verschlüsselung mit den Bordmitteln des Browsers (WebCrypto).
// - Hauptschlüssel (zufällig, AES-256-GCM) verschlüsselt die Kartei.
// - Er liegt nur verpackt auf dem Gerät: einmal mit dem Team-Code, einmal mit dem Wiederherstellungsschlüssel.
// - Kundenbögen werden mit einem öffentlichen Schlüssel „eingeworfen“: Im Kundenmodus kann die App schreiben, aber nichts lesen.
const S = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const RUNDEN = 600000;
const zufall = n => crypto.getRandomValues(new Uint8Array(n));
export const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
const u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const aes = (roh, nutz = ['encrypt', 'decrypt']) => S.importKey('raw', roh, 'AES-GCM', false, nutz);

async function packe(key, bytes, zweck) {
  const iv = zufall(12);
  return { iv: b64(iv), ct: b64(await S.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(zweck) }, key, bytes)) };
}
const oeffne = (key, p, zweck) => S.decrypt({ name: 'AES-GCM', iv: u8(p.iv), additionalData: enc.encode(zweck) }, key, u8(p.ct));

async function codeKey(code, salt, runden) {
  const k = await S.importKey('raw', enc.encode(code.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return aes(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: runden }, k, 256));
}

// Wiederherstellungsschlüssel: 160 Bit, gut abschreibbar (ohne I, L, O, U)
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function neuerWk() {
  const z = zufall(32); let s = '';
  z.forEach((b, i) => { if (i && i % 4 === 0) s += '-'; s += ALPHABET[b & 31]; });
  return s;
}
export const wkNormal = s => s.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
async function wkKey(wk, salt) {
  const k = await S.importKey('raw', enc.encode(wkNormal(wk)), 'HKDF', false, ['deriveBits']);
  return aes(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('presso-wk') }, k, 256));
}

async function verpackeCode(roh, code) {
  const salt = zufall(16);
  return { salt: b64(salt), runden: RUNDEN, ...await packe(await codeKey(code, salt, RUNDEN), roh, 'code') };
}
async function verpackeWk(roh, wk) {
  const salt = zufall(16);
  return { salt: b64(salt), ...await packe(await wkKey(wk, salt), roh, 'wk') };
}

export async function neuerTresor(code) {
  const roh = zufall(32), wk = neuerWk(), mk = await aes(roh);
  const paar = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const tresor = {
    v: 1,
    pub: await S.exportKey('jwk', paar.publicKey),
    priv: await packe(mk, enc.encode(JSON.stringify(await S.exportKey('jwk', paar.privateKey))), 'priv'),
    code: await verpackeCode(roh, code),
    wk: await verpackeWk(roh, wk),
  };
  return { tresor, wk };
}

async function schluessel(tresor, roh) {
  const mk = await aes(roh);
  const jwk = JSON.parse(dec.decode(await oeffne(mk, tresor.priv, 'priv')));
  return { mk, priv: await S.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) };
}
// werfen einen Fehler, wenn Code bzw. Schlüssel nicht stimmt
const rohCode = async (t, code) => oeffne(await codeKey(code, u8(t.code.salt), t.code.runden), t.code, 'code');
const rohWk = async (t, wk) => oeffne(await wkKey(wk, u8(t.wk.salt)), t.wk, 'wk');
export const oeffneMitCode = async (t, code) => schluessel(t, await rohCode(t, code));
export const oeffneMitWk = async (t, wk) => schluessel(t, await rohWk(t, wk));
export const codeAendern = async (t, alt, neu) => ({ ...t, code: await verpackeCode(await rohCode(t, alt), neu) });
export const codeNeuMitWk = async (t, wk, neu) => ({ ...t, code: await verpackeCode(await rohWk(t, wk), neu) });
export async function wkErneuern(t, code) {
  const wk = neuerWk();
  return { tresor: { ...t, wk: await verpackeWk(await rohCode(t, code), wk) }, wk };
}

export const verschluessle = (mk, obj, zweck) => packe(mk, enc.encode(JSON.stringify(obj)), zweck);
export const entschluessle = async (mk, p, zweck) => JSON.parse(dec.decode(await oeffne(mk, p, zweck)));

async function gemeinsam(priv, pub) {
  const bits = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  const k = await S.importKey('raw', bits, 'HKDF', false, ['deriveBits']);
  return aes(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('presso-eingang') }, k, 256));
}
const pubImport = jwk => S.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
export async function einwerfen(pubJwk, obj, zweck) {
  const e = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const key = await gemeinsam(e.privateKey, await pubImport(pubJwk));
  return { epk: await S.exportKey('jwk', e.publicKey), ...await verschluessle(key, obj, zweck) };
}
export const herausnehmen = async (priv, p, zweck) => entschluessle(await gemeinsam(priv, await pubImport(p.epk)), p, zweck);
