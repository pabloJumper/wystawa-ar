// Wspólne funkcje dla ar.html i podglad.html

/*
  prace.json: "prace" to lista, w której każda pozycja to albo
    - nazwa folderu, np. "kowalski-pawilon" — dane są wtedy w prace/kowalski-pawilon/praca.json
      (taki plik tworzy strona dodaj.html), ścieżki plików liczone od tego folderu,
    - albo pełny wpis z polami id, tytul, autor, model, znacznik, mind, szerokoscZnacznika… (starszy sposób).
*/
export async function wczytajPrace() {
  const r = await fetch('prace.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Nie można wczytać prace.json');
  const dane = await r.json();
  const wpisy = await Promise.all(dane.prace.map(async (p) => {
    if (typeof p !== 'string') return p;
    try {
      const folder = `prace/${p}/`;
      const rp = await fetch(folder + 'praca.json', { cache: 'no-cache' });
      if (!rp.ok) throw new Error(rp.status);
      const w = await rp.json();
      for (const k of ['model', 'znacznik', 'mind']) w[k] = folder + w[k];
      return { srodekZnacznika: [0, 0], obrot: 0, ...w, id: p };
    } catch (e) {
      console.warn(`Pominięto pracę "${p}": brak lub błąd w prace/${p}/praca.json`, e);
      return null;
    }
  }));
  dane.prace = wpisy.filter(Boolean);
  return dane;
}

export function znajdzPrace(dane, id) {
  return dane.prace.find((p) => p.id === id) || dane.prace[0];
}

/*
  SKALA — najważniejsza część dla wystawy architektonicznej.

  MindAR mierzy wszystko w "szerokościach znacznika":
    - szerokość obrazka znacznika = 1 jednostka sceny (niezależnie od rozmiaru wydruku),
    - środek obrazka = punkt (0, 0, 0),
    - oś X w prawo, oś Y w górę obrazka, oś Z prostopadle do kartki (do widza).

  Jeśli więc obrazek znacznika przedstawia rzut z góry o szerokości W jednostek modelu
  (np. W = 4.2 m), to model trzeba przeskalować o 1/W — wtedy rzut w AR pokrywa się
  z wydrukiem przy KAŻDYM rozmiarze wydruku (wydruk 42 cm => model w skali 1:10).

  Model .glb (eksport z Rhino) ma oś Y w górę, a rzut Rhino (X, Y) = glTF (x, -z).
  Obrót 90° wokół X przenosi oś "w górę" modelu na oś Z znacznika.
*/
export function transformacjaModelu(praca) {
  const W = praca.szerokoscZnacznika;
  const [cx, cy] = praca.srodekZnacznika || [0, 0];
  const s = 1 / W;
  return {
    pozycja: `${-cx * s} ${-cy * s} 0`,
    obrot: '90 0 0',
    skala: `${s} ${s} ${s}`,
    obrotPlanu: `0 0 ${praca.obrot || 0}`,
  };
}

export function htmlModelu(praca, extra = '') {
  const t = transformacjaModelu(praca);
  return `
    <a-entity rotation="${t.obrotPlanu}">
      <a-entity gltf-model="url(${praca.model})"
                position="${t.pozycja}" rotation="${t.obrot}" scale="${t.skala}" ${extra}></a-entity>
    </a-entity>`;
}

// Dekoder Draco — pozwala wczytać modele .glb skompresowane przy eksporcie (np. Rhino 8 → glTF → Draco).
// Zwykłe, nieskompresowane modele działają bez zmian.
export const DEKODERY = 'gltf-model="dracoDecoderPath: https://www.gstatic.com/draco/versioned/decoders/1.5.6/"';

export const SWIATLA = `
  <a-entity light="type: hemisphere; color: #ffffff; groundColor: #8a7f70; intensity: 1.2"></a-entity>
  <a-entity light="type: directional; intensity: 1.6" position="0.6 -0.8 1.5"></a-entity>`;

/*
  FRAGMENTY ZNACZNIKA — jeden plik .mind zawiera cały rzut i jego wycinki.
  Z daleka śledzony jest cały rzut, z bliska (gdy rzut nie mieści się w kadrze) przejmuje wycinek.
  x, y — lewy górny róg wycinka, f — bok wycinka; jako ułamek szerokości i wysokości obrazka.
  Ćwiartki zachodzą na siebie (f = 0.6), żeby przy środku rzutu zawsze jakaś mieściła się w kadrze.
  Kolejność musi być taka sama przy kompilacji (kompiluj.html) i w AR (ar.js).
*/
export const FRAGMENTY = [
  { x: 0, y: 0, f: 1 },
  { x: 0, y: 0, f: 0.6 }, { x: 0.4, y: 0, f: 0.6 },
  { x: 0, y: 0.4, f: 0.6 }, { x: 0.4, y: 0.4, f: 0.6 },
];

// Położenie modelu w układzie wycinka. proporcja = wysokość / szerokość całego znacznika.
// Środek wycinka (ux, uy) w szerokościach całego rzutu, oś Y w górę (odwrotnie niż w obrazku):
// model dostaje skalę 1/f i przesunięcie −(ux, uy)/f.
export function transformacjaFragmentu(fr, proporcja = 1) {
  const ux = fr.x + fr.f / 2 - 0.5;
  const uy = (0.5 - (fr.y + fr.f / 2)) * proporcja;
  return { skala: 1 / fr.f, x: -ux / fr.f, y: -uy / fr.f };
}
