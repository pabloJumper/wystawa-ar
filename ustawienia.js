// =====================================================================
//  USTAWIENIA AR — zmieniaj tylko wartości po prawej stronie.
//  Po zmianie: git add -A  →  git commit -m "..."  →  git push
//
//  Do testów na telefonie bez zmiany pliku można dopisać do adresu:
//    ar.html?p=tygrys&cf=0.0001&beta=100&kamera=1080&gestosc=1
//  Licznik klatek (renderowanie i śledzenie) do porównań: ar.html?p=tygrys&stats=1
//  Porównanie bez żyroskopu: ar.html?p=tygrys&zyro=0   (też &zaufanie=0.2&trzymaj=3)
//  Próby oświetlenia: ar.html?p=tygrys&slonce=1&otoczenie=1&ekspozycja=0.85
//  Wartości z adresu mają pierwszeństwo przed tymi poniżej.
// =====================================================================

window.USTAWIENIA_AR = {

  // ---------- KAMERA ----------
  // Rozdzielczość obrazu z kamery: 480, 720 albo 1080.
  // Wyższa = ostrzejszy obraz, ale wolniejsze śledzenie na słabszych telefonach.
  kamera: 720,

  // Ciągły autofokus (true / false).
  autofokus: true,

  // Gęstość renderowania modelu (maksymalny mnożnik pikseli ekranu).
  // Telefony mają ekran 2–3×; renderowanie w pełnej gęstości zabiera GPU trackerowi.
  //   Mniejsza = płynniejsze śledzenie, trochę mniej ostre krawędzie modelu.
  //   Przykłady: 1, 1.5, 2   (obraz z kamery zawsze jest w pełnej ostrości)
  gestosc: 1.5,

  // ---------- WYGŁADZANIE RUCHU MODELU ----------
  // cf — wygładzanie, gdy telefon stoi.
  //   Mniejsze = mniej drgań, ale model wolniej "dopływa" na miejsce.
  //   Domyślnie w MindAR: 0.001   Przykłady: 0.0003, 0.0001
  cf: 0.001,

  // beta — przyspieszanie reakcji przy ruchu telefonu.
  //   Większa = mniejsze opóźnienie, ale przepuszcza drgania.
  //   Domyślnie w MindAR: 1000    Przykłady: 100, 10
  beta: 100,

  // Kąt widzenia kamery telefonu w stopniach (wzdłuż dłuższego boku obrazu).
  // MindAR zakłada 45°, przez co myli pochylenie kartki i model stoi krzywo.
  // iPhone (aparat główny): ok. 63°. 0 = jak w MindAR (45°).
  fovKamery: 63,

  // ---------- ŻYROSKOP ----------
  // Fuzja z żyroskopem telefonu: obrót telefonu bierzemy z czujników (szybko i gładko),
  // a tracker tylko poprawia pozycję. Mniej drgań, a po zgubieniu znacznika (np. pod ostrym
  // kątem) model przez chwilę trzyma się kartki. Na iPhonie trzeba raz stuknąć ekran (zgoda na czujniki).
  // Z czujników bierzemy też pochylenie kartki (pion) — tracker myli je o kilkanaście stopni.
  // Jeśli czujniki nie pasują do obrazu, fuzja sama się wyłącza (widać to w ar.html?...&stats=1 → „żyro”).
  // Gdy żyroskop działa, wygładzanie cf/beta poniżej jest pomijane (fuzja wygładza sama).
  zyroskop: true,

  // Jak mocno każdy pomiar trackera poprawia pozycję modelu (0.05–1).
  //   Mniejsze = gładziej, ale model wolniej dochodzi na miejsce przy przesuwaniu telefonu.
  //   1 = bez wygładzania (jak bez żyroskopu).
  zaufanie: 0.3,

  // Ile sekund model zostaje po zgubieniu znacznika (tylko z żyroskopem).
  trzymaj: 1.5,

  // ---------- POJAWIANIE SIĘ / ZNIKANIE MODELU ----------
  // Ile kolejnych klatek znacznik musi być widoczny, zanim pojawi się model.
  //   Domyślnie w MindAR: 5
  klatkiDoPokazania: 5,

  // Ile kolejnych klatek bez znacznika, zanim model zniknie.
  //   Większa wartość = model nie miga przy chwilowej utracie znacznika.
  //   Domyślnie w MindAR: 5
  klatkiDoUkrycia: 15,

  // ---------- OŚWIETLENIE MODELU ----------
  // Słońce jest związane z telefonem (jak lampa nad ramieniem oglądającego):
  // obracając kartkę, obracasz model pod światłem.
  // Kierunek, Z KTÓREGO świeci słońce, patrząc przez telefon:
  //   x: + w prawo, − w lewo   y: + z góry, − z dołu   z: + zza pleców, − zza modelu
  //   Przykłady: [-1, 1.5, 1] z góry i z lewej,  [1, 1, 0.5] z prawej,  [0, 1, 0] z samej góry
  slonceKierunek: [-1, 1.5, 1],

  // Jasność słońca. Większa = mocniejszy kontrast jasnych i ciemnych ścian.
  // (do 2026-12-10 było 1.6 — za ostro, jasne dachy się przepalały)
  slonceJasnosc: 1,

  // Światło otoczenia: miękka mapa otoczenia (jasne niebo z góry, ciemniejsza ziemia z dołu),
  // rozjaśnia strony w cieniu bez ostrych odblasków.
  //   0 = czarne cienie, 1 = łagodne cienie, 1.5 = prawie bez cieni
  swiatloOtoczenia: 1,

  // Ekspozycja całego obrazu modelu (tone mapping ACES). Mniejsza = ciemniej, mniej przepaleń.
  //   0.85 = domyślnie, 1 = jaśniej, 0.7 = ciemniej
  ekspozycja: 0.85,
};
