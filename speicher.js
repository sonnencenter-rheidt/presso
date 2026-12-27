// Lokale Datenbank auf dem iPad (IndexedDB). Hier landen ausschließlich verschlüsselte Pakete und technische Angaben.
let db;
export function oeffneDb() {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open('presso', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('meta');
      r.result.createObjectStore('kunden', { keyPath: 'id' });
      r.result.createObjectStore('eingang', { keyPath: 'id' });
    };
    r.onsuccess = () => { db = r.result; ok(db); };
    r.onerror = () => fehler(r.error);
  });
}
const warte = r => new Promise((ok, f) => { r.onsuccess = () => ok(r.result); r.onerror = () => f(r.error); });
export const meta = k => warte(db.transaction('meta').objectStore('meta').get(k));
export const alle = laden => warte(db.transaction(laden).objectStore(laden).getAll());
export const anzahl = laden => warte(db.transaction(laden).objectStore(laden).count());
// Mehrere Änderungen ganz oder gar nicht
export function schreibe(fn) {
  return new Promise((ok, f) => {
    const t = db.transaction(['meta', 'kunden', 'eingang'], 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok(); t.onerror = () => f(t.error); t.onabort = () => f(t.error || new Error('abgebrochen'));
    fn({ meta: t.objectStore('meta'), kunden: t.objectStore('kunden'), eingang: t.objectStore('eingang') });
  });
}
export const setzeMeta = (k, v) => schreibe(s => s.meta.put(v, k));
