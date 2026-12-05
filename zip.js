// Minimalny zapis pliku ZIP w przeglądarce (bez kompresji — modele Draco, PNG i .mind i tak są skompresowane).
// pliki: [{ nazwa: 'prace/x/model.glb', dane: Uint8Array | ArrayBuffer | string }] → Blob
const TABLICA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLICA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function utworzZip(pliki) {
  const enc = new TextEncoder();
  const teraz = new Date();
  const czas = (teraz.getHours() << 11) | (teraz.getMinutes() << 5) | (teraz.getSeconds() >> 1);
  const data = ((teraz.getFullYear() - 1980) << 9) | ((teraz.getMonth() + 1) << 5) | teraz.getDate();
  const czesci = [], katalog = [];
  let przesuniecie = 0;
  for (const p of pliki) {
    const nazwa = enc.encode(p.nazwa);
    const dane = typeof p.dane === 'string' ? enc.encode(p.dane) : new Uint8Array(p.dane);
    const crc = crc32(dane);
    const lok = new DataView(new ArrayBuffer(30));
    lok.setUint32(0, 0x04034b50, true); lok.setUint16(4, 20, true); lok.setUint16(6, 0x0800, true); // UTF-8 w nazwach
    lok.setUint16(8, 0, true); lok.setUint16(10, czas, true); lok.setUint16(12, data, true);
    lok.setUint32(14, crc, true); lok.setUint32(18, dane.length, true); lok.setUint32(22, dane.length, true);
    lok.setUint16(26, nazwa.length, true); lok.setUint16(28, 0, true);
    czesci.push(lok, nazwa, dane);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true); cen.setUint16(12, czas, true); cen.setUint16(14, data, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, dane.length, true); cen.setUint32(24, dane.length, true);
    cen.setUint16(28, nazwa.length, true); cen.setUint32(42, przesuniecie, true);
    katalog.push(cen, nazwa);
    przesuniecie += 30 + nazwa.length + dane.length;
  }
  const dlugoscKatalogu = katalog.reduce((s, k) => s + k.byteLength, 0);
  const kon = new DataView(new ArrayBuffer(22));
  kon.setUint32(0, 0x06054b50, true);
  kon.setUint16(8, pliki.length, true); kon.setUint16(10, pliki.length, true);
  kon.setUint32(12, dlugoscKatalogu, true); kon.setUint32(16, przesuniecie, true);
  return new Blob([...czesci, ...katalog, kon], { type: 'application/zip' });
}
