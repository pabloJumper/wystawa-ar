// Komponenty A-Frame dla ar.html: lżejsze renderowanie, przełączanie fragmentów znacznika, przycisk „Zatrzymaj”.
// Plik trzeba zaimportować przed wstawieniem <a-scene> (komponenty muszą być zarejestrowane wcześniej).
import { FRAGMENTY, transformacjaFragmentu } from './wspolne.js';

const THREE = AFRAME.THREE;
// Zmieniaj przy każdej zmianie — widać ją w ar.html?...&stats=1, więc wiadomo, czy telefon nie trzyma starej wersji
export const WERSJA = '2026-12-05g';

// Gęstość płótna: A-Frame renderuje w natywnej gęstości ekranu (na telefonie 3×, przycięte do 1920 px),
// czyli kilka razy więcej pikseli, niż widać. Ograniczenie zostawia GPU dla trackera.
// Obraz z kamery to osobny element <video>, więc jego ostrość się nie zmienia.
// Wbudowany limit A-Frame (maxCanvasWidth/Height) jest w ar.html wyłączony, żeby oba limity się nie mnożyły.
AFRAME.registerComponent('gestosc-ekranu', {
  schema: { type: 'number', default: 1.5 },
  init() {
    const ustaw = () => {
      const r = this.el.renderer;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.data));
      this.el.resize();
    };
    if (this.el.renderer) ustaw(); else this.el.addEventListener('renderstart', ustaw, { once: true });
  },
});

// Szkło z Rhino (KHR_materials_transmission z transmisją > 0) zmusza three.js do renderowania
// sceny dwa razy na klatkę. Zamieniamy je na zwykłą przezroczystość.
AFRAME.registerComponent('lekkie-materialy', {
  init() {
    this.el.addEventListener('model-loaded', (e) => e.detail.model.traverse((o) => {
      [].concat(o.material || []).forEach((m) => {
        if (m.transmission > 0) {
          m.transmission = 0; m.transparent = true;
          m.opacity = Math.min(m.opacity, 0.35); m.depthWrite = false; m.needsUpdate = true;
        }
      });
    }));
  },
});

// Kąt widzenia kamery. MindAR zakłada 45°, a telefony mają ok. 60–70° (dłuższy bok obrazu).
// Zły kąt przekrzywia pozę: tracker myli pochylenie kartki, więc model „stoi pod kątem”.
// Liczone z nagrania z iPhone'a: najlepiej pasuje ok. 63°. Ustawienie: fovKamery / &fov=.
(() => {
  const C = window.MINDAR && window.MINDAR.IMAGE && window.MINDAR.IMAGE.Controller;
  const fov = window.AR && window.AR.fovKamery;
  if (!C || !fov) return;
  const org = C.prototype.getProjectionMatrix;
  // Wywoływane przez MindAR przed załadowaniem znaczników, więc tracker dostaje już poprawiony kąt
  C.prototype.getProjectionMatrix = function () {
    if (!this.fovPoprawiony) {
      this.fovPoprawiony = true;
      const f = (Math.max(this.inputWidth, this.inputHeight) / 2) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
      this.projectionTransform = [[f, 0, this.inputWidth / 2], [0, f, this.inputHeight / 2], [0, 0, 1]];
      this.projectionMatrix = this._glProjectionMatrix({ projectionTransform: this.projectionTransform,
        width: this.inputWidth, height: this.inputHeight, near: 10, far: 100000 });
    }
    return org.call(this);
  };
})();

// Poza kartki z pochyleniem narzuconym z czujników (n — normalna kartki w układzie kamery).
// Tracker dobrze wie, gdzie kartka jest NA OBRAZIE, a słabo — jak jest pochylona. Bierzemy więc
// promienie przez rogi i środek znacznika z pozy trackera, przecinamy je płaszczyzną o normalnej n
// i dopasowujemy na niej położenie, obrót i skalę znacznika (dopasowanie podobieństwa 2D).
function korektaPochylenia(M, n, proporcja) {
  const S = new THREE.Vector3().setFromMatrixColumn(M, 0).length();   // szerokość znacznika w jednostkach kamery
  if (n.dot(new THREE.Vector3().setFromMatrixPosition(M)) > 0) n = n.clone().negate();   // normalna w stronę kamery
  const h = proporcja / 2;
  const m = [[-0.5, -h], [0.5, -h], [0.5, h], [-0.5, h], [0, 0]];
  let u = new THREE.Vector3(0, 1, 0).cross(n);
  if (u.lengthSq() < 1e-6) u = new THREE.Vector3(1, 0, 0).cross(n);
  u.normalize();
  const v = n.clone().cross(u);
  const A = [];
  for (const [x, y] of m) {
    const X = new THREE.Vector3(x, y, 0).applyMatrix4(M);
    const d = n.dot(X);
    if (d >= 0) return null;                                            // płaszczyzna za kamerą — pomijamy
    X.multiplyScalar(-1 / d);                                           // punkt na płaszczyźnie n·X = −1
    A.push([X.dot(u), X.dot(v)]);
  }
  const mc = [0, 0], ac = [0, 0];
  m.forEach((q, i) => { mc[0] += q[0] / 5; mc[1] += q[1] / 5; ac[0] += A[i][0] / 5; ac[1] += A[i][1] / 5; });
  let a = 0, b = 0, mian = 0;
  m.forEach((q, i) => {
    const mx = q[0] - mc[0], my = q[1] - mc[1], ax = A[i][0] - ac[0], ay = A[i][1] - ac[1];
    a += mx * ax + my * ay; b += mx * ay - my * ax; mian += mx * mx + my * my;
  });
  const s = Math.hypot(a, b) / mian, th = Math.atan2(b, a), cs = Math.cos(th), sn = Math.sin(th);
  const cx = ac[0] - s * (cs * mc[0] - sn * mc[1]), cy = ac[1] - s * (sn * mc[0] + cs * mc[1]);
  const odl = S / s;
  const ex = u.clone().multiplyScalar(cs).addScaledVector(v, sn);
  const ey = u.clone().multiplyScalar(-sn).addScaledVector(v, cs);
  const t = u.clone().multiplyScalar(cx).addScaledVector(v, cy).sub(n).multiplyScalar(odl);
  const wynik = new THREE.Matrix4().makeBasis(ex.multiplyScalar(S), ey.multiplyScalar(S), n.clone().multiplyScalar(S)).setPosition(t);
  // Zgodność z obrazem: o ile przesunęły się rogi znacznika (jako ułamek przekątnej znacznika na obrazie).
  // Mało (< kilka %) — tracker miał dobry obraz, tylko złe pochylenie. Dużo — tracker zjechał na złą pozę.
  const rogi = m.slice(0, 4).map(([x, y]) => [new THREE.Vector3(x, y, 0).applyMatrix4(M), new THREE.Vector3(x, y, 0).applyMatrix4(wynik)]);
  const przekatna = rogi[0][0].angleTo(rogi[2][0]);
  const blad = Math.max(...rogi.map(([a, b]) => a.angleTo(b))) / przekatna;
  return { M: wynik, blad };
}

// Orientacja telefonu z czujników (deviceorientation, jak w DeviceOrientationControls z three.js).
// Dwa zastosowania:
//  1. Pochylenie kartki: tracker MindAR słabo wyznacza pochylenie (w nagraniu z iPhone'a mylił się
//     średnio o ~11°, czasem o 30°), a czujniki znają kierunek pionu dokładnie. Kartka leży nieruchomo,
//     więc z wielu pomiarów wyznaczamy jej normalną w świecie i podmieniamy pochylenie w pozie trackera.
//  2. Obrót telefonu między pomiarami trackera (gładszy ruch, model zostaje chwilę po zgubieniu znacznika).
// Historia z 2 s, bo klatka z kamery jest spóźniona względem czujników (opoznienie).
class Zyroskop {
  constructor(wlaczony) {
    this.aktywny = false;      // przychodzą dane z czujników
    this.opoznienie = 60;      // ms — klatka z kamery względem czujników
    this.historia = [];        // { t, q }
    this.normalne = [];        // normalne kartki w świecie z kolejnych pomiarów
    this.normalna = null;      // wyznaczona normalna kartki w świecie
    if (!wlaczony || !window.DeviceOrientationEvent) return;
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null || e.beta === null) return;
      // Czas odbioru, nie e.timeStamp — Safari bywa niezgodny z performance.now()
      const t = performance.now();
      if (window.DIAG) window.DIAG.zyro.push([+t.toFixed(1), e.timeStamp, e.alpha, e.beta, e.gamma, (screen.orientation && screen.orientation.angle) ?? window.orientation]);
      this.historia.push({ t, q: this.orientacja(e) });
      while (this.historia.length > 2 && t - this.historia[0].t > 2000) this.historia.shift();
      if (!this.aktywny) { this.aktywny = true; document.getElementById('zgoda-zyro')?.remove(); }
    });
    // iPhone (a nowsze przeglądarki też) pytają o zgodę na czujniki — można o nią poprosić tylko po stuknięciu
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      const popros = () => DeviceOrientationEvent.requestPermission().catch(() => {});
      popros();
      window.addEventListener('pointerup', popros, { once: true });
      setTimeout(() => {
        if (this.aktywny || document.getElementById('zgoda-zyro')) return;
        document.getElementById('info')?.insertAdjacentHTML('beforeend',
          '<span class="wskazowka" id="zgoda-zyro">Stuknij ekran, aby model stabilniej trzymał się kartki (zgoda na czujniki ruchu).</span>');
      }, 1500);
    }
  }

  get dziala() { return this.aktywny && !!this.normalna; }

  orientacja(e) {
    const r = THREE.MathUtils.degToRad;
    const ekran = r((screen.orientation && screen.orientation.angle) || window.orientation || 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'));
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));          // kamera patrzy z tyłu telefonu
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ekran));
    return q;
  }

  // Orientacja telefonu w chwili t (ms, jak performance.now), z interpolacją
  w(t) {
    const h = this.historia;
    if (!h.length) return new THREE.Quaternion();
    if (t <= h[0].t) return h[0].q.clone();
    for (let i = h.length - 1; i >= 0; i--) {
      if (h[i].t <= t) {
        if (i === h.length - 1) return h[i].q.clone();
        const k = (t - h[i].t) / (h[i + 1].t - h[i].t);
        return h[i].q.clone().slerp(h[i + 1].q, k);
      }
    }
  }

  // Obrót punktów w układzie kamery między orientacjami qa → qb (punkt stały w świecie: p = q⁻¹·p_świat)
  static obrot(qa, qb) { return qb.clone().invert().multiply(qa); }

  // Normalna kartki w świecie. Zbieramy 30 pomiarów i ustalamy ją NA STAŁE (kartka leży nieruchomo):
  // prawie pozioma → dokładnie pion (stół), inaczej mediana, o ile pomiary są zgodne (np. plansza na ścianie).
  // Ustalona normalna nie podąża za trackerem — gdy ten „zjedzie” na złe pochylenie (w nagraniu z iPhone'a
  // na kilka sekund o 40–60°), korekta to naprawia. Zerowana po zniknięciu modelu (zresetuj()).
  dodajNormalna(nSwiat) {
    if (this.normalna) return;
    this.normalne.push(nSwiat);
    if (this.normalne.length < 30) return;
    const med = (k) => { const a = this.normalne.map((n) => n[k]).sort((x, y) => x - y); return a[a.length >> 1]; };
    const m = new THREE.Vector3(med('x'), med('y'), med('z')).normalize();
    const odch = this.normalne.map((n) => n.angleTo(m)).sort((x, y) => x - y);
    this.rozrzut = THREE.MathUtils.radToDeg(odch[odch.length >> 1]);
    const pion = new THREE.Vector3(0, 1, 0);
    this.pochylenie = THREE.MathUtils.radToDeg(m.angleTo(pion));
    if (this.pochylenie < 20) this.normalna = pion;
    else if (this.rozrzut < 10) this.normalna = m;
    else this.normalne.shift();   // niezgodne pomiary (np. inne osie czujników) — czekamy dalej, bez fuzji
  }

  zresetuj() { this.normalna = null; this.normalne = []; }
}

// Cały rzut + wycinki (FRAGMENTY) w jednym pliku .mind. Pod każdym znacznikiem stoi pusta kotwica;
// jeden wspólny model ustawiamy według kotwicy, która jest właśnie śledzona.
// Do tego zamrażanie obrazu i oglądanie modelu palcami.
AFRAME.registerComponent('ar-sterowanie', {
  schema: {
    model: { type: 'selector' },
    zyroskop: { default: true },   // fuzja z żyroskopem
    zaufanie: { default: 0.3 },    // 0–1: jak mocno każdy pomiar trackera poprawia pozycję (mniej = gładziej)
    trzymaj: { default: 1.5 },     // sekundy: jak długo model zostaje po zgubieniu znacznika (tylko z żyroskopem)
  },

  init() {
    this.aktywny = -1;
    this.zamrozone = false;
    this.kotwice = [...this.el.querySelectorAll('[mindar-image-target]')];
    this.modelObj = this.data.model.object3D;
    this.modelObj.visible = false;
    this.modelObj.matrixAutoUpdate = false;
    this.poza = new THREE.Matrix4();
    this.widoczny = false;
    this.ostatniPomiar = 0;
    this.odrzucone = 0; this.odrzuconeZRzedu = 0; this.ponowne = 0; this.przyjety = false;
    this.czasKlatki = 0;
    this.mRef = null; this.qRef = new THREE.Quaternion();
    this.nowyPomiar = this.kotwice.map(() => 0);   // czas odczytu klatki, z której pochodzi nowy pomiar (0 = brak)
    this.kotwice.forEach((k, i) => k.addEventListener('targetUpdate', () => (this.nowyPomiar[i] = this.czasKlatki || performance.now())));
    this.zyro = new Zyroskop(this.data.zyroskop);
    this.przycisk = document.getElementById('zatrzymaj');
    this.pomoc = document.getElementById('pomoc-gesty');
    this.przycisk.onclick = () => (this.zamrozone ? this.wznow() : this.zamroz());
    this.gesty();
  },

  mindar() { return this.el.systems['mindar-image-system']; },

  // Który znacznik prowadzi model: najpierw ten, który jest naprawdę śledzony w tej klatce,
  // potem ten, który jeszcze „trzyma” model po chwilowej utracie (klatkiDoUkrycia).
  // Pozycję modelu liczymy sami (fuzja z żyroskopem), więc model nie siedzi w kotwicy, tylko obok niej.
  tick() {
    if (this.zamrozone) return;
    const sys = this.mindar(), c = sys.controller;
    const st = c && c.trackingStates;
    if (!st) return;
    this.podepnij(c);
    const zyro = this.zyro, fuzja = zyro.dziala;
    this.filtrMindAR(st, !fuzja);

    let akt = st.findIndex((s) => s.showing && s.isTracking);
    if (akt === -1) akt = st[this.aktywny] && st[this.aktywny].showing ? this.aktywny : st.findIndex((s) => s.showing);
    if (akt !== -1 && akt !== this.aktywny) this.fragment = this.macierzFragmentu(akt, c);
    if (akt !== -1) this.aktywny = akt;

    const sledzony = akt !== -1 && st[akt].isTracking;
    const czasPomiaru = sledzony ? this.nowyPomiar[akt] : 0;
    this.nowyPomiar.fill(0);
    const teraz = performance.now();

    if (czasPomiaru) {
      const qKlatki = zyro.w(czasPomiaru - zyro.opoznienie);   // orientacja telefonu, gdy klatka była nagrana
      let kotwica = this.kotwice[akt].object3D.matrix.clone();
      if (window.DIAG) window.DIAG.pomiary.push([+czasPomiaru.toFixed(1), +teraz.toFixed(1), akt, fuzja,
        [...kotwica.elements].map((v) => +v.toFixed(4))]);
      const [w, h] = c.markerDimensions[akt];
      // Normalna kartki według trackera (prostopadła do osi X i Y znacznika)
      const kx = new THREE.Vector3().setFromMatrixColumn(kotwica, 0), ky = new THREE.Vector3().setFromMatrixColumn(kotwica, 1);
      let n = kx.cross(ky).normalize();
      if (zyro.aktywny) zyro.dodajNormalna(n.clone().applyQuaternion(qKlatki));
      // Z żyroskopem: pochylenie kartki z czujników zamiast z trackera
      if (fuzja) n = zyro.normalna.clone().applyQuaternion(qKlatki.clone().invert());
      // Zawsze sztywna poza: wygładzanie MindAR uśrednia elementy macierzy osobno, przez co model
      // bywa ścięty (osie znacznika nieprostopadłe, różna skala X i Y) — wygląda na przekrzywiony.
      const k = korektaPochylenia(kotwica, n, h / w);
      if (k) kotwica = k.M;
      // Tracker zjechał na pozę niezgodną z obrazem kartki przy prawdziwym pochyleniu — pomijamy pomiar,
      // model prowadzi żyroskop; jeśli to trwa dłużej niż „trzymaj”, model znika i wszystko startuje od nowa.
      const odrzucony = fuzja && (!k || k.blad > 0.1);
      this.ostatniBlad = k ? k.blad : 1;
      if (odrzucony) {
        this.odrzucone++;
        // Kilka odrzuconych z rzędu: tracker utknął w złej pozie — każemy MindAR rozpoznać znacznik od nowa
        if (++this.odrzuconeZRzedu >= 8) { st[akt].isTracking = false; this.odrzuconeZRzedu = 0; this.ponowne++; }
        // Także świeżo rozpoznany znacznik przez 3 s mówi co innego — to raczej kartkę przestawiono
        // (albo pion ustalono źle): ustalamy pochylenie od nowa
        if (teraz - this.ostatniPomiar > 3000) { zyro.zresetuj(); this.odrzuconeZRzedu = 0; }
      } else {
        this.odrzuconeZRzedu = 0;
        const pomiar = kotwica.multiply(this.fragment);
        if (fuzja && this.widoczny && this.fuzjaPoprzednio) {
          const przewidziana = this.mRef.clone().premultiply(new THREE.Matrix4().makeRotationFromQuaternion(Zyroskop.obrot(this.qRef, qKlatki)));
          this.mRef = this.polacz(przewidziana, pomiar);
        } else this.mRef = pomiar;
        this.qRef = qKlatki;
        this.ostatniPomiar = teraz;
        this.przyjety = true;
      }
    }
    this.fuzjaPoprzednio = fuzja;

    // Widoczność: z żyroskopem model zostaje jeszcze „trzymaj” s po zgubieniu; bez niego — jak w MindAR
    const przyjety = this.przyjety; this.przyjety = false;
    const widoczny = this.mRef && (fuzja
      ? (this.widoczny || przyjety) && teraz - this.ostatniPomiar < this.data.trzymaj * 1000
      : akt !== -1);
    const byl = this.widoczny;
    this.widoczny = !!widoczny && (this.widoczny || przyjety);
    // Model zniknął, bo znacznik zgubiony (nie przez odrzucanie złych póz) — pochylenie kartki ustalimy od nowa
    if (byl && !this.widoczny && akt === -1) zyro.zresetuj();
    if (this.widoczny) {
      if (fuzja) {
        // Model przesunięty o obrót telefonu od ostatniego pomiaru — z tym samym opóźnieniem co obraz kamery
        const R = Zyroskop.obrot(this.qRef, zyro.w(teraz - zyro.opoznienie));
        this.poza.copy(this.mRef).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(R));
      } else this.poza.copy(this.mRef);
    }
    this.ustawModel();
    if (this.widoczny) sys.ui.hideScanning(); else if (akt === -1) sys.ui.showScanning();
    this.przycisk.hidden = !this.widoczny;
  },

  // Czas odczytu klatki z kamery: MindAR czyta klatkę na początku obiegu, a pozę podaje na końcu
  podepnij(c) {
    if (c._podpiete) return;
    c._podpiete = true;
    const wczytaj = c.inputLoader.loadInput.bind(c.inputLoader);
    c.inputLoader.loadInput = (x) => { this.czasKlatki = performance.now(); return wczytaj(x); };
  },

  // Z żyroskopem wyłączamy wygładzanie MindAR (cf/beta) — dodaje opóźnienie, a wygładzaniem zajmuje się fuzja
  filtrMindAR(st, wlaczony) {
    st.forEach((s) => {
      if (!s.filter) return;
      if (!wlaczony && !s.filter.bez) s.filter = { bez: true, oryginal: s.filter, filter: (t, m) => m, reset() {} };
      else if (wlaczony && s.filter.bez) { s.filter = s.filter.oryginal; s.filter.reset(); }
    });
  },

  ustawModel() {
    this.modelObj.visible = this.widoczny;
    this.modelObj.matrix.copy(this.poza);
    this.modelObj.matrixWorldNeedsUpdate = true;
  },

  // Filtr komplementarny: obrót z żyroskopu jest dokładny na krótką metę, więc tracker poprawia go
  // powoli (połowa wagi); położenie poprawiamy szybciej, bo żyroskop nie widzi przesunięcia telefonu.
  // Duży błąd (np. pierwszy pomiar po zgubieniu) → od razu pomiar.
  polacz(przewidziana, pomiar) {
    const p1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), s1 = new THREE.Vector3();
    const p2 = new THREE.Vector3(), q2 = new THREE.Quaternion(), s2 = new THREE.Vector3();
    przewidziana.decompose(p1, q1, s1); pomiar.decompose(p2, q2, s2);
    const z = this.data.zaufanie;
    const bladP = p1.distanceTo(p2) / p2.length(), bladQ = q1.angleTo(q2);
    const aP = Math.min(1, z + Math.max(0, bladP - 0.01) * 10);                  // >~8% odległości → od razu
    const aQ = Math.min(1, z / 2 + Math.max(0, bladQ - 0.035) * 3);              // >~20° → od razu
    p1.lerp(p2, aP); q1.slerp(q2, aQ); s1.lerp(s2, aP);
    return new THREE.Matrix4().compose(p1, q1, s1);
  },

  macierzFragmentu(i, controller) {
    const [w0, h0] = controller.markerDimensions[0];
    const t = transformacjaFragmentu(FRAGMENTY[i] || FRAGMENTY[0], h0 / w0);
    return new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, 0), new THREE.Quaternion(), new THREE.Vector3(t.skala, t.skala, t.skala));
  },

  zamroz() {
    if (!this.widoczny) return;
    this.mindar().pause();                 // zatrzymuje wideo i śledzenie; model zostaje w ostatniej pozycji
    this.zamrozone = true;
    this.m0 = this.poza.clone();
    this.az = 0; this.nachylenie = 0; this.zoom = 1;
    this.przycisk.textContent = 'Wznów';
    this.przycisk.disabled = true; setTimeout(() => (this.przycisk.disabled = false), 500); // podwójne stuknięcie psuje pętlę MindAR
    this.pomoc.hidden = false;
    this.el.canvas.style.touchAction = 'none';
  },

  wznow() {
    this.zamrozone = false;
    this.wskazniki.clear();
    // Ukryj kotwice: MindAR po wznowieniu zaczyna wyszukiwanie od nowa i sam ich nie wyzeruje.
    this.kotwice.forEach((k) => k.components['mindar-image-target'].updateWorldMatrix(null));
    this.widoczny = false; this.aktywny = -1; this.mRef = null;
    this.ustawModel();
    this.przycisk.textContent = 'Zatrzymaj';
    this.przycisk.disabled = true; setTimeout(() => (this.przycisk.disabled = false), 500);
    this.pomoc.hidden = true;
    this.el.canvas.style.touchAction = '';
    this.mindar().unpause();
  },

  // Obrót: przeciąganie w poziomie obraca model wokół osi prostopadłej do kartki,
  // w pionie przechyla go. Dwa palce (lub kółko myszy) przybliżają.
  odswiez() {
    const m = this.m0.clone();
    m.multiply(new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(this.az)));
    const srodek = new THREE.Vector3().setFromMatrixPosition(this.m0);
    const przechyl = new THREE.Matrix4().makeTranslation(srodek.x, srodek.y, srodek.z)
      .multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(this.nachylenie)))
      .multiply(new THREE.Matrix4().makeTranslation(-srodek.x, -srodek.y, -srodek.z));
    m.premultiply(przechyl);
    // Przybliżenie: przesuwamy model wzdłuż promienia do kamery — środek zostaje w tym samym miejscu ekranu.
    m.elements[12] /= this.zoom; m.elements[13] /= this.zoom; m.elements[14] /= this.zoom;
    this.modelObj.matrix.copy(m);
    this.modelObj.matrixWorldNeedsUpdate = true;
  },

  gesty() {
    this.wskazniki = new Map();
    const canvas = this.el.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.zamrozone) return;
      canvas.setPointerCapture(e.pointerId);
      this.wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.wskazniki.get(e.pointerId);
      if (!p || !this.zamrozone) return;
      if (this.wskazniki.size === 1) {
        this.az += (e.clientX - p.x) * 0.4;
        this.nachylenie = Math.max(-80, Math.min(80, this.nachylenie + (e.clientY - p.y) * 0.3));
      } else if (this.wskazniki.size === 2) {
        const [a, b] = [...this.wskazniki.values()];
        const przed = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const po = Math.hypot(a.x - b.x, a.y - b.y);
        if (przed > 0 && po > 0) this.zoom = Math.max(0.5, Math.min(4, this.zoom * po / przed));
      }
      p.x = e.clientX; p.y = e.clientY;
      this.odswiez();
    });
    const koniec = (e) => this.wskazniki.delete(e.pointerId);
    canvas.addEventListener('pointerup', koniec);
    canvas.addEventListener('pointercancel', koniec);
    canvas.addEventListener('wheel', (e) => {
      if (!this.zamrozone) return;
      e.preventDefault();
      this.zoom = Math.max(0.5, Math.min(4, this.zoom * Math.exp(-e.deltaY * 0.001)));
      this.odswiez();
    }, { passive: false });
  },
});

// Licznik klatek śledzenia (ile obrazów z kamery na sekundę przetwarza MindAR) — tylko z ?stats=1.
AFRAME.registerComponent('licznik-sledzenia', {
  init() {
    const el = document.createElement('div');
    // Na dole, nad przyciskiem Zatrzymaj — u góry zasłaniał go panel „Framerate” z A-Frame
    el.style.cssText = 'position:fixed;left:0;right:0;bottom:calc(var(--wys-info, 64px) + 72px);z-index:12;padding:4px 8px;background:rgba(0,0,0,.6);color:#0f0;font:12px monospace';
    document.body.appendChild(el);
    this.przyciskDiagnostyki();
    this.el.addEventListener('arReady', () => {
      const c = this.el.systems['mindar-image-system'].controller;
      const oryginal = c.onUpdate;
      let n = 0, t0 = performance.now();
      c.onUpdate = (d) => {
        if (d.type === 'processDone' && ++n && performance.now() - t0 > 1000) {
          const st = c.trackingStates.findIndex((s) => s.isTracking);
          const z = this.el.components['ar-sterowanie'].zyro;
          const k = this.el.components['ar-sterowanie'];
          const zt = !z.aktywny ? 'brak' : !z.normalna ? `ustalanie pionu ${z.normalne.length}/30`
            : `kartka ${z.pochylenie < 20 ? 'pozioma' : `pochylona ${z.pochylenie.toFixed(0)}°`}, odrzucone ${k.odrzucone}, ponowne rozpoznania ${k.ponowne}, błąd ${(100 * (k.ostatniBlad || 0)).toFixed(0)}%`;
          el.textContent = `v${WERSJA} · śledzenie: ${(n * 1000 / (performance.now() - t0)).toFixed(1)} kl/s · znacznik: ${st === -1 ? '—' : st} · żyro: ${zt}`;
          n = 0; t0 = performance.now();
        }
        oryginal(d);
      };
    });
  },

  // „Zapisz dane”: 20 s surowych pomiarów trackera i żyroskopu do pliku JSON (do analizy strojenia)
  przyciskDiagnostyki() {
    const b = document.createElement('button');
    b.textContent = 'Zapisz dane (20 s)';
    b.style.cssText = 'position:fixed;left:8px;bottom:calc(var(--wys-info, 64px) + 104px);z-index:12;padding:8px 12px;font:600 13px system-ui;border:0;border-radius:16px;background:#0f0;color:#000';
    document.body.appendChild(b);
    b.onclick = () => {
      if (window.DIAG) return;
      const sys = this.el.systems['mindar-image-system'], c = sys.controller;
      const k = this.el.components['ar-sterowanie'];
      window.DIAG = { wersja: WERSJA, start: performance.now(), ua: navigator.userAgent, adres: location.search,
        ekran: [innerWidth, innerHeight, devicePixelRatio], wideo: sys.video ? [sys.video.videoWidth, sys.video.videoHeight] : null,
        ustawienia: k.data && { zyroskop: k.data.zyroskop, zaufanie: k.data.zaufanie, trzymaj: k.data.trzymaj },
        znaczniki: c && c.markerDimensions, zyro: [], pomiary: [] };
      let s = 20;
      const odlicz = setInterval(() => {
        b.textContent = `Nagrywanie… ${--s} s (ruszaj telefonem)`;
        if (s > 0) return;
        clearInterval(odlicz);
        const d = window.DIAG; window.DIAG = null;
        const z = k.zyro; d.kalibracja = { rozrzut: z.rozrzut, pochylenie: z.pochylenie, normalna: z.normalna && z.normalna.toArray(), odrzucone: k.odrzucone, ponowne: k.ponowne, fov: window.AR && window.AR.fovKamery };
        const plik = new File([JSON.stringify(d)], `diagnostyka-${Date.now()}.json`, { type: 'application/json' });
        // Udostępnianie wymaga świeżego stuknięcia, więc drugi przycisk
        b.textContent = 'Gotowe — stuknij, aby wysłać plik';
        const nagraj = b.onclick;
        b.onclick = () => {
          if (navigator.canShare && navigator.canShare({ files: [plik] })) navigator.share({ files: [plik] }).catch(() => {});
          else { const a = document.createElement('a'); a.href = URL.createObjectURL(plik); a.download = plik.name; a.click(); }
          b.textContent = 'Zapisz dane (20 s)'; b.onclick = nagraj;
        };
      }, 1000);
      b.textContent = `Nagrywanie… ${s} s (ruszaj telefonem)`;
    };
  },
});
