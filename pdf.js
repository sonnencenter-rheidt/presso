// Kleines PDF ohne fremde Bibliothek: Seiten werden gezeichnet und als Bild eingebettet (dadurch stimmen alle Schriftzeichen).
const B = 1240, H = 1754, RAND = 100;
export class Pdf {
  constructor(fuss) { this.fuss = fuss; this.seiten = []; this.neu(); }
  neu() {
    const c = document.createElement('canvas'); c.width = B; c.height = H;
    this.x = c.getContext('2d'); this.x.fillStyle = '#fff'; this.x.fillRect(0, 0, B, H);
    this.seiten.push(c); this.y = RAND;
  }
  platz(h) { if (this.y + h > H - 120) this.neu(); }
  text(t, { gr = 23, fett = false, farbe = '#2a2420', ein = 0, ab = 6, serif = false } = {}) {
    const schrift = () => { this.x.font = `${fett ? 'bold ' : ''}${gr}px ${serif ? 'Georgia, serif' : 'Helvetica, Arial, sans-serif'}`; this.x.fillStyle = farbe; };
    schrift();
    const breite = B - 2 * RAND - ein, zeilen = [];
    for (const absatz of String(t).split('\n')) {
      let z = '';
      for (let wort of absatz.split(' ')) {
        while (this.x.measureText(wort).width > breite) {          // überlange Wörter hart umbrechen
          let n = wort.length; while (n > 1 && this.x.measureText(wort.slice(0, n)).width > breite) n--;
          if (z) { zeilen.push(z); z = ''; }
          zeilen.push(wort.slice(0, n)); wort = wort.slice(n);
        }
        const neu = z ? z + ' ' + wort : wort;
        if (z && this.x.measureText(neu).width > breite) { zeilen.push(z); z = wort; } else z = neu;
      }
      zeilen.push(z);
    }
    for (const z of zeilen) { this.platz(gr * 1.4); schrift(); this.x.fillText(z, RAND + ein, this.y + gr); this.y += gr * 1.4; }
    this.y += ab;
  }
  titel(t) { this.platz(110); this.y += 16; this.text(t, { gr: 30, farbe: '#8C6014', serif: true, ab: 0 }); this.linie(); }
  linie() { this.x.fillStyle = '#D9C48F'; this.x.fillRect(RAND, this.y + 4, B - 2 * RAND, 2); this.y += 16; }
  async bild(src, breite) {
    const i = new Image(); i.src = src; await i.decode();
    const h = breite * i.naturalHeight / i.naturalWidth; this.platz(h);
    this.x.drawImage(i, RAND, this.y, breite, h); this.y += h + 8;
  }
  async fertig() {
    const n = this.seiten.length, enc = new TextEncoder(), teile = [], pos = []; let len = 0;
    const raus = d => { const u = typeof d === 'string' ? enc.encode(d) : d; teile.push(u); len += u.length; };
    const obj = (nr, ...d) => { pos[nr] = len; raus(`${nr} 0 obj\n`); d.forEach(raus); raus('\nendobj\n'); };
    raus('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, `<</Type/Pages/Count ${n}/Kids[${this.seiten.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
    for (let i = 0; i < n; i++) {
      const c = this.seiten[i], x = c.getContext('2d'), a = 3 + i * 3;
      x.font = '18px Helvetica, Arial, sans-serif'; x.fillStyle = '#7a6d5d'; x.textAlign = 'center';
      x.fillText(`${this.fuss} · Seite ${i + 1} von ${n}`, B / 2, H - 55);
      const jpg = new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85))).arrayBuffer());
      const inhalt = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(a, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents ${a + 1} 0 R/Resources<</XObject<</I ${a + 2} 0 R>>>>>>`);
      obj(a + 1, `<</Length ${inhalt.length}>>\nstream\n${inhalt}\nendstream`);
      obj(a + 2, `<</Type/XObject/Subtype/Image/Width ${B}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
    }
    const start = len, m = 3 + n * 3;
    raus(`xref\n0 ${m}\n0000000000 65535 f \n`);
    for (let i = 1; i < m; i++) raus(String(pos[i]).padStart(10, '0') + ' 00000 n \n');
    raus(`trailer\n<</Size ${m}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
    return new Blob(teile, { type: 'application/pdf' });
  }
}
