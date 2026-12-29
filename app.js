import * as K from './krypto.js';
import { kassenliste } from './kasse.js';
import * as D from './speicher.js';
import { Pdf } from './pdf.js';
import { FASSUNG, BOGEN_STAND, KASSE_AB, FRAGEN, FRAGE_MIT_TEXT, FRAGE_SEITEN, FESTER_AUSSCHLUSS, WICHTIG, ERKLAERUNGEN, DATENSCHUTZ_INFO,
  STANDARD_FELDER, ERSTER_VORSCHLAG, PROGRAMM_INFO, PROGRAMM_KURZ } from './bogen.js';

/* ---------- Werkzeug ---------- */
const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
const app = $('#app');
class Roh { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const teil = v => v == null || v === false ? '' : v instanceof Roh ? v.s : Array.isArray(v) ? v.map(teil).join('') : esc(v);
const h = (t, ...w) => new Roh(t.reduce((a, s, i) => a + teil(w[i - 1]) + s));     // maskiert alle Werte automatisch
const zwei = n => String(n).padStart(2, '0');
const tagIso = d => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const heute = () => tagIso(new Date());
const datum = iso => { const [j, m, t] = iso.slice(0, 10).split('-'); return `${t}.${m}.${j}`; };
const zeitpunkt = iso => { const d = new Date(iso); return `${datum(tagIso(d))}, ${zwei(d.getHours())}:${zwei(d.getMinutes())} Uhr`; };
const tag = iso => { const [j, m, t] = iso.slice(0, 10).split('-').map(Number); return new Date(j, m - 1, t, 12); };
const tageZwischen = (a, b) => Math.round((tag(b) - tag(a)) / 864e5);
const plusMonate = (iso, n) => {
  const [j, m, t] = iso.slice(0, 10).split('-').map(Number), letzter = new Date(j, m + n, 0).getDate();
  return tagIso(new Date(j, m - 1 + n, Math.min(t, letzter), 12));
};
const alter = geb => { const h0 = heute(); return +h0.slice(0, 4) - +geb.slice(0, 4) - (h0.slice(5) < geb.slice(5) ? 1 : 0); };
const normal = s => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const vollname = a => `${a.vorname} ${a.nachname}`;
const id = () => crypto.randomUUID();

let aktionen = {}, toastUhr;
function zeige(inhalt, akt = {}, klasse = '') { aktionen = akt; app.className = klasse; app.innerHTML = teil(inhalt); scrollTo(0, 0); }
function toast(t, schlecht) {
  const e = $('#toast'); e.textContent = t; e.className = 'an' + (schlecht ? ' schlecht' : '');
  clearTimeout(toastUhr); toastUhr = setTimeout(() => e.className = '', schlecht ? 6000 : 3200);
}
// Fenster über der Seite. akt-Funktionen dürfen false zurückgeben, dann bleibt es offen.
function dialog(inhalt, akt = {}, { breit } = {}) {
  dialogeZu();
  const d = document.createElement('dialog'); d.className = breit ? 'breit' : ''; d.innerHTML = teil(inhalt); d.akt = akt;
  d.addEventListener('cancel', e => e.preventDefault());
  document.body.append(d); d.showModal(); d.scrollTop = 0; return d;
}
const dialogeZu = () => $$('dialog').forEach(d => { d.close(); d.remove(); });
const frage = (titel, text, ja, nein = 'Abbrechen', gefahr) => new Promise(ok => dialog(
  h`<h2>${titel}</h2><p>${text}</p><div class="knoepfe"><button data-a="nein">${nein}</button><button class="${gefahr ? 'gefahr' : 'gold'}" data-a="ja">${ja}</button></div>`,
  { ja: () => ok(true), nein: () => ok(false) }));

document.addEventListener('click', e => {
  const z = e.target.closest('[data-zeig]'); if (!z) return; const f = $('input', z.parentNode), an = f.classList.toggle('geheim');
  z.textContent = an ? 'Anzeigen' : 'Verbergen'; z.setAttribute('aria-pressed', !an); f.focus();
});
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const d = el.closest('dialog'), fn = (d ? d.akt : aktionen)[el.dataset.a];
  if (!fn && !(d && el.dataset.a === 'zu')) return;
  if (el.tagName === 'BUTTON') el.disabled = true;                      // schützt vor Doppeltipp
  try {
    const r = fn ? await fn(el, e) : undefined;
    if (d && r !== false && d.isConnected) { d.close(); d.remove(); }
  } catch (x) { console.error(x); toast('Das hat nicht geklappt: ' + (x.message || x.name), true); }
  finally { el.disabled = false; }
});
document.addEventListener('submit', e => { e.preventDefault(); $('[data-enter]', e.target)?.click(); });
document.addEventListener('input', e => { const fn = e.target.dataset?.i && aktionen[e.target.dataset.i]; if (fn) fn(e.target); });

/* ---------- Gerät ---------- */
const IOS = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(navigator.userAgent);
const GERAET = IOS ? (/iPhone/.test(navigator.userAgent) ? 'iPhone' : 'iPad') : ANDROID ? (Math.min(screen.width, screen.height) < 600 ? 'Handy' : 'Tablet') : 'Gerät';
let installieren = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installieren = e; if (!tresor && !istApp()) einrichten(); });
// Zurück-Taste von Android: ein Schritt zurück in der App statt App zu und Eingaben weg
history.replaceState({ basis: 1 }, ''); history.pushState({ app: 1 }, '');
addEventListener('popstate', () => {
  history.pushState({ app: 1 }, '');
  const d = $('dialog'); if (d) return $('[data-a=zu],[data-a=nein]', d)?.click();
  ($('#app [data-a=zurueck]') || $('#app [data-a=kartei]') || $('#app [data-a=abbruch]'))?.click();
});

/* ---------- Zustand ---------- */
let tresor = null, offen = null;            // offen = { mk, priv } nur solange das Team angemeldet ist
let kunden = new Map(), einst = null, status = {}, defekt = 0, vorSperren = null;
const standardEinst = () => ({ felder: structuredClone(STANDARD_FELDER), bogenMonate: 12 });
const speichertStatus = neu => { status = { ...status, ...neu }; return D.setzeMeta('status', status); };

async function speichereKunden(liste, { loeschen = [], eingangWeg = [] } = {}) {
  const pakete = await Promise.all(liste.map(async k => ({ id: k.id, ...await K.verschluessle(offen.mk, k, 'kunde:' + k.id) })));
  const neu = { ...status, geaendert: new Date().toISOString() };
  await D.schreibe(s => {
    pakete.forEach(p => s.kunden.put(p)); loeschen.forEach(i => s.kunden.delete(i)); eingangWeg.forEach(i => s.eingang.delete(i));
    s.meta.put(neu, 'status');
  });
  status = neu; liste.forEach(k => kunden.set(k.id, k)); loeschen.forEach(i => kunden.delete(i));
}
// Erst speichern, dann im Speicher übernehmen – bei einem Fehler bleibt der alte Stand sichtbar.
async function aendere(k, fn) { const neu = structuredClone(k); fn(neu); await speichereKunden([neu]); return neu; }
async function speichereEinst(neu) {
  const p = await K.verschluessle(offen.mk, neu, 'einst'), st = { ...status, geaendert: new Date().toISOString() };
  await D.schreibe(s => { s.meta.put(p, 'einst'); s.meta.put(st, 'status'); }); einst = neu; status = st;
}

/* ---------- Sperre ---------- */
const TEAM_PAUSE = 5 * 60e3, KUNDE_PAUSE = 4 * 60e3, HINTERGRUND = 60e3;
let letzteEingabe = Date.now(), imHintergrundSeit = 0, bogen = null;
const kanal = 'BroadcastChannel' in window ? new BroadcastChannel('presso') : null;
if (kanal) kanal.onmessage = () => { if (offen) sperren(); };            // nur ein Fenster darf offen sein

async function sperren(ziel = start) {
  const retten = vorSperren; vorSperren = null;
  if (retten && offen) try { await retten(); } catch (x) { console.error(x); }
  offen = null; kunden = new Map(); einst = null; dialogeZu(); $('#toast').className = ''; await ziel();
}
['pointerdown', 'keydown', 'touchmove'].forEach(n => document.addEventListener(n, () => { letzteEingabe = Date.now(); }, { passive: true, capture: true }));
function pruefeRuhe() {
  const ruhe = Date.now() - letzteEingabe;
  if (offen && ruhe > TEAM_PAUSE) sperren();
  else if (bogen && ruhe > KUNDE_PAUSE + 60e3) { bogen = null; dialogeZu(); start(); }
  else if (bogen && ruhe > KUNDE_PAUSE && !$('dialog.ruhe')) dialog(h`<h2>Bist du noch da?</h2><p>Sonst löschen wir deine Eingaben gleich, damit sie niemand anderes sieht.</p>
    <div class="knoepfe"><button class="gold gross" data-a="zu">Ja, weiter</button></div>`).classList.add('ruhe');
}
setInterval(pruefeRuhe, 5000);
document.addEventListener('visibilitychange', () => {
  $('#vorhang').hidden = document.visibilityState === 'visible';         // App-Umschalter zeigt keine Kundendaten
  if (document.visibilityState === 'hidden') { imHintergrundSeit = Date.now(); return; }
  if (offen && Date.now() - imHintergrundSeit > HINTERGRUND) sperren(); else pruefeRuhe();
});

/* ---------- Start ---------- */
const kopf = (rechts = '') => h`<header class="kopf"><img src="logo.svg" alt="Sonnencenter Rheidt">${rechts}</header>`;
async function start() {
  bogen = null; vorSperren = null;
  if (!tresor) return einrichten();
  const n = await D.anzahl('eingang');
  zeige(h`<div class="start"><img class="logo" src="logo.svg" alt="Sonnencenter Rheidt">
    <h1>Pressotherapie</h1><p class="lead">Schön, dass du da bist. Vor deiner ersten Anwendung beantworte uns bitte ein paar kurze Fragen.</p>
    <button class="gold riesig" data-a="los">Fragebogen starten</button>
    <p class="klein">Dauert etwa 3 Minuten. Deine Angaben behandeln wir vertraulich.<br>Wellness-Anwendung, keine medizinische Behandlung.</p></div>
    <button class="teamknopf" data-a="team">Team${n ? h` <b class="zahl" aria-label="${n} neue Bögen">${n}</b>` : ''}</button>`,
    { los: () => bogenStart(), team: anmelden }, 'mitwelle');
}

/* ---------- Kundenbogen ---------- */
function bogenStart(vorgabe = null) {
  letzteEingabe = Date.now();
  bogen = { schritt: 0, kundeId: vorgabe?.id || null, a: { vorname: '', nachname: '', geburt: '', telefon: '', email: '', ...(vorgabe?.a || {}) },
    antworten: FRAGEN.map(() => null), bemerkung: '', erklaerungen: ERKLAERUNGEN.map(() => false), striche: [], kopie: false, breite: 1 };
  bogenZeigen();
}
const SCHRITTE = ['angaben', 'fragen0', 'fragen1', 'fragen2', 'pruefen', 'erklaerung', 'unterschrift'];
function bogenRahmen(titel, inhalt, akt, weiter = 'Weiter') {
  const b = bogen;
  const zurueck = () => { merke(); b.schritt--; bogenZeigen(); };
  zeige(h`${kopf(h`<button class="leise" data-a="abbruch">Abbrechen</button>`)}
    <div class="fortschritt" role="progressbar" aria-valuemin="1" aria-valuemax="${SCHRITTE.length}" aria-valuenow="${b.schritt + 1}">${SCHRITTE.map((_, i) => h`<i class="${i <= b.schritt ? 'da' : ''}"></i>`)}</div>
    <form class="blatt" autocomplete="off" novalidate><h1>${titel}</h1>${inhalt}
    <p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss">${b.schritt ? h`<button type="button" data-a="zurueck">Zurück</button>` : h`<span></span>`}<button type="button" class="gold gross" data-a="weiter" data-enter>${weiter}</button></div></form>`,
    { zurueck, abbruch: async () => { if (await frage('Fragebogen abbrechen?', 'Deine Eingaben werden dann gelöscht.', 'Ja, löschen', 'Weiter ausfüllen')) start(); }, ...akt });
}
let merke = () => {};
const fehler = t => { const f = $('#fehler'); f.textContent = t; f.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
const naechster = () => { bogen.schritt++; bogenZeigen(); };
const eingabe = (name, label, wert, extra = '') => h`<label class="feld"><span>${label}</span><input name="${name}" value="${wert}" autocomplete="off" autocorrect="off" spellcheck="false" ${new Roh(extra)}></label>`;
const geburtFelder = geb => { const [j, m, t] = geb ? geb.split('-') : ['', '', '']; return h`<fieldset class="feld geburt"><legend>Geburtsdatum</legend>
  <input name="gt" aria-label="Tag" placeholder="TT" inputmode="numeric" maxlength="2" value="${t}" data-i="geb" autocomplete="off"><input name="gm" aria-label="Monat" placeholder="MM" inputmode="numeric" maxlength="2" value="${m}" data-i="geb" autocomplete="off"><input name="gj" aria-label="Jahr" placeholder="JJJJ" inputmode="numeric" maxlength="4" value="${j}" data-i="geb" autocomplete="off"></fieldset>`; };
const gebSprung = el => { el.value = el.value.replace(/\D/g, ''); if (el.value.length === el.maxLength && el.name !== 'gj') el.nextElementSibling.focus(); };
function leseAngaben(w) {
  const v = n => $(`[name=${n}]`, w).value.trim().replace(/\s+/g, ' ');
  const t = +v('gt'), m = +v('gm'), j = +v('gj'), d = new Date(j, m - 1, t, 12);
  const gut = v('gj').length === 4 && d.getFullYear() === j && d.getMonth() === m - 1 && d.getDate() === t && tagIso(d) <= heute() && j > +heute().slice(0, 4) - 115;
  return { a: { vorname: v('vorname'), nachname: v('nachname'), geburt: gut ? tagIso(d) : '', telefon: v('telefon'), email: v('email') }, roh: [v('gt'), v('gm'), v('gj')] };
}
function pruefeAngaben(a) {
  if (!a.vorname || !a.nachname) return 'Bitte trag Vor- und Nachnamen ein.';
  if (!a.geburt) return 'Bitte prüf das Geburtsdatum, zum Beispiel 05 03 1980.';
  if (a.telefon.replace(/\D/g, '').length < 5) return 'Bitte trag eine Telefonnummer ein.';
  if (a.email && !/^\S+@\S+\.\S+$/.test(a.email)) return 'Bitte prüf die E-Mail-Adresse. Du kannst das Feld auch leer lassen.';
}
const angabenFelder = a => h`<div class="zweier">${eingabe('vorname', 'Vorname', a.vorname, 'autocapitalize="words"')}${eingabe('nachname', 'Nachname', a.nachname, 'autocapitalize="words"')}
  ${geburtFelder(a.geburt)}${eingabe('telefon', 'Telefon', a.telefon, 'inputmode="tel"')}${eingabe('email', 'E-Mail (freiwillig, auch für deine Kopie)', a.email, 'inputmode="email" autocapitalize="off"')}</div>`;

function bogenZeigen() {
  const b = bogen, s = SCHRITTE[b.schritt]; merke = () => {};
  if (s === 'angaben') {
    merke = () => { b.a = leseAngaben(app).a; };
    bogenRahmen('Deine Angaben', angabenFelder(b.a), { geb: gebSprung, weiter: () => { merke(); const f = pruefeAngaben(b.a); f ? fehler(f) : naechster(); } });
  } else if (s.startsWith('fragen')) {
    const [von, bis] = FRAGE_SEITEN[+s.slice(6)];
    merke = () => { const t = $('[name=bemerkung]'); if (t) b.bemerkung = t.value.trim(); };
    bogenRahmen('Gesundheitsfragen', h`<p class="klein">Frage ${von + 1} bis ${bis} von ${FRAGEN.length}</p><div class="fragen">${FRAGEN.slice(von, bis).map((f, n) => { const i = von + n; return h`<div class="frage" data-f="${i}" role="group" aria-label="Frage ${i + 1}"><i>${i + 1}</i><p>${f}</p><div class="janein">
      ${[['ja', true], ['nein', false]].map(([t, w]) => h`<button type="button" class="${b.antworten[i] === w ? 'an' : ''}" aria-pressed="${b.antworten[i] === w}" data-a="antwort" data-w="${t}">${t}</button>`)}</div>
      ${i === FRAGE_MIT_TEXT ? h`<label class="mehr" ${b.antworten[i] ? '' : new Roh('hidden')}><span>Magst du kurz schreiben, was? (freiwillig)</span><textarea name="bemerkung" rows="2" maxlength="500" autocomplete="off" spellcheck="false">${b.bemerkung}</textarea></label>` : ''}</div>`; })}</div>`, {
      antwort: el => {
        const f = el.closest('.frage'), i = +f.dataset.f; b.antworten[i] = el.dataset.w === 'ja'; f.classList.remove('fehlt'); $('#fehler').textContent = '';
        $$('.janein button', f).forEach(k => { const an = k === el; k.classList.toggle('an', an); k.setAttribute('aria-pressed', an); });
        const m = $('.mehr', f); if (m) m.hidden = !b.antworten[i];
      },
      weiter: () => {
        merke(); const offene = $$('.frage').filter(f => b.antworten[+f.dataset.f] === null); offene.forEach(f => f.classList.add('fehlt'));
        offene.length ? fehler(offene.length === 1 ? 'Eine Antwort fehlt noch.' : `Es fehlen noch ${offene.length} Antworten.`) : naechster();
      } });
  } else if (s === 'pruefen') {
    if (!b.antworten[FRAGE_MIT_TEXT]) b.bemerkung = '';
    const ja = FRAGEN.map((f, i) => i).filter(i => b.antworten[i]);
    bogenRahmen('Stimmt alles?', h`<table class="liste"><tr><th>Name</th><td>${vollname(b.a)}</td></tr><tr><th>Geburtsdatum</th><td>${datum(b.a.geburt)}</td></tr><tr><th>Telefon</th><td>${b.a.telefon}</td></tr>${b.a.email && h`<tr><th>E-Mail</th><td>${b.a.email}</td></tr>`}</table>
      <h2>Mit „ja“ beantwortet</h2>${ja.length ? h`<ul>${ja.map(i => h`<li>${FRAGEN[i]}${i === FRAGE_MIT_TEXT && b.bemerkung ? h`<br><em>${b.bemerkung}</em>` : ''}</li>`)}</ul>` : h`<p>Keine Frage. Alle ${FRAGEN.length} Fragen hast du mit „nein“ beantwortet.</p>`}
      <div class="hinweis"><b>Wichtig:</b> ${WICHTIG}</div>`, { weiter: naechster }, 'Ja, stimmt');
  } else if (s === 'erklaerung') {
    bogenRahmen('Erklärung und Einwilligung', h`<p>Bitte lies die vier Punkte und tippe sie einzeln an.</p>${ERKLAERUNGEN.map((e, i) => h`<button type="button" class="haken ${b.erklaerungen[i] ? 'an' : ''}" role="checkbox" aria-checked="${b.erklaerungen[i]}" data-a="haken" data-n="${i}"><i></i><span><b>${e.titel}</b>${e.text}</span></button>`)}
      <button type="button" class="leise" data-a="mehr">Mehr zum Datenschutz</button>`, {
      haken: el => { const i = +el.dataset.n, an = b.erklaerungen[i] = !b.erklaerungen[i]; el.classList.toggle('an', an); el.setAttribute('aria-checked', an); },
      mehr: datenschutzZeigen, weiter: () => b.erklaerungen.every(Boolean) ? naechster() : fehler('Bitte tippe alle vier Punkte an. Wenn du einem Punkt nicht zustimmen möchtest, sprich uns gern an.') });
  } else unterschriftZeigen();
}
const datenschutzZeigen = () => { dialog(h`<h2>Datenschutz</h2>${DATENSCHUTZ_INFO.map(([t, x]) => h`<h3>${t}</h3><p>${x}</p>`)}<div class="knoepfe"><button class="gold" data-a="zu">Schließen</button></div>`, {}, { breit: true }); };

function unterschriftZeigen() {
  const b = bogen;
  let c, x, strich = null, beob;
  const zeichne = () => {
    if (!c.isConnected) return beob.disconnect();
    const r = c.getBoundingClientRect(), p = devicePixelRatio || 1; c.width = r.width * p; c.height = r.height * p;
    x.scale(p, p); x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = '#1d1a17';
    b.striche.forEach(s => malen(x, s, r.width));
  };
  const laenge = () => b.striche.reduce((l, s) => l + s.reduce((n, q, i) => i ? n + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1]) : 0, 0), 0);
  bogenRahmen('Deine Unterschrift', h`<p>Niederkassel-Rheidt, ${datum(heute())}</p><div class="unterschrift"><canvas aria-label="Unterschriftsfeld"></canvas><span>Bitte hier mit Finger oder Stift unterschreiben</span></div>
    <button type="button" class="leise" data-a="leeren">Neu unterschreiben</button>
    ${b.a.email && h`<button type="button" class="haken ${b.kopie ? 'an' : ''}" role="checkbox" aria-checked="${String(b.kopie)}" data-a="kopie"><i></i><span><b>Kopie per E-Mail (freiwillig)</b>Schickt mir den ganzen Bogen mit meinen Antworten zur Gesundheit und meiner Unterschrift als PDF an ${b.a.email}. Ich weiß, dass eine normale E-Mail nicht so geschützt ist wie ein verschlossener Brief. Auf Wunsch bekomme ich die Kopie stattdessen ausgedruckt.</span></button>`}`, {
    kopie: el => { b.kopie = !b.kopie; el.classList.toggle('an', b.kopie); el.setAttribute('aria-checked', b.kopie); },
    leeren: () => { b.striche = []; zeichne(); },
    weiter: async () => {
      if (laenge() < 0.15) return fehler('Bitte unterschreib noch im Feld.');
      const g = document.createElement('canvas'); g.width = 800; g.height = 320; const gx = g.getContext('2d');
      gx.fillStyle = '#fff'; gx.fillRect(0, 0, 800, 320); gx.lineWidth = 3.4; gx.lineCap = gx.lineJoin = 'round'; gx.strokeStyle = gx.fillStyle = '#1d1a17';
      b.striche.forEach(s => malen(gx, s, 800));
      const eid = id(), jetzt = new Date().toISOString();
      const paket = { kundeId: b.kundeId, angaben: b.a, bogen: { id: eid, am: jetzt, stand: BOGEN_STAND, name: vollname(b.a), geburt: b.a.geburt,
        antworten: FRAGEN.map((f, i) => ({ frage: f, ja: b.antworten[i] })), bemerkung: b.bemerkung, wichtig: WICHTIG, erklaerungen: ERKLAERUNGEN.map(e => e.text), ort: 'Niederkassel-Rheidt', unterschrift: g.toDataURL('image/png'), ...(b.kopie && b.a.email ? { kopie: { wunsch: true, ganz: true } } : {}) } };
      const p = await K.einwerfen(tresor.pub, paket, 'eingang:' + eid);
      await D.schreibe(s => s.eingang.put({ id: eid, am: jetzt, ...p }));
      danke(b.antworten.some(Boolean));
    } }, 'Absenden');
  c = $('.unterschrift canvas'); x = c.getContext('2d'); beob = new ResizeObserver(zeichne); beob.observe(c);
  // Punkte relativ zur Breite speichern, damit die Unterschrift beim Drehen des ${GERAET} erhalten bleibt
  const punkt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width]; };
  c.addEventListener('pointerdown', e => { if (strich) return; e.preventDefault(); c.setPointerCapture(e.pointerId); strich = [punkt(e)]; strich.zeiger = e.pointerId; b.striche.push(strich); zeichne(); $('#fehler').textContent = ''; });
  c.addEventListener('pointermove', e => { if (!strich || strich.zeiger !== e.pointerId) return; const w = c.getBoundingClientRect().width; for (const q of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) strich.push(punkt(q)); malen(x, strich.slice(-4), w); });
  const ende = e => { if (strich?.zeiger === e.pointerId) { strich = null; zeichne(); } };
  c.addEventListener('pointerup', ende); c.addEventListener('pointercancel', ende);
}
function malen(x, s, w) {
  x.beginPath();
  if (s.length === 1) { x.arc(s[0][0] * w, s[0][1] * w, 1.6, 0, 7); x.fill(); return; }
  s.forEach((q, i) => i ? x.lineTo(q[0] * w, q[1] * w) : x.moveTo(q[0] * w, q[1] * w)); x.stroke();
}
function danke(ansprechen) {
  bogen = null;
  zeige(h`<div class="start"><img class="logo" src="logo.svg" alt="Sonnencenter Rheidt"><div class="haekchen" aria-hidden="true"></div><h1>Danke dir!</h1>
    <p class="lead">Deine Angaben sind sicher gespeichert. Gib das ${GERAET} jetzt bitte unserem Team zurück.</p>
    ${ansprechen ? h`<p class="hinweis">Sprich vor dem Start bitte kurz mit unserem Team.</p>` : ''}
    <button class="gold gross" data-a="fertig">Fertig</button></div>`, { fertig: () => { clearTimeout(uhr); start(); } }, 'mitwelle');
  const uhr = setTimeout(() => { if ($('.haekchen')) start(); }, 45e3);
}

/* ---------- Einrichten, Anmelden ---------- */
const codeSchwach = c => c.length < 6 ? 'Der Code braucht mindestens 6 Zeichen.'
  : /^(.)\1+$/.test(c) || '01234567890123'.includes(c) || '98765432109876'.includes(c) || /^(\d{2,3})\1+$/.test(c) || ['53859', '9337181', 'presso', 'sonne', 'rheidt'].some(w => c.toLowerCase().includes(w))
    ? 'Dieser Code ist zu leicht zu erraten. Nimm bitte einen anderen.' : '';
const codeFeld = (n, l) => h`<div class="codefeld"><label class="feld"><span>${l}</span><input class="geheim" name="${n}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></label><button type="button" class="zeig" data-zeig aria-label="${l} anzeigen" aria-pressed="false">Anzeigen</button></div>`;
const wert = (n, w = app) => $(`[name=${n}]`, w).value;
function neuerCode(w, melde) {
  const c = wert('c1', w), f = codeSchwach(c) || (c !== wert('c2', w) && 'Die beiden Eingaben sind nicht gleich.');
  if (f) { melde(f); return null; } return c;
}
const istApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || ['localhost', '127.0.0.1'].includes(location.hostname);

function einrichten() {
  if (!istApp()) return zeige(h`<div class="start"><img class="logo" src="logo.svg" alt="Sonnencenter Rheidt"><h1>Erst installieren</h1>
    ${IOS ? h`<ol class="schritte"><li>Diese Seite auf dem Studio-${GERAET} in <b>Safari</b> öffnen.</li><li>Auf <b>Teilen</b> tippen (Kästchen mit Pfeil nach oben).</li><li><b>„Zum Home-Bildschirm“</b> wählen und hinzufügen.</li><li>Safari schließen und die App <b>„Presso“</b> auf dem Home-Bildschirm öffnen.</li></ol>`
      : h`${installieren ? h`<button class="gold gross" data-a="install">App installieren</button>` : ''}<ol class="schritte"><li>Diese Seite in <b>Chrome</b> öffnen.</li><li>Oben rechts auf die <b>drei Punkte</b> tippen.</li><li><b>„Zum Startbildschirm hinzufügen“</b> und dann <b>„Installieren“</b> wählen.</li><li>Chrome schließen und die App <b>„Presso“</b> vom Startbildschirm öffnen.</li></ol>`}
    <p class="klein">Als installierte App bleibt die Kartei zuverlässiger gespeichert. Darum lässt sie sich hier nicht einrichten.</p></div>`, { install: async () => { installieren.prompt(); await installieren.userChoice; installieren = null; einrichten(); } }, 'mitwelle');
  zeige(h`${kopf()}<form class="blatt"><h1>App einrichten</h1><p>Leg den Team-Code fest. Damit öffnet dein Team die Kundenkartei. Mindestens 6 Zeichen, am besten Zahlen und Buchstaben. Nimm keinen Code, den ihr schon für Kasse oder Tür benutzt.</p>
    <div class="zweier">${codeFeld('c1', 'Neuer Team-Code')}${codeFeld('c2', 'Team-Code wiederholen')}</div><p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss"><button type="button" class="leise" data-a="zurueckholen">Sicherung wiederherstellen</button><button type="button" class="gold gross" data-a="weiter" data-enter>Weiter</button></div></form>`, {
    zurueckholen: () => wiederherstellen(),
    weiter: async () => { const c = neuerCode(app, fehler); if (!c) return; const n = await K.neuerTresor(c); wkZeigen(n.wk, async () => {
      const e = standardEinst(), auf = await K.oeffneMitCode(n.tresor, c), p = await K.verschluessle(auf.mk, e, 'einst');
      await D.schreibe(s => { s.meta.put(n.tresor, 'tresor'); s.meta.put(p, 'einst'); s.meta.put({ eingerichtet: new Date().toISOString() }, 'status'); });
      tresor = n.tresor; status = await D.meta('status'); navigator.storage?.persist?.(); await start(); toast('Fertig eingerichtet.');
    }); } });
}
function wkZeigen(wk, danach) {
  const ende = wk.slice(-4);
  zeige(h`${kopf()}<form class="blatt"><h1>Wiederherstellungsschlüssel</h1><p>Schreib ihn jetzt auf Papier und bewahr ihn <b>getrennt vom ${GERAET}</b> auf, zum Beispiel im Tresor. Er wird nur dieses eine Mal angezeigt.</p>
    <div class="wk">${wk.split('-').map(g => h`<b>${g}</b>`)}</div>
    <div class="hinweis"><b>Du brauchst ihn, wenn</b> der Team-Code vergessen wurde oder das ${GERAET} kaputt oder weg ist. Ohne Team-Code und ohne diesen Schlüssel kann niemand die Kartei öffnen.</div>
    <label class="feld"><span>Zur Kontrolle: die letzten 4 Zeichen von deinem Zettel</span><input name="probe" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss"><span></span><button type="button" class="gold gross" data-a="ok" data-enter>Aufgeschrieben, weiter</button></div></form>`,
    { ok: () => K.wkNormal(wert('probe')) === ende ? danach() : fehler('Das passt nicht. Bitte vergleich noch einmal mit deinem Zettel.') });
}
function anmelden() {
  zeige(h`${kopf(h`<button class="leise" data-a="zurueck">Zurück</button>`)}<form class="blatt schmal"><h1>Team</h1>${codeFeld('code', 'Team-Code')}<p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss"><button type="button" class="leise" data-a="vergessen">Code vergessen?</button><button type="button" class="gold gross" data-a="auf" data-enter>Öffnen</button></div></form>`, {
    zurueck: () => start(), vergessen: codeVergessen,
    auf: async () => {
      const rest = Math.ceil(((status.wartenBis || 0) - Date.now()) / 1000);
      if (rest > 0) return fehler(`Zu viele Versuche. Bitte warte noch ${rest > 90 ? Math.ceil(rest / 60) + ' Minuten' : rest + ' Sekunden'}.`);
      let auf; try { auf = await K.oeffneMitCode(tresor, wert('code')); } catch {
        const n = (status.fehlversuche || 0) + 1; await speichertStatus({ fehlversuche: n, wartenBis: n >= 5 ? Date.now() + Math.min(30e3 * 2 ** (n - 5), 15 * 60e3) : 0 });
        $('[name=code]').value = ''; return fehler('Der Code stimmt nicht. Achte auf Groß- und Kleinschreibung.');
      }
      if (status.fehlversuche) await speichertStatus({ fehlversuche: 0, wartenBis: 0 });
      await oeffnen(auf);
    } });
  $('[name=code]').focus();
}
function codeVergessen() {
  zeige(h`${kopf(h`<button class="leise" data-a="zurueck">Zurück</button>`)}<form class="blatt"><h1>Neuen Team-Code setzen</h1><p>Dafür brauchst du den Wiederherstellungsschlüssel von deinem Zettel.</p>
    <label class="feld"><span>Wiederherstellungsschlüssel</span><input name="wk" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-…"></label>
    <div class="zweier">${codeFeld('c1', 'Neuer Team-Code')}${codeFeld('c2', 'Team-Code wiederholen')}</div><p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss"><span></span><button type="button" class="gold gross" data-a="ok" data-enter>Code ändern</button></div></form>`, {
    zurueck: anmelden,
    ok: async () => {
      const c = neuerCode(app, fehler); if (!c) return; const wk = wert('wk'); let t;
      try { t = await K.codeNeuMitWk(tresor, wk, c); } catch { return fehler('Der Wiederherstellungsschlüssel stimmt nicht.'); }
      await D.setzeMeta('tresor', t); tresor = t; await speichertStatus({ fehlversuche: 0, wartenBis: 0 }); await oeffnen(await K.oeffneMitWk(t, wk)); toast('Neuer Team-Code gilt ab sofort.');
    } });
}
async function oeffnen(auf) {
  offen = auf; letzteEingabe = Date.now(); kanal?.postMessage('auf'); defekt = 0; kunden = new Map();
  einst = await K.entschluessle(auf.mk, await D.meta('einst'), 'einst');
  await Promise.all((await D.alle('kunden')).map(async p => { try { kunden.set(p.id, await K.entschluessle(auf.mk, p, 'kunde:' + p.id)); } catch { defekt++; } }));
  const neu = await eingangEinsortieren();
  navigator.storage?.persist?.();
  if (neu.length === 1) kundeZeigen(neu[0]); else kartei();
  if (neu.length) toast(neu.length === 1 ? 'Neuer Bogen ist in der Kartei.' : `${neu.length} neue Bögen sind in der Kartei.`);
}
async function eingangEinsortieren() {
  const betroffen = [];
  for (const p of (await D.alle('eingang')).sort((a, b) => a.am < b.am ? -1 : 1)) {
    let e; try { e = await K.herausnehmen(offen.priv, p, 'eingang:' + p.id); } catch { defekt++; continue; }
    const a = e.angaben, verknuepft = kunden.get(e.kundeId);
    // gleiche Person: beim Erneuern über die Verknüpfung (Geburtsdatum muss passen), sonst Name + Geburtsdatum gleich
    let k = verknuepft?.angaben.geburt === a.geburt ? verknuepft : [...kunden.values()].find(q => gleich(q.angaben, a));
    k = k ? structuredClone(k) : { id: id(), angelegt: e.bogen.am, angaben: a, boegen: [], sitzungen: [], karte: { nr: '', am: '' } };
    const { vorname, nachname } = gleich(k.angaben, a) ? k.angaben : a;    // Schreibweise der Kartei behalten
    k.angaben = { ...a, vorname, nachname, email: a.email || k.angaben.email };
    k.boegen.unshift(e.bogen); await speichereKunden([k], { eingangWeg: [p.id] });
    if (!betroffen.includes(k.id)) betroffen.push(k.id);
  }
  return betroffen;
}
const gleich = (a, b) => a.geburt === b.geburt && normal(a.vorname) === normal(b.vorname) && normal(a.nachname) === normal(b.nachname);
const aehnlich = k => [...kunden.values()].filter(q => q.id !== k.id && !(k.keineDoppelten || []).includes(q.id) && (gleich(q.angaben, k.angaben) || (q.angaben.geburt === k.angaben.geburt
  && (normal(q.angaben.nachname) === normal(k.angaben.nachname) || normal(q.angaben.vorname) === normal(k.angaben.vorname) || q.angaben.telefon.replace(/\D/g, '').slice(-7) === k.angaben.telefon.replace(/\D/g, '').slice(-7)))));

/* ---------- Regeln aus Bogen und Leitfaden ---------- */
const jaListe = b => b.antworten.map((x, i) => ({ ...x, nr: i + 1 })).filter(x => x.ja);
const festeListe = b => jaListe(b).filter(x => FESTER_AUSSCHLUSS.includes(x.nr));
function lage(k) {
  const b = k.boegen[0], hinweise = [];
  if (!b) return { farbe: 'rot', kurz: 'Kein Bogen', titel: 'Kein Bogen vorhanden', text: 'Bitte zuerst den Fragebogen ausfüllen lassen.', sperre: true, hinweise };
  const ja = jaListe(b), ab = b.abklaerung;
  if (alter(k.angaben.geburt) < 18) hinweise.push('Unter 18 Jahre. Vor dem Start mit Sascha klären.');
  if (plusMonate(tagIso(new Date(b.am)), einst.bogenMonate) <= heute()) hinweise.push(`Der Bogen ist älter als ${einst.bogenMonate} Monate. Bitte erneuern.`);
  const frueher = k.boegen.slice(1).flatMap(jaListe).filter(x => !b.antworten.some(y => y.frage === x.frage && y.ja)).map(x => x.frage);
  if (frueher.length) hinweise.push(`In einem früheren Bogen stand hier „ja“, jetzt „nein“: ${[...new Set(frueher)].join(' · ')} Bitte nachfragen.`);
  if (festeListe(b).length) return { farbe: 'rot', kurz: 'Nicht möglich', titel: 'Anwendung nicht möglich', text: `Laut Geräteanleitung fester Ausschluss bei Frage ${festeListe(b).map(x => x.nr).join(' und ')}. Auch eine ärztliche Abklärung ändert das nicht. Ist der Grund vorbei, bitte den Bogen neu ausfüllen lassen.`, ja, sperre: true, hinweise };
  if (ja.length && !ab) return { farbe: 'rot', kurz: 'Abklärung fehlt', titel: 'Nicht starten', text: 'Mindestens eine Frage wurde mit „ja“ beantwortet. Erst nach ärztlicher Abklärung starten.', ja, sperre: true, hinweise };
  if (ja.length && ab.ergebnis === 'nein') return { farbe: 'rot', kurz: 'Nicht geeignet', titel: 'Nicht starten', text: `Ärztliche Rückmeldung vom ${datum(ab.am)}: nicht geeignet.`, ja, sperre: true, hinweise };
  if (ja.length) return { farbe: 'gelb', kurz: 'Abgeklärt', titel: 'Ärztlich abgeklärt', text: `Laut Kunde am ${datum(ab.am)} abgeklärt, eingetragen von ${ab.kuerzel}.${ab.notiz ? ' Notiz: ' + ab.notiz : ''}`, ja, hinweise };
  if (hinweise.length) return { farbe: 'gelb', kurz: 'Bitte ansehen', titel: 'Bitte vor dem Start ansehen', text: 'Alle Fragen im aktuellen Bogen: „nein“.', hinweise };
  return { farbe: 'gruen', kurz: 'Alles nein', titel: 'Alle Fragen mit „nein“ beantwortet', text: `Bogen vom ${datum(tagIso(new Date(b.am)))}.`, hinweise };
}
const letzterTag = k => [...k.sitzungen.map(s => s.datum), ...k.boegen.map(b => tagIso(new Date(b.am))), tagIso(new Date(k.angelegt))].sort().pop();
const fristVorbei = k => plusMonate(letzterTag(k), k.sitzungen.length ? 36 : 6) <= heute();
function pausenHinweis(k, dat, ausser) {
  const alle = k.sitzungen.filter(s => s.id !== ausser).map(s => tageZwischen(s.datum, dat));
  if (alle.some(d => Math.abs(d) <= 1)) return alle.includes(0) ? 'An diesem Tag gibt es schon einen Termin. Mindestens 1 Tag Pause einhalten.' : 'Der letzte Termin ist zu nah dran. Mindestens 1 Tag Pause einhalten.';
  if (alle.filter(d => d >= 0 && d < 7).length >= 2) return 'Schon 2 Termine in den letzten 7 Tagen. Höchstens 2× pro Woche.';
}
const nachDatum = l => [...l].sort((a, b) => (b.datum + b.am).localeCompare(a.datum + a.am));

/* ---------- Kartei ---------- */
let suche = '', filter = 'alle';
const teamKopf = zurueck => kopf(h`<nav>${zurueck ? h`<button class="leise" data-a="kartei">Kartei</button>` : ''}<button class="leise" data-a="einstellungen">Einstellungen</button><button data-a="sperren">Sperren</button></nav>`);
const teamAktionen = { kartei: () => { vorSperren = null; kartei(); }, einstellungen: () => { vorSperren = null; einstellungen(); }, sperren: () => sperren(), sichern: () => sichern() };
const sicherungFaellig = () => status.geaendert && kunden.size && (!status.gesichert || (status.geaendert > status.gesichert && Date.now() - Date.parse(status.gesichert) > 7 * 864e5));
let neueFassung = null;

function kartei() {
  const frist = [...kunden.values()].filter(fristVorbei), kasse = [...kunden.values()].filter(kasseOffen), kopien = [...kunden.values()].filter(kopieOffen);
  zeige(h`${teamKopf()}<section class="blatt weit"><div class="zeile"><h1>Kundenkartei</h1><button class="gold" data-a="neu">Neuer Fragebogen</button></div>
    ${defekt ? h`<div class="hinweis rot"><b>${defekt} Einträge lassen sich nicht lesen.</b> Bitte nichts löschen und die letzte Sicherung bereithalten.</div>` : ''}
    ${sicherungFaellig() ? h`<div class="hinweis zeile"><span><b>Sicherung ist fällig.</b> ${status.gesichert ? `Letzte: ${zeitpunkt(status.gesichert)}` : 'Es gibt noch keine.'}</span><button data-a="sichern">Jetzt sichern</button></div>` : ''}
    ${frist.length ? h`<div class="hinweis zeile"><span><b>Löschfrist erreicht:</b> ${frist.length} ${frist.length === 1 ? 'Kunde' : 'Kunden'} (3 Jahre nach dem letzten Termin, ohne Termin nach 6 Monaten). Bitte ansehen und löschen.</span><button data-a="fristen">Ansehen</button></div>` : ''}
    ${kasse.length ? h`<div class="hinweis zeile"><span><b>${kasse.length} ${kasse.length === 1 ? 'Kunde fehlt' : 'Kunden fehlen'} noch in der Kasse.</b></span><button data-a="kasse">An die Kasse schicken</button></div>` : ''}
    ${kopien.length ? h`<div class="hinweis zeile"><span><b>${kopien.length} ${kopien.length === 1 ? 'Kunde wartet' : 'Kunden warten'} auf die Kopie per E-Mail.</b></span><button data-a="kopien">Ansehen</button></div>` : ''}
    ${neueFassung ? h`<div class="hinweis zeile"><span><b>Neue Fassung der App ist da.</b> Die Kartei bleibt erhalten.</span><button data-a="fassung">Übernehmen</button></div>` : ''}
    <label class="suche"><span class="vh">Suche</span><input type="search" placeholder="Name, Telefon oder Geburtsdatum suchen" value="${suche}" data-i="suche" autocomplete="off" autocorrect="off" spellcheck="false"></label>
    <div class="chips">${[['alle', 'Alle'], ['rot', 'Nicht starten'], ['heute', 'Heute'], ['frist', 'Löschfrist'], ...(kopien.length || filter === 'kopie' ? [['kopie', 'Kopie offen']] : [])].map(([w, t]) => h`<button data-a="filter" data-w="${w}" aria-pressed="${filter === w}" class="${filter === w ? 'an' : ''}">${t}</button>`)}</div>
    <div id="treffer"></div></section>`, { ...teamAktionen, neu: () => sperren(() => bogenStart()), fristen: () => { filter = 'frist'; kartei(); }, kopien: () => { if (kopien.length === 1) return kundeZeigen(kopien[0].id); suche = ''; filter = 'kopie'; kartei(); }, kasse: () => kasseAusgeben(kasse), fassung: () => neueFassung.postMessage('uebernehmen'),
    suche: el => { suche = el.value; treffer(); }, filter: el => { filter = el.dataset.w; kartei(); }, kunde: el => kundeZeigen(el.dataset.id) });
  treffer();
}
function treffer() {
  const w = suche.trim().split(/\s+/).map(normal).filter(Boolean);
  const l = [...kunden.values()].filter(k => {
    const a = k.angaben, text = [normal(a.vorname), normal(a.nachname), a.telefon.replace(/\D/g, ''), normal(datum(a.geburt)), a.geburt.replace(/\D/g, ''), normal(k.karte.nr)];
    return w.every(s => text.some(t => t.includes(s))) && (filter === 'alle' || (filter === 'rot' && lage(k).sperre) || (filter === 'frist' && fristVorbei(k)) || (filter === 'kopie' && kopieOffen(k)) || (filter === 'heute' && letzterTag(k) === heute()));
  }).sort((a, b) => w.length || filter === 'alle' ? a.angaben.nachname.localeCompare(b.angaben.nachname, 'de') || a.angaben.vorname.localeCompare(b.angaben.vorname, 'de') : letzterTag(b).localeCompare(letzterTag(a)));
  $('#treffer').innerHTML = teil(l.length ? h`<p class="klein">${l.length} ${l.length === 1 ? 'Kunde' : 'Kunden'}</p><div class="reihen">${l.map(k => { const g = lage(k), s = nachDatum(k.sitzungen)[0]; return h`<button class="reihe" data-a="kunde" data-id="${k.id}"><span><b>${k.angaben.nachname}, ${k.angaben.vorname}</b><small>geb. ${datum(k.angaben.geburt)}</small></span><span class="mitte">${s ? h`Letzter Termin<small>${datum(s.datum)}</small>` : h`Noch kein Termin`}</span><em class="marke ${g.farbe}">${g.kurz}</em></button>`; })}</div>`
    : h`<p class="leer">${kunden.size ? 'Niemand gefunden.' : 'Noch keine Kunden. Nach dem ersten Fragebogen steht hier die Karte.'}</p>`);
}

/* ---------- Kasse ---------- */
// Nur Name, Geburtsdatum und Kontakt. Nie Antworten, Termine oder Notizen. Kunden mit Sperre bekommen keine Anwendung und bleiben draußen
const kasseErlaubt = k => (k.boegen[0]?.stand || '') >= KASSE_AB && !lage(k).sperre;
const kasseOffen = k => !k.kasse && kasseErlaubt(k);
async function kasseAusgeben(l) {
  const datei = await kassenliste('presso', l.map(k => k.angaben).map(a => ({ vorname: a.vorname, nachname: a.nachname, handy: a.telefon, email: a.email || '', geburtstag: datum(a.geburt) })));
  dateiDialog(datei, 'Liste für die Kasse', `${l.length} ${l.length === 1 ? 'Kunde' : 'Kunden'} mit Name, Geburtsdatum, Telefon und E-Mail. Keine Gesundheitsangaben. Die Liste ist verschlüsselt, öffnen kann sie nur der Studio-PC.${ANDROID ? ' Nach dem Ablegen öffnest du die Drive-App, tippst auf „+“ und „Hochladen“ und wählst die neueste Kassenliste. Danach die Datei in Downloads löschen.' : ''}`, 'Datei speichern', async () => {
    const am = new Date().toISOString(); for (const k of l) { const q = kunden.get(k.id); if (q) await aendere(q, n => { n.kasse = { nr: n.kasse?.nr || '', am }; }); }
    if (offen) kartei(); toast(ANDROID ? 'Liegt in Downloads. Jetzt in Drive hochladen.' : 'Gemerkt: an die Kasse geschickt.');
  });
}
function kasseForm(k) {
  const d = dialog(h`<form><h2>Kundennummer in der Kasse</h2><label class="feld kurz"><span>Kundennummer</span><input name="nr" inputmode="numeric" maxlength="8" value="${k.kasse?.nr || ''}" autocomplete="off"></label><p class="klein">Leer lassen, wenn der Kunde noch nicht angelegt ist. Dann steht er wieder auf der Liste für die Kasse.</p><p class="fehler" role="alert"></p>
    <div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Speichern</button></div></form>`, { ok: async () => {
    const nr = wert('nr', d).replace(/\D/g, ''), andere = nr && [...kunden.values()].find(q => q.id !== k.id && q.kasse?.nr === nr); if (andere) return dFehler(d)(`Nummer ${nr} ist schon bei ${vollname(andere.angaben)} eingetragen.`);
    await aendere(k, n => { if (nr) n.kasse = { nr, am: n.kasse?.am || new Date().toISOString() }; else delete n.kasse; }); kundeZeigen(k.id);
  } });
}

/* ---------- Kopie per E-Mail ---------- */
// Öffnet nur die Mail-App mit fertigem Text, verschickt wird dort von Hand. Antworten und Geburtsdatum nur, wenn der Kunde genau das angekreuzt hat (kopie.ganz, ab 1.9.0). Im Mailtext nie Gesundheitsangaben
const kopieOffen = k => !!k.angaben.email && !!k.boegen[0]?.kopie?.wunsch && !k.boegen[0].kopie.am;
async function kopieDatei(b) {
  const p = new Pdf('Sonnencenter Rheidt · Marktstraße 33 · 53859 Niederkassel-Rheidt · 02208 9337181');
  await p.bild('logo.svg', 330); p.y += 14; p.text('Erklärung zur Pressotherapie', { gr: 42, serif: true, ab: 4 });
  p.text('Kopie für dich. Wellness-Anwendung, keine medizinische Behandlung.', { gr: 21, farbe: '#6b5e50' });
  if (b.kopie?.ganz) {
    p.text(`Name: ${b.name}\nGeburtsdatum: ${datum(b.geburt)}${b.wunsch ? `\nWunsch: ${b.wunsch}` : ''}`, { ab: 4 });
    p.titel('Deine Antworten');
    b.antworten.forEach((x, i) => { p.platz(100); p.text(`${i + 1}. ${x.frage}`, { ab: 0 }); p.text(`Antwort: ${x.ja ? 'ja' : 'nein'}${i === FRAGE_MIT_TEXT && b.bemerkung ? ` („${b.bemerkung}“)` : ''}`, { fett: true, ein: 34, ab: 8 }); });
    p.platz(130); if (b.wichtig) p.text(b.wichtig, { gr: 21, farbe: '#6b5e50' });
  }
  p.titel('Das hast du bestätigt'); b.erklaerungen.forEach((t, i) => p.text(`${i + 1}. ${t}`, { ab: 10 }));
  p.platz(300); p.text(`${b.ort}, ${zeitpunkt(b.am)}`, { ab: 4 }); await p.bild(b.unterschrift, 420); p.text(b.name, { fett: true });
  if (!b.kopie?.ganz) p.text('Deine Antworten zu den Gesundheitsfragen stehen aus Sicherheitsgründen nicht in dieser Kopie. Du bekommst sie auf Wunsch bei uns ausgedruckt.', { gr: 21, farbe: '#6b5e50' });
  if (b.stand === BOGEN_STAND) { p.titel('Informationen zum Datenschutz'); DATENSCHUTZ_INFO.forEach(([t, x]) => { p.text(t, { fett: true, ab: 0 }); p.text(x, { ab: 8 }); }); }
  return new File([await p.fertig()], `Pressotherapie_Erklaerung_${tagIso(new Date(b.am))}.pdf`, { type: 'application/pdf' });
}
function kopieText(k, b) {
  return [`Hallo ${k.angaben.vorname},`, `im Anhang findest du die Kopie deiner Erklärung zur Pressotherapie, die du am ${datum(tagIso(new Date(b.am)))} bei uns unterschrieben hast.`,
    'Hast du Fragen dazu, melde dich gern bei uns.'].join('\n\n'); // Gruß, Logo und Adresse hängt die Outlook-Signatur am Tablet an
}
// Echter Link statt Klick per Programm: Am Studio-Tablet ging mit 1.7.0 keine Mail auf (29.12.2026). Darum auch zwei Ersatzwege
// Ein Mail-Link kann keinen Anhang mitgeben, das kann nur „Teilen“. Klappt das nicht: PDF ablegen und in der Mail von Hand anhängen
async function kopieOeffnen(k) {
  const mail = k.angaben.email, betreff = 'Deine Kopie: Erklärung zur Pressotherapie', text = kopieText(k, k.boegen[0]), datei = await kopieDatei(k.boegen[0]);
  if (!offen) return;
  const teilbar = !!navigator.canShare?.({ files: [datei] });
  const link = `mailto:${encodeURIComponent(mail).replace(/%40/g, '@')}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
  const merken = () => aendere(kunden.get(k.id), n => { n.boegen[0].kopie = { ...n.boegen[0].kopie, geoeffnet: new Date().toISOString() }; });
  const kopiere = async (t, el) => { await navigator.clipboard.writeText(t); el.textContent = 'Ist kopiert'; return false; };
  dialog(h`<h2>Kopie schicken</h2><p>An <b class="markierbar">${mail}</b></p>${k.boegen[0].kopie?.ganz ? h`<p class="hinweis">Mit Antworten zur Gesundheit: Adresse genau prüfen. Nach dem Senden die Mail in Outlook unter „Gesendet“ löschen.</p>` : h`<p class="klein">Ohne Antworten zur Gesundheit, dafür liegt keine Zustimmung vor.</p>`}${teilbar ? h`<button class="gold gross" data-a="waehlen">PDF mit Outlook schicken</button><p class="klein">${ANDROID ? h`Dann unten <b>Sonnencenter Mail</b> antippen, keinen der Namen darüber. Outlook geht auf, Adresse, Text und PDF sind schon drin. Nur noch senden.` : h`Dann <b>Outlook</b> wählen. PDF und Text sind schon drin. Die Adresse vom Kunden ist kopiert: bei „An“ lange tippen und einfügen.`}</p>
    <h3>Klappt das nicht?</h3>` : ''}<p class="klein">Ist Presso angeheftet, zuerst lösen. Sonst PDF ablegen, E-Mail öffnen und es dort über die Büroklammer aus Downloads anhängen. Danach das PDF in Downloads löschen.</p>
    <div class="paar"><button data-a="ablegen">1. PDF ablegen</button><a class="knopf hell" href="${link}" data-a="mail">2. E-Mail öffnen</a><button data-a="adresse">Adresse kopieren</button></div>
    <div class="knoepfe"><button data-a="spaeter">Schließen</button><button data-a="fertig">Ja, verschickt</button></div>`, {
    mail: async () => { await merken(); return false; },
    adresse: el => kopiere(mail, el), ablegen: el => { herunterladen(datei); el.textContent = 'Liegt in Downloads'; return false; },
    // Android: Die Hilfs-App „Sonnencenter Mail“ (mail_helfer) liest den Empfänger aus der ersten Zeile und nimmt sie wieder heraus
    waehlen: async () => { if (!ANDROID) navigator.clipboard?.writeText(mail).catch(() => {}); try { await navigator.share({ files: [datei], title: betreff, text: ANDROID ? `An: ${mail}\n\n${text}` : text }); } catch (x) { if (x.name === 'AbortError') return false; throw x; } await merken(); return false; },
    spaeter: () => { if (offen) kundeZeigen(k.id); }, fertig: () => kopieFertig(kunden.get(k.id)) });
}
async function kopieFertig(k) { await aendere(k, n => { const q = n.boegen[0].kopie ||= {}; q.am = new Date().toISOString(); q.an = n.angaben.email; delete q.geoeffnet; }); kundeZeigen(k.id); toast('Gemerkt: Kopie ist verschickt.'); }
function kopieFeld(k) {
  const b = k.boegen[0], q = b?.kopie || {}; if (!b) return '';
  if (!k.angaben.email) return h`<p class="klein">Kopie per E-Mail: Dafür fehlt die Adresse. Trag sie oben über „Ändern“ ein.</p>`;
  if (q.geoeffnet) return h`<div class="hinweis zeile"><span><b>Ist die Kopie verschickt?</b> Die Mail an ${k.angaben.email} wurde am ${zeitpunkt(q.geoeffnet)} geöffnet.</span><span class="paar"><button data-a="kopie">Nochmal öffnen</button><button class="gold" data-a="kopiefertig">Ja, verschickt</button></span></div>`;
  if (kopieOffen(k)) return h`<div class="hinweis zeile"><span><b>Möchte eine Kopie per E-Mail.</b> An ${k.angaben.email}, ${q.ganz ? 'ganzer Bogen mit Antworten' : 'ohne Gesundheitsangaben'}.</span><button class="gold" data-a="kopie">Kopie schicken</button></div>`;
  return h`<p class="klein">${q.am ? `Kopie am ${zeitpunkt(q.am)} an ${q.an} verschickt.` : 'Keine Kopie per E-Mail gewünscht.'} <button class="link" data-a="kopie">${q.am ? 'Nochmal schicken' : 'Trotzdem schicken'}</button></p>`;
}

/* ---------- Kunde ---------- */
const wertText = w => w.name === 'Programm' && PROGRAMM_KURZ[w.wert] ? `${w.wert} (${PROGRAMM_KURZ[w.wert]})` : `${w.wert}${w.einheit ? ' ' + w.einheit : ''}`;
const felderText = s => s.werte.map(w => `${w.name}: ${wertText(w)}`);
const kartenZahl = k => k.karte.nr ? k.sitzungen.filter(s => s.karte === k.karte.nr).length : 0;
function kundeZeigen(kid) {
  const k = kunden.get(kid); if (!k) return kartei();
  const g = lage(k), s = nachDatum(k.sitzungen), a = k.angaben, dop = aehnlich(k), b = k.boegen[0];
  zeige(h`${teamKopf(true)}<section class="blatt weit"><div class="zeile"><div><h1>${vollname(a)}</h1><p class="klein">geb. ${datum(a.geburt)} (${alter(a.geburt)}) · ${a.telefon}${a.email ? ' · ' + a.email : ''} · <button class="link" data-a="kontakt">Ändern</button></p></div></div>
    <div class="ampel ${g.farbe}" role="status"><h2>${g.titel}</h2><p>${g.text}</p>${g.ja?.length ? h`<ul>${g.ja.map(x => h`<li><b>Frage ${x.nr}:</b> ${x.frage}${x.nr === FRAGE_MIT_TEXT + 1 && b.bemerkung ? h` <em>„${b.bemerkung}“</em>` : ''}</li>`)}</ul>` : ''}${g.hinweise.map(t => h`<p class="achtung">${t}</p>`)}
      ${b && jaListe(b).length && !festeListe(b).length ? h`<button data-a="abklaerung">${b.abklaerung ? 'Abklärung ändern' : 'Ärztliche Abklärung eintragen'}</button>` : ''}</div>
    ${dop.map(q => h`<div class="hinweis zeile"><span><b>Vielleicht doppelt:</b> ${vollname(q.angaben)}, geb. ${datum(q.angaben.geburt)}</span><span class="paar"><button data-a="andere" data-id="${q.id}">Andere Person</button><button data-a="zusammen" data-id="${q.id}">Zusammenführen</button></span></div>`)}
    <div class="knoepfe links"><button class="gold gross" data-a="sitzung" ${g.sperre ? new Roh('disabled') : ''}>Termin eintragen</button><button data-a="erneuern">Bogen neu ausfüllen</button></div>
    ${k.entwurf ? h`<p class="klein">Ein angefangener Termin vom ${zeitpunkt(k.entwurf.am)} wartet unter „Termin eintragen“.</p>` : ''}
    <div class="spalten"><div><h2>Letzte Einstellungen</h2>${s[0] ? h`<dl class="werte">${s[0].werte.map(w => h`<div><dt>${w.name}</dt><dd>${wertText(w)}</dd></div>`)}</dl><p class="klein">${datum(s[0].datum)} · ${s[0].kuerzel}${s[0].notiz ? h`<br>${s[0].notiz}` : ''}</p>` : h`<p class="klein">Noch kein Termin.</p>`}</div>
    <div><h2>10er-Karte</h2>${k.karte.nr ? h`<p><b>PT-${k.karte.nr}</b>${k.karte.am ? h`<br>ausgegeben ${datum(k.karte.am)}, gültig bis ${datum(plusMonate(k.karte.am, 12))}` : ''}<br>${kartenZahl(k)} von 10 hier eingetragen</p>${k.karte.am && plusMonate(k.karte.am, 12) < heute() ? h`<p class="achtung">Karte ist abgelaufen.</p>` : ''}<p class="klein">Es zählt immer die gestempelte Papierkarte.</p>` : h`<p class="klein">Keine eingetragen.</p>`}<button data-a="karte">${k.karte.nr ? 'Ändern' : 'Karte eintragen'}</button></div>
    <div><h2>Kasse</h2><p>${k.kasse?.nr ? h`<b>Kundennummer ${k.kasse.nr}</b>` : k.kasse ? `Am ${datum(tagIso(new Date(k.kasse.am)))} an die Kasse geschickt, Nummer fehlt noch.` : kasseErlaubt(k) ? 'Noch nicht in der Kasse.' : g.sperre ? 'Erst, wenn die Anwendung möglich ist.' : 'Erst nach einem neuen Bogen möglich, der alte nennt diesen Weg nicht.'}</p><button data-a="kassennr">${k.kasse?.nr ? 'Ändern' : 'Kundennummer eintragen'}</button></div></div>
    <h2>Verlauf</h2>${s.length ? h`<div class="reihen">${s.map(x => h`<button class="reihe verlauf" data-a="bearbeiten" data-id="${x.id}"><b>${datum(x.datum)}</b><span>${felderText(x).join(' · ')}${x.notiz ? h`<small>${x.notiz}</small>` : ''}</span><small>${x.kuerzel}${x.karte ? h`<br>PT-${x.karte}` : ''}</small></button>`)}</div>` : h`<p class="klein">Noch keine Termine.</p>`}
    <h2>Bögen</h2><div class="reihen">${k.boegen.map((x, i) => h`<button class="reihe" data-a="bogen" data-id="${x.id}"><b>${zeitpunkt(x.am)}</b><span>${jaListe(x).length ? `${jaListe(x).length}× ja` : 'alles nein'}</span><small>${i ? 'früher' : 'aktuell'}</small></button>`)}</div>${kopieFeld(k)}
    <h2>Datenschutz</h2><div class="knoepfe links"><button data-a="auskunft">Auskunft als PDF</button><button class="gefahr" data-a="loeschen">Widerruf / Kunde löschen</button></div></section>`, {
    ...teamAktionen, sitzung: () => sitzungForm(k), bearbeiten: el => sitzungForm(k, k.sitzungen.find(x => x.id === el.dataset.id)),
    erneuern: async () => { if (await frage(`${GERAET} an den Kunden geben?`, 'Die Kartei wird gesperrt. Name und Kontakt sind schon eingetragen, die Fragen beantwortet der Kunde neu.', 'Ja, Bogen öffnen')) await sperren(() => bogenStart({ id: k.id, a: { ...a } })); },
    kontakt: () => kontaktForm(k), karte: () => karteForm(k), kassennr: () => kasseForm(k), abklaerung: () => abklaerungForm(k), bogen: el => bogenAnsehen(k, k.boegen.find(x => x.id === el.dataset.id)),
    zusammen: el => zusammenfuehren(k, kunden.get(el.dataset.id)),
    andere: async el => { await aendere(k, n => { n.keineDoppelten = [...(n.keineDoppelten || []), el.dataset.id]; }); const q = kunden.get(el.dataset.id); if (q) await aendere(q, n => { n.keineDoppelten = [...(n.keineDoppelten || []), k.id]; }); kundeZeigen(k.id); },
    auskunft: () => auskunft(k), kopie: () => kopieOeffnen(k), kopiefertig: () => kopieFertig(k),
    loeschen: async () => {
      if (!await frage(`${vollname(a)} löschen?`, `Kontakt, Bögen, Unterschrift und alle Termine werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.${k.kasse ? ` In der Kasse steht er weiter${k.kasse.nr ? ' als Nr. ' + k.kasse.nr : ''}, dort bitte getrennt löschen.` : ''} Möchte der Kunde vorher eine Auskunft, erstell sie zuerst.`, 'Endgültig löschen', 'Abbrechen', true)) return;
      await speichereKunden([], { loeschen: [k.id] }); kartei();
      dialog(h`<h2>Gelöscht</h2><p>In älteren Sicherungen steht der Kunde noch. Mach jetzt eine neue Sicherung und lösch danach die alten Dateien.</p><div class="knoepfe"><button data-a="zu">Später</button><button class="gold" data-a="sichern">Jetzt sichern</button></div>`, { sichern: () => { sichern(); return false; } });
    } });
}
const dFehler = d => t => { $('.fehler', d).textContent = t; return false; };
const kuerzelFeld = (w = '') => {
  const oft = [...new Set([...kunden.values()].flatMap(k => k.sitzungen).sort((a, b) => b.am.localeCompare(a.am)).map(s => s.kuerzel))].slice(0, 6);
  return h`<label class="feld kurz"><span>Kürzel</span><input name="kuerzel" value="${w}" maxlength="5" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false"></label>${oft.length ? h`<div class="chips" aria-label="Kürzel wählen">${oft.map(o => h`<button type="button" data-a="kuerzel">${o}</button>`)}</div>` : ''}`;
};
const kuerzelSetzen = el => { $('[name=kuerzel]', el.closest('form')).value = el.textContent; return false; };

function kontaktForm(k) {
  const d = dialog(h`<form><h2>Kontakt ändern</h2>${angabenFelder(k.angaben)}<p class="klein">Unterschriebene Bögen bleiben unverändert.</p><p class="fehler" role="alert"></p><div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Speichern</button></div></form>`,
    { ok: async () => { const { a } = leseAngaben(d), f = pruefeAngaben(a); if (f) return dFehler(d)(f); await aendere(k, n => { n.angaben = a; }); kundeZeigen(k.id); } }, { breit: true });
}
function karteForm(k) {
  const d = dialog(h`<form><h2>10er-Karte</h2><div class="zweier"><label class="feld"><span>Karten-Nr. PT-</span><input name="nr" inputmode="numeric" maxlength="6" value="${k.karte.nr}" autocomplete="off"></label><label class="feld"><span>Ausgegeben am</span><input type="date" name="am" max="${heute()}" value="${k.karte.am || heute()}"></label></div><p class="klein">Bezahlt wird wie immer nur an der Kasse. Leeres Feld entfernt die Karte.</p><p class="fehler" role="alert"></p>
    <div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Speichern</button></div></form>`, { ok: async () => {
    let nr = wert('nr', d).replace(/\D/g, ''); if (nr) nr = nr.padStart(3, '0');
    const andere = nr && [...kunden.values()].find(q => q.id !== k.id && q.karte.nr === nr); if (andere) return dFehler(d)(`PT-${nr} ist schon bei ${vollname(andere.angaben)} eingetragen.`);
    await aendere(k, n => { n.karte = { nr, am: nr ? wert('am', d) : '' }; }); kundeZeigen(k.id);
  } });
}
function abklaerungForm(k) {
  const ab = k.boegen[0].abklaerung || {}; let erg = ab.ergebnis || '';
  const d = dialog(h`<form><h2>Ärztliche Abklärung</h2><p>Was hat der Kunde als ärztliche Rückmeldung mitgebracht?</p><div class="karten klein2">${[['ja', 'Geeignet', 'Anwendung ist laut Arzt in Ordnung'], ['nein', 'Nicht geeignet', 'Wir starten nicht']].map(([w, t, x]) => h`<button type="button" class="karte ${erg === w ? 'an' : ''}" aria-pressed="${erg === w}" data-a="erg" data-w="${w}"><b>${t}</b><span>${x}</span></button>`)}</div>
    <label class="feld"><span>Datum der Rückmeldung</span><input type="date" name="am" max="${heute()}" value="${ab.am || heute()}"></label><label class="feld"><span>Notiz (nur das Nötigste, keine Diagnosen)</span><input name="notiz" value="${ab.notiz || ''}" maxlength="200" autocomplete="off" spellcheck="false"></label>${kuerzelFeld(ab.kuerzel)}<p class="fehler" role="alert"></p>
    <div class="knoepfe">${ab.ergebnis ? h`<button type="button" class="gefahr" data-a="weg">Eintrag entfernen</button>` : ''}<button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Speichern</button></div></form>`, {
    kuerzel: kuerzelSetzen, erg: el => { erg = el.dataset.w; $$('.karte', d).forEach(x => { x.classList.toggle('an', x === el); x.setAttribute('aria-pressed', x === el); }); return false; },
    weg: async () => { await aendere(k, n => { delete n.boegen[0].abklaerung; }); kundeZeigen(k.id); },
    ok: async () => {
      const kz = wert('kuerzel', d).trim().toUpperCase(), am = wert('am', d);
      if (!erg) return dFehler(d)('Bitte wähl aus, ob die Anwendung geeignet ist.'); if (!am || am > heute()) return dFehler(d)('Bitte prüf das Datum.'); if (!kz) return dFehler(d)('Bitte trag dein Kürzel ein.');
      await aendere(k, n => { n.boegen[0].abklaerung = { ergebnis: erg, am, notiz: wert('notiz', d).trim(), kuerzel: kz, eingetragen: new Date().toISOString() }; }); kundeZeigen(k.id);
    } }, { breit: true });
}
async function zusammenfuehren(k, q) {
  if (!await frage('Zusammenführen?', `Alle Bögen und Termine von ${vollname(q.angaben)} kommen auf diese Karte. Der zweite Eintrag verschwindet. Nur machen, wenn es wirklich dieselbe Person ist.`, 'Ja, zusammenführen')) return kundeZeigen(k.id);
  const neuer = (k.boegen[0]?.am || '') >= (q.boegen[0]?.am || '') ? k : q, n = structuredClone(k);
  n.boegen = [...k.boegen, ...q.boegen].sort((a, b) => b.am.localeCompare(a.am)); n.sitzungen = [...k.sitzungen, ...q.sitzungen];
  n.angaben = { ...neuer.angaben, email: neuer.angaben.email || k.angaben.email || q.angaben.email }; n.angelegt = k.angelegt < q.angelegt ? k.angelegt : q.angelegt;
  if (!n.karte.nr || (q.karte.nr && q.karte.am > n.karte.am)) n.karte = q.karte; n.entwurf = k.entwurf || q.entwurf; n.kasse = k.kasse?.nr ? k.kasse : q.kasse || k.kasse; if (!n.kasse) delete n.kasse;
  await speichereKunden([n], { loeschen: [q.id] }); kundeZeigen(k.id); toast('Zusammengeführt.');
}
const bogenHtml = b => h`<table class="liste"><tr><th>Name</th><td>${b.name}</td></tr><tr><th>Geburtsdatum</th><td>${datum(b.geburt)}</td></tr>${b.wunsch ? h`<tr><th>Wunsch</th><td>${b.wunsch}</td></tr>` : ''}</table>
  <table class="antworten">${b.antworten.map((x, i) => h`<tr class="${x.ja ? 'ja' : ''}"><td>${i + 1}</td><td>${x.frage}${i === FRAGE_MIT_TEXT && b.bemerkung ? h`<br><em>„${b.bemerkung}“</em>` : ''}</td><td><b>${x.ja ? 'ja' : 'nein'}</b></td></tr>`)}</table>
  <h3>Bestätigt</h3><ul>${b.erklaerungen.map(t => h`<li>${t}</li>`)}</ul><p>${b.ort}, ${zeitpunkt(b.am)}</p><img class="signatur" src="${b.unterschrift}" alt="Unterschrift">`;
const bogenAnsehen = (k, b) => { dialog(h`<h2>Bogen vom ${zeitpunkt(b.am)}</h2>${bogenHtml(b)}<div class="knoepfe"><button class="gold" data-a="zu">Schließen</button></div>`, {}, { breit: true }); };

/* ---------- Termin ---------- */
function sitzungForm(k, alt = null) {
  const letzte = nachDatum(k.sitzungen)[0], entwurf = !alt && k.entwurf, quelle = alt || entwurf || letzte;
  const erste = !letzte || (alt && k.sitzungen.length === 1), bogenHeute = tagIso(new Date(k.boegen[0].am)) === heute();
  const werte = Object.fromEntries((quelle?.werte || []).map(w => [w.id, w.wert])); if (!quelle) Object.assign(werte, ERSTER_VORSCHLAG);
  // Beim Bearbeiten auch Felder zeigen, die es inzwischen nicht mehr gibt
  const felder = [...einst.felder.filter(f => f.aktiv || (alt && werte[f.id] !== undefined)), ...(alt ? alt.werte.filter(w => !einst.felder.some(f => f.id === w.id)).map(w => ({ ...w, typ: 'text' })) : [])];
  const z = { werte, geaendert: alt || bogenHeute ? 'nein' : entwurf && entwurf.datum === heute() ? entwurf.geaendert : '', haken: { einweisung: false, hygiene: false, sanft: false, ...(alt?.haken || entwurf?.haken) }, stempel: alt ? !!alt.karte : entwurf ? entwurf.stempel : false };
  const kartenNr = alt?.karte || k.karte.nr;
  const lies = () => { felder.filter(f => f.typ === 'zahl' || f.typ === 'text').forEach(f => { z.werte[f.id] = wert('f_' + f.id).trim(); }); return { datum: wert('datum'), notiz: wert('notiz').trim(), kuerzel: wert('kuerzel').trim().toUpperCase(),
    werte: felder.map(f => ({ id: f.id, name: f.name, einheit: f.einheit || '', wert: z.werte[f.id] || '' })).filter(w => w.wert) }; };
  const pause = () => { const t = pausenHinweis(k, wert('datum'), alt?.id); $('#pause').textContent = t || ''; $('#pause').hidden = !t; };
  const wahl = (el, sel) => $$(sel, el.parentElement).forEach(x => { const an = x === el; x.classList.toggle('an', an); x.setAttribute('aria-pressed', an); });
  const HAKEN = [...(erste || z.haken.einweisung ? [['einweisung', 'Einweisung gemacht']] : []), ['hygiene', 'Leggings oder Hygienehose an'], ['sanft', 'Sanft gestartet, Druck ist angenehm']];
  const feld = f => f.typ === 'auswahl' ? h`<div class="einst breit"><span>${f.name}${f.id === 'programm' ? h` <button type="button" class="link" data-a="info">Was macht was?</button>` : ''}</span><div class="wahl ${f.id === 'programm' ? 'programme' : ''}">${f.optionen.map(o => h`<button type="button" class="${werte[f.id] === o ? 'an' : ''}" aria-pressed="${werte[f.id] === o}" data-a="option" data-f="${f.id}" data-w="${o}">${f.id === 'programm' && PROGRAMM_KURZ[o] ? h`<b>${o}</b><small>${PROGRAMM_KURZ[o]}</small>` : o}</button>`)}</div></div>`
    : f.typ === 'janein' ? h`<div class="einst"><span>${f.name}</span><div class="wahl">${['an', 'aus'].map(o => h`<button type="button" class="${werte[f.id] === o ? 'an' : ''}" aria-pressed="${werte[f.id] === o}" data-a="option" data-f="${f.id}" data-w="${o}">${o}</button>`)}</div></div>`
    : f.typ === 'zahl' ? h`<div class="einst"><span>${f.name}${f.einheit ? ` in ${f.einheit}` : ''}</span><div class="zahlfeld"><button type="button" data-a="minus" data-f="${f.id}" data-s="${f.schritt || 1}" aria-label="${f.name} weniger">−</button><input name="f_${f.id}" aria-label="${f.name}" inputmode="decimal" maxlength="7" value="${werte[f.id] || ''}" placeholder="–" autocomplete="off"><button type="button" data-a="plus" data-f="${f.id}" data-s="${f.schritt || 1}" aria-label="${f.name} mehr">+</button></div></div>`
    : h`<label class="einst"><span>${f.name}</span><input name="f_${f.id}" value="${werte[f.id] || ''}" maxlength="60" autocomplete="off"></label>`;
  const drehe = v => el => { const i = $(`[name="f_${el.dataset.f}"]`), n = parseFloat(i.value.replace(',', '.')) || 0; i.value = String(Math.max(0, Math.round((n + v * el.dataset.s) * 100) / 100)).replace('.', ','); };
  zeige(h`${teamKopf(true)}<form class="blatt weit" autocomplete="off"><h1>${alt ? 'Termin ändern' : 'Termin eintragen'}</h1><p class="klein">${vollname(k.angaben)}${alt ? '' : entwurf ? ' · angefangener Eintrag, noch nicht gespeichert' : letzte ? ` · Vorschlag vom ${datum(letzte.datum)}` : ' · erster Termin: niedrig starten und nachfragen, ob es angenehm ist'}</p>
    ${!alt && !bogenHeute ? h`<div class="frage gesund"><p>Hat sich seit dem letzten Bogen an der Gesundheit etwas geändert?</p><div class="janein">${['ja', 'nein'].map(o => h`<button type="button" data-a="gesund" class="${z.geaendert === o ? 'an' : ''}" aria-pressed="${z.geaendert === o}">${o}</button>`)}</div></div>` : ''}
    <div class="zweier"><label class="feld"><span>Datum</span><input type="date" name="datum" value="${alt?.datum || (entwurf && entwurf.datum) || heute()}" max="${heute()}" data-i="datum"></label></div><p class="achtung" id="pause" hidden></p>
    <h2>Einstellungen am Gerät</h2><div class="einstellungen">${felder.map(feld)}</div><p class="klein">So eintragen, wie es das Gerät anzeigt. Leer heißt: nicht benutzt.</p>
    <div class="hakenliste">${HAKEN.map(([w, t]) => h`<button type="button" class="haken ${z.haken[w] ? 'an' : ''}" role="checkbox" aria-checked="${z.haken[w]}" data-a="haken" data-w="${w}"><i></i><span>${t}</span></button>`)}
    ${kartenNr ? h`<button type="button" class="haken ${z.stempel ? 'an' : ''}" role="checkbox" aria-checked="${z.stempel}" data-a="stempel"><i></i><span>Auf 10er-Karte PT-${kartenNr} gestempelt</span></button>` : ''}</div>
    <label class="feld"><span>Notiz (freiwillig)</span><textarea name="notiz" rows="2" maxlength="400" spellcheck="false">${(alt || entwurf || {}).notiz || ''}</textarea></label>${kuerzelFeld((alt || entwurf || {}).kuerzel)}
    <p class="fehler" id="fehler" role="alert"></p><div class="fuss">${alt ? h`<button type="button" class="gefahr" data-a="weg">Termin löschen</button>` : h`<button type="button" data-a="abbruch">Abbrechen</button>`}<button type="button" class="gold gross" data-a="speichern">Speichern</button></div></form>`, {
    ...teamAktionen, kartei: async () => { await vorSperren?.(); vorSperren = null; kartei(); }, einstellungen: async () => { await vorSperren?.(); vorSperren = null; einstellungen(); },
    datum: pause, plus: drehe(1), minus: drehe(-1), kuerzel: kuerzelSetzen, info: () => { dialog(h`<h2>Programme A bis F</h2><table class="liste">${PROGRAMM_INFO.map(([p, t]) => h`<tr><th>${p}</th><td>${t}</td></tr>`)}</table><p class="klein">Nur fürs Team. So bewegt sich die Hose laut Geräteanleitung. Bitte keine Wirkung versprechen. Hose nie öffnen, solange das Gerät läuft, und nach jedem Termin hinten am Schalter ausschalten.</p><div class="knoepfe"><button class="gold" data-a="zu">Schließen</button></div>`); },
    option: el => { const f = el.dataset.f; z.werte[f] = z.werte[f] === el.dataset.w ? '' : el.dataset.w; $$('button', el.parentElement).forEach(x => { const an = x.dataset.w === z.werte[f]; x.classList.toggle('an', an); x.setAttribute('aria-pressed', an); }); },
    haken: el => { const an = z.haken[el.dataset.w] = !z.haken[el.dataset.w]; el.classList.toggle('an', an); el.setAttribute('aria-checked', an); }, stempel: el => { z.stempel = !z.stempel; el.classList.toggle('an', z.stempel); el.setAttribute('aria-checked', z.stempel); },
    gesund: async el => { z.geaendert = el.textContent; wahl(el, 'button'); if (z.geaendert === 'ja') { vorSperren = null; if (await frage('Erst den Bogen neu ausfüllen', `Bitte gib dem Kunden das ${GERAET}. Die Kartei wird dabei gesperrt.`, 'Bogen öffnen', 'Zurück')) await sperren(() => bogenStart({ id: k.id, a: { ...k.angaben } })); else sitzungForm(kunden.get(k.id)); } },
    abbruch: async () => { vorSperren = null; if (k.entwurf) await aendere(kunden.get(k.id), n => { delete n.entwurf; }); kundeZeigen(k.id); },
    weg: async () => { if (await frage('Termin löschen?', `Der Termin vom ${datum(alt.datum)} wird gelöscht.`, 'Löschen', 'Abbrechen', true)) { await aendere(kunden.get(k.id), n => { n.sitzungen = n.sitzungen.filter(x => x.id !== alt.id); }); kundeZeigen(k.id); } },
    speichern: async () => {
      const e = lies(), jetzt = new Date().toISOString();
      if (z.geaendert !== 'nein') return fehler('Bitte frag nach, ob sich an der Gesundheit etwas geändert hat.');
      if (!e.datum || e.datum > heute()) return fehler('Bitte prüf das Datum.');
      if (!e.werte.length) return fehler('Bitte trag mindestens eine Einstellung ein.');
      if (!alt && !z.haken.hygiene) return fehler('Bitte bestätige Leggings oder Hygienehose.');
      if (!e.kuerzel) return fehler('Bitte trag dein Kürzel ein.');
      const p = !alt && pausenHinweis(k, e.datum); if (p && !await frage('Trotzdem speichern?', p, 'Trotzdem speichern')) return;
      const s = { id: alt?.id || id(), am: alt?.am || jetzt, ...e, haken: z.haken, karte: z.stempel ? kartenNr : '', ...(alt ? { geaendertAm: jetzt } : {}) };
      vorSperren = null;
      const neu = await aendere(kunden.get(k.id), n => { delete n.entwurf; const i = n.sitzungen.findIndex(x => x.id === s.id); i < 0 ? n.sitzungen.push(s) : n.sitzungen[i] = s; });
      kundeZeigen(k.id); toast(s.karte && kartenZahl(neu) >= 10 ? 'Gespeichert. 10. Termin auf dieser Karte.' : 'Gespeichert.');
    } });
  pause();
  const stand = () => JSON.stringify([lies(), z]), anfang = stand();
  // Bei automatischer Sperre geht ein angefangener Eintrag nicht verloren
  if (!alt) vorSperren = async () => { if (stand() === anfang) return; const e = lies(), nk = kunden.get(k.id); if (nk) await aendere(nk, n => { n.entwurf = { ...e, geaendert: z.geaendert, haken: z.haken, stempel: z.stempel, am: new Date().toISOString() }; }); };
}

/* ---------- Auskunft ---------- */
async function auskunft(k) {
  const a = k.angaben, p = new Pdf('Sonnencenter Rheidt · Marktstraße 33 · 53859 Niederkassel-Rheidt · 02208 9337181');
  p.text('Sonnencenter Rheidt', { gr: 24, farbe: '#8C6014', serif: true, ab: 0 }); p.text('Pressotherapie: gespeicherte Angaben', { gr: 42, serif: true, ab: 4 });
  p.text(`Erstellt am ${zeitpunkt(new Date().toISOString())}. Wellness-Anwendung, keine medizinische Behandlung.`, { gr: 21, farbe: '#6b5e50' });
  p.titel('Kontakt'); p.text(`Name: ${vollname(a)}\nGeburtsdatum: ${datum(a.geburt)}\nTelefon: ${a.telefon}\nE-Mail: ${a.email || 'nicht angegeben'}\nAngelegt: ${zeitpunkt(k.angelegt)}${k.karte.nr ? `\n10er-Karte: PT-${k.karte.nr}${k.karte.am ? `, ausgegeben am ${datum(k.karte.am)}` : ''}` : ''}${k.kasse ? `\nKasse: Name, Geburtsdatum und Kontaktdaten am ${datum(tagIso(new Date(k.kasse.am)))} an die Kasse übergeben${k.kasse.nr ? `, Kundennummer ${k.kasse.nr}` : ''}` : ''}`);
  for (const b of k.boegen) {
    p.titel(`Fragebogen vom ${zeitpunkt(b.am)}`); p.text(`Name im Bogen: ${b.name}, geboren ${datum(b.geburt)}${b.wunsch ? `\nWunsch: ${b.wunsch}` : ''}`, { ab: 10 });
    b.antworten.forEach((x, i) => { p.text(`${i + 1}. ${x.frage}`, { ab: 0 }); p.text(`Antwort: ${x.ja ? 'ja' : 'nein'}${i === FRAGE_MIT_TEXT && b.bemerkung ? ` („${b.bemerkung}“)` : ''}`, { fett: x.ja, ein: 34, ab: 8 }); });
    p.text('Bestätigt und eingewilligt:', { fett: true }); b.erklaerungen.forEach(t => p.text('• ' + t, { ab: 4 })); p.text(`${b.ort}, ${zeitpunkt(b.am)}`); await p.bild(b.unterschrift, 460);
    if (b.kopie?.am) p.text(`Kopie der Erklärung per E-Mail an ${b.kopie.an}, ${zeitpunkt(b.kopie.am)}.`);
    if (b.abklaerung) p.text(`Ärztliche Abklärung: ${b.abklaerung.ergebnis === 'ja' ? 'geeignet' : 'nicht geeignet'}, Rückmeldung vom ${datum(b.abklaerung.am)}, eingetragen von ${b.abklaerung.kuerzel}.${b.abklaerung.notiz ? ` Notiz: ${b.abklaerung.notiz}` : ''}`);
  }
  p.titel('Termine und Einstellungen'); if (!k.sitzungen.length) p.text('Noch keine Termine.');
  const hk = { einweisung: 'Einweisung gemacht', hygiene: 'Leggings/Hygienehose', sanft: 'sanft gestartet' };
  nachDatum(k.sitzungen).forEach(s => { p.text(`${datum(s.datum)} (${s.kuerzel})`, { fett: true, ab: 0 }); p.text([...felderText(s), ...Object.keys(hk).filter(x => s.haken?.[x]).map(x => hk[x]), s.karte && `10er-Karte PT-${s.karte}`, s.notiz && `Notiz: ${s.notiz}`].filter(Boolean).join(' · '), { ein: 34, ab: 10 }); });
  if (k.entwurf) p.text(`Angefangener Termin (${zeitpunkt(k.entwurf.am)}): ${felderText(k.entwurf).join(' · ')}${k.entwurf.notiz ? ' · Notiz: ' + k.entwurf.notiz : ''}`);
  p.titel('Informationen zum Datenschutz'); DATENSCHUTZ_INFO.forEach(([t, x]) => { p.text(t, { fett: true, ab: 0 }); p.text(x, { ab: 8 }); });
  const blob = await p.fertig();
  dateiDialog(new File([blob], `Pressotherapie_Auskunft_${heute()}.pdf`, { type: 'application/pdf' }), 'Auskunft ist fertig', 'Achtung: Diese Datei ist nicht verschlüsselt und enthält Gesundheitsangaben. Nur dem Kunden selbst geben, am besten ausdrucken und die Datei danach löschen. Nicht in Drive hochladen.', 'PDF öffnen oder drucken', () => toast(ANDROID ? 'Liegt in Downloads. Nach dem Ausdrucken dort löschen.' : 'Auskunft übergeben.'));
}
function herunterladen(datei) { const u = URL.createObjectURL(datei), l = document.createElement('a'); l.href = u; l.download = datei.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60e3); }
// Zweiter Tipp nötig: iPadOS öffnet das Teilen-Menü nur direkt nach einem Fingertipp
function dateiDialog(datei, titel, text, knopf, danach) {
  // Nur iPadOS teilt. Auf Android meldete „Teilen“ nach Drive Erfolg, die Datei kam aber nie an (Studio-Tablet, 29.12.2026). Downloads sind nachprüfbar
  const teilbar = IOS && !!navigator.canShare?.({ files: [datei] });
  const laden = () => herunterladen(datei);
  dialog(h`<h2>${titel}</h2><p>${text}</p><div class="knoepfe"><button data-a="zu">Schließen</button><button class="gold" data-a="raus">${ANDROID ? 'In Downloads ablegen' : knopf}</button></div>`, {
    raus: async () => { if (teilbar) { try { await navigator.share({ files: [datei] }); } catch (x) { if (x.name === 'AbortError') return false; throw x; } } else laden(); await danach?.(); } });
}

/* ---------- Sicherung ---------- */
async function sichern() {
  const { code, ...ohneCode } = tresor;                                  // der kurze Team-Code kommt bewusst nicht mit in die Datei
  const stand = new Date().toISOString(), inhalt = { typ: 'presso-sicherung', v: 1, erstellt: stand, fassung: FASSUNG, tresor: ohneCode, einst: await D.meta('einst'), kunden: await D.alle('kunden'), eingang: await D.alle('eingang') };
  const name = `Presso-Sicherung_${heute()}_${zwei(new Date().getHours())}${zwei(new Date().getMinutes())}`;
  let datei = new File([JSON.stringify(inhalt)], name + '.json', { type: 'application/json' });
  if (navigator.canShare && !navigator.canShare({ files: [datei] })) { const t = new File([JSON.stringify(inhalt)], name + '.txt', { type: 'text/plain' }); if (navigator.canShare({ files: [t] })) datei = t; }
  dateiDialog(datei, 'Sicherung ist bereit', `${inhalt.kunden.length} ${inhalt.kunden.length === 1 ? 'Kunde' : 'Kunden'}, verschlüsselt. ${IOS ? 'Wähl gleich „In Dateien sichern“ und einen Ort außerhalb vom ' + GERAET + ', am besten einen USB-Stick, den du wegschließt.' : (ANDROID ? 'Nach dem Ablegen kopierst du sie mit der App „Eigene Dateien“ aus Downloads' : 'Leg sie an einen Ort außerhalb vom ' + GERAET + ', am besten') + ' auf einen USB-Stick, den du wegschließt.'} Öffnen lässt sie sich nur mit dem Wiederherstellungsschlüssel.`, 'Datei speichern',
    async () => { await speichertStatus({ gesichert: stand }); toast(ANDROID ? 'Liegt in Downloads. Jetzt auf den USB-Stick kopieren.' : 'Sicherung übergeben. Prüf sie am besten kurz in den Einstellungen.'); if (offen) einstellungen(); });
}
const dateiWaehlen = () => new Promise(ok => {
  const i = document.createElement('input'); i.type = 'file'; i.className = 'vh'; i.id = 'datei'; document.body.append(i);
  i.onchange = () => { ok(i.files[0]); i.remove(); }; i.oncancel = () => { ok(null); i.remove(); }; i.click();
});
async function leseSicherung(datei) {
  let j; try { j = JSON.parse(await datei.text()); } catch { throw new Error('Das ist keine Presso-Sicherung oder die Datei ist beschädigt.'); }
  if (j?.typ !== 'presso-sicherung' || j.v !== 1 || !j.tresor?.wk || !Array.isArray(j.kunden) || !Array.isArray(j.eingang)) throw new Error('Das ist keine Presso-Sicherung oder die Datei ist beschädigt.');
  return j;
}
async function pruefeSicherung(j, auf) {
  await K.entschluessle(auf.mk, j.einst, 'einst');
  for (const p of j.kunden) await K.entschluessle(auf.mk, p, 'kunde:' + p.id);
  for (const p of j.eingang) await K.herausnehmen(auf.priv, p, 'eingang:' + p.id);
  return j.kunden.length;
}
async function sicherungTesten() {
  const f = await dateiWaehlen(); if (!f || !offen) return;
  const j = await leseSicherung(f); let n; const selbes = (a, b) => a.iv === b.iv && a.ct === b.ct && a.salt === b.salt;
  try { if (!selbes(j.tresor.priv, tresor.priv)) throw 0; n = await pruefeSicherung(j, offen); } catch { throw new Error('Diese Sicherung gehört zu einer anderen Kartei oder ist beschädigt.'); }
  dialog(h`<h2>Sicherung ist in Ordnung</h2><p>Vom ${zeitpunkt(j.erstellt)}, ${n} ${n === 1 ? 'Kunde' : 'Kunden'}, alles lesbar.</p>${selbes(j.tresor.wk, tresor.wk) ? '' : h`<p class="achtung">Die Sicherung passt nicht zum aktuellen Wiederherstellungsschlüssel. Mach am besten jetzt eine neue.</p>`}<div class="knoepfe"><button class="gold" data-a="zu">Gut</button></div>`);
}
function wiederherstellen() {
  const vorhanden = !!tresor; let j = null, zurueck = vorhanden ? einstellungen : einrichten;
  zeige(h`${kopf(h`<button class="leise" data-a="zurueck">Zurück</button>`)}<form class="blatt"><h1>Sicherung wiederherstellen</h1>${vorhanden ? h`<div class="hinweis rot"><b>Achtung:</b> Die Sicherung ersetzt die ganze Kartei auf diesem ${GERAET}. Alles, was danach eingetragen wurde, ist weg.</div>` : ''}
    <button type="button" data-a="datei">Datei auswählen</button><p id="dateiname" class="klein">Noch keine Datei gewählt.</p>
    <label class="feld"><span>Wiederherstellungsschlüssel (vom Zettel)</span><input name="wk" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-…"></label>
    <div class="zweier">${codeFeld('c1', 'Neuer Team-Code')}${codeFeld('c2', 'Team-Code wiederholen')}</div><p class="fehler" id="fehler" role="alert"></p>
    <div class="fuss"><span></span><button type="button" class="gold gross" data-a="ok">Wiederherstellen</button></div></form>`, {
    zurueck: () => zurueck(), datei: async () => { const f = await dateiWaehlen(); if (!f) return; try { j = await leseSicherung(f); $('#dateiname').textContent = `Vom ${zeitpunkt(j.erstellt)}, ${j.kunden.length} Kunden.`; $('#fehler').textContent = ''; } catch (x) { j = null; fehler(x.message); } },
    ok: async () => {
      if (!j) return fehler('Bitte wähl zuerst die Sicherungsdatei aus.'); const c = neuerCode(app, fehler); if (!c) return; const wk = wert('wk'); let auf, t;
      try { auf = await K.oeffneMitWk(j.tresor, wk); } catch { return fehler('Der Wiederherstellungsschlüssel passt nicht zu dieser Sicherung.'); }
      try { await pruefeSicherung(j, auf); } catch { return fehler('Die Sicherung ist beschädigt. Es wurde nichts geändert.'); }
      if (vorhanden && !await frage('Wirklich ersetzen?', `Die Kartei auf diesem ${GERAET} wird durch die Sicherung vom ${zeitpunkt(j.erstellt)} ersetzt.`, 'Ersetzen', 'Abbrechen', true)) return;
      t = await K.codeNeuMitWk(j.tresor, wk, c); const st = { eingerichtet: new Date().toISOString(), gesichert: j.erstellt, geaendert: j.erstellt };
      await D.schreibe(s => { s.kunden.clear(); s.eingang.clear(); s.meta.put(t, 'tresor'); s.meta.put(j.einst, 'einst'); s.meta.put(st, 'status'); j.kunden.forEach(p => s.kunden.put(p)); j.eingang.forEach(p => s.eingang.put(p)); });
      tresor = t; status = st; await oeffnen(auf); toast(`Wiederhergestellt: ${kunden.size} ${kunden.size === 1 ? 'Kunde' : 'Kunden'}.`);
    } });
}

/* ---------- Einstellungen ---------- */
const TYPEN = { auswahl: 'Auswahl', zahl: 'Zahl', janein: 'an / aus', text: 'Text' };
async function einstellungen() {
  const fest = await navigator.storage?.persisted?.().catch(() => false); if (!offen) return;
  zeige(h`${teamKopf(true)}<section class="blatt weit"><h1>Einstellungen</h1>
    <h2>Sicherung</h2><p>Die Kartei liegt nur auf diesem ${GERAET}. Geht es kaputt oder wird die App vom Home-Bildschirm gelöscht, hilft nur die Sicherung.</p><p><b>Letzte Sicherung:</b> ${status.gesichert ? zeitpunkt(status.gesichert) : 'noch keine'}${status.geaendert && status.geaendert > (status.gesichert || '') ? h` · <span class="achtung">seitdem gibt es Änderungen</span>` : ''}</p>
    <div class="knoepfe links"><button class="gold" data-a="sichern">Jetzt sichern</button><button data-a="testen">Sicherung prüfen</button><button data-a="zurueckholen">Wiederherstellen</button></div>
    <h2>Einstellfelder am Gerät</h2><div class="reihen">${einst.felder.map((f, i) => h`<div class="reihe fest"><button class="feldknopf" data-a="feld" data-n="${i}"><b>${f.name}</b><small>${TYPEN[f.typ]}${f.einheit ? ' in ' + f.einheit : ''}${f.optionen ? ': ' + f.optionen.join(', ') : ''}${f.aktiv ? '' : ' · ausgeblendet'}</small></button><button data-a="hoch" data-n="${i}" aria-label="${f.name} nach oben" ${i ? '' : new Roh('disabled')}>↑</button></div>`)}</div><button data-a="feldneu">Feld hinzufügen</button>
    <h2>Bogen erneuern</h2><p>Erinnerung nach <select data-i="monate" aria-label="Monate">${[3, 6, 12, 24].map(m => h`<option value="${m}" ${einst.bogenMonate === m ? new Roh('selected') : ''}>${m} Monaten</option>`)}</select></p>
    <h2>Zugang</h2><div class="knoepfe links"><button data-a="code">Team-Code ändern</button><button data-a="wk">Neuer Wiederherstellungsschlüssel</button></div>
    <h2>App</h2><p class="klein">Fassung ${FASSUNG} · ${kunden.size} Kunden · Speicher auf dem ${GERAET}: ${fest ? 'dauerhaft' : `vom ${GERAET} nicht als dauerhaft bestätigt, darum regelmäßig sichern`} · sperrt sich nach 5 Minuten ohne Eingabe</p></section>`, {
    ...teamAktionen, testen: sicherungTesten, zurueckholen: wiederherstellen, feld: el => feldForm(+el.dataset.n), feldneu: () => feldForm(-1),
    hoch: async el => { const n = structuredClone(einst), i = +el.dataset.n; [n.felder[i - 1], n.felder[i]] = [n.felder[i], n.felder[i - 1]]; await speichereEinst(n); einstellungen(); },
    monate: async el => { await speichereEinst({ ...einst, bogenMonate: +el.value }); toast('Gespeichert.'); },
    code: () => { const d = dialog(h`<form><h2>Team-Code ändern</h2>${codeFeld('alt', 'Bisheriger Code')}${codeFeld('c1', 'Neuer Code')}${codeFeld('c2', 'Neuen Code wiederholen')}<p class="fehler" role="alert"></p><div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Ändern</button></div></form>`, { ok: async () => {
      const m = dFehler(d), c = neuerCode(d, m); if (!c) return false; let t; try { t = await K.codeAendern(tresor, wert('alt', d), c); } catch { return m('Der bisherige Code stimmt nicht.'); } await D.setzeMeta('tresor', t); tresor = t; toast('Neuer Team-Code gilt ab sofort.'); } }); },
    wk: () => { const d = dialog(h`<form><h2>Neuer Wiederherstellungsschlüssel</h2><p>Der alte Zettel öffnet danach nur noch ältere Sicherungen. Mach anschließend eine neue Sicherung.</p>${codeFeld('alt', 'Team-Code')}<p class="fehler" role="alert"></p><div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Erzeugen</button></div></form>`, { ok: async () => {
      let n; try { n = await K.wkErneuern(tresor, wert('alt', d)); } catch { return dFehler(d)('Der Team-Code stimmt nicht.'); }
      wkZeigen(n.wk, async () => { await D.setzeMeta('tresor', n.tresor); tresor = n.tresor; await speichertStatus({ geaendert: new Date().toISOString() }); einstellungen(); toast('Neuer Schlüssel gilt. Jetzt neu sichern.'); }); } }); } });
}
function feldForm(i) {
  const f = i < 0 ? { id: id(), name: '', typ: 'zahl', einheit: '', aktiv: true } : einst.felder[i];
  const d = dialog(h`<form><h2>${i < 0 ? 'Neues Feld' : 'Feld ändern'}</h2><label class="feld"><span>Name</span><input name="name" value="${f.name}" maxlength="40" autocomplete="off"></label>
    <label class="feld"><span>Art</span><select name="typ">${Object.entries(TYPEN).map(([w, t]) => h`<option value="${w}" ${f.typ === w ? new Roh('selected') : ''}>${t}</option>`)}</select></label>
    <label class="feld"><span>Auswahl, mit Komma getrennt (nur bei „Auswahl“)</span><input name="opt" value="${(f.optionen || []).join(', ')}" autocomplete="off"></label><label class="feld"><span>Einheit (nur bei „Zahl“)</span><input name="einheit" value="${f.einheit || ''}" maxlength="12" autocomplete="off"></label>
    <label class="feld"><span>Anzeigen</span><select name="aktiv"><option value="1">ja</option><option value="" ${f.aktiv ? '' : new Roh('selected')}>nein, ausblenden</option></select></label><p class="klein">Alte Termine behalten ihre Werte.</p><p class="fehler" role="alert"></p>
    <div class="knoepfe"><button type="button" data-a="zu">Abbrechen</button><button type="button" class="gold" data-a="ok" data-enter>Speichern</button></div></form>`, { ok: async () => {
    const typ = wert('typ', d), name = wert('name', d).trim(), optionen = [...new Set(wert('opt', d).split(',').map(s => s.trim()).filter(Boolean))];
    if (!name) return dFehler(d)('Bitte gib dem Feld einen Namen.'); if (typ === 'auswahl' && optionen.length < 2) return dFehler(d)('Bitte trag mindestens zwei Möglichkeiten ein.');
    const neu = { id: f.id, name, typ, aktiv: !!wert('aktiv', d), ...(typ === 'auswahl' ? { optionen } : {}), ...(typ === 'zahl' ? { einheit: wert('einheit', d).trim(), schritt: f.schritt || 1 } : {}) };
    const n = structuredClone(einst); i < 0 ? n.felder.push(neu) : n.felder[i] = neu; await speichereEinst(n); einstellungen();
  } });
}

/* ---------- Los ---------- */
async function los() {
  if (!window.isSecureContext || !crypto?.subtle || !window.indexedDB) return zeige(h`<div class="start"><h1>Hier geht es nicht</h1><p class="lead">Die App braucht eine sichere Adresse (https) und einen aktuellen Browser.</p></div>`);
  await D.oeffneDb(); tresor = await D.meta('tresor') || null; status = await D.meta('status') || {};
  await start();
  offlineDienst().catch(x => console.warn('Offline-Dienst:', x));        // darf die App nie anhalten
}
async function offlineDienst() {
  if ('serviceWorker' in navigator) {
    const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const melde = w => w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) neueFassung = w; });
    if (r.waiting && navigator.serviceWorker.controller) neueFassung = r.waiting; melde(r.installing); r.addEventListener('updatefound', () => melde(r.installing));
    // Auch ohne Neustart nach einer neuen Fassung sehen, sobald die App wieder nach vorn kommt
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
    const hatte = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte && !bogen) location.reload(); });
  }
}
los().catch(x => { console.error(x); zeige(h`<div class="start"><h1>Die App startet nicht</h1><p class="lead">Bitte schließ sie ganz und öffne sie neu. Die Kartei bitte nicht löschen.</p><p class="klein">${x.message}</p></div>`, {}, 'mitwelle'); });
