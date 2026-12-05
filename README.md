# Wystawa AR — instrukcja dla studentów

Na wystawie wisi lub leży Twój **rzut charakterystyczny w skali 1:200** (np. rzut parteru).
Zwiedzający skanuje kod QR telefonem, kieruje aparat na rzut i widzi nad nim **model 3D budynku**
stojący dokładnie na rysunku: ściany modelu pokrywają się ze ścianami na rzucie.

Wydrukowany rzut jest jednocześnie **znacznikiem AR**: telefon rozpoznaje go po rysunku.

Strona wystawy: **https://pablojumper.github.io/wystawa-ar/**

**W skrócie:** przygotuj model i rzut (kroki 1–4), a potem na stronie **[Dodaj pracę](https://pablojumper.github.io/wystawa-ar/dodaj.html)**
wybierz oba pliki. Strona sama je sprawdzi, pokaże model na rzucie i przygotuje paczkę ZIP, którą oddajesz prowadzącemu.

---

## Co musisz przygotować

| Co | Opis |
|---|---|
| `model.glb` | model 3D budynku, **maks. 15 MB**, do 150 tys. trójkątów (krok 3) |
| `znacznik.png` | rzut 1:200 przycięty dokładnie do kwadratu (kroki 1–2), ok. 2000–3000 px |
| dane pracy | tytuł, imię i nazwisko, 1–2 zdania opisu, **bok kwadratu** w metrach |
| wydruk | rzut 1:200 na sztywnej płycie (krok 4) |

Plików nie wysyłasz luzem — oddajesz **paczkę ZIP ze strony Dodaj pracę** (krok 5).

---

## Krok 1. Kwadrat znacznika w modelu

1. Jednostki pliku: **metry**.
2. Ustaw model tak, by **poziom parteru był na Z = 0**. Rzut i model muszą mieć **te same współrzędne**:
   nie przesuwaj ani nie obracaj jednego względem drugiego.
3. Narysuj **kwadrat** ze **środkiem w punkcie 0,0**, o okrągłym boku, który zmieści rzut
   razem z otoczeniem i opisami. Bok kwadratu to **szerokość znacznika** — wpiszesz go na stronie Dodaj pracę.

Bok kwadratu dobierz do wydruku 1:200:

| Bok kwadratu | Wydruk 1:200 | Czy działa |
|---|---|---|
| 20 m | 10 cm | ✗ za mały — telefon słabo śledzi |
| 40 m | 20 cm | ✓ minimum |
| 60 m | 30 cm | ✓ dobrze (zalecane) |
| 80 m | 40 cm | ✓ dobrze |
| 100 m | 50 cm | ✓ bardzo dobrze |

Mały budynek? **Nie zmniejszaj kwadratu poniżej 40 m** — weź więcej otoczenia
(działka, chodniki, zieleń, sąsiednie budynki).

## Krok 2. Rzut = znacznik

Wszystko poniżej musi się znaleźć **wewnątrz kwadratu** z kroku 1:

- **rzut charakterystyczny** (np. parter) w widoku z góry, w swoim miejscu względem modelu,
- **podziałka liniowa** (np. 0–5–10 m) i napis **1:200**,
- **nazwa projektu**,
- **imię i nazwisko**,
- strzałka północy (zalecana).

Opisy umieść w wolnym miejscu kwadratu, np. w rogu, ale **nie na samym budynku**.

### Jak sprawić, żeby telefon dobrze rozpoznawał rzut

Telefon zamienia obraz na odcienie szarości i szuka w nim **kontrastowych detali**: narożników,
krzyżujących się linii, faktur. Duże puste białe pola nie dają mu nic do śledzenia.

- **Ściany przekrojone zaczernij** (poché) — mocny kontrast.
- **Wypełnij wnętrza:** meble, posadzki (różne w różnych pomieszczeniach), schody, opisy pomieszczeń.
- **Opracuj otoczenie:** nawierzchnie, trawa, drzewa z cieniami, chodniki, wymiarowanie.
- **Unikaj pustych pól** i dużych jednolitych plam, także w rogach kwadratu.
- Rysunek nie może wyglądać tak samo po obróceniu — rzuty budynków zwykle i tak są asymetryczne.

Kolor jest dozwolony, ale liczy się **różnica jasności**: dwa kolory o podobnej jasności
telefon widzi jako jedną plamę.

**Najważniejsza zasada: rysunek musi być czytelny po zmniejszeniu do 128 px.**
Podczas śledzenia telefon porównuje obraz z kamery ze znacznikiem zmniejszonym do 128 × 128 px.
Przy kwadracie 60 m jeden taki piksel to prawie **0,5 m** — cienkie linie rzutu (osie, obrysy mebli,
kreskowanie) w tej skali znikają. Dlatego:

- ściany **zaczerniaj**, nie rysuj samym obrysem,
- stosuj **duże, kontrastowe plamy**: zieleń, nawierzchnie, cienie, ciemne i jasne pomieszczenia,
- drobny detal (meble, posadzki) pomaga w **rozpoznaniu** znacznika, ale do **śledzenia** potrzebne są duże kształty.

Strona Dodaj pracę pokazuje podgląd **„Co widzi tracker”** — jeśli tam rysunek jest rozmyty i ma mało
czerwonych punktów, model będzie drgał lub znikał.

### Zapis do pliku `znacznik.png`

Plik musi obejmować **dokładnie kwadrat** — ani milimetra więcej, ani mniej:

- Rhino: `Print` → Destination: **Raster / Image** → View and Output Scale: **Window** →
  wskaż narożniki kwadratu z przyciąganiem **Osnap End** → rozmiar obrazu kwadratowy, np. 2500 × 2500 px.
- Inny program (ArchiCAD, Revit, AutoCAD, Illustrator): narysuj ten sam kwadrat w rysunku
  i wyeksportuj/przytnij obraz dokładnie do jego krawędzi. Sam kwadrat może zostać jako cienka ramka.

Strona **Dodaj pracę** (krok 5) pokazuje zielone kropki w miejscach, które telefon rozpoznaje,
i ocenę **dobry / średni / słaby**. Oddaj znacznik z oceną **dobry**. Obszary bez kropek dopracuj detalem.
Sam rysunek, bez modelu, sprawdzisz też szybko w **Kompilatorze znaczników** (link na dole strony wystawy).

## Krok 3. Model (`model.glb`)

1. Zaznacz model budynku (bez kwadratu i rysunku rzutu) → `File` → `Export Selected` → **.glb**.
2. W opcjach eksportu włącz **kompresję Draco** (Rhino 8) — plik będzie 5–10 razy mniejszy.
3. **Maks. 15 MB** — telefon zwiedzającego pobiera plik przez internet.
   Celuj w **do 150 tys. trójkątów** na cały budynek (sprawdzisz poleceniem `PolygonCount`).

### Jak zmniejszyć model

- **Siatkowanie przy eksporcie** (Detailed Controls): *Simple planes* włączone,
  *Maximum angle* 15–20°, *Density* 0, *Refine mesh* wyłączone.
  Płaskie ściany są tanie; drogie są krzywizny — walce, zaokrąglenia, okrągłe słupy.
- **Usuń, czego nie widać z zewnątrz:** wnętrza, instalacje, elementy schowane w ścianach,
  śruby i okucia. Okno = szyba + prosta rama.
- **Drzewa i ludzi rysuj na rzucie, nie w modelu** — to najwięksi „zjadacze” trójkątów.
- Gotowe siatki zmniejszysz poleceniem `ReduceMesh`.
- **Materiały jednolite (sam kolor)** nie zajmują prawie nic. Jeśli musisz mieć tekstury:
  **JPG, maks. 2048 px**. Jedna tekstura PNG 4096 px potrafi ważyć więcej niż cały budynek.

| Model | Trójkąty | Rozmiar bez Draco | Z Draco |
|---|---|---|---|
| Bryła, prosta forma | 5–30 tys. | < 2 MB | < 0,5 MB |
| Budynek z otworami, schodami | 50–150 tys. | 3–10 MB | 0,5–2 MB |
| Górna granica | ~200 tys. | ~15 MB | ~2–3 MB |

Nie przesuwaj ani nie skaluj modelu po narysowaniu kwadratu.

## Krok 4. Wydruk w skali 1:200

1. Bok wydruku = bok kwadratu / 200 (60 m → **30 cm**).
2. Drukuj w **rozmiarze rzeczywistym (100%)**, nigdy „dopasuj do strony”.
   Najprościej: `Print` w Rhino ze skalą 1:200 i tym samym oknem (narożniki kwadratu),
   albo ustaw w programie graficznym rozmiar wydruku obrazka na np. 30 × 30 cm.
3. **Sprawdź linijką** podziałkę lub bok kwadratu — drukarki potrafią zmniejszyć wydruk o kilka procent.
   (Dla AR to nie problem, ale wtedy rzut nie jest już w skali 1:200.)
4. Wydruk musi przedstawiać **ten sam rysunek, co `znacznik.png`**, w tym samym kadrze.
   Może być w wyższej rozdzielczości lub wektorowo (PDF), ale bez zmian w treści.
   Tytuł karty, marginesy, logo itp. dodawaj **poza kwadratem**.
5. Papier **matowy**, najlepiej naklejony na sztywną płytę (forex, kapa) — znacznik musi być płaski.
   Połysk i odbicia lamp przeszkadzają w rozpoznawaniu.

## Krok 5. Dodaj pracę i oddaj paczkę

Otwórz **[Dodaj pracę](https://pablojumper.github.io/wystawa-ar/dodaj.html)** (link także na dole strony wystawy).
Wszystko dzieje się w Twojej przeglądarce, nic nie jest nigdzie wysyłane.

1. Wpisz tytuł, autora, opis i **bok kwadratu** w metrach. Nazwa folderu uzupełni się sama.
2. Wybierz `model.glb` i `znacznik.png`.
3. Przejrzyj listę **Sprawdzenie**: rozmiar pliku, liczba trójkątów, jednostki i położenie modelu względem kwadratu,
   proporcje znacznika i jego ocena. Czerwone punkty popraw przed oddaniem.
4. W **Podglądzie 3D** obróć model (przeciąganie) i przybliż (kółko myszy lub dwa palce).
   Sprawdź skalę: kliknij **Z góry** i zaznacz **przezroczysty** — model musi **dokładnie przykrywać ściany na rzucie**.
5. Kliknij **Pobierz paczkę ZIP** i oddaj ten plik prowadzącemu. Razem z wydrukiem.

Gdy prowadzący doda pracę, pojawi się ona na stronie wystawy z przyciskami **Otwórz AR** i **Podgląd 3D**.

## Krok 6. Sprawdź AR na telefonie

1. Na stronie wystawy przy swojej pracy stuknij **Otwórz AR** (na komputerze zeskanuj kod QR) i zezwól na dostęp do aparatu.
2. **iPhone:** stuknij raz ekran, gdy pojawi się prośba o dostęp do czujników ruchu. Dzięki żyroskopowi model
   mniej drga i nie znika od razu, gdy na chwilę zgubisz kartkę.
3. Skieruj aparat na wydruk z odległości ok. 30–60 cm, tak żeby cały rzut był w kadrze.
   Gdy model się pojawi, możesz podejść bliżej — ćwiartki rzutu pozwalają śledzić kartkę z bliska.
4. **Zatrzymaj** (przycisk na dole) zamraża obraz z kamery: wtedy model obrócisz palcem i przybliżysz dwoma palcami.
   **Wznów** wraca do śledzenia.
5. **Pełny ekran:** na Androidzie przycisk ⛶ w prawym górnym rogu. Na iPhonie: *Udostępnij → Do ekranu początkowego*,
   potem otwórz pracę z nowej ikony. W poziomie podpis na dole sam się chowa.

### Coś nie działa?

| Problem | Przyczyna |
|---|---|
| Model za duży / za mały | Podana szerokość znacznika nie zgadza się z bokiem kwadratu albo plik nie obejmuje dokładnie kwadratu |
| Model przesunięty | Środek kwadratu nie był w punkcie 0,0 albo rzut przesunięto względem modelu |
| Model obrócony | Rzut obrócony względem modelu albo obraz obrócony po zapisaniu |
| Model „pływa” / znika | Za mało detalu na rzucie (ocena „słaby”), za cienkie linie (patrz „Co widzi tracker”), słabe światło, błyszczący papier, pofalowana kartka |
| Rozpoznaje się tylko z bliska | Wydruk za mały — znacznik powinien mieć **min. 20 cm** boku (do testów można drukować w dowolnej skali, AR i tak pasuje do rysunku) |
| Telefon nie rozpoznaje wydruku | Wydruk różni się od `znacznik.png` (inny kadr, dorysowane elementy, inne kolory) |
| Długo się wczytuje | Za duży `model.glb` |

---

## Dla prowadzącego: dodanie pracy na stronę

Student oddaje paczkę ZIP ze strony **Dodaj pracę**. W środku jest folder `prace/<nazwa>/` z plikami
`model.glb`, `znacznik.png`, `znacznik.mind` (z ćwiartkami) i `praca.json` (tytuł, autor, opis, bok kwadratu).

1. Rozpakuj ZIP w głównym folderze repozytorium (powstanie `prace/<nazwa>/`).
   Bez gita: na GitHubie **Add file → Upload files** i przeciągnij rozpakowany folder `prace`.
2. W `prace.json` dopisz nazwę folderu do listy `"prace"`:
   ```json
   "prace": [
     { "id": "tygrys", ... },
     "kowalski-pawilon"
   ]
   ```
   Kolejność na liście = kolejność na stronie. Starsze prace mogą zostać jako pełne wpisy
   (`id`, `tytul`, `model`, `znacznik`, `mind`, `szerokoscZnacznika`, `srodekZnacznika`, `obrot`).
3. Zatwierdź zmiany (commit / `git push`).
4. Po około minucie otwórz **Podgląd 3D** nowej pracy i sprawdź skalę (**Z góry** + **przezroczysty**).

Poprawki danych (literówka w tytule, inny bok kwadratu) robisz w `prace/<nazwa>/praca.json`.
Jeśli środek kwadratu nie jest w 0,0 albo rzut jest obrócony, dopisz tam `"srodekZnacznika": [x, y]` (w metrach) lub `"obrot": stopnie`.
Nowy `znacznik.mind` (np. po zmianie rysunku) skompilujesz w **Kompilatorze znaczników** — zostaw zaznaczone ćwiartki.

### Strojenie AR na telefonie (bez zmian w plikach)

Do adresu `ar.html?p=<nazwa>` można dopisać parametry:

| Parametr | Domyślnie | Działanie |
|---|---|---|
| `&kamera=480` / `720` / `1080` | 720 | rozdzielczość kamery — wyższa ostrzejsza, ale wolniejsze śledzenie |
| `&gestosc=1` / `2` | 1.5 | gęstość renderowania modelu — mniejsza odciąża telefon i poprawia śledzenie |
| `&fov=63` | 63 | kąt widzenia aparatu w stopniach (iPhone ok. 63°); zły kąt = model stoi krzywo |
| `&zyro=0` | włączony | wyłącza fuzję z żyroskopem (do porównania) |
| `&zaufanie=0.2` | 0.3 | z żyroskopem: mniejsza wartość = gładszy model, ale wolniej dochodzi na miejsce |
| `&trzymaj=3` | 1.5 | z żyroskopem: ile sekund model zostaje po zgubieniu znacznika |
| `&cf=0.0005` | 0.001 | **tylko bez żyroskopu:** mniejsza wartość = mniej drgań modelu |
| `&beta=500` | 100 | **tylko bez żyroskopu:** większa wartość = mniejsze opóźnienie przy szybkim ruchu |
| `&stats=1` | — | diagnostyka (opis niżej) |

Np. `ar.html?p=tygrys&kamera=480&stats=1`.

**`&stats=1`** pokazuje licznik klatek renderowania (lewy górny róg) i pasek na dole: numer wersji `ar.js`
(sprawdzisz, czy telefon nie trzyma starej wersji — Safari pamięta ją ok. 10 minut), klatki śledzenia na sekundę,
numer śledzonego znacznika (0 = cały rzut, 1–4 = ćwiartki) i stan żyroskopu (ustalanie pionu, pochylenie kartki,
odrzucone pomiary, ponowne rozpoznania). Przycisk **Zapisz dane (20 s)** nagrywa surowe pomiary trackera
i żyroskopu do pliku JSON — przydaje się do analizy, gdy model zachowuje się dziwnie.

Przycisk **Zatrzymaj** (pojawia się, gdy widać model) zamraża obraz z kamery; wtedy model można
obracać palcem i przybliżać dwoma palcami. **Wznów** wraca do śledzenia. Gdy znajdziesz najlepsze ustawienia,
wpisz je na stałe w pliku **`ustawienia.js`** — są tam wszystkie parametry AR z opisami.
