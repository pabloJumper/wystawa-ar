// Kompilacja znacznika (.mind) w przeglądarce i jego ocena. Używane przez kompiluj.html i dodaj.html.
import { Compiler } from 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js';
import { FRAGMENTY } from './wspolne.js';

// Wycinek obrazka (FRAGMENTY w wspolne.js) jako osobny obraz do kompilacji
function wytnij(img, fr) {
  const c = document.createElement('canvas');
  const W = img.naturalWidth, H = img.naturalHeight;
  c.width = Math.round(W * fr.f); c.height = Math.round(H * fr.f);
  c.getContext('2d').drawImage(img, Math.round(W * fr.x), Math.round(H * fr.y), c.width, c.height, 0, 0, c.width, c.height);
  return c;
}

// Kompiluje obrazek (adres lub <img>). Znacznik 0 to zawsze cały rzut;
// z fragmentami dochodzą ćwiartki (kolejność jak w FRAGMENTY).
// Zwraca { dane: bajty pliku .mind, raport, img, cel: dane całego rzutu (do podglądu) }.
export async function kompiluj(src, onProgress, zFragmentami = true) {
  let img = src;
  if (typeof src === 'string') { img = new Image(); img.src = src; }
  await img.decode();
  const obrazy = [img, ...(zFragmentami ? FRAGMENTY.slice(1).map((fr) => wytnij(img, fr)) : [])];
  const compiler = new Compiler();
  const lista = await compiler.compileImageTargets(obrazy, onProgress);
  const raport = ocen(lista[0]);
  raport.fragmenty = lista.slice(1).map(ocen);
  return { dane: compiler.exportData(), raport, img, cel: lista[0] };
}

// Liczba punktów: do rozpoznania znacznika (dopasowanie) i do śledzenia ruchu
export function ocen(d) {
  const dopasowanie = d.matchingData.reduce((s, m) => s + m.maximaPoints.length + m.minimaPoints.length, 0);
  const sledzenie = d.trackingData.reduce((s, t) => s + t.points.length, 0);
  // progi z porównania: tygrys na białym tle 1637/32 (średni), z tłem planu 5498/82 (dobry)
  const ocena = dopasowanie > 3000 && sledzenie > 60 ? 'dobry' : dopasowanie > 1200 && sledzenie > 30 ? 'średni' : 'słaby';
  return { dopasowanie, sledzenie, ocena };
}

export function opisOceny(r) {
  return `Ocena znacznika: <b class="ocena-${r.ocena}">${r.ocena}</b> — punkty rozpoznawania: ${r.dopasowanie}, punkty śledzenia: ${r.sledzenie}. ` +
    `Zielone kropki pokazują miejsca, które telefon rozpoznaje. Obszary bez kropek warto wypełnić detalem.` +
    (r.fragmenty.length ? `<br>Ćwiartki (lewa górna, prawa górna, lewa dolna, prawa dolna): ` +
      r.fragmenty.map((f) => `<b>${f.ocena}</b> (${f.dopasowanie}/${f.sledzenie})`).join(', ') +
      `. Słaba ćwiartka po prostu rzadziej przejmie śledzenie z bliska.` : '');
}

// Podgląd: obrazek w szarości + zielone punkty z największej skali
export function rysujPunkty(canvas, img, d) {
  const W = Math.min(img.naturalWidth, 1000), s = W / img.naturalWidth;
  canvas.width = W; canvas.height = Math.round(img.naturalHeight * s);
  const g = canvas.getContext('2d');
  g.filter = 'grayscale(1) opacity(0.6)'; g.drawImage(img, 0, 0, canvas.width, canvas.height); g.filter = 'none';
  const m = d.matchingData[0], sk = d.imageList[0].scale;
  g.fillStyle = '#00c040';
  for (const p of [...m.maximaPoints, ...m.minimaPoints]) {
    g.beginPath(); g.arc(p.x / sk * s, p.y / sk * s, 4, 0, Math.PI * 2); g.fill();
  }
}

// Klatka kluczowa trackera (128 px) w skali szarości + punkty śledzenia
export function rysuj128(canvas, d) {
  const t = d.trackingData[d.trackingData.length - 1];
  canvas.width = t.width; canvas.height = t.height;
  const g = canvas.getContext('2d');
  const im = g.createImageData(t.width, t.height);
  for (let i = 0; i < t.data.length; i++) {
    const v = t.data[i];
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  g.fillStyle = '#e00000';
  for (const p of t.points) g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
}
